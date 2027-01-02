// A small stand-in for Supabase: the real migrations on a real Postgres engine (PGlite), with just the PostgREST filters and storage calls
// core.mjs uses. It lets the tests run the actual SQL, limits and ownership filters.
import { createServer } from 'node:http';
import { readFileSync } from 'node:fs';

const MIGRATIONS = ['20260929000000_voice_studio_schema', '20261010000000_voice_schema_reconcile', '20270102180000_voice_studio_hosted'];
const OPS = { eq: '=', gt: '>', lt: '<' };

export async function fakeSupabase(PGlite, migrationsDir) {
  const db = new PGlite();
  await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema storage;
    create function auth.uid() returns uuid language sql as 'select null::uuid';
    create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
    create table storage.objects (bucket_id text, name text);
    create function storage.foldername(name text) returns text[] language sql as $$ select string_to_array(name, '/') $$;
    insert into storage.buckets values ('voice-reference-audio','voice-reference-audio',false),('voice-generated-speech','voice-generated-speech',false);`);
  for (const name of MIGRATIONS) await db.exec(readFileSync(`${migrationsDir}/${name}.sql`, 'utf8'));
  await db.exec(readFileSync(`${migrationsDir}/${MIGRATIONS[2]}.sql`, 'utf8')); // safe to run twice
  const files = new Map(); const ages = new Map(); // ages: path -> created_at, when a test needs an old file
  const broken = new Set(); // path fragments that answer 500 once

  const where = (params, values) => {
    const out = [];
    for (const [key, raw] of params) {
      if (['select', 'order', 'limit'].includes(key)) continue;
      const [, op, value] = /^(\w+)\.(.*)$/s.exec(raw);
      if (op === 'in') out.push(`${key} in (${value.slice(1, -1).split(',').map((v) => { values.push(v); return `$${values.length}`; })})`);
      else if (op === 'is') out.push(`${key} is null`);
      else { values.push(value); out.push(`${key} ${OPS[op]} $${values.length}`); }
    }
    return out.length ? ` where ${out.join(' and ')}` : '';
  };
  const typed = (v) => (v && typeof v === 'object' ? JSON.stringify(v) : v);

  async function rest(method, table, params, body, prefer = '') {
    const values = [];
    if (table.startsWith('rpc/')) return (await db.query(`select * from public.${table.slice(4)}(${Object.keys(body).map((k, i) => `${k} => $${i + 1}`).join(', ')})`, Object.values(body).map(typed))).rows;
    if (method === 'GET') {
      const order = params.get('order')?.replace('.', ' ');
      return (await db.query(`select ${params.get('select') || '*'} from ${table}${where(params, values)}${order ? ` order by ${order}` : ''} limit ${Number(params.get('limit') || 1000)}`, values)).rows;
    }
    if (method === 'DELETE') return (await db.query(`delete from ${table}${where(params, values)} returning *`, values)).rows;
    const keys = Object.keys(body);
    values.push(...keys.map((k) => typed(body[k])));
    if (method === 'POST') return (await db.query(`insert into ${table} (${keys}) values (${keys.map((_, i) => `$${i + 1}`)})${prefer.includes('ignore-duplicates') ? ' on conflict do nothing' : ''} returning *`, values)).rows;
    return (await db.query(`update ${table} set ${keys.map((k, i) => `${k} = $${i + 1}`)}${where(params, values)} returning *`, values)).rows;
  }

  const server = createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const raw = Buffer.concat(chunks);
    const url = new URL(req.url, 'http://x');
    const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    const send = (status, body, type = 'application/json') => { res.writeHead(status, { ...cors, 'content-type': type }); res.end(Buffer.isBuffer(body) ? body : JSON.stringify(body)); };
    if (req.method === 'OPTIONS') return send(200, {});
    for (const part of broken) if (url.pathname.includes(part)) { broken.delete(part); return send(500, {}); }
    try {
      const signed = /^\/storage\/v1\/object\/(?:upload\/)?sign\/(.+)$/.exec(url.pathname)?.[1];
      if (url.searchParams.get('token') === 'signed') {
        if (req.method === 'PUT') { files.set(signed, raw); return send(200, {}); }
        const file = files.get(signed);
        if (!file) return send(404, {});
        const range = /^bytes=(\d+)-(\d*)$/.exec(req.headers.range || '');
        if (!range) return send(200, file, 'audio/wav');
        const from = Number(range[1]); const to = Math.min(range[2] ? Number(range[2]) : Infinity, file.length - 1);
        res.writeHead(206, { ...cors, 'content-type': 'audio/wav', 'accept-ranges': 'bytes', 'content-range': `bytes ${from}-${to}/${file.length}`, 'content-length': to - from + 1 });
        return res.end(file.subarray(from, to + 1));
      }
      if (req.headers.authorization !== 'Bearer service') return send(401, {});
      const body = raw.length ? JSON.parse(raw) : undefined;
      if (url.pathname.startsWith('/rest/v1/')) return send(200, await rest(req.method, url.pathname.slice(9), url.searchParams, body, req.headers.prefer));
      if (url.pathname.includes('/upload/sign/')) return send(200, { url: `/object/upload/sign/${signed}?token=signed` });
      if (signed) return files.has(signed) ? send(200, { signedURL: `/object/sign/${signed}?token=signed` }) : send(400, { error: 'not found' });
      if (url.pathname.includes('/object/list/')) { const at = `${url.pathname.split('/').pop()}/${body.prefix}/`; return send(200, [...files.keys()].filter((f) => f.startsWith(at)).map((f) => ({ name: f.slice(at.length), created_at: ages.get(f) || new Date().toISOString() }))); }
      if (url.pathname.endsWith('/object/copy')) { files.set(`${body.destinationBucket}/${body.destinationKey}`, files.get(`${body.bucketId}/${body.sourceKey}`)); return send(200, {}); }
      if (req.method === 'DELETE') { const bucket = url.pathname.split('/').pop(); for (const p of body.prefixes) files.delete(`${bucket}/${p}`); return send(200, []); }
      return send(404, {});
    } catch (e) { return send(500, { message: String(e.message) }); }
  });
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  return { url: `http://127.0.0.1:${server.address().port}`, db, files, ages, broken, close: async () => { server.close(); await db.close(); } };
}
