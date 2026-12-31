import { describe, it, expect } from 'vitest';
import { parseReviewInput, reviewOf, REPLY_KEY } from '../videoReply.js';
import { reviewVideoReply } from '../server/videoReply.js';
import { pageLeads } from '../server/leadsHeat.js';

const PAGE = 'page123456';
const FILE = '0b9d2a52-6f1e-4d6c-9a77-0c5f1f1e2d3a';
const reply = `${PAGE}/${FILE}.webm`;

/** A small Supabase fake: tables are arrays, update/select honour eq filters, `missingColumn` makes the update fail like Postgres. */
function fakeDb({ pages, leads, missingColumn = false, noReviewSelect = false }) {
  const calls = { updates: [] };
  const tables = { landing_pages: pages, landing_page_leads: leads, landing_page_contacts: [] };
  const from = (name) => {
    let rows = [...(tables[name] || [])]; let patch = null; const f = [];
    const api = {
      select: (cols) => { api.cols = cols; return api; },
      update: (p) => { patch = p; return api; },
      eq: (k, v) => { f.push([k, v]); rows = rows.filter((r) => String(r[k]) === String(v)); return api; },
      order: () => api, limit: () => api,
      maybeSingle: async () => ({ data: rows[0] || null, error: null }),
      then: (res, rej) => {
        if (patch) { calls.updates.push({ patch, filter: f }); if (missingColumn) return Promise.resolve({ error: { code: '42703' } }).then(res, rej); rows.forEach((r) => Object.assign(r, patch)); return Promise.resolve({ error: null }).then(res, rej); }
        if (noReviewSelect && /reply_review/.test(api.cols || '')) return Promise.resolve({ data: null, error: { code: '42703' } }).then(res, rej);
        const shown = /reply_review/.test(api.cols || '') ? rows : rows.map(({ reply_review, ...r }) => r); // eslint-disable-line no-unused-vars
        return Promise.resolve({ data: shown, error: null }).then(res, rej);
      },
    };
    return api;
  };
  return { from, calls };
}
const page = (owner = 'userA') => ({ id: PAGE, clerk_user_id: owner, title: 'T', video_url: 'https://x/a.mp4', poster_url: null, duration: null, source: {}, config: {}, view_count: 0, created_at: 't', updated_at: 't', published: true });
const lead = (id, data, extra = {}) => ({ id, page_id: PAGE, contact_id: null, kind: 'lead-form', created_at: `2026-01-0${id}T00:00:00Z`, data, ...extra });

describe('review input validation', () => {
  it('accepts a positive lead id (number or digit string) and the three states', () => {
    expect(parseReviewInput({ leadId: 12, review: 'approved' })).toEqual({ ok: true, leadId: '12', review: 'approved' });
    expect(parseReviewInput({ leadId: '7', review: 'rejected' })).toMatchObject({ ok: true, leadId: '7' });
    expect(parseReviewInput({ leadId: 3, review: 'pending' }).ok).toBe(true);
  });
  it('rejects anything else', () => {
    for (const body of [null, [], 'x', {}, { review: 'approved' }, { leadId: 0, review: 'approved' }, { leadId: -1, review: 'approved' }, { leadId: 1.5, review: 'approved' }, { leadId: '1 or 1=1', review: 'approved' }, { leadId: '01', review: 'approved' }, { leadId: ['1'], review: 'approved' }, { leadId: 1 }, { leadId: 1, review: 'APPROVED' }, { leadId: 1, review: 'spam' }, { leadId: 1, review: true }]) {
      expect(parseReviewInput(body).ok, JSON.stringify(body)).toBe(false);
    }
  });
  it('reads only leadId and review (no mass assignment)', () => {
    expect(parseReviewInput({ leadId: 1, review: 'approved', page_id: 'other', data: {}, clerk_user_id: 'x' })).toEqual({ ok: true, leadId: '1', review: 'approved' });
  });
  it('shows anything unknown as pending', () => {
    expect(['approved', 'rejected', null, undefined, 'x'].map(reviewOf)).toEqual(['approved', 'rejected', 'pending', 'pending', 'pending']);
  });
});

describe('reviewVideoReply (server)', () => {
  const setup = (extra = {}) => fakeDb({ pages: [page()], leads: [lead(1, { [REPLY_KEY]: reply }), lead(2, { name: 'No video' }), { ...lead(3, { [REPLY_KEY]: `other12345/${FILE}.webm` }) }, { ...lead(4, { [REPLY_KEY]: reply }), page_id: 'otherpage99' }], ...extra });
  it('approves, rejects and resets, writing only the review column for that page and lead', async () => {
    const db = setup();
    expect(await reviewVideoReply(db, 'userA', PAGE, { leadId: 1, review: 'approved' })).toEqual({ leadId: 1, review: 'approved' });
    expect(db.calls.updates[0]).toEqual({ patch: { reply_review: 'approved' }, filter: [['id', '1'], ['page_id', PAGE]] });
    expect((await reviewVideoReply(db, 'userA', PAGE, { leadId: 1, review: 'rejected' })).review).toBe('rejected');
    expect(await reviewVideoReply(db, 'userA', PAGE, { leadId: '1', review: 'pending' })).toEqual({ leadId: 1, review: 'pending' });
    // each decision also mirrors onto the shared reply row, so the lead's own updates are every other call
    expect(db.calls.updates.filter((u) => 'reply_review' in u.patch).map((u) => u.patch.reply_review)).toEqual(['approved', 'rejected', null]);
  });
  it('answers 404 for another owner, another page\'s lead, a lead without a reply, a reply path of another page, and an unknown lead', async () => {
    const db = setup();
    for (const [user, id] of [['userB', 1], ['userA', 4], ['userA', 2], ['userA', 3], ['userA', 99]]) {
      await expect(reviewVideoReply(db, user, PAGE, { leadId: id, review: 'approved' }), `${user}/${id}`).rejects.toMatchObject({ status: 404 });
    }
    expect(db.calls.updates).toHaveLength(0);
  });
  it('answers 400 for a bad body before touching the data', async () => {
    const db = setup();
    await expect(reviewVideoReply(db, 'userA', PAGE, { leadId: 1, review: 'nope' })).rejects.toMatchObject({ status: 400, code: 'BAD_REVIEW' });
    expect(db.calls.updates).toHaveLength(0);
  });
  it('answers 503 while the migration is not applied', async () => {
    await expect(reviewVideoReply(setup({ missingColumn: true }), 'userA', PAGE, { leadId: 1, review: 'approved' })).rejects.toMatchObject({ status: 503, code: 'REVIEW_UNAVAILABLE' });
  });
});

describe('pageLeads review state', () => {
  it('returns the stored review, pending by default, and still lists leads before the migration', async () => {
    const leads = [lead(1, { [REPLY_KEY]: reply }, { reply_review: 'rejected' }), lead(2, { [REPLY_KEY]: reply })];
    const out = await pageLeads(fakeDb({ pages: [page()], leads }), 'userA', PAGE);
    expect(Object.fromEntries(out.map((l) => [l.id, l.replyReview]))).toEqual({ 1: 'rejected', 2: 'pending' });
    const old = await pageLeads(fakeDb({ pages: [page()], leads, noReviewSelect: true }), 'userA', PAGE);
    expect(old).toHaveLength(2);
    expect(old.every((l) => l.replyReview === 'pending')).toBe(true);
  });
});
