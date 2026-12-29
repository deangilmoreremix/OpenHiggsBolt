// STAND-IN for Supabase (the landing-page tables). In memory, one process, nothing persisted. It implements only what the REAL server code in
// src/lib/landingPages/server/* calls: from(table).select/insert/upsert/update/delete + eq/in/gte/order/limit/maybeSingle/single, and rpc().
// Row-level security, triggers, defaults (created_at, ids the database makes) and Postgres itself are NOT reproduced: this proves the app code's behaviour against a
// well-behaved database, not the real one. The aggregate functions the database runs in SQL (landing_page_record_event, landing_page_events_by_contact,
// landing_page_interactions_for_owner_for) are re-implemented below in JS as stand-ins.
export function makeDb() {
  const tables = {}; const T = (n) => (tables[n] ||= []); let seq = 1; const counts = { reads: 0, writes: 0, rpc: {} };
  const builder = (name) => {
    let op = 'select'; let payload; let opts = {}; const f = []; let single = false; let maybe = false; let lim = Infinity; let ord = null; let returning = false;
    const match = (r) => f.every(([t, k, v]) => (t === 'eq' ? r[k] === v : t === 'in' ? v.includes(r[k]) : t === 'gte' ? String(r[k]) >= String(v) : true));
    const run = () => {
      const rows = T(name);
      if (op === 'insert' || op === 'upsert') {
        const list = (Array.isArray(payload) ? payload : [payload]).map((p) => ({ id: p.id || `row${seq++}`, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...p }));
        if (op === 'upsert' && opts?.ignoreDuplicates) { const fresh = list.filter((r) => !rows.some((x) => x.page_id === r.page_id && x.submission_id && x.submission_id === r.submission_id)); rows.push(...fresh); counts.writes += fresh.length; return { data: fresh.map((r) => ({ id: r.id })), error: null }; }
        rows.push(...list); counts.writes += list.length; return { data: returning ? list : null, error: null };
      }
      if (op === 'update') { const hit = rows.filter(match); hit.forEach((r) => Object.assign(r, payload, { updated_at: new Date().toISOString() })); counts.writes += hit.length; return { data: returning ? hit : null, error: null }; }
      if (op === 'delete') { const keep = rows.filter((r) => !match(r)); counts.writes += rows.length - keep.length; tables[name] = keep; return { data: null, error: null }; }
      counts.reads += 1; let out = rows.filter(match); if (ord) out = [...out].sort((a, b) => (String(a[ord.k]) < String(b[ord.k]) ? -1 : 1) * (ord.asc ? 1 : -1)); return { data: out.slice(0, lim), error: null };
    };
    const final = () => { const r = run(); if (r.error) return r; if (single || maybe) { const row = Array.isArray(r.data) ? r.data[0] : r.data; if (!row && single) return { data: null, error: { code: 'PGRST116', message: 'no rows' } }; return { data: row ? { ...row } : null, error: null }; } return { data: r.data ? r.data.map((x) => ({ ...x })) : r.data, error: null }; };
    const api = {
      select: () => { returning = true; return api; }, insert: (p) => { op = 'insert'; payload = p; return api; }, upsert: (p, o) => { op = 'upsert'; payload = p; opts = o || {}; return api; },
      update: (p) => { op = 'update'; payload = p; return api; }, delete: () => { op = 'delete'; return api; },
      eq: (k, v) => { f.push(['eq', k, v]); return api; }, in: (k, v) => { f.push(['in', k, v]); return api; }, gte: (k, v) => { f.push(['gte', k, v]); return api; },
      order: (k, o) => { ord = { k, asc: o?.ascending !== false }; return api; }, limit: (n) => { lim = n; return api; },
      maybeSingle: () => { maybe = true; return Promise.resolve(final()); }, single: () => { single = true; return Promise.resolve(final()); },
      then: (res, rej) => Promise.resolve(final()).then(res, rej),
    };
    return api;
  };
  const rpcImpl = {
    landing_page_record_event: (a) => { T('landing_page_events').push({ page_id: a.p_page_id, kind: a.p_kind, contact_id: a.p_contact_id || null, at: new Date().toISOString() }); return null; },
    // stand-in for the SQL function: one row per event, in the column shape rowToEvent() reads; a repeated eventId is ignored like the unique index does
    record_page_interaction: (a) => { const ids = []; for (const e of a.p_events || []) { const id = e.eventId; if (id && T('landing_page_interactions').some((r) => r.page_id === a.p_page_id && r.event_id === id)) continue; ids.push(id || 'x'); const { kind, eventId, ago, device, source, variant, ...rest } = e; T('landing_page_interactions').push({ page_id: a.p_page_id, session_id: a.p_session, contact_id: a.p_contact_id || null, kind, event_id: eventId || null, ts: new Date(Date.now() - (Number(ago) || 0) * 1000).toISOString(), device: device || '', source: source || '', variant: variant || '', detail: rest }); } return ids; },
    landing_page_interactions_for_owner_for: (a) => T('landing_page_interactions').filter((r) => r.page_id === a.p_page_id && r.ts >= a.p_since),
    landing_page_events_by_contact: (a) => { const by = {}; for (const e of T('landing_page_events').filter((x) => x.page_id === a.p_page_id && x.contact_id)) { const r = (by[e.contact_id] ||= { contact_id: e.contact_id, views: 0, plays: 0, completes: 0, cta_clicks: 0, leads: 0 }); const k = { view: 'views', play: 'plays', complete: 'completes', cta_click: 'cta_clicks', lead: 'leads' }[e.kind]; if (k) r[k] += 1; } return Object.values(by); },
  };
  return { tables, counts, from: (n) => builder(n), rpc: async (fn, args) => { counts.rpc[fn] = (counts.rpc[fn] || 0) + 1; const f = rpcImpl[fn]; if (!f) return { data: null, error: { code: 'PGRST202', message: `stand-in has no ${fn}` } }; return { data: f(args), error: null }; } };
}
