import { describe, it, expect } from 'vitest';
import { cleanBrowserEvent, cleanBatch, recordInteractions, recordLeadInteraction, listInteractions, rowToEvent, MAX_BATCH, BROWSER_KINDS } from '../server/interactions.js';
import { sanitizeLeadAttribution } from '../server/attribution.js';
import { storeLead, withRepeatCounts } from '../server/leadStore.js';
import { submitLead } from '../server/pages.js';
import { funnel, formReport, scrollDepth, deviceReport, sourceReport } from '../enhance/analyticsModel.js';

import { fakeDb } from './helpers/fakeLandingDb.js';
import { knownContactId, clearKnownContactCache } from '../server/knownContact.js';
const PAGE = { id: 'Page12345A', clerk_user_id: 'user_a', published: true, title: 'T', video_url: 'https://x.io/v.mp4', poster_url: null, duration: null, source: {}, config: {}, view_count: 0 };
const ev = (kind, i = 1, extra = {}) => ({ kind, eventId: `evt${i}abcdef`, ...extra });

describe('browser event sanitising', () => {
  it('accepts detail and coarse kinds but never an integration-only kind', () => {
    expect(cleanBrowserEvent({ ...ev('scroll_50'), session: 'sess12345678' })).toMatchObject({ kind: 'scroll_50', session: 'sess12345678' });
    expect(cleanBrowserEvent({ ...ev('view'), session: 'sess12345678', device: 'mobile', source: 'newsletter / email' })).toMatchObject({ kind: 'view', device: 'mobile', source: 'newsletter / email' });
    ['lead', 'booking_confirmed', 'purchase_confirmed', 'made_up', ''].forEach((k) => expect(cleanBrowserEvent({ ...ev(k), session: 'sess12345678' })).toBeNull());
    expect(BROWSER_KINDS).not.toContain('lead');
    expect(BROWSER_KINDS).not.toContain('purchase_confirmed');
  });
  it('accepts a form-box touch only as ff-<form>-<lowercase box name>; anything else claiming to be one is dropped whole', () => {
    const touch = (componentId) => cleanBrowserEvent({ ...ev('form_start'), session: 'sess12345678', componentId });
    expect(touch('ff-1-email')).toMatchObject({ kind: 'form_start', componentId: 'ff-1-email' });
    ['ff-1-Email', 'ff-1-', 'ff-1-a@b.co', 'ff-x-email', 'ff-1-' + 'a'.repeat(40), 'ff-1-jane doe'].forEach((id) => expect(touch(id)).toBeNull());
    expect(touch('form-1')).toMatchObject({ componentId: 'form-1' });             // the box-number events are unchanged
    expect(cleanBrowserEvent({ ...ev('form_start'), session: 'sess12345678', componentId: 'ff-1-email', value: 'jane@x.co', typed: 'jane@x.co' })).not.toHaveProperty('typed');
    expect(JSON.stringify(touch('ff-1-email'))).not.toMatch(/jane/);
  });
  it('keeps the A/B arm and experiment on the first view and on later events', () => {
    const view = cleanBrowserEvent({ ...ev('view'), session: 'sess12345678', variant: 'b', experimentId: 'headline1' });
    expect(view).toMatchObject({ kind: 'view', variant: 'b', experimentId: 'headline1' });
    expect(cleanBrowserEvent({ ...ev('play', 2), session: 'sess12345678', variant: 'b' })).toMatchObject({ variant: 'b' });
  });
  it('bounds every field and drops unknown ones (no free text, urls or addresses)', () => {
    const e = cleanBrowserEvent({ ...ev('cue_click'), session: 'sess12345678', componentId: 'a b<script>', device: 'toaster', source: 'https://evil.example/?email=a@b.co', variant: 'x'.repeat(99), ago: 9e9, value: 1e9, text: 'typed words', email: 'a@b.co' });
    expect(e.componentId).toBe('');
    expect(e.device).toBe('');
    expect(e.source).toBe('');            // an address-like source is dropped
    expect(e.variant).toBe('');
    expect(e.ago).toBe(3_600_000);
    expect(e.value).toBe(86400);
    expect(JSON.stringify(e)).not.toMatch(/typed words|a@b\.co/);
  });
  it('keeps watch intervals only when they are real, ordered seconds', () => {
    const base = { ...ev('watch'), session: 'sess12345678' };
    expect(cleanBrowserEvent({ ...base, from: 2, to: 9.44 })).toMatchObject({ from: 2, to: 9.4 });
    expect(cleanBrowserEvent({ ...base, from: 9, to: 2 })).toBeNull();
    expect(cleanBrowserEvent({ ...base, from: 'a', to: 3 })).toBeNull();
    expect(cleanBrowserEvent({ ...ev('seek'), session: 'sess12345678', from: 1, to: 50 })).toMatchObject({ from: 1, to: 50 });
  });
  it('needs a session and caps a batch at 20 events', () => {
    expect(cleanBatch({ session: 'bad', events: [ev('view')] })).toBeNull();
    expect(cleanBatch({ session: 'sess12345678', events: 'x' })).toBeNull();
    expect(cleanBatch({ session: 'sess12345678', events: [{ kind: 'lead' }] })).toBeNull();
    const big = cleanBatch({ session: 'sess12345678', events: Array.from({ length: 50 }, (_, i) => ev('view', i + 100)) });
    expect(big.events).toHaveLength(MAX_BATCH);
  });
});

describe('knownContactId', () => {
  const dbWith = (rows) => ({ calls: 0, from() { this.calls += 1; const f = []; const api = { select: () => api, eq: (k, v) => { f.push([k, v]); return api; }, maybeSingle: async () => ({ data: rows.find((r) => f.every(([k, v]) => r[k] === v)) || null, error: null }) }; return api; } });
  it('answers the id only for a contact of that page, and remembers the answer', async () => {
    clearKnownContactCache();
    const db = dbWith([{ id: 'contactABC1', page_id: 'Page12345A' }]);
    expect(await knownContactId(db, 'Page12345A', 'contactABC1')).toBe('contactABC1');
    expect(await knownContactId(db, 'Page12345A', 'contactABC1')).toBe('contactABC1');
    expect(db.calls).toBe(1);   // second answer came from memory
    expect(await knownContactId(db, 'Page12345A', 'contactNOPE')).toBeNull();
    expect(await knownContactId(db, 'OtherPage123', 'contactABC1')).toBeNull();
    expect(await knownContactId(db, 'Page12345A', "bad id'; --")).toBeNull();
    expect(await knownContactId(db, 'Page12345A', null)).toBeNull();
  });
  it('forgets a missing contact after a minute (a contact added later is then recognised)', async () => {
    clearKnownContactCache();
    const rows = []; const db = dbWith(rows); const t0 = 1_000_000;
    expect(await knownContactId(db, 'Page12345A', 'contactLATE1', t0)).toBeNull();
    rows.push({ id: 'contactLATE1', page_id: 'Page12345A' });
    expect(await knownContactId(db, 'Page12345A', 'contactLATE1', t0 + 30_000)).toBeNull();
    expect(await knownContactId(db, 'Page12345A', 'contactLATE1', t0 + 61_000)).toBe('contactLATE1');
  });
  it('a made-up id never reaches the interaction RPC', async () => {
    clearKnownContactCache();
    const db = fakeDb({ pages: [PAGE], rpc: { record_page_interaction: ['evt1abcdef'] } });
    await recordInteractions(db, PAGE.id, { session: 'sess12345678', events: [ev('view')] }, 'contactABC1');   // this fake db has no contacts table: the lookup fails open
    expect(db.rpcCalls[0][1].p_contact_id).toBe('contactABC1');
    const withTable = { ...fakeDb({ pages: [PAGE], rpc: { record_page_interaction: ['evt1abcdef'] } }) }; withTable.rpcCalls = []; const base = dbWith([{ id: 'contactREAL1', page_id: PAGE.id }, PAGE]);
    const db2 = { from: base.from.bind(base), rpc: async (fn, args) => { withTable.rpcCalls.push([fn, args]); return { data: ['evt1abcdef'], error: null }; } };
    await recordInteractions(db2, PAGE.id, { session: 'sess12345678', events: [ev('view')] }, 'contactFAKE1');
    await recordInteractions(db2, PAGE.id, { session: 'sess12345678', events: [ev('view', 2)] }, 'contactREAL1');
    expect(withTable.rpcCalls.map((c) => c[1].p_contact_id)).toEqual([null, 'contactREAL1']);
  });
});

describe('recordInteractions', () => {
  const body = (events) => ({ session: 'sess12345678', events });
  it('sends only sanitized events to the insert RPC, with the personal-link id when valid', async () => {
    const db = fakeDb({ pages: [PAGE], rpc: { record_page_interaction: ['evt1abcdef'] } });
    const out = await recordInteractions(db, PAGE.id, body([ev('view', 1, { device: 'tablet', ip: '1.2.3.4', text: 'hello' }), ev('lead', 2), ev('watch', 3, { from: 0, to: 6 })]), 'contactABC1');
    expect(out).toEqual({ accepted: 1, stored: true });
    const [fn, args] = db.rpcCalls[0];
    expect(fn).toBe('record_page_interaction');
    expect(args.p_page_id).toBe(PAGE.id); expect(args.p_session).toBe('sess12345678'); expect(args.p_contact_id).toBe('contactABC1');
    expect(args.p_events.map((e) => e.kind)).toEqual(['view', 'watch']);
    expect(JSON.stringify(args)).not.toMatch(/1\.2\.3\.4|hello|"lead"/);
  });
  it('rejects a bad page id, a bad session and an empty batch with 400', async () => {
    await expect(recordInteractions(fakeDb(), 'x', body([ev('view')]))).rejects.toMatchObject({ status: 400, code: 'BAD_PAGE' });
    await expect(recordInteractions(fakeDb(), PAGE.id, { session: 'no', events: [ev('view')] })).rejects.toMatchObject({ status: 400, code: 'BAD_EVENTS' });
    await expect(recordInteractions(fakeDb(), PAGE.id, body([{ kind: 'lead' }]))).rejects.toMatchObject({ status: 400 });
  });
  it('swallows a missing function or table (migration not applied) instead of failing the page', async () => {
    const db = fakeDb({ pages: [PAGE], rpc: { record_page_interaction: Object.assign(new Error('x'), { error: { code: 'PGRST202', message: 'Could not find the function public.record_page_interaction in the schema cache' } }) } });
    expect(await recordInteractions(db, PAGE.id, body([ev('view')]))).toEqual({ accepted: 0, stored: false });
  });
  it('turns any other database failure into a 500 DB_ERROR', async () => {
    const db = fakeDb({ pages: [PAGE], rpc: { record_page_interaction: Object.assign(new Error('x'), { error: { code: '57014', message: 'timeout' } }) } });
    await expect(recordInteractions(db, PAGE.id, body([ev('view')]))).rejects.toMatchObject({ status: 500 });
  });
  it('stores the server-only lead row for a valid session only', async () => {
    const db = fakeDb();
    expect(await recordLeadInteraction(db, PAGE.id, 'sess12345678', 'contactABC1')).toBe(true);
    expect(db.tables.landing_page_interactions[0]).toMatchObject({ kind: 'lead', session_id: 'sess12345678', contact_id: 'contactABC1' });
    expect(await recordLeadInteraction(db, PAGE.id, 'no', null)).toBe(false);
    expect(await recordLeadInteraction(fakeDb({ missing: ['landing_page_interactions'] }), PAGE.id, 'sess12345678')).toBe(false);
  });
});

describe('listInteractions (owner)', () => {
  const rows = [
    { event_id: 'e1', session_id: 's1', contact_id: null, kind: 'view', detail: {}, device: 'mobile', source: 'google.com', variant: null, ts: '2026-12-01T10:00:00.000Z' },
    { event_id: 'e2', session_id: 's1', contact_id: null, kind: 'watch', detail: { from: 0, to: 12.5, componentId: 'c1' }, device: null, source: null, variant: 'b', ts: '2026-12-01T10:00:05.000Z' },
  ];
  it('maps rows to the analytics shape for the owner of the page only', async () => {
    const db = fakeDb({ pages: [PAGE], rpc: { landing_page_interactions_for_owner_for: rows } });
    const out = await listInteractions(db, 'user_a', PAGE.id, { since: '2026-11-01' });
    expect(out.available).toBe(true);
    expect(out.rows[1]).toMatchObject({ eventId: 'e2', session: 's1', kind: 'watch', from: 0, to: 12.5, componentId: 'c1', variant: 'b', ts: Date.parse('2026-12-01T10:00:05.000Z') });
    expect(db.rpcCalls[0][1]).toMatchObject({ p_owner: 'user_a', p_page_id: PAGE.id });
    await expect(listInteractions(db, 'user_b', PAGE.id)).rejects.toMatchObject({ status: 404 });
  });
  it('reports available:false (not an error) when the table is not migrated', async () => {
    const db = fakeDb({ pages: [PAGE], rpc: { landing_page_interactions_for_owner_for: Object.assign(new Error('x'), { error: { code: 'PGRST202', message: 'Could not find the function' } }) } });
    expect(await listInteractions(db, 'user_a', PAGE.id)).toEqual({ available: false, rows: [] });
  });
  it('feeds the analytics reports unchanged (funnel, forms, scroll, devices, sources)', () => {
    const t = (n) => Date.parse('2026-12-01T10:00:00.000Z') + n * 1000;
    const r = (session, kind, n, extra = {}) => rowToEvent({ event_id: `${session}${kind}`, session_id: session, kind, detail: extra.detail || {}, device: extra.device || null, source: extra.source || null, variant: null, ts: new Date(t(n)).toISOString() });
    const all = [r('sa', 'view', 0, { device: 'mobile', source: 'newsletter' }), r('sa', 'form_start', 3), r('sa', 'lead', 5), r('sa', 'scroll_50', 2), r('sb', 'view', 0, { device: 'desktop' }), r('sb', 'form_start', 2)];
    expect(funnel(all).steps[0].sessions).toBe(2);
    const chain = ['view', 'play', 'progress_50', 'complete', 'cta_click', 'lead'].map((k, i) => r('sc', k, i));
    expect(funnel(chain).steps.map((x) => x.sessions)).toEqual([1, 1, 1, 1, 1, 1]);
    expect(formReport(all)).toMatchObject({ started: 2, completed: 1, abandoned: 1 });
    expect(scrollDepth(all).find((s) => s.milestone === 50).sessions).toBe(1);
    expect(deviceReport(all).map((d) => d.name).sort()).toEqual(['desktop', 'mobile']);
    expect(sourceReport(all).find((s) => s.name === 'newsletter').sessions).toBe(1);
  });
});

describe('lead attribution (VP-079)', () => {
  it('keeps allow-listed campaign tags, host, path and variant; drops urls, query strings, addresses and unknown keys', () => {
    expect(sanitizeLeadAttribution({ source: 'newsletter', utm_medium: 'email', campaign: 'spring', referrerHost: 'WWW.Example.com', landingPath: '/p/Page12345A', variant: 'b', ip: '1.2.3.4' }))
      .toEqual({ source: 'newsletter', medium: 'email', campaign: 'spring', referrerHost: 'example.com', landingPath: '/p/Page12345A', variant: 'b' });
    expect(sanitizeLeadAttribution({ source: 'https://x.io', term: 'a@b.co', content: '12345678', referrerHost: 'https://example.com/path?q=1', landingPath: '/p/x?email=a@b.co' })).toBeNull();
    expect(sanitizeLeadAttribution({ source: 'x'.repeat(200) })).toBeNull();
    expect(sanitizeLeadAttribution('x')).toBeNull();
    expect(sanitizeLeadAttribution([])).toBeNull();
  });
});

describe('storeLead: idempotent submissions and repeats (VP-078)', () => {
  const clean = { EMAIL: 'dana@example.com', NAME: 'Dana' };
  const args = (extra = {}) => ({ pageId: PAGE.id, contact: null, clean, kind: 'lead-form', ...extra });
  it('stores the same submission id once and says so', async () => {
    const db = fakeDb();
    expect((await storeLead(db, args({ submissionId: 'abcdef0123456789abcdef01', attribution: { source: 'nl' } }))).status).toBe('stored');
    expect((await storeLead(db, args({ submissionId: 'abcdef0123456789abcdef01' }))).status).toBe('duplicate');
    expect(db.tables.landing_page_leads).toHaveLength(1);
    expect(db.tables.landing_page_leads[0]).toMatchObject({ submission_id: 'abcdef0123456789abcdef01', attribution: { source: 'nl' } });
  });
  it('ignores a conflict raised by the unique index (a race) as a duplicate', async () => {
    const db = fakeDb({ leads: [{ id: 1, page_id: PAGE.id, submission_id: 'abcdef0123456789abcdef01', data: {}, kind: 'lead-form', created_at: '2000-01-01' }] });
    const origFrom = db.from; let first = true;
    db.from = (n) => { const api = origFrom(n); if (first && n === 'landing_page_leads') { first = false; api.select = () => ({ eq: () => ({ eq: () => ({ limit: () => Promise.resolve({ data: [], error: null }) }) }) }); } return api; };
    expect((await storeLead(db, args({ submissionId: 'abcdef0123456789abcdef01' }))).status).toBe('duplicate');
  });
  it('never merges or drops a different submission from the same e-mail: it is a new inquiry and is stored', async () => {
    const db = fakeDb();
    await storeLead(db, args({ submissionId: 'aaaaaaaa11111111aaaaaaaa' }));
    const again = await storeLead(db, args({ submissionId: 'bbbbbbbb22222222bbbbbbbb', clean: { EMAIL: 'dana@example.com', NAME: 'Dana W', PHONE: '555' } }));
    expect(again.status).toBe('stored');
    expect(db.tables.landing_page_leads).toHaveLength(2);
    expect(db.tables.landing_page_leads[0].data).toEqual(clean);   // the first lead is untouched
    expect((await storeLead(db, args({ clean: { EMAIL: 'other@example.com' } }))).status).toBe('stored');
    expect((await storeLead(db, args({ kind: 'list-builder' }))).status).toBe('stored');
  });
  it('flags repeats when the list is read: earlier leads with the same e-mail (any letter case), none for leads without one', () => {
    const rows = [
      { id: 4, created_at: '2026-12-01T10:30:00Z', data: { EMAIL: 'DANA@example.com' } },
      { id: 3, created_at: '2026-12-01T10:20:00Z', data: { email: 'eli@example.com' } },
      { id: 2, created_at: '2026-12-01T10:10:00Z', data: { 'YOUR EMAIL': ' dana@example.com ' } },
      { id: 1, created_at: '2026-12-01T10:00:00Z', data: { EMAIL: 'dana@example.com' } },
      { id: 0, created_at: '2026-11-30T10:00:00Z', data: { NAME: 'No mail' } },
    ];
    expect(withRepeatCounts(rows).map((r) => [r.id, r.repeat_count])).toEqual([[4, 2], [3, 0], [2, 1], [1, 0], [0, 0]]);   // same order in, same order out
  });
  it('without a submission id or e-mail it is a plain insert, as before', async () => {
    const db = fakeDb();
    expect((await storeLead(db, args({ clean: { NOTE: 'hi' } }))).status).toBe('stored');
    expect(db.tables.landing_page_leads[0]).not.toHaveProperty('submission_id');
    expect(db.tables.landing_page_leads[0]).not.toHaveProperty('attribution');
  });
  it('retries in the old shape when the new columns are not migrated, so the lead is never lost', async () => {
    const db = fakeDb({ failInsertWith: { cols: ['submission_id', 'attribution'], error: { code: '42703', message: 'column "attribution" of relation "landing_page_leads" does not exist' } } });
    expect((await storeLead(db, args({ submissionId: 'abcdef0123456789abcdef01', attribution: { source: 'nl' } }))).status).toBe('stored');
    expect(db.tables.landing_page_leads).toHaveLength(1);
    expect(db.tables.landing_page_leads[0]).toMatchObject({ page_id: PAGE.id, data: clean, kind: 'lead-form' });
    expect(db.tables.landing_page_leads[0]).not.toHaveProperty('attribution');
  });
  it('surfaces a real database error', async () => {
    const db = fakeDb({ failInsertWith: { cols: ['page_id'], error: { code: '23503', message: 'fk' } } });
    expect((await storeLead(db, args())).status).toBe('error');
  });
});

describe('submitLead keeps its rules and reports the outcome', () => {
  it('keeps the 12-key / 500-char / key-regex sanitizer and the e-mail check', async () => {
    const db = fakeDb({ pages: [PAGE] });
    const many = Object.fromEntries(Array.from({ length: 20 }, (_, i) => [`Q${i}`, 'v']));
    const out = await submitLead(db, PAGE.id, null, { ...many, 'bad<key>': 'x', LONG: 'y'.repeat(900) });
    expect(Object.keys(out.data).length).toBeLessThanOrEqual(12);
    expect(out.data['bad<key>']).toBeUndefined();
    await expect(submitLead(db, PAGE.id, null, { EMAIL: 'not-an-email' })).rejects.toMatchObject({ code: 'BAD_EMAIL' });
    await expect(submitLead(db, PAGE.id, null, {})).rejects.toMatchObject({ code: 'EMPTY' });
  });
  it('counts the lead in the totals once: a repeated submission id is a duplicate with no second total', async () => {
    const db = fakeDb({ pages: [PAGE] });
    const extra = { submissionId: 'abcdef0123456789abcdef01', attribution: { utm_source: 'nl', landingPath: '/p/Page12345A', junk: 'x' } };
    const a = await submitLead(db, PAGE.id, null, { EMAIL: 'a@example.com' }, 'lead-form', extra);
    const b = await submitLead(db, PAGE.id, null, { EMAIL: 'a@example.com' }, 'lead-form', extra);
    expect([a.status, b.status]).toEqual(['stored', 'duplicate']);
    expect(db.tables.landing_page_leads).toHaveLength(1);
    expect(db.tables.landing_page_leads[0].attribution).toEqual({ source: 'nl', landingPath: '/p/Page12345A' });
    expect(db.rpcCalls.filter(([fn, a2]) => fn === 'landing_page_record_event' && a2.p_kind === 'lead')).toHaveLength(1);
  });
  it('still works with the original 5-argument call', async () => {
    const db = fakeDb({ pages: [PAGE] });
    const out = await submitLead(db, PAGE.id, 'contactABC1', { NAME: 'Dana' }, 'personalizer');
    expect(out).toMatchObject({ contactId: 'contactABC1', kind: 'personalizer', status: 'stored' });
  });
});
