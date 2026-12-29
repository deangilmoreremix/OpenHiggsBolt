import { describe, it, expect } from 'vitest';
import { fakeDb } from './helpers/fakeLandingDb.js';
import { submitLead } from '../server/pages.js';
import { pageLeads } from '../server/leadsHeat.js';
import { storeLead } from '../server/leadStore.js';

// Migration 20261210120000 adds landing_page_leads.submission_id (+ unique (page_id, submission_id)) and .attribution.
// This test NEVER applies it: it wraps the in-memory stand-in so the table answers like Postgres/PostgREST does without those
// columns (42703 on use of an unknown column, 42P10 on upsert without the unique index) or with them (migrated = plain stand-in).
const NEW_COLS = ['submission_id', 'attribution'];
function legacyDb(inner) {
  const err = (c) => ({ data: null, error: { code: '42703', message: `column landing_page_leads.${c} does not exist` } });
  return {
    ...inner,
    from(name) {
      const q = inner.from(name);
      if (name !== 'landing_page_leads') return q;
      let failure = null;
      const out = {
        select: (cols = '*') => { const hit = String(cols).split(',').map((s) => s.trim()).find((c) => NEW_COLS.includes(c)); if (hit) failure = err(hit); q.select(cols); return out; },
        insert: (row) => { const hit = Object.keys(row).find((k) => NEW_COLS.includes(k)); if (hit) failure = err(hit); else q.insert(row); return out; },
        upsert: (row) => { failure = { data: null, error: { code: '42P10', message: 'there is no unique or exclusion constraint matching the ON CONFLICT specification' } }; return out; },
        eq: (k, v) => { if (NEW_COLS.includes(k)) failure = err(k); else q.eq(k, v); return out; },
        gte: (k, v) => { q.gte(k, v); return out; }, order: () => { q.order(); return out; }, limit: () => { q.limit(); return out; },
        update: (p) => { q.update(p); return out; },
        maybeSingle: () => (failure ? Promise.resolve(failure) : q.maybeSingle()),
        then: (res, rej) => Promise.resolve(failure || q).then(res, rej),
      };
      return out;
    },
  };
}

const PID = 'pageAAAA1234';
const page = () => ({ id: PID, clerk_user_id: 'ownerA', user_id: 'ownerA', published: true, config: { form: { enabled: true, fields: [{ key: 'name', label: 'Name', required: true }, { key: 'email', label: 'Email', required: true }] } } });
const d = (email) => ({ name: 'A', email });

describe('submission id migration readiness (20261210120000)', () => {
  it('NOT applied: a lead with a submission id and attribution is still stored, in the old shape, and never lost', async () => {
    const inner = fakeDb({ pages: [page()] });
    const db = legacyDb(inner);
    const r = await submitLead(db, PID, null, d('a@b.co'), 'lead-form', { submissionId: 'sub-12345678', attribution: { utm_source: 'news' } });
    expect(r.status).toBe('stored');
    const row = inner.tables.landing_page_leads[0];
    expect(row.page_id).toBe(PID);
    expect('submission_id' in row).toBe(false);
    expect('attribution' in row).toBe(false);
  });
  it('NOT applied: with no submission id and no attribution it is the plain old insert', async () => {
    const inner = fakeDb({ pages: [page()] });
    expect((await storeLead(legacyDb(inner), { pageId: PID, contact: null, clean: { name: 'A', email: 'a@b.co' }, kind: 'lead-form' })).status).toBe('stored');
    expect(inner.tables.landing_page_leads).toHaveLength(1);
  });
  it('NOT applied: a resend of the same answers is still caught by the answers check (no id needed)', async () => {
    const inner = fakeDb({ pages: [page()] });
    const db = legacyDb(inner);
    await submitLead(db, PID, null, d('a@b.co'), 'lead-form', { submissionId: 'sub-12345678' });
    const again = await submitLead(db, PID, null, d('a@b.co'), 'lead-form', { submissionId: 'sub-87654321' });
    expect(again.status).toBe('duplicate');
    expect(inner.tables.landing_page_leads).toHaveLength(1);
  });
  it('NOT applied: a genuine error that is not a missing column is still reported, not hidden', async () => {
    const inner = fakeDb({ pages: [page()], failInsertWith: { cols: ['submission_id'], error: { code: '23505', message: 'boom' } } });
    expect((await storeLead(inner, { pageId: PID, contact: null, clean: { name: 'A', email: 'a@b.co' }, kind: 'lead-form', submissionId: 'sub-12345678' })).status).toBe('error');
  });
  it('NOT applied: the owner Leads list (and so the CSV) still loads', async () => {
    const inner = fakeDb({ pages: [page()], leads: [{ id: 1, page_id: PID, contact_id: null, data: { name: 'A' }, kind: 'lead-form', created_at: '2026-01-01T00:00:00Z' }] });
    inner.tables.landing_page_contacts = [];
    const rows = await pageLeads(legacyDb(inner), 'ownerA', PID);
    expect(rows).toHaveLength(1);
    expect(rows[0].attribution).toBeNull();
  });
  it('applied: the same id is stored once, the id and attribution are kept', async () => {
    const db = fakeDb({ pages: [page()] });
    expect((await submitLead(db, PID, null, d('a@b.co'), 'lead-form', { submissionId: 'sub-12345678', attribution: { utm_source: 'news' } })).status).toBe('stored');
    expect((await submitLead(db, PID, null, d('c@b.co'), 'lead-form', { submissionId: 'sub-12345678' })).status).toBe('duplicate');
    const rows = db.tables.landing_page_leads;
    expect(rows).toHaveLength(1);
    expect(rows[0].submission_id).toBe('sub-12345678');
    expect(rows[0].attribution).toBeTruthy();
  });
});
