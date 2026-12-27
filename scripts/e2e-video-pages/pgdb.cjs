// A supabase-js-shaped query builder over a REAL local Postgres (through psql), for running the real src/lib/landingPages/server/*.js
// functions against a migrated throwaway database. Supports what those functions use: select(cols), insert, upsert(onConflict),
// update, delete, eq, in, order, limit, single, maybeSingle. It connects as the database owner (the service role bypasses RLS the
// same way), so the code's own owner filters are what is being exercised; the RLS itself is checked in supabase/tests/58_*.sql.
// Errors carry the Postgres SQLSTATE in `code`, like PostgREST does ("42P01" for a missing table, "54000" for the cap trigger...).
const { execFileSync } = require('node:child_process');
const lit = (v) => {
  if (v === null || v === undefined) return 'null';
  if (typeof v === 'number') return Number.isFinite(v) ? String(v) : 'null';
  if (typeof v === 'boolean') return v ? 'true' : 'false';
  const text = typeof v === 'object' ? JSON.stringify(v) : String(v);
  if (text.includes('$vp$')) throw new Error('literal contains the quoting tag');
  return `$vp$${text}$vp$${typeof v === 'object' ? '::jsonb' : ''}`;
};
const ident = (s) => { if (!/^[a-z_][a-z0-9_]*$/i.test(s)) throw new Error('bad identifier ' + s); return `"${s}"`; };
module.exports = function pgDb(database, { schema = 'public' } = {}) {
  const sql = (q) => {
    try {
      return execFileSync('psql', ['-X', '-A', '-t', '-q', '-v', 'ON_ERROR_STOP=1', '-v', 'VERBOSITY=verbose', '-d', database, '-c', q], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'], maxBuffer: 64 * 1024 * 1024 }).trim();
    } catch (e) {
      const err = String(e.stderr || e.message);
      const m = err.match(/ERROR:\s+([0-9A-Z]{5}):\s*(.*)/);
      const out = { data: null, error: { code: m ? m[1] : 'XX000', message: (m ? m[2] : err).split('\n')[0] } };
      return out;
    }
  };
  const from = (name) => {
    const table = `${ident(schema)}.${ident(name)}`;
    let op = 'select'; let cols = '*'; let payload = null; let lim = null; let ord = null; let conflict = null; let single = false; let maybe = false;
    const where = [];
    const run = () => {
      const w = where.length ? ` where ${where.join(' and ')}` : '';
      let q;
      if (op === 'select') q = `select ${cols} from ${table}${w}${ord ? ` order by ${ident(ord.k)} ${ord.asc ? 'asc' : 'desc'}, ctid` : ''}${lim !== null ? ` limit ${lim}` : ''}`;
      else if (op === 'insert' || op === 'upsert') {
        const rows = [].concat(payload); const keys = [...new Set(rows.flatMap((r) => Object.keys(r)))];
        const values = rows.map((r) => `(${keys.map((k) => lit(r[k])).join(', ')})`).join(', ');
        let on = '';
        if (op === 'upsert') { const ck = conflict.split(',').map((x) => x.trim()); on = ` on conflict (${ck.map(ident).join(', ')}) do update set ${keys.filter((k) => !ck.includes(k)).map((k) => `${ident(k)} = excluded.${ident(k)}`).join(', ')}`; }
        q = `with x as (insert into ${table} (${keys.map(ident).join(', ')}) values ${values}${on} returning *) select coalesce(json_agg(t), '[]'::json) from (select ${cols} from x) t`;
      } else if (op === 'update') q = `with x as (update ${table} set ${Object.entries(payload).map(([k, v]) => `${ident(k)} = ${lit(v)}`).join(', ')}${w} returning *) select coalesce(json_agg(t), '[]'::json) from (select ${cols} from x) t`;
      else q = `with x as (delete from ${table}${w} returning *) select coalesce(json_agg(t), '[]'::json) from (select ${cols} from x) t`;
      const raw = sql(op === 'select' ? `select coalesce(json_agg(t), '[]'::json) from (${q}) t` : q);
      if (raw && typeof raw === 'object') return raw;
      let rows; try { rows = JSON.parse(raw); } catch { return { data: null, error: { code: 'XX000', message: 'unreadable result: ' + raw.slice(0, 100) } }; }
      if (single || maybe) { if (single && rows.length !== 1) return { data: null, error: { code: 'PGRST116', message: 'no single row' } }; return { data: rows[0] || null, error: null }; }
      return { data: rows, error: null };
    };
    const api = {
      select: (c) => { if (op === 'select' || c) { cols = c ? c.split(',').map((x) => ident(x.trim())).join(', ') : '*'; } return api; },
      insert: (p) => { op = 'insert'; payload = p; return api; }, upsert: (p, o) => { op = 'upsert'; payload = p; conflict = o?.onConflict; return api; },
      update: (p) => { op = 'update'; payload = p; return api; }, delete: () => { op = 'delete'; return api; },
      eq: (k, v) => { where.push(`${ident(k)} = ${lit(v)}`); return api; },
      in: (k, vs) => { where.push(vs.length ? `${ident(k)} in (${vs.map(lit).join(', ')})` : 'false'); return api; },
      order: (k, o) => { ord = { k, asc: o?.ascending !== false }; return api; }, limit: (n) => { lim = n; return api; },
      single: () => { single = true; return Promise.resolve(run()); }, maybeSingle: () => { maybe = true; return Promise.resolve(run()); },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  return { from, sql };
};
