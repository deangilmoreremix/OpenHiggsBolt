/** In-memory stand-in for the Supabase client: select/eq/gte/contains/limit/order, insert, upsert (ignore duplicates), update, rpc. */
/** @param {{ pages?: any[], leads?: any[], rpc?: Record<string, any>, missing?: string[], failInsertWith?: any }} [o] @returns {any} */
export function fakeDb({ pages = [], leads = [], rpc = {}, missing = [], failInsertWith = null } = {}) {
  const tables = { landing_pages: pages, landing_page_leads: leads, landing_page_interactions: [] };
  const rpcCalls = []; let nextId = leads.length + 1;
  const builder = (name) => {
    let op = 'select'; let payload = null; let opts = {}; const filters = []; let wantRows = false;
    const run = () => {
      if (missing.includes(name)) return { data: null, error: { code: '42P01', message: `relation "${name}" does not exist` } };
      const rows = tables[name];
      const match = (r) => filters.every(([t, k, v]) => (t === 'eq' ? r[k] === v : t === 'gte' ? String(r[k]) >= v : t === 'contains' ? Object.entries(v).every(([a, b]) => r.data?.[a] === b) : true));
      if (op === 'insert' || op === 'upsert') {
        const row = { id: nextId++, created_at: new Date().toISOString(), repeat_count: 0, ...payload };
        if (failInsertWith && (op === 'insert' || op === 'upsert') && Object.keys(payload).some((k) => failInsertWith.cols.includes(k))) return { data: null, error: failInsertWith.error };
        if (op === 'upsert' && opts.ignoreDuplicates && rows.some((r) => r.page_id === row.page_id && r.submission_id && r.submission_id === row.submission_id)) return { data: [], error: null };
        rows.push(row); return { data: wantRows ? [row] : null, error: null };
      }
      if (op === 'update') { const hit = rows.filter(match); hit.forEach((r) => Object.assign(r, payload)); return { data: hit, error: null }; }
      return { data: rows.filter(match), error: null };
    };
    const api = {
      select: () => { wantRows = true; return api; }, order: () => api, limit: () => api,
      insert: (p) => { op = 'insert'; payload = p; return api; },
      upsert: (p, o) => { op = 'upsert'; payload = p; opts = o || {}; return api; },
      update: (p) => { op = 'update'; payload = p; return api; },
      eq: (k, v) => { filters.push(['eq', k, v]); return api; },
      gte: (k, v) => { filters.push(['gte', k, v]); return api; },
      contains: (k, v) => { filters.push(['contains', k, v]); return api; },
      maybeSingle: () => Promise.resolve({ data: run().data?.[0] || null, error: null }),
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  return { tables, rpcCalls, from: builder, rpc: async (fn, args) => { if (fn !== 'rate_limit_check') rpcCalls.push([fn, args]); /* the shared limiter is not a data write */ if (rpc[fn] instanceof Error) return { data: null, error: rpc[fn].error }; if (typeof rpc[fn] === 'function') return rpc[fn](args); return { data: rpc[fn] ?? [], error: null }; } };
}
