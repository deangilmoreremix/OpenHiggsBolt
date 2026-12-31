// The real path, nothing mocked in the module under test: saveVideoReply -> submitLead -> knownContactId -> storeLead, run against a
// small in-memory stand-in for the database client. A `?c=` id stays on the saved reply only when it is a contact of THAT page.
import { describe, it, expect, beforeEach } from 'vitest';
import { saveVideoReply } from '../server/videoReply.js';
import { clearKnownContactCache } from '../server/knownContact.js';

const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 0x8b, 0x42, 0x82, 0x84, 0x77, 0x65, 0x62, 0x6d, 0x18, 0x53, 0x80, 0x67, 0x81, 0, 0, 0, 0]);
const PAGE = 'page123456';
const OTHER = 'pageOther99';

/** Minimal in-memory client: select/eq/gte/order/limit/maybeSingle/single, insert, upsert(...).select, update, delete, contains, rpc, storage. */
function fakeDb(tables) {
  const rows = { landing_pages: [], landing_page_contacts: [], landing_page_leads: [], landing_page_video_responses: [], ...tables };
  const from = (name) => {
    const filters = [];
    let op = 'select';
    let payload = null;
    let single = false;
    const run = () => {
      const table = rows[name];
      if (op === 'insert' || op === 'upsert') {
        const list = Array.isArray(payload) ? payload : [payload];
        const added = list.map((r, i) => ({ id: table.length + i + 1, ...r }));
        table.push(...added);
        return { data: added.map((r) => ({ id: r.id })), error: null };
      }
      const hit = table.filter((r) => filters.every(([kind, c, v]) => (kind === 'eq' ? r[c] === v : kind === 'contains' ? Object.entries(v).every(([k, x]) => r[c]?.[k] === x) : String(r[c] ?? '') >= String(v))));
      return { data: single ? hit[0] ?? null : hit, error: null };
    };
    const q = {
      select: () => q,
      eq: (c, v) => { filters.push(['eq', c, v]); return q; },
      gte: (c, v) => { filters.push(['gte', c, v]); return q; },
      order: () => q,
      limit: () => q,
      maybeSingle: () => { single = true; return Promise.resolve(run()); },
      single: () => { single = true; const r = run(); return Promise.resolve(Array.isArray(r.data) ? { data: r.data[0] ?? null, error: null } : r); },
      contains: (c, v) => { filters.push(['contains', c, v]); return q; },
      update: () => q,
      delete: () => q,
      insert: (r) => { op = 'insert'; payload = r; return q; },
      upsert: (r) => { op = 'upsert'; payload = r; return q; },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return q;
  };
  return {
    from,
    rpc: async () => ({ data: null, error: null }),
    storage: { from: () => ({ upload: async () => ({ error: null }), remove: async () => ({ error: null }) }) },
    rows,
  };
}

// The visitor ticked the consent box: the form sends the wording, the server refuses a reply without it (same shape as videoReply.test.js).
const CONSENT = { consentText: 'I agree', durationS: 12 };
const livePage = (id) => ({ id, clerk_user_id: 'user_1', title: 'Demo', video_url: 'https://cdn.example/v.mp4', config: {}, published: true });
const send = (db, extra = {}) => saveVideoReply(db, PAGE, { bytes: WEBM, mime: 'video/webm', ...CONSENT, ...extra });

describe('video reply through the real submitLead: which contact is stored', () => {
  let db;
  beforeEach(() => {
    clearKnownContactCache();
    db = fakeDb({
      landing_pages: [livePage(PAGE), livePage(OTHER)],
      landing_page_contacts: [{ id: 'cSunshine1', page_id: PAGE }, { id: 'cOtherPage', page_id: OTHER }],
    });
  });

  it('keeps a contact id that belongs to the page', async () => {
    const res = await send(db, { contactId: 'cSunshine1', submissionId: 'sub12345' });
    expect(res.status).toBe('stored');
    expect(res.contactId).toBe('cSunshine1');
    expect(db.rows.landing_page_leads).toHaveLength(1);
    expect(db.rows.landing_page_leads[0]).toMatchObject({ page_id: PAGE, contact_id: 'cSunshine1' });
  });

  it('drops a made-up id and another page\'s contact id', async () => {
    const invented = await send(db, { contactId: 'inventedXYZ', submissionId: 'sub00001' });
    const foreign = await send(db, { contactId: 'cOtherPage', submissionId: 'sub00002' });
    expect(invented.contactId).toBeNull();
    expect(foreign.contactId).toBeNull();
    expect(db.rows.landing_page_leads).toHaveLength(2);
    expect(db.rows.landing_page_leads.map((r) => r.contact_id)).toEqual([null, null]);
  });

  it('stores no contact when there is no ?c=', async () => {
    const res = await send(db, { submissionId: 'sub00003' });
    expect(res.contactId).toBeNull();
    expect(db.rows.landing_page_leads[0].contact_id).toBeNull();
  });
});
