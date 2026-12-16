import { describe, it, expect } from 'vitest';
import { listReplies, setReplyStatus, signReply, deleteReply, isSafeReplyPath, SIGNED_URL_SECONDS, VR_BUCKET } from '../server/videoReplies.js';
import { HttpError } from '../server/pages.js';

const R1 = '0b9d6f1e-2a3c-4d5e-8f70-123456789abc';
const R2 = '1c9d6f1e-2a3c-4d5e-8f70-123456789abc';
const R3 = '2d9d6f1e-2a3c-4d5e-8f70-123456789abc';

/** In-memory stand-in for the supabase-js builder and storage: only what videoReplies.js uses. */
function fakeDb({ missing = false, removeError = null, signError = null } = {}) {
  const tables = {
    landing_pages: [{ id: 'page00001', clerk_user_id: 'owner_a', title: 'T', video_url: 'https://x.io/v.mp4', config: {}, published: true, updated_at: 'now', created_at: 'now', view_count: 0 }, { id: 'page00002', clerk_user_id: 'owner_b', title: 'U', video_url: 'https://x.io/v.mp4', config: {}, published: true, updated_at: 'now', created_at: 'now', view_count: 0 }],
    landing_page_video_responses: [
      { id: R1, page_id: 'page00001', clerk_user_id: 'owner_a', storage_path: 'page00001/abcdefgh12345678.webm', mime: 'video/webm', duration_s: 31, size_bytes: 1000, status: 'new', created_at: '2026-12-10T10:00:00Z', name: 'Ann', email: 'a@x.co', contact_id: null, consent_at: 'x' },
      { id: R2, page_id: 'page00001', clerk_user_id: 'owner_a', storage_path: 'page00001/zzzzzzzz12345678.mp4', mime: 'video/mp4', duration_s: 8, size_bytes: 500, status: 'seen', created_at: '2026-12-11T10:00:00Z', name: null, email: null, contact_id: null, consent_at: 'x' },
      { id: R3, page_id: 'page00001', clerk_user_id: 'owner_a', storage_path: '../other/abcdefgh12345678.webm', mime: 'video/webm', duration_s: 8, size_bytes: 500, status: 'new', created_at: '2026-12-12T10:00:00Z', name: null, email: null, contact_id: null, consent_at: 'x' },
    ],
  };
  const calls = { removed: [], signed: [], selects: [] };
  const builder = (name) => {
    let op = 'select'; let payload = null; let single = false; let maybe = false; let cols = '*'; let ord = null;
    const filters = [];
    const run = () => {
      if (missing && name === 'landing_page_video_responses') return { data: null, error: { code: '42P01', message: 'relation "public.landing_page_video_responses" does not exist' } };
      let out = tables[name].filter((r) => filters.every(([k, v]) => r[k] === v));
      if (name === 'landing_page_video_responses') calls.selects.push({ op, cols, filters: filters.map(([k]) => k) });
      if (op === 'update') out.forEach((r) => Object.assign(r, payload));
      if (op === 'delete') { tables[name] = tables[name].filter((r) => !out.includes(r)); out = []; }
      if (ord) out = [...out].sort((a, b) => (String(a[ord]) < String(b[ord]) ? 1 : -1));
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null };
      return { data: out, error: null };
    };
    const api = {
      select: (c) => { cols = c || '*'; return api; }, order: (k) => { ord = k; return api; }, limit: () => api,
      update: (p) => { op = 'update'; payload = p; return api; }, delete: () => { op = 'delete'; return api; },
      eq: (k, v) => { filters.push([k, v]); return api; },
      single: () => { single = true; return Promise.resolve(run()); }, maybeSingle: () => { maybe = true; return Promise.resolve(run()); },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  const storage = { from: (bucket) => ({
    createSignedUrl: async (path, secs) => { calls.signed.push({ bucket, path, secs }); return signError ? { data: null, error: signError } : { data: { signedUrl: `https://signed.example/${path}?t=1` }, error: null }; },
    remove: async (paths) => { calls.removed.push({ bucket, paths }); return removeError ? { error: removeError } : { error: null }; },
  }) };
  return { tables, calls, from: builder, storage };
}
const fails = async (p, status, code) => { try { await p; } catch (e) { expect(e).toBeInstanceOf(HttpError); expect(e.status).toBe(status); if (code) expect(e.code).toBe(code); return e; } throw new Error('expected to reject'); };

describe('owner list', () => {
  it('returns the owner replies newest first and never the storage path', async () => {
    const db = fakeDb();
    const rows = await listReplies(db, 'owner_a', 'page00001');
    expect(rows.map((r) => r.id)).toEqual([R3, R2, R1]);
    expect(rows.every((r) => !('storage_path' in r))).toBe(true);
    expect(rows[2]).toMatchObject({ name: 'Ann', status: 'new', mime: 'video/webm' });
  });
  it('another user gets a 404 for the page, and a signed-out id never reaches the data', async () => {
    const db = fakeDb();
    await fails(listReplies(db, 'owner_b', 'page00001'), 404);
    expect(db.calls.selects.filter((s) => s.op === 'select' && s.filters.includes('page_id'))).toHaveLength(0);
  });
  it('says the feature is not there yet (503) until the migration is applied', async () => {
    await fails(listReplies(fakeDb({ missing: true }), 'owner_a', 'page00001'), 503, 'VIDEO_REPLIES_UNAVAILABLE');
  });
});

describe('status', () => {
  it('changes new / seen / archived and nothing else', async () => {
    const db = fakeDb();
    await setReplyStatus(db, 'owner_a', 'page00001', R1, 'archived');
    expect(db.tables.landing_page_video_responses.find((r) => r.id === R1).status).toBe('archived');
    await fails(setReplyStatus(db, 'owner_a', 'page00001', R1, 'deleted'), 400, 'BAD_STATUS');
  });
  it('cannot touch another owner reply, a reply of another page, or a malformed id', async () => {
    const db = fakeDb();
    await fails(setReplyStatus(db, 'owner_b', 'page00001', R1, 'seen'), 404);
    await fails(setReplyStatus(db, 'owner_a', 'page00002', R1, 'seen'), 404);
    await fails(setReplyStatus(db, 'owner_a', 'page00001', "1' or 1=1", 'seen'), 404);
    expect(db.tables.landing_page_video_responses.find((r) => r.id === R1).status).toBe('new');
  });
});

describe('signed link', () => {
  it('signs only the file the row names, for 2 minutes, in the private bucket', async () => {
    const db = fakeDb();
    const out = await signReply(db, 'owner_a', 'page00001', R1);
    expect(out).toEqual({ url: 'https://signed.example/page00001/abcdefgh12345678.webm?t=1', expiresIn: SIGNED_URL_SECONDS });
    expect(SIGNED_URL_SECONDS).toBe(120);
    expect(db.calls.signed).toEqual([{ bucket: VR_BUCKET, path: 'page00001/abcdefgh12345678.webm', secs: 120 }]);
  });
  it('refuses a row whose stored path is outside the page folder, and another owner', async () => {
    const db = fakeDb();
    await fails(signReply(db, 'owner_a', 'page00001', R3), 404);
    await fails(signReply(db, 'owner_b', 'page00002', R1), 404);
    expect(db.calls.signed).toHaveLength(0);
  });
  it('reports a signing failure without leaking the reason', async () => {
    const e = await fails(signReply(fakeDb({ signError: { message: 'secret internal detail' } }), 'owner_a', 'page00001', R1), 500, 'SIGN_FAILED');
    expect(e.message).not.toMatch(/secret/);
  });
});

describe('delete', () => {
  it('removes the file first, then the row', async () => {
    const db = fakeDb();
    await deleteReply(db, 'owner_a', 'page00001', R1);
    expect(db.calls.removed).toEqual([{ bucket: VR_BUCKET, paths: ['page00001/abcdefgh12345678.webm'] }]);
    expect(db.tables.landing_page_video_responses.find((r) => r.id === R1)).toBeUndefined();
  });
  it('keeps the row when the file could not be deleted', async () => {
    const db = fakeDb({ removeError: { message: 'x' } });
    await fails(deleteReply(db, 'owner_a', 'page00001', R1), 500, 'FILE_NOT_DELETED');
    expect(db.tables.landing_page_video_responses.find((r) => r.id === R1)).toBeDefined();
  });
  it('another owner cannot delete', async () => {
    const db = fakeDb();
    await fails(deleteReply(db, 'owner_b', 'page00001', R1), 404);
    expect(db.calls.removed).toHaveLength(0);
  });
});

describe('path rule', () => {
  it('matches the edge function: only <pageId>/<name>.webm|mp4 inside the page folder', () => {
    expect(isSafeReplyPath('page00001/abcdefgh.mp4', 'page00001')).toBe(true);
    expect(isSafeReplyPath('page00002/abcdefgh.mp4', 'page00001')).toBe(false);
    expect(isSafeReplyPath('page00001/../x/abcdefgh.mp4', 'page00001')).toBe(false);
    expect(isSafeReplyPath('page00001/abcdefgh.exe', 'page00001')).toBe(false);
    expect(isSafeReplyPath(undefined, 'page00001')).toBe(false);
  });
});
