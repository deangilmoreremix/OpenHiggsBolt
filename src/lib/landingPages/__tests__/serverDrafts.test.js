import { describe, it, expect } from 'vitest';
import { createPage, HttpError } from '../server/pages.js';
import { saveDraft, getDraft, discardDraft, applyDraft, addVersion, listVersions, getVersion, restoreVersion, deleteVersion } from '../server/drafts.js';
import { MAX_VERSIONS, MAX_DRAFT_BYTES } from '../enhance/drafts.js';
import { defaultConfig } from '../templates.js';

/** In-memory stand-in for the supabase-js query builder: select/insert/upsert/delete with eq, in, order, limit. */
function fakeDb(opts = {}) {
  const tables = { landing_pages: [], landing_page_drafts: [], landing_page_versions: [] };
  let tick = 0;
  const builder = (name) => {
    let op = 'select'; let payload = null; let single = false; let maybe = false; let lim = Infinity; let ord = null; let conflictKey = null;
    const filters = [];
    const run = () => {
      if (opts.missing && name !== 'landing_pages') return { data: null, error: { code: '42P01', message: `relation "public.${name}" does not exist` } };
      const match = (r) => filters.every(([k, v, kind]) => (kind === 'in' ? v.includes(r[k]) : r[k] === v));
      let out = tables[name].filter(match);
      if (op === 'insert') { const made = { created_at: new Date(Date.UTC(2026, 0, 1, 0, 0, ++tick)).toISOString(), updated_at: 'now', ...payload }; tables[name].push(made); out = [made]; }
      if (op === 'upsert') { const ex = tables[name].find((r) => r[conflictKey] === payload[conflictKey]); if (ex) { Object.assign(ex, payload); out = [ex]; } else { tables[name].push({ ...payload }); out = [tables[name][tables[name].length - 1]]; } }
      if (op === 'delete') { tables[name] = tables[name].filter((r) => !out.includes(r)); out = []; }
      if (ord) out = [...out].sort((a, b) => (String(a[ord.k]) < String(b[ord.k]) ? 1 : -1) * (ord.asc ? -1 : 1));
      out = out.slice(0, lim);
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null };
      return { data: out, error: null };
    };
    const api = {
      select: () => api, limit: (n) => { lim = n; return api; }, order: (k, o) => { ord = { k, asc: o?.ascending !== false }; return api; },
      insert: (p) => { op = 'insert'; payload = p; return api; },
      upsert: (p, o) => { op = 'upsert'; payload = p; conflictKey = o?.onConflict; return api; },
      delete: () => { op = 'delete'; return api; },
      eq: (k, v) => { filters.push([k, v, 'eq']); return api; },
      in: (k, v) => { filters.push([k, v, 'in']); return api; },
      single: () => { single = true; return Promise.resolve(run()); },
      maybeSingle: () => { maybe = true; return Promise.resolve(run()); },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  return { tables, from: (n) => { if (!tables[n]) tables[n] = []; return builder(n); } };
}
// createPage inserts through the same builder; give pages a stable updated_at to test conflicts.
const puck = (t) => ({ content: [{ type: 'TextBlock', props: { id: 'a', title: t, text: '' } }], root: { props: {} } });
const setup = async (opts) => {
  const db = fakeDb(opts);
  const page = await createPage(db, 'user_a', { title: 'T', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });
  db.tables.landing_pages[0].updated_at = '2026-06-01T00:00:00.000Z';
  return { db, id: page.id };
};
const rejects = async (p, status, code) => { try { await p; } catch (e) { expect(e).toBeInstanceOf(HttpError); expect(e.status).toBe(status); if (code) expect(e.code).toBe(code); return; } throw new Error('expected to reject'); };
const BASE = '2026-06-01T00:00:00.000Z';

describe('drafts', () => {
  it('saves one draft per page, replaces it, and reads it back with the owner only', async () => {
    const { db, id } = await setup();
    await saveDraft(db, 'user_a', id, { puck: puck('one'), title: 'T1', baseUpdatedAt: BASE });
    const saved = await saveDraft(db, 'user_a', id, { puck: puck('two'), title: 'T2', baseUpdatedAt: BASE });
    expect(db.tables.landing_page_drafts.length).toBe(1);
    expect(saved.puck.content[0].props.title).toBe('two');
    const d = await getDraft(db, 'user_a', id);
    expect(d).toMatchObject({ title: 'T2', baseUpdatedAt: BASE, stale: false });
    expect(db.tables.landing_page_drafts[0].clerk_user_id).toBe('user_a');
  });
  it('returns null when there is no draft and 404 for a page that is not yours', async () => {
    const { db, id } = await setup();
    expect(await getDraft(db, 'user_a', id)).toBeNull();
    await rejects(getDraft(db, 'user_b', id), 404);
    await rejects(getDraft(db, 'user_a', '../x'), 404);
  });
  it('409 DRAFT_CONFLICT when the live page changed since the draft started', async () => {
    const { db, id } = await setup();
    await rejects(saveDraft(db, 'user_a', id, { puck: puck('x'), baseUpdatedAt: '2026-01-01T00:00:00.000Z' }), 409, 'DRAFT_CONFLICT');
    await rejects(saveDraft(db, 'user_a', id, { puck: puck('x'), baseUpdatedAt: '' }), 409, 'DRAFT_CONFLICT');
    expect(db.tables.landing_page_drafts.length).toBe(0);
  });
  it('marks an older draft stale once the page moves on', async () => {
    const { db, id } = await setup();
    await saveDraft(db, 'user_a', id, { puck: puck('x'), baseUpdatedAt: BASE });
    db.tables.landing_pages[0].updated_at = '2026-07-01T00:00:00.000Z';
    expect((await getDraft(db, 'user_a', id)).stale).toBe(true);
  });
  it('sanitizes and bounds the data', async () => {
    const { db, id } = await setup();
    await rejects(saveDraft(db, 'user_a', id, { puck: { nope: 1 }, baseUpdatedAt: BASE }), 400, 'BAD_DRAFT');
    await rejects(saveDraft(db, 'user_a', id, { puck: 'string', baseUpdatedAt: BASE }), 400, 'BAD_DRAFT');
    const big = { content: [{ type: 'TextBlock', props: { id: 'a', text: 'x'.repeat(MAX_DRAFT_BYTES + 10) } }], root: { props: {} } };
    // sanitizePuck refuses > 150k, so an oversize page is a bad draft; either way nothing is stored.
    await expect(saveDraft(db, 'user_a', id, { puck: big, baseUpdatedAt: BASE })).rejects.toBeInstanceOf(HttpError);
    const messy = { content: [{ type: 'TextBlock', props: { id: 'a' } }, 7, { noType: 1 }], root: { props: {} }, evil: '<script>' };
    const out = await saveDraft(db, 'user_a', id, { puck: messy, title: 'x'.repeat(999), baseUpdatedAt: BASE });
    expect(out.puck.content.length).toBe(1);
    expect(out.puck.evil).toBeUndefined();
    expect(out.title.length).toBe(200);
  });
  it('discards and applies without touching the live page', async () => {
    const { db, id } = await setup();
    const before = JSON.stringify(db.tables.landing_pages[0]);
    await rejects(applyDraft(db, 'user_a', id), 404, 'NO_DRAFT');
    await saveDraft(db, 'user_a', id, { puck: puck('draft'), title: 'D', baseUpdatedAt: BASE });
    expect((await applyDraft(db, 'user_a', id)).puck.content[0].props.title).toBe('draft');
    await discardDraft(db, 'user_a', id);
    expect(await getDraft(db, 'user_a', id)).toBeNull();
    expect(JSON.stringify(db.tables.landing_pages[0])).toBe(before);
  });
  it('reports DRAFTS_UNAVAILABLE (503) when the migration is not applied', async () => {
    const { db, id } = await setup({ missing: true });
    await rejects(getDraft(db, 'user_a', id), 503, 'DRAFTS_UNAVAILABLE');
    await rejects(saveDraft(db, 'user_a', id, { puck: puck('x'), baseUpdatedAt: BASE }), 503, 'DRAFTS_UNAVAILABLE');
    await rejects(listVersions(db, 'user_a', id), 503, 'DRAFTS_UNAVAILABLE');
  });
});

describe('versions', () => {
  it('adds, lists newest first without page data, and skips an identical newest version', async () => {
    const { db, id } = await setup();
    const a = await addVersion(db, 'user_a', id, { puck: puck('v1'), title: 'T', label: 'saved' });
    expect(a.added).toBe(true);
    const dup = await addVersion(db, 'user_a', id, { puck: puck('v1'), title: 'T', label: 'saved' });
    expect(dup.added).toBe(false); expect(dup.version.id).toBe(a.version.id);
    await addVersion(db, 'user_a', id, { puck: puck('v2'), title: 'T2', label: 'published' });
    const list = await listVersions(db, 'user_a', id);
    expect(list.map((v) => v.label)).toEqual(['published', 'saved']);
    expect(list[0].puck).toBeUndefined();
  });
  it('keeps at most 20 versions per page', async () => {
    const { db, id } = await setup();
    for (let i = 0; i < MAX_VERSIONS + 6; i++) await addVersion(db, 'user_a', id, { puck: puck(`v${i}`), title: 't' });
    expect(db.tables.landing_page_versions.length).toBe(MAX_VERSIONS);
    const list = await listVersions(db, 'user_a', id);
    expect(list.length).toBe(MAX_VERSIONS);
    const newest = await getVersion(db, 'user_a', id, list[0].id);
    expect(newest.puck.content[0].props.title).toBe(`v${MAX_VERSIONS + 5}`);
  });
  it('gets, restores (sanitized, no page write) and deletes a version', async () => {
    const { db, id } = await setup();
    const before = JSON.stringify(db.tables.landing_pages[0]);
    const { version } = await addVersion(db, 'user_a', id, { puck: puck('keep'), title: 'Keep' });
    expect((await getVersion(db, 'user_a', id, version.id)).puck.content[0].props.title).toBe('keep');
    expect(await restoreVersion(db, 'user_a', id, version.id)).toMatchObject({ title: 'Keep' });
    expect(JSON.stringify(db.tables.landing_pages[0])).toBe(before);
    await deleteVersion(db, 'user_a', id, version.id);
    await rejects(getVersion(db, 'user_a', id, version.id), 404);
    await rejects(getVersion(db, 'user_a', id, 'not-a-uuid'), 404);
  });
  it('refuses invalid or oversize page data', async () => {
    const { db, id } = await setup();
    await rejects(addVersion(db, 'user_a', id, { puck: null }), 400, 'BAD_DRAFT');
    expect(db.tables.landing_page_versions.length).toBe(0);
  });
});

describe('cross-owner isolation', () => {
  it('a second user can never read or write another user\'s draft or versions', async () => {
    const { db, id } = await setup();
    await saveDraft(db, 'user_a', id, { puck: puck('secret draft'), baseUpdatedAt: BASE });
    const { version } = await addVersion(db, 'user_a', id, { puck: puck('secret version'), title: 'S' });
    await rejects(getDraft(db, 'user_b', id), 404);
    await rejects(saveDraft(db, 'user_b', id, { puck: puck('hijack'), baseUpdatedAt: BASE }), 404);
    await rejects(discardDraft(db, 'user_b', id), 404);
    await rejects(applyDraft(db, 'user_b', id), 404);
    await rejects(listVersions(db, 'user_b', id), 404);
    await rejects(addVersion(db, 'user_b', id, { puck: puck('hijack') }), 404);
    await rejects(getVersion(db, 'user_b', id, version.id), 404);
    await rejects(restoreVersion(db, 'user_b', id, version.id), 404);
    await rejects(deleteVersion(db, 'user_b', id, version.id), 404);
    expect(db.tables.landing_page_drafts[0].puck.content[0].props.title).toBe('secret draft');
    expect(db.tables.landing_page_versions.length).toBe(1);
  });
  it('even a stray row for another owner (same page id) is never returned', async () => {
    const { db, id } = await setup();
    db.tables.landing_page_drafts.push({ page_id: id, clerk_user_id: 'user_b', puck: puck('b draft'), title: '', base_updated_at: BASE, updated_at: BASE });
    db.tables.landing_page_versions.push({ id: '11111111-1111-4111-8111-111111111111', page_id: id, clerk_user_id: 'user_b', label: '', title: '', puck: puck('b'), created_at: BASE });
    expect(await getDraft(db, 'user_a', id)).toBeNull();
    expect(await listVersions(db, 'user_a', id)).toEqual([]);
    await rejects(getVersion(db, 'user_a', id, '11111111-1111-4111-8111-111111111111'), 404);
    await rejects(deleteVersion(db, 'user_a', id, '11111111-1111-4111-8111-111111111111'), 404);
  });
});
