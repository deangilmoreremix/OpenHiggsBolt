import { describe, it, expect, beforeEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { createPage, updatePage, getPublishedPage, submitLead, getContactTokens, HttpError } from '../server/pages.js';
import { assertPublishable, assertPublishSettings } from '../server/publishGate.js';
import { readClaimedSlug, withClaimedSlug, assertSlugAllowed, isMissingSlugColumn, isSlugConflict, slugOfConfig, slugKey, resetSlugColumnState, slugColumnKnownMissing } from '../server/slugs.js';
import { loadPublicPage, explainUnavailable, frameAncestorsFor, isPageOwner } from '../server/publicAccess.js';
import { defaultConfig } from '../templates.js';
import { RESERVED_SLUGS, validateSlug } from '../enhance/publishing.js';
import { pageKeyOf, isFramedLoad, withFrameAncestors, frameAncestorsLookup } from '../../../../lib/pageCsp.js';

/**
 * In-memory stand-in for the supabase-js builder with the one database behaviour this feature relies on: a unique index on
 * lower(slug). `slugColumn: false` models a database where the migration has not been applied (PostgREST answers PGRST204
 * for writes and 42703 for reads that mention the column).
 */
function fakeDb({ slugColumn = true } = {}) {
  const tables = { landing_pages: [], landing_page_leads: [], landing_page_contacts: [] };
  const calls = [];
  const builder = (name) => {
    let op = 'select'; let payload = null; let cols = '*'; let single = false; let maybe = false;
    const filters = [];
    const run = () => {
      calls.push({ name, op, cols, payload, filters: [...filters] });
      const mentionsSlug = (op === 'select' && /\bslug\b/.test(cols)) || filters.some(([k]) => k === 'slug') || (payload && !Array.isArray(payload) && 'slug' in payload);
      if (name === 'landing_pages' && !slugColumn && mentionsSlug) {
        return { data: null, error: op === 'select' ? { code: '42703', message: 'column landing_pages.slug does not exist' } : { code: 'PGRST204', message: "Could not find the 'slug' column of 'landing_pages' in the schema cache" } };
      }
      let out = tables[name].filter((r) => filters.every(([k, v]) => r[k] === v));
      if (op === 'insert') { const made = (Array.isArray(payload) ? payload : [payload]).map((p) => ({ view_count: 0, created_at: 'now', updated_at: 'now', ...p })); tables[name].push(...made); out = made; }
      if (op === 'update') {
        const next = payload.slug;
        if (next && tables[name].some((r) => r !== out[0] && r.slug && r.slug.toLowerCase() === String(next).toLowerCase())) return { data: null, error: { code: '23505', message: 'duplicate key value violates unique constraint "landing_pages_slug_lower_uniq"' } };
        out.forEach((r) => Object.assign(r, payload));
      }
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null };
      return { data: out, error: null };
    };
    const api = {
      select: (c) => { cols = c || '*'; return api; }, order: () => api, limit: () => api,
      insert: (p) => { op = 'insert'; payload = p; return api; },
      update: (p) => { op = 'update'; payload = p; return api; },
      eq: (k, v) => { filters.push([k, v]); return api; },
      single: () => { single = true; return Promise.resolve(run()); },
      maybeSingle: () => { maybe = true; return Promise.resolve(run()); },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  return { tables, calls, from: builder, rpc: async () => ({ data: null, error: null }) };
}
const input = (extra = {}) => ({ title: 'Demo', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter'), ...extra });
const withPublish = (cfg, publish) => ({ ...cfg, publish });
const rejects = async (p, status, code) => { try { await p; } catch (e) { expect(e).toBeInstanceOf(HttpError); expect(e.status).toBe(status); if (code) expect(e.code).toBe(code); return e; } throw new Error('expected to reject'); };
const brokenPuck = (cfg) => ({ ...cfg, puck: { ...cfg.puck, content: cfg.puck.content.map((c, i) => (i === 0 ? { ...c, props: { ...c.props, headline: 'Hello {{firstname' } } : c)) } });
const iso = (d) => new Date(Date.now() + d * 864e5).toISOString();

beforeEach(() => resetSlugColumnState());

describe('publish quality gate on the server (VP-044, VP-134)', () => {
  it('publishes a healthy page', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input());
    expect((await updatePage(db, 'u1', a.id, { published: true })).published).toBe(true);
  });
  it('refuses to publish a page with a critical issue: 422 PUBLISH_BLOCKED with the issue list; nothing is saved', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input({ config: brokenPuck(defaultConfig('puck-starter')) }));
    const e = await rejects(updatePage(db, 'u1', a.id, { published: true }), 422, 'PUBLISH_BLOCKED');
    expect(e.extra.issues.length).toBeGreaterThan(0);
    expect(e.extra.issues[0]).toMatchObject({ severity: 'critical', rule: 'broken-token' });
    expect(db.tables.landing_pages[0].published).toBe(false);
  });
  it('checks the content being saved in the same request, not the stale stored copy', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input());
    await rejects(updatePage(db, 'u1', a.id, { published: true, config: brokenPuck(defaultConfig('puck-starter')) }), 422, 'PUBLISH_BLOCKED');
    const fixed = await updatePage(db, 'u1', a.id, { published: true, config: defaultConfig('puck-starter') });
    expect(fixed.published).toBe(true);
  });
  it('an empty page cannot be published', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input());
    const cfg = defaultConfig('puck-starter');
    await rejects(updatePage(db, 'u1', a.id, { published: true, config: { ...cfg, puck: { ...cfg.puck, content: [] } } }), 422, 'PUBLISH_BLOCKED');
  });
  it('saving a draft with the same problems, and unpublishing, are never blocked', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input());
    await updatePage(db, 'u1', a.id, { published: true });
    db.tables.landing_pages[0].config = brokenPuck(db.tables.landing_pages[0].config); // went bad after publishing
    expect((await updatePage(db, 'u1', a.id, { published: false })).published).toBe(false);
    expect((await updatePage(db, 'u1', a.id, { config: brokenPuck(defaultConfig('puck-starter')) })).published).toBe(false);
  });
  it('assertPublishable returns the report when nothing is critical', () => {
    const r = assertPublishable({ config: defaultConfig('puck-starter'), page: { video_url: 'https://x.io/v.mp4' } });
    expect(r.critical).toEqual([]);
  });
});

describe('publish settings are validated, not silently repaired', () => {
  it('rejects an end time before the start and a non-https expiry link when publishing', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input());
    const cfg = defaultConfig('puck-starter');
    await rejects(updatePage(db, 'u1', a.id, { published: true, config: withPublish(cfg, { publishAt: iso(5), expiresAt: iso(2) }) }), 400, 'BAD_SCHEDULE');
    await rejects(updatePage(db, 'u1', a.id, { published: true, config: withPublish(cfg, { expiredUrl: 'http://x.example/over' }) }), 400, 'BAD_EXPIRY_URL');
    await rejects(updatePage(db, 'u1', a.id, { published: true, config: withPublish(cfg, { expiredUrl: 'javascript:alert(1)' }) }), 400, 'BAD_EXPIRY_URL');
    const ok = await updatePage(db, 'u1', a.id, { published: true, config: withPublish(cfg, { publishAt: iso(1), expiresAt: iso(2), expiredUrl: 'https://x.example/over' }) });
    expect(ok.config.publish.expiredUrl).toBe('https://x.example/over');
  });
  it('a draft is not blocked by them (the value is repaired by sanitizePublish as before)', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input());
    const saved = await updatePage(db, 'u1', a.id, { config: withPublish(defaultConfig('puck-starter'), { publishAt: iso(5), expiresAt: iso(2), expiredUrl: 'http://nope' }) });
    expect(saved.config.publish.expiresAt).toBe(''); expect(saved.config.publish.expiredUrl).toBe('');
  });
  it('assertPublishSettings ignores a missing publish block', () => { expect(() => assertPublishSettings(undefined)).not.toThrow(); expect(() => assertPublishSettings([])).not.toThrow(); });
});

describe('custom link names (VP-105)', () => {
  it('claims a slug when the page is saved, lowercase', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input());
    await updatePage(db, 'u1', a.id, { config: withPublish(defaultConfig('puck-starter'), { slug: 'My-Pizza' }) });
    expect(db.tables.landing_pages[0].slug).toBe('my-pizza');
  });
  it('a taken name is 409 SLUG_TAKEN with a friendly message and saves nothing; the same owner can re-save their own name', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input()); const b = await createPage(db, 'u2', input());
    const cfg = (slug) => withPublish(defaultConfig('puck-starter'), { slug });
    await updatePage(db, 'u1', a.id, { config: cfg('pizza-town') });
    const e = await rejects(updatePage(db, 'u2', b.id, { title: 'B', config: cfg('Pizza-Town') }), 409, 'SLUG_TAKEN');
    expect(e.message).toMatch(/already taken/i);
    expect(db.tables.landing_pages[1].title).toBe('Demo'); expect(db.tables.landing_pages[1].slug).toBeUndefined();
    await updatePage(db, 'u1', a.id, { title: 'Again', config: cfg('pizza-town') });
    expect(db.tables.landing_pages[0].title).toBe('Again');
  });
  it('changing or clearing the name releases the old one', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input()); const b = await createPage(db, 'u2', input());
    const cfg = (slug) => withPublish(defaultConfig('puck-starter'), { slug });
    await updatePage(db, 'u1', a.id, { config: cfg('first-name') });
    await updatePage(db, 'u1', a.id, { config: cfg('second-name') });
    expect(db.tables.landing_pages[0].slug).toBe('second-name');
    await updatePage(db, 'u2', b.id, { config: cfg('first-name') }); // free again
    await updatePage(db, 'u1', a.id, { config: cfg('') });
    expect(db.tables.landing_pages[0].slug).toBeNull();
  });
  it('rejects reserved words and malformed names (400) instead of dropping them', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input());
    const cfg = (slug) => withPublish(defaultConfig('puck-starter'), { slug });
    await rejects(updatePage(db, 'u1', a.id, { config: cfg('studio') }), 400, 'SLUG_RESERVED');
    await rejects(updatePage(db, 'u1', a.id, { config: cfg('vidbee') }), 400, 'SLUG_RESERVED');
    await rejects(updatePage(db, 'u1', a.id, { config: cfg('Bad Slug!') }), 400, 'BAD_SLUG');
    await rejects(updatePage(db, 'u1', a.id, { config: cfg('ab') }), 400, 'BAD_SLUG');
    expect(db.tables.landing_pages[0].slug).toBeUndefined();
  });
  it('FAILS SOFT before the migration: the save succeeds, the name stays in config only, the missing column is remembered', async () => {
    const db = fakeDb({ slugColumn: false }); const a = await createPage(db, 'u1', input());
    const saved = await updatePage(db, 'u1', a.id, { config: withPublish(defaultConfig('puck-starter'), { slug: 'soon-live' }) });
    expect(saved.config.publish.slug).toBe('soon-live');
    expect(slugColumnKnownMissing()).toBe(true);
    const writes = db.calls.filter((c) => c.op === 'update').length;
    await updatePage(db, 'u1', a.id, { title: 'x', config: withPublish(defaultConfig('puck-starter'), { slug: 'soon-live' }) });
    expect(db.calls.filter((c) => c.op === 'update').length).toBe(writes + 1); // one write, no retry loop
    expect(await getPublishedPage(db, 'soon-live')).toBeNull(); // no slug route yet, and no throw
  });
  it('resolves a published page by id OR slug; the id wins; unpublished and unknown are null', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input()); const b = await createPage(db, 'u2', input());
    await updatePage(db, 'u1', a.id, { published: true, config: withPublish(defaultConfig('puck-starter'), { slug: 'my-offer' }) });
    await updatePage(db, 'u2', b.id, { config: withPublish(defaultConfig('puck-starter'), { slug: 'hidden-draft' }) });
    expect((await getPublishedPage(db, 'my-offer')).id).toBe(a.id);
    expect((await getPublishedPage(db, 'MY-OFFER')).id).toBe(a.id);
    expect((await getPublishedPage(db, a.id)).id).toBe(a.id);
    expect(await getPublishedPage(db, 'hidden-draft')).toBeNull();
    expect(await getPublishedPage(db, 'nothing-here')).toBeNull();
    expect(await getPublishedPage(db, '../etc')).toBeNull();
    expect(await getPublishedPage(db, undefined)).toBeNull();
    expect((await getPublishedPage(db, a.id)).slug).toBe('my-offer'); // the claimed name rides along for the canonical link
  });
  it('leads and contact tokens are stored under the page id even when reached by link name', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input());
    await updatePage(db, 'u1', a.id, { published: true, config: withPublish(defaultConfig('puck-starter'), { slug: 'lead-page' }) });
    await submitLead(db, 'lead-page', null, { EMAIL: 'a@b.io' });
    expect(db.tables.landing_page_leads[0].page_id).toBe(a.id);
    expect(await getContactTokens(db, 'lead-page', 'abcdef123456')).toEqual({});
  });
});

describe('the claimed link name the owner routes return', () => {
  it('readClaimedSlug returns the name the database claimed, only for the owner, and withClaimedSlug adds it to the row as `slug`', async () => {
    const db = fakeDb(); const a = await createPage(db, 'u1', input());
    expect(await readClaimedSlug(db, 'u1', a.id)).toBe('');
    expect(withClaimedSlug({ id: a.id }, '')).toEqual({ id: a.id });
    await updatePage(db, 'u1', a.id, { config: withPublish(defaultConfig('puck-starter'), { slug: 'My-Pizza' }) });
    expect(await readClaimedSlug(db, 'u1', a.id)).toBe('my-pizza');
    expect(await readClaimedSlug(db, 'u2', a.id)).toBe('');
    expect(withClaimedSlug({ id: a.id }, 'my-pizza')).toEqual({ id: a.id, slug: 'my-pizza' });
    await updatePage(db, 'u1', a.id, { config: withPublish(defaultConfig('puck-starter'), { slug: '' }) });
    expect(await readClaimedSlug(db, 'u1', a.id)).toBe('');
  });
  it('fails soft before the migration: no claimed name, no throw, and the missing column is remembered', async () => {
    const db = fakeDb({ slugColumn: false }); const a = await createPage(db, 'u1', input());
    expect(await readClaimedSlug(db, 'u1', a.id)).toBe('');
    expect(slugColumnKnownMissing()).toBe(true);
    const reads = db.calls.length;
    expect(await readClaimedSlug(db, 'u1', a.id)).toBe('');
    expect(db.calls.length).toBe(reads); // remembered: no second failing query
  });
});

describe('slug helpers', () => {
  it('classifies database errors', () => {
    expect(isMissingSlugColumn({ code: '42703', message: 'column landing_pages.slug does not exist' })).toBe(true);
    expect(isMissingSlugColumn({ code: 'PGRST204', message: "Could not find the 'slug' column of 'landing_pages' in the schema cache" })).toBe(true);
    expect(isMissingSlugColumn({ code: '42703', message: 'column landing_pages.nope does not exist' })).toBe(false);
    expect(isMissingSlugColumn(null)).toBe(false);
    expect(isSlugConflict({ code: '23505', message: 'x' })).toBe(true);
    expect(isSlugConflict({ code: '42P01', message: 'relation missing' })).toBe(false);
  });
  it('slugOfConfig / slugKey / assertSlugAllowed', () => {
    expect(slugOfConfig({ publish: { slug: 'Good-One' } })).toBe('good-one');
    expect(slugOfConfig({ publish: { slug: 'api' } })).toBe('');
    expect(slugOfConfig({})).toBe('');
    expect(slugKey('Hello-World')).toBe('hello-world'); expect(slugKey('a')).toBe('');
    expect(assertSlugAllowed('')).toBe(''); expect(assertSlugAllowed(undefined)).toBe(''); expect(assertSlugAllowed('ok-name')).toBe('ok-name');
  });
});

describe('reserved words match the real routes (item 5)', () => {
  const root = path.resolve(__dirname, '../../../..');
  const topLevel = (dir) => fs.readdirSync(path.join(root, dir), { withFileTypes: true }).flatMap((d) => {
    if (!d.isDirectory()) return [];
    if (/^\(.+\)$/.test(d.name)) return topLevel(path.join(dir, d.name)); // route groups add no URL segment
    return /^[_[@]/.test(d.name) ? [] : [d.name];
  });
  it('every top-level route folder of app/ and public/ is unusable as a slug', () => {
    const names = [...new Set([...topLevel('app'), ...topLevel('public')])];
    expect(names.length).toBeGreaterThan(20);
    for (const n of names) expect({ n, ok: validateSlug(n).ok }).toEqual({ n, ok: false });
  });
  it('the database constraint lists exactly the same words', () => {
    const sql = fs.readFileSync(path.join(root, 'supabase/migrations/20261210000000_landing_page_publish.sql'), 'utf8');
    const block = /check \(slug is null or slug <> all \(array\[([\s\S]*?)\]\)\);/.exec(sql)[1];
    const words = [...block.matchAll(/'([^']+)'/g)].map((m) => m[1]);
    // words reserved by a later migration, which re-creates the constraint with the full list
    const NEWEST = ['smartwarmupai-app', 'smartwarmupai-help', 'smartsocial', 'smartsocial-demo', 'social', 'smartsales-ort', 'social-preview'];
    const NEWER = ['smartchat-demo']  // reserved by 20261224000000_reserve_smartchat_demo_slug.sql
    const OUTCOMES = ['outcomes', 'smartchat', 'smartviddownloader-help']; // reserved by 20261227000000_reserve_outcomes_slug.sql
    const TOP_LEVEL_08 = ['licenses', 'vendor']; // reserved by 20261228020000_reserve_licenses_vendor_slugs.sql
    const LEGAL = ['privacy', 'terms']; // reserved by 20261230000000_reserve_privacy_terms_slugs.sql
    const LATER = ['white-label', 'notifications', ...NEWEST, ...NEWER, ...OUTCOMES, ...TOP_LEVEL_08, ...LEGAL];
    expect([...words, ...LATER].sort()).toEqual([...RESERVED_SLUGS].sort());
    // the newest migration carries the full list; the ones before it have no 'privacy' or 'terms'
    const legalSql = fs.readFileSync(path.join(root, 'supabase/migrations/20261230000000_reserve_privacy_terms_slugs.sql'), 'utf8');
    const legalBlock = /check \(slug is null or slug <> all \(array\[([\s\S]*?)\]\)\);/.exec(legalSql)[1];
    expect([...legalBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()).toEqual([...RESERVED_SLUGS].sort());
    const BEFORE_LEGAL = RESERVED_SLUGS.filter((w) => !LEGAL.includes(w));
    // the white-label migration carried the list minus 'notifications'; the newest one carries the full list
    const wl = fs.readFileSync(path.join(root, 'supabase/migrations/20261215000000_reserve_white_label_slug.sql'), 'utf8');
    const wlBlock = /check \(slug is null or slug <> all \(array\[([\s\S]*?)\]\)\);/.exec(wl)[1];
    expect([...wlBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()).toEqual(BEFORE_LEGAL.filter((w) => w !== 'notifications' && !NEWEST.includes(w) && !NEWER.includes(w) && !OUTCOMES.includes(w) && !TOP_LEVEL_08.includes(w)).sort());
    const later = fs.readFileSync(path.join(root, 'supabase/migrations/20261217000000_reserve_notifications_slug.sql'), 'utf8');
    const laterBlock = /check \(slug is null or slug <> all \(array\[([\s\S]*?)\]\)\);/.exec(later)[1];
    expect([...laterBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()).toEqual(BEFORE_LEGAL.filter((w) => !NEWEST.includes(w) && !NEWER.includes(w) && !OUTCOMES.includes(w) && !TOP_LEVEL_08.includes(w)).sort());
    const prev = fs.readFileSync(path.join(root, 'supabase/migrations/20261218000000_reserve_smartwarmupai_smartsocial_slugs.sql'), 'utf8');
    const prevBlock = /check \(slug is null or slug <> all \(array\[([\s\S]*?)\]\)\);/.exec(prev)[1];
    expect([...prevBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()).toEqual(BEFORE_LEGAL.filter((w) => !NEWER.includes(w) && !OUTCOMES.includes(w) && !TOP_LEVEL_08.includes(w)).sort());
    // the smartchat-demo migration carries the list minus the outcomes word
    const newest = fs.readFileSync(path.join(root, 'supabase/migrations/20261224000000_reserve_smartchat_demo_slug.sql'), 'utf8');
    const newestBlock = /check \(slug is null or slug <> all \(array\[([\s\S]*?)\]\)\);/.exec(newest)[1];
    expect([...newestBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()).toEqual(BEFORE_LEGAL.filter((w) => !OUTCOMES.includes(w) && !TOP_LEVEL_08.includes(w)).sort());
    // the outcomes migration carries the list minus the two routes added on main afterwards
    const outcomesSql = fs.readFileSync(path.join(root, 'supabase/migrations/20261227000000_reserve_outcomes_slug.sql'), 'utf8');
    const outcomesBlock = /check \(slug is null or slug <> all \(array\[([\s\S]*?)\]\)\);/.exec(outcomesSql)[1];
    expect([...outcomesBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()).toEqual(BEFORE_LEGAL.filter((w) => !TOP_LEVEL_08.includes(w)).sort());
    // the licenses and vendor migration has no legal pages yet
    const last = fs.readFileSync(path.join(root, 'supabase/migrations/20261228020000_reserve_licenses_vendor_slugs.sql'), 'utf8');
    const lastBlock = /check \(slug is null or slug <> all \(array\[([\s\S]*?)\]\)\);/.exec(last)[1];
    expect([...lastBlock.matchAll(/'([^']+)'/g)].map((m) => m[1]).sort()).toEqual([...BEFORE_LEGAL].sort());
    const backfill = /w\.want <> all \(array\[([\s\S]*?)\]\);/.exec(sql)[1];
    expect([...backfill.matchAll(/'([^']+)'/g)].map((m) => m[1]).concat(LATER).sort()).toEqual([...RESERVED_SLUGS].sort());
  });
});

describe('public access (VP-106..113)', () => {
  const setup = async (publish, { published = true, owner = 'owner1' } = {}) => {
    const db = fakeDb(); const a = await createPage(db, owner, input());
    await updatePage(db, owner, a.id, { published, config: withPublish(defaultConfig('puck-starter'), publish) });
    return { db, id: a.id };
  };
  it('a public live page is allowed for anyone', async () => {
    const { db, id } = await setup({});
    expect(await loadPublicPage(db, id)).toMatchObject({ decision: { allowed: true, status: 200 }, isOwner: false });
  });
  it('the signed-in owner is recognised on a LIVE page too (their visits are not counted); a stranger is not', async () => {
    const { db, id } = await setup({});
    expect(await loadPublicPage(db, id, 'owner1')).toMatchObject({ decision: { allowed: true }, isOwner: true });
    expect(await loadPublicPage(db, id, 'stranger')).toMatchObject({ decision: { allowed: true }, isOwner: false });
  });
  it('private: 404 for anonymous and other users, visible to the signed-in owner', async () => {
    const { db, id } = await setup({ visibility: 'private' });
    expect((await loadPublicPage(db, id, null)).decision).toMatchObject({ allowed: false, status: 404, reason: 'private' });
    expect((await loadPublicPage(db, id, 'stranger')).decision.allowed).toBe(false);
    const owner = await loadPublicPage(db, id, 'owner1');
    expect(owner.decision.allowed).toBe(true); expect(owner.isOwner).toBe(true);
    expect(await isPageOwner(db, id, 'stranger')).toBe(false);
  });
  it('unlisted is reachable', async () => {
    const { db, id } = await setup({ visibility: 'unlisted' });
    expect((await loadPublicPage(db, id)).decision).toMatchObject({ allowed: true, reason: 'unlisted' });
  });
  it('scheduled: not live yet for visitors, open to the owner; the not-found screen can explain it', async () => {
    const { db, id } = await setup({ publishAt: iso(30), timeZone: 'UTC' });
    expect((await loadPublicPage(db, id)).decision).toMatchObject({ allowed: false, status: 404, reason: 'scheduled' });
    expect((await loadPublicPage(db, id, 'owner1')).decision.allowed).toBe(true);
    expect((await explainUnavailable(db, id)).reason).toBe('scheduled');
  });
  it('expired: gone for visitors with the owner message or https link; the screen can explain it', async () => {
    const { db, id } = await setup({ publishAt: iso(-30), expiresAt: iso(-5), expiredMessage: 'This offer has ended', expiredUrl: 'https://shop.example/next' });
    expect((await loadPublicPage(db, id)).decision).toMatchObject({ allowed: false, status: 410, reason: 'expired', fallbackUrl: 'https://shop.example/next' });
    expect(await explainUnavailable(db, id)).toEqual({ reason: 'expired', message: 'This offer has ended' });
  });
  it('private, unpublished and unknown pages are explained as nothing (a plain 404)', async () => {
    const priv = await setup({ visibility: 'private' }); const draft = await setup({}, { published: false });
    expect(await explainUnavailable(priv.db, priv.id)).toEqual({ reason: '', message: '' });
    expect(await explainUnavailable(draft.db, draft.id)).toEqual({ reason: '', message: '' });
    expect(await explainUnavailable(draft.db, 'nope-nope')).toEqual({ reason: '', message: '' });
    expect((await loadPublicPage(draft.db, draft.id, 'owner1')).decision.allowed).toBe(false);
  });
  it('is found by custom link name as well', async () => {
    const { db, id } = await setup({ slug: 'summer-sale' });
    const r = await loadPublicPage(db, 'summer-sale');
    expect(r.page.id).toBe(id); expect(r.decision.allowed).toBe(true);
  });
});

describe('embedding origins (VP-110)', () => {
  const setup = async (publish) => { const db = fakeDb(); const a = await createPage(db, 'o', input()); await updatePage(db, 'o', a.id, { published: true, config: withPublish(defaultConfig('puck-starter'), publish) }); return { db, id: a.id }; };
  it('lists the saved origins plus the app itself when embedding is restricted', async () => {
    const { db, id } = await setup({ embedAnywhere: false, embedOrigins: ['https://partner.example', 'https://b.example'] });
    expect(await frameAncestorsFor(db, id)).toBe("'self' https://partner.example https://b.example");
  });
  it('no restriction ("") when anyone may embed, and for unknown pages', async () => {
    const { db, id } = await setup({});
    expect(await frameAncestorsFor(db, id)).toBe('');
    expect(await frameAncestorsFor(db, 'missing-page')).toBe('');
  });
  it('a private page may only be framed by the app itself', async () => {
    const { db, id } = await setup({ visibility: 'private' });
    expect(await frameAncestorsFor(db, id)).toBe("'self'");
  });
  it('middleware helpers: page key, framed load, directive merge, fail-open lookup', async () => {
    expect(pageKeyOf('/p/my-page')).toBe('my-page'); expect(pageKeyOf('/p/my-page/')).toBe('my-page'); expect(pageKeyOf('/p/a/b')).toBe(''); expect(pageKeyOf('/studio')).toBe(''); expect(pageKeyOf('/p/%E0%A4%A')).toBe('');
    const h = (v) => new Headers(v);
    expect(isFramedLoad(h({}), new URLSearchParams('embed=1'))).toBe(true);
    expect(isFramedLoad(h({ 'sec-fetch-dest': 'iframe' }), new URLSearchParams())).toBe(true);
    expect(isFramedLoad(h({ 'sec-fetch-dest': 'document' }), new URLSearchParams())).toBe(false);
    const csp = "default-src 'self'; frame-src 'self'";
    expect(withFrameAncestors(csp, "'self' https://partner.example")).toBe("default-src 'self'; frame-src 'self'; frame-ancestors 'self' https://partner.example");
    expect(withFrameAncestors(csp, '')).toBe(csp);
    expect(withFrameAncestors(csp, "x; script-src *")).toBe(csp); // cannot break out of the directive
    expect(withFrameAncestors("a; frame-ancestors 'none'", "'self'")).toBe("a; frame-ancestors 'self'");
    const ok = async () => ({ ok: true, json: async () => ({ frameAncestors: "'self' https://p.example" }) });
    expect(await frameAncestorsLookup('http://x', 'k', ok)).toBe("'self' https://p.example");
    expect(await frameAncestorsLookup('http://x', 'k', async () => { throw new Error('down'); })).toBe('');
    expect(await frameAncestorsLookup('http://x', 'k', async () => ({ ok: false }))).toBe('');
  });
});
