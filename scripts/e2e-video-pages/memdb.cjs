// In-memory stand-in for the supabase-js query builder (select/insert/upsert/delete with eq, in, order, limit).
// The e2e specs run the REAL src/lib/landingPages/server/*.js functions against it, behind routes the browser calls.
module.exports = function memDb() {
  const tables = { landing_pages: [], landing_page_drafts: [], landing_page_versions: [], landing_page_library_items: [] };
  let tick = 0;
  const builder = (name) => {
    let op = 'select'; let payload = null; let single = false; let maybe = false; let lim = Infinity; let ord = null; let key = null; const filters = [];
    const run = () => {
      const match = (r) => filters.every(([k, v, kind]) => (kind === 'in' ? v.includes(r[k]) : r[k] === v));
      let out = tables[name].filter(match);
      if (op === 'insert') { const made = { created_at: new Date(Date.UTC(2026, 5, 1, 0, 0, ++tick)).toISOString(), view_count: 0, updated_at: new Date().toISOString(), ...payload }; tables[name].push(made); out = [made]; }
      if (op === 'upsert') { const keys = String(key).split(','); const ex = tables[name].find((r) => keys.every((k) => r[k] === payload[k])); if (ex) { Object.assign(ex, payload); out = [ex]; } else { tables[name].push({ ...payload }); out = [tables[name][tables[name].length - 1]]; } }
      if (op === 'delete') { tables[name] = tables[name].filter((r) => !out.includes(r)); out = []; }
      if (ord) out = [...out].sort((a, b) => (String(a[ord.k]) < String(b[ord.k]) ? 1 : -1) * (ord.asc ? -1 : 1));
      out = out.slice(0, lim);
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null };
      return { data: out, error: null };
    };
    const api = {
      select: () => api, limit: (n) => { lim = n; return api; }, order: (k, o) => { ord = { k, asc: o?.ascending !== false }; return api; },
      insert: (p) => { op = 'insert'; payload = p; return api; }, upsert: (p, o) => { op = 'upsert'; payload = p; key = o?.onConflict; return api; }, delete: () => { op = 'delete'; return api; },
      eq: (k, v) => { filters.push([k, v, 'eq']); return api; }, in: (k, v) => { filters.push([k, v, 'in']); return api; },
      single: () => { single = true; return Promise.resolve(run()); }, maybeSingle: () => { maybe = true; return Promise.resolve(run()); },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  return { tables, from: (n) => builder(n) };
};
