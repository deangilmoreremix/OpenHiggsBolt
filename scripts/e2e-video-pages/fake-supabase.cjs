// Minimal fake Supabase REST server for the landing page routes (published page + contact + rpc + inserts).
const http = require('http'); const fs = require('fs');
const state = { pages: {}, contacts: {}, leads: [], events: [], landing_page_drafts: [], landing_page_versions: [], interactions: [], captures: [] };
const modes = {};   // POST /__mode {capture:'fail'} makes the shared lead-capture function answer 500 (delivery failure)
let leadId = 0;
const seedFile = process.env.SEED; if (seedFile && fs.existsSync(seedFile)) Object.assign(state, JSON.parse(fs.readFileSync(seedFile, 'utf8')));
const files = {};   // storage objects: '<bucket>/<path>' -> { bytes, contentType }; the listing in state.storage keeps only sizes
http.createServer((req, res) => {
  const url = new URL(req.url, 'http://x'); let body = ''; const chunks = [];
  req.on('data', (c) => { chunks.push(c); body += c; }); req.on('end', () => {
    const raw = Buffer.concat(chunks);
    const send = (status, obj, headers = {}) => { res.writeHead(status, { 'content-type': 'application/json', ...headers }); res.end(JSON.stringify(obj)); };
    const wantObject = (req.headers.accept || '').includes('pgrst.object');
    const eq = (k) => { const v = url.searchParams.get(k); return v && v.startsWith('eq.') ? decodeURIComponent(v.slice(3)) : null; };
    // Storage (Supabase Storage REST): upload, remove, sign and read back, so video replies can be checked byte for byte.
    const obj = url.pathname.match(/^\/storage\/v1\/object\/(?:(sign)\/)?([^/]+)\/(.+)$/);
    if (obj && req.method === 'POST' && !obj[1]) { const k = `${obj[2]}/${decodeURIComponent(obj[3])}`; if (files[k] && req.headers['x-upsert'] !== 'true') return send(409, { statusCode: '409', error: 'Duplicate', message: 'The resource already exists' }); files[k] = { bytes: raw, contentType: req.headers['content-type'] }; (state.storage = state.storage || {})[k] = { size: raw.length, contentType: req.headers['content-type'], head: raw.subarray(0, 4).toString('hex') }; return send(200, { Key: k }); }
    if (obj && req.method === 'POST' && obj[1]) { const k = `${obj[2]}/${decodeURIComponent(obj[3])}`; return files[k] ? send(200, { signedURL: `/object/sign/${obj[2]}/${obj[3]}?token=t` }) : send(404, { statusCode: '404', error: 'not_found', message: 'Object not found' }); }
    if (obj && req.method === 'GET' && obj[1]) { const f = files[`${obj[2]}/${decodeURIComponent(obj[3])}`]; if (!f) return send(404, { error: 'not_found' }); res.writeHead(200, { 'content-type': f.contentType, 'content-length': f.bytes.length, 'access-control-allow-origin': '*' }); return res.end(f.bytes); }
    const del = url.pathname.match(/^\/storage\/v1\/object\/([^/]+)$/);
    if (del && req.method === 'DELETE') { for (const p of (JSON.parse(body || '{}').prefixes || [])) { delete files[`${del[1]}/${p}`]; if (state.storage) delete state.storage[`${del[1]}/${p}`]; } return send(200, []); }
    if (url.pathname === '/__state') return send(200, state);
    if (url.pathname === '/__reset' && req.method === 'POST') { Object.keys(state).forEach((k) => { if (Array.isArray(state[k])) state[k].length = 0; else Object.keys(state[k]).forEach((x) => delete state[k][x]); }); return send(200, { ok: true }); } // benchmarks start every scenario from an empty stand-in
    if (url.pathname === '/__mode' && req.method === 'POST') { Object.assign(modes, JSON.parse(body || '{}')); return send(200, modes); }
    // The shared lead-capture function the lead route hands each stored lead to for delivery (webhooks, e-mail, ESP). Stand-in: it only records what it was sent.
    if (url.pathname === '/functions/v1/lead-capture' && req.method === 'POST') { const b = JSON.parse(body || '{}'); state.captures.push(b); return modes.capture === 'fail' ? send(500, { ok: false }) : send(200, { ok: true }); }
    // POST /__seed {pages:{id:row}, contacts:{id:row}} adds rows at run time, so a spec can bring its own published pages.
    if (url.pathname === '/__seed' && req.method === 'POST') { const b = JSON.parse(body || '{}'); if (b.resetContacts) Object.keys(b.pages || {}).forEach((pid) => { Object.keys(state.contacts).forEach((k) => { if (state.contacts[k].page_id === pid) delete state.contacts[k]; }); }); /* resetContacts: true drops contacts left on those pages by an earlier run (specs that must start from none) */ if (b.resetLeads) state.leads = state.leads.filter((l) => !(b.pages || {})[l.page_id]); /* resetLeads: true drops leads an earlier run stored on those pages */ Object.assign(state.pages, b.pages || {}); Object.assign(state.contacts, b.contacts || {}); return send(200, { pages: Object.keys(state.pages).length }); }
    // landing_page_drafts / landing_page_versions: select, insert, upsert (on_conflict), delete with eq./in. filters, order, limit.
    const tbl = (url.pathname.match(/^\/rest\/v1\/(landing_page_drafts|landing_page_versions)$/) || [])[1];
    if (tbl) {
      const rowsOf = () => state[tbl].filter((r) => [...url.searchParams].every(([k, v]) => {
        if (v.startsWith('eq.')) return String(r[k]) === decodeURIComponent(v.slice(3));
        if (v.startsWith('in.(')) return v.slice(4, -1).split(',').map((x) => x.replace(/^"|"$/g, '')).includes(String(r[k]));
        return true;
      }));
      if (req.method === 'GET') {
        let rows = rowsOf(); const ord = url.searchParams.get('order');
        if (ord) { const [k, dir] = ord.split('.'); rows = rows.sort((a, b) => (String(a[k]) < String(b[k]) ? -1 : 1) * (dir === 'desc' ? -1 : 1)); }
        if (url.searchParams.get('limit')) rows = rows.slice(0, Number(url.searchParams.get('limit')));
        if (wantObject) return rows[0] ? send(200, rows[0]) : send(406, { code: 'PGRST116', message: 'no rows', details: '', hint: '' });
        return send(200, rows);
      }
      if (req.method === 'POST') {
        const b = JSON.parse(body || '{}'); const key = url.searchParams.get('on_conflict'); const out = [];
        for (const row of [].concat(b)) {
          const ex = key ? state[tbl].find((r) => r[key] === row[key]) : null;
          if (ex) { Object.assign(ex, row); out.push(ex); } else { state[tbl].push({ created_at: new Date().toISOString(), ...row }); out.push(state[tbl][state[tbl].length - 1]); }
        }
        const wantRows = (req.headers.prefer || '').includes('return=representation');
        if (!wantRows) return send(201, []);
        return wantObject ? send(201, out[0]) : send(201, out);
      }
      if (req.method === 'DELETE') { const hit = rowsOf(); state[tbl] = state[tbl].filter((r) => !hit.includes(r)); return send(204, {}); }
    }
    // Owner writes to landing_pages (insert, PATCH by eq. filters, delete) so the real createPage / updatePage / applyDraft run against the stand-in.
    if (url.pathname === '/rest/v1/landing_pages' && ['POST', 'PATCH', 'DELETE'].includes(req.method)) {
      const hit = () => Object.values(state.pages).filter((r) => [...url.searchParams].every(([k, v]) => !v.startsWith('eq.') || String(r[k]) === decodeURIComponent(v.slice(3))));
      const ret = (rows) => ((req.headers.prefer || '').includes('return=representation') ? (wantObject ? (rows[0] ? send(200, rows[0]) : send(406, { code: 'PGRST116', message: 'no rows', details: '', hint: '' })) : send(200, rows)) : send(204, {}));
      if (req.method === 'POST') { const made = [].concat(JSON.parse(body || '{}')).map((r) => ({ created_at: new Date().toISOString(), updated_at: new Date().toISOString(), view_count: 0, ...r })); made.forEach((r) => { state.pages[r.id] = r; }); return (req.headers.prefer || '').includes('return=representation') ? (wantObject ? send(201, made[0]) : send(201, made)) : send(201, []); }
      if (req.method === 'PATCH') { const rows = hit(); const patch = JSON.parse(body || '{}'); rows.forEach((r) => Object.assign(r, patch, { updated_at: new Date(Date.now() + 1).toISOString() })); return ret(rows); }
      hit().forEach((r) => { delete state.pages[r.id]; }); return send(204, {});
    }
    if (url.pathname === '/rest/v1/landing_pages' && req.method === 'GET') {
      const id = eq('id'); const slug = eq('slug'); /* slug = the claimed custom link (migration landing_page_publish) */ const owner = eq('clerk_user_id'); let rows = Object.values(state.pages).filter((p) => (!id || p.id === id) && (!slug || p.slug === slug) && (!owner || p.clerk_user_id === owner) && (eq('published') !== 'true' || p.published));
      if (wantObject) return rows[0] ? send(200, rows[0]) : send(406, { code: 'PGRST116', message: 'no rows', details: '', hint: '' });
      return send(200, rows);
    }
    if (url.pathname === '/rest/v1/landing_page_contacts' && req.method === 'GET') {
      // eq. filters on id / page_id / clerk_user_id, like the real table (a list when `id` is not given).
      const rows = Object.values(state.contacts).filter((r) => ['id', 'page_id', 'clerk_user_id'].every((k) => eq(k) === null || r[k] === eq(k)));
      if (wantObject) return rows[0] ? send(200, rows[0]) : send(406, { code: 'PGRST116', message: 'no rows' }); return send(200, rows);
    }
    // Owner writes (insert and PATCH of `fields`), so the real addContacts / setContactVariant code can run against the stand-in.
    if (url.pathname === '/rest/v1/landing_page_contacts' && req.method === 'POST') {
      const made = [].concat(JSON.parse(body || '[]')).map((r) => ({ created_at: new Date().toISOString(), external: {}, ...r })); made.forEach((r) => { state.contacts[r.id] = r; });
      return (req.headers.prefer || '').includes('return=representation') ? send(201, made) : send(201, []);
    }
    if (url.pathname === '/rest/v1/landing_page_contacts' && req.method === 'PATCH') {
      const hit = Object.values(state.contacts).filter((r) => ['id', 'page_id', 'clerk_user_id'].every((k) => eq(k) === null || r[k] === eq(k))); const patch = JSON.parse(body || '{}');
      hit.forEach((r) => Object.assign(r, patch));
      if (wantObject) return hit[0] ? send(200, hit[0]) : send(406, { code: 'PGRST116', message: 'no rows' }); return send(200, hit);
    }
    if (url.pathname === '/rest/v1/landing_page_contacts' && req.method === 'DELETE') { Object.values(state.contacts).filter((r) => ['id', 'page_id', 'clerk_user_id'].every((k) => eq(k) === null || r[k] === eq(k))).forEach((r) => { delete state.contacts[r.id]; }); return send(204, {}); }
    if (url.pathname === '/rest/v1/landing_page_leads' && req.method === 'POST') {
      // Plain insert, or upsert with ignore-duplicates on (page_id, submission_id) like the real unique index.
      const row = { id: ++leadId, created_at: new Date().toISOString(), repeat_count: 0, ...JSON.parse(body) };
      if (process.env.NO_LEAD_COLUMNS && ('submission_id' in row || 'attribution' in row)) return send(400, { code: '42703', message: 'column "attribution" of relation "landing_page_leads" does not exist' });
      if (row.submission_id && state.leads.some((l) => l.page_id === row.page_id && l.submission_id === row.submission_id)) return send(201, []);
      state.leads.push(row); return send(201, (req.headers.prefer || '').includes('return=representation') ? [row] : []);
    }
    if (url.pathname === '/rest/v1/landing_page_leads' && req.method === 'GET') {
      // select ... eq.page_id / eq.submission_id / eq.kind / gte.created_at / data=cs.{json}
      let rows = state.leads.filter((l) => ['page_id', 'submission_id', 'kind', 'id'].every((k) => { const v = eq(k); return v === null || String(l[k]) === v; }));
      const cs = url.searchParams.get('data'); if (cs && cs.startsWith('cs.')) { const want = JSON.parse(cs.slice(3)); rows = rows.filter((l) => Object.entries(want).every(([k, v]) => l.data && l.data[k] === v)); }
      return send(200, rows);
    }
    if (url.pathname === '/rest/v1/landing_page_leads' && req.method === 'PATCH') { const id = eq('id'); const pid = eq('page_id'); const row = state.leads.find((l) => String(l.id) === id && (pid === null || l.page_id === pid)); if (row) Object.assign(row, JSON.parse(body)); return send(200, row ? [row] : []); }
    if (url.pathname === '/rest/v1/landing_page_interactions' && req.method === 'POST') { if (process.env.NO_INTERACTIONS) return send(404, { code: '42P01', message: 'relation "public.landing_page_interactions" does not exist' }); const b = JSON.parse(body); (Array.isArray(b) ? b : [b]).forEach((r) => state.interactions.push({ ...r, ts: new Date().toISOString() })); return send(201, []); }
    if (url.pathname === '/rest/v1/rpc/record_page_interaction') {
      // The real function validates; the stand-in keeps what it is sent so a spec can check nothing else leaked through.
      if (process.env.NO_INTERACTIONS) return send(404, { code: 'PGRST202', message: 'Could not find the function public.record_page_interaction in the schema cache' });
      const b = JSON.parse(body); const page = state.pages[b.p_page_id]; if (!page || !page.published) return send(200, []);
      const stored = [];
      (b.p_events || []).forEach((e) => { if (e.eventId && state.interactions.some((r) => r.page_id === b.p_page_id && r.event_id === e.eventId)) return; state.interactions.push({ page_id: b.p_page_id, session_id: b.p_session, event_id: e.eventId || null, contact_id: b.p_contact_id || null, kind: e.kind, detail: { componentId: e.componentId, clipId: e.clipId, experimentId: e.experimentId, revision: e.revision, value: e.value, from: e.from, to: e.to }, device: e.device || null, source: e.source || null, variant: e.variant || null, ts: new Date(Date.now() - (e.ago || 0)).toISOString(), raw: e }); stored.push(e.eventId); });
      return send(200, stored);
    }
    if (url.pathname === '/rest/v1/rpc/landing_page_interactions_for_owner_for') { if (process.env.NO_INTERACTIONS) return send(404, { code: 'PGRST202', message: 'Could not find the function' }); const b = JSON.parse(body); return send(200, state.interactions.filter((r) => r.page_id === b.p_page_id).map(({ raw, page_id, ...r }) => r)); }
    if (url.pathname === '/rest/v1/rpc/landing_page_record_event') { state.events.push(JSON.parse(body)); return send(200, null); }
    if (url.pathname === '/rest/v1/rpc/landing_page_stats') return send(200, [{ views: 12, plays: 7, completes: 3, cta_clicks: 2, leads: 1, unique_contacts: 2, likes: 4 }]);
    return send(404, { message: 'not handled ' + url.pathname });
  });
}).listen(Number(process.env.FAKE_PORT) || 54399, '127.0.0.1', () => console.log('fake supabase on ' + (process.env.FAKE_PORT || 54399)));
