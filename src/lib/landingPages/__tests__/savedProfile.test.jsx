// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';

vi.hoisted(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
vi.mock('next/headers', () => ({ headers: async () => new Headers({ host: 'localhost:3111' }) }));
vi.mock('next/navigation', () => ({ notFound: () => { throw new Error('NOT_FOUND'); }, redirect: () => { throw new Error('REDIRECT'); } }));
vi.mock('@/src/lib/landingPages/server/http', () => ({ signedInUser: async () => null }));
const dbHolder = vi.hoisted(() => ({ db: null }));
vi.mock('@/lib/supabase', () => ({ createServerClient: () => dbHolder.db }));

import { renderToString } from 'react-dom/server';
import { sanitizeSavedProfile, savedProfileOf, safeProfileUrl, SAVED_PROFILE_MAX_BYTES } from '../enhance/savedProfile.js';
import { normalizeDiscovery, approveProfile, setTestimonialPermission, editBusinessField, publishable, mergeRefresh } from '../enhance/businessProfile.js';
import { sanitizeConfig, defaultConfig } from '../templates.js';
import { makeSavedTemplate, TEMPLATE_LEAVES_OUT, scrubPrivate } from '../enhance/library.js';
import { createPage, updatePage, getOwnedPage, getPublishedPage, publicRow, HttpError } from '../server/pages.js';
import { assertPublishable } from '../server/publishGate.js';
import { checkPage, importsOnPage } from '../enhance/qualityGate.js';
import { loadPublicPage } from '../server/publicAccess.js';

const IMG = 'https://img.test/';
const raw = (extra = {}) => ({
  discoveredAssets: [
    { url: IMG + 'logo.png', category: 'logo', isSiteLogo: true }, { url: IMG + 'dish.jpg', category: 'product', altText: 'Pasta dish', contextText: 'Served daily' },
    { url: IMG + 'room.jpg', category: 'storefront' }, { url: 'https://stock.example/people.jpg', category: 'team' },
  ],
  businessProfile: {
    name: 'Disc Bistro', tagline: 'Handmade pasta', description: 'A family kitchen.', industry: 'restaurant', phone: '+1 555 010 2030', email: 'hello@disc-bistro.test', address: '12 Market Street', hours: 'Tue-Sun',
    products: [{ name: 'Pasta box', price: 24, currency: 'USD', image: IMG + 'pasta.jpg' }, { name: 'Sauce jar' }], services: [{ name: 'Catering', description: 'Events', image: IMG + 'c.jpg' }],
    offers: [{ name: 'Spring menu', endsAt: '2030-03-01' }], faqs: [{ q: 'Walk-ins?', a: 'Yes.' }], testimonials: [{ quote: 'Best pasta in Austin.', by: 'Maya C.' }, { quote: 'Lovely staff.' }],
    locations: [{ name: 'Downtown', address: '12 Market Street', phone: '555 010 2030' }], colors: ['#3a2418', '#C0392B'], fonts: ['Playfair Display'],
  },
  ...extra,
});
const reviewed = () => {
  let p = normalizeDiscovery(raw(), { websiteUrl: 'https://disc-bistro.test', now: '2026-12-01T00:00:00.000Z' });
  p = approveProfile(p, ['business.name', 'business.phone', ...p.services.map((s) => s.id), ...p.assets.filter((a) => /logo|dish/.test(a.url)).map((a) => a.id), p.testimonials[0].id]);
  p = setTestimonialPermission(p, p.testimonials[0].id, true);
  p.assets = p.assets.map((a) => (/people/.test(a.url) ? { ...a, rights: 'third_party' } : /room/.test(a.url) ? { ...a, rights: 'rejected', rejected: true, approved: false } : { ...a, rights: 'owned' }));
  p = editBusinessField(p, 'tagline', 'My own tagline');
  return { ...p, revision: 3, brand: { ...p.brand, tone: 'friendly' } };
};
const keysOf = (o) => Object.keys(o).sort();

describe('sanitizeSavedProfile', () => {
  it('keeps a reviewed profile whole: facts, approvals, rights, permissions, manual edits, revision, brand', () => {
    const p = reviewed();
    const s = sanitizeSavedProfile(p);
    expect(s.revision).toBe(3);
    expect(s.website).toBe('https://disc-bistro.test');
    expect(s.business.name.value).toBe('Disc Bistro');
    expect(s.business.tagline).toMatchObject({ value: 'My own tagline', method: 'manual' });
    expect(s.business.phone.value).toBe('+1 555 010 2030');
    expect(s.business.email.value).toBe('hello@disc-bistro.test');
    expect(s.approvedFields).toEqual(p.approvedFields);
    expect(s.manual).toEqual({ 'business.tagline': true });
    expect(s.testimonials[0]).toMatchObject({ approved: true, permission: 'granted' });
    expect(s.testimonials[1]).toMatchObject({ approved: false, permission: 'unconfirmed' });
    expect(s.services.every((x) => x.approved)).toBe(true);
    const by = (re) => s.assets.find((a) => re.test(a.url));
    expect(by(/logo/)).toMatchObject({ rights: 'owned', approved: true, isSiteLogo: true, category: 'logo' });
    expect(by(/dish/)).toMatchObject({ rights: 'owned', approved: true, alt: 'Pasta dish', context: 'Served daily' });
    expect(by(/people/)).toMatchObject({ rights: 'third_party', approved: false });
    expect(by(/room/)).toMatchObject({ rights: 'rejected', rejected: true, approved: false });
    expect(s.products.find((x) => x.name === 'Pasta box')).toMatchObject({ price: 24, currency: 'USD' });
    expect(s.products.find((x) => x.name === 'Sauce jar').price).toBeNull();
    expect(s.offers[0]).toMatchObject({ endsAt: '2030-03-01', validity: 'dated' });
    expect(s.brand).toMatchObject({ colors: ['#3a2418', '#c0392b'], fonts: ['Playfair Display'], tone: 'friendly' });
    // what the editor needs to carry on working with it is exactly what it had
    expect(publishable(s).assets.map((a) => a.url).sort()).toEqual(publishable(p).assets.map((a) => a.url).sort());
    expect(publishable(s).testimonials).toHaveLength(1);
    expect(s.coverage).toMatchObject({ assets: 6, products: 2, services: 1, testimonials: 2 });
  });

  it('is idempotent: sanitize(sanitize(x)) equals sanitize(x)', () => {
    const once = sanitizeSavedProfile(reviewed());
    expect(sanitizeSavedProfile(once)).toEqual(once);
    expect(JSON.parse(JSON.stringify(sanitizeSavedProfile(once)))).toEqual(JSON.parse(JSON.stringify(once)));
    const rich = sanitizeSavedProfile({ ...reviewed(), brand: { colors: ['#fff'], fonts: ['a', 'a'], tone: { tone: 'calm', kind: 'inferred', evidence: 4, note: 'x'.repeat(500), extra: 1 }, logoId: 'a b!c' } });
    expect(sanitizeSavedProfile(rich)).toEqual(rich);
  });

  it('is idempotent after the size cap trimmed it, and after a refresh merge', () => {
    const big = reviewed();
    big.assets = Array.from({ length: 120 }, (_, i) => ({ ...big.assets[1], id: `a-${i}`, url: `${IMG}p${i}.jpg`, key: `k${i}`, alt: 'x'.repeat(160), context: 'y'.repeat(240), approved: i < 3, rights: i < 3 ? 'owned' : 'unreviewed' }));
    const once = sanitizeSavedProfile(big);
    expect(sanitizeSavedProfile(once)).toEqual(once);
    const merged = mergeRefresh(once, normalizeDiscovery(raw(), { websiteUrl: 'https://disc-bistro.test' }));
    const m = sanitizeSavedProfile(merged);
    expect(sanitizeSavedProfile(m)).toEqual(m);
    expect(m.revision).toBe(once.revision + 1);
  });

  it('rebuilds from allow-listed shapes: unknown keys are dropped at every level', () => {
    const p = reviewed();
    p.evil = { x: 1 }; p.__proto__ = { polluted: true }; p.business.name.extra = 'x'; p.business.secretNotes = 'x';
    p.assets[0].apiKey = 'sk-1'; p.assets[0].provenance.token = 't'; p.testimonials[0].privateNote = 'n'; p.products[0].cost = 5; p.brand.secret = 's';
    const s = sanitizeSavedProfile(p);
    expect(keysOf(s)).toEqual(['approvedExtras', 'approvedFields', 'assets', 'brand', 'business', 'contacts', 'coverage', 'ctas', 'discoveredAt', 'dismissed', 'events', 'extras', 'faqs', 'headlines', 'id', 'industryHints', 'jobId', 'locationId', 'locations', 'manual', 'offers', 'openQuestions', 'ownConfirmed', 'products', 'ratings', 'revision', 'schemaVersion', 'scope', 'sellingPoints', 'services', 'socialProfiles', 'team', 'testimonials', 'videos', 'warnings', 'website']);
    expect(keysOf(s.business)).toEqual(['address', 'description', 'email', 'hours', 'industry', 'name', 'phone', 'tagline']);
    expect(keysOf(s.business.name)).toEqual(['confidence', 'kind', 'method', 'observedAt', 'sourceUrl', 'value']);
    expect(keysOf(s.brand)).toEqual(['colors', 'fonts', 'logoId', 'tone']);
    expect(JSON.stringify(s)).not.toMatch(/sk-1|polluted|privateNote|secretNotes|"cost"/);
    expect({}.polluted).toBeUndefined();
  });

  it('only keeps https addresses without credentials or secrets', () => {
    expect(safeProfileUrl('https://a.test/x.jpg')).toBe('https://a.test/x.jpg');
    ['http://a.test/x.jpg', 'javascript:alert(1)', 'data:image/png;base64,AAAA', 'https://user:pw@a.test/x.jpg', 'https://a.test/x.jpg?token=abc', 'https://a.test/x.jpg?v=1&api_key=zzz', '//a.test/x.jpg', 'https://a.test/' + 'x'.repeat(2100), 5, null, {}].forEach((u) => expect(safeProfileUrl(u)).toBe(''));
    const p = reviewed();
    p.assets.push({ ...p.assets[0], id: 'h', url: 'http://insecure.test/a.jpg' }, { ...p.assets[0], id: 'j', url: 'javascript:alert(1)' }, { ...p.assets[0], id: 'c', url: 'https://u:p@cdn.test/a.jpg' }, { ...p.assets[0], id: 't', url: 'https://cdn.test/a.jpg?access_token=1' });
    p.products[0].image = 'http://x.test/i.jpg'; p.products[0].images = ['http://x.test/i.jpg']; p.products[0].buyUrl = 'https://shop.test/buy?secret=1'; p.services[0].url = 'https://ok.test/s';
    p.business.name.sourceUrl = 'ftp://x.test'; p.testimonials[0].provenance.sourceUrl = 'https://me:pw@x.test/';
    const s = sanitizeSavedProfile(p);
    expect(s.assets.map((a) => a.url).every((u) => /^https:\/\/(img\.test|stock\.example)\//.test(u))).toBe(true);
    expect(s.products[0]).toMatchObject({ image: '', buyUrl: '' });
    expect(s.services[0].url).toBe('https://ok.test/s');
    expect(s.business.name.sourceUrl).toBe('');
    expect(s.testimonials[0].provenance.sourceUrl).toBe('');
    expect(JSON.stringify(s)).not.toMatch(/http:|javascript:|u:p@|me:pw|token=|secret=|api_key/);
  });

  it('turns a website that is not public (or has credentials) into nothing, and an http one into https', () => {
    expect(sanitizeSavedProfile({ ...reviewed(), website: 'http://192.168.1.5/admin' }).website).toBe('');
    expect(sanitizeSavedProfile({ ...reviewed(), website: 'https://u:p@x.test' }).website).toBe('');
    expect(sanitizeSavedProfile({ ...reviewed(), website: 'http://disc-bistro.test/menu' }).website).toBe('https://disc-bistro.test/menu');
    expect(sanitizeSavedProfile({ ...reviewed(), website: { evil: 1 } }).website).toBe('');
  });

  it('never throws on hostile input and never keeps more than the limits', () => {
    const hostile = [null, undefined, 'x', 5, [], [[]], () => 1, true, { revision: 'NaN' }, { products: 'no', assets: 7, business: [], brand: 'x', manual: [] }, { website: 'https://a.test', assets: [null, 1, 'x', [], { url: {} }] }, JSON.parse('{"__proto__":{"a":1},"website":"https://a.test"}')];
    hostile.forEach((h) => { expect(() => sanitizeSavedProfile(h)).not.toThrow(); const s = sanitizeSavedProfile(h); expect(s === null || typeof s === 'object').toBe(true); });
    expect(sanitizeSavedProfile({ revision: 'NaN' })).toBeNull();
    expect(sanitizeSavedProfile(null)).toBeNull();
    const flood = { website: 'https://a.test', business: { name: { value: 'N'.repeat(100000) }, email: { value: 'not an email' }, phone: { value: 'call me maybe' } }, products: Array.from({ length: 5000 }, (_, i) => ({ name: `p${i}`, description: 'd'.repeat(5000) })), assets: Array.from({ length: 5000 }, (_, i) => ({ url: `https://a.test/${i}.jpg`, alt: 'a'.repeat(5000) })), manual: Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`products.p${i}`, true])), warnings: Array.from({ length: 500 }, () => 'w'.repeat(900)), approvedFields: Array.from({ length: 900 }, (_, i) => `business.x${i}`), brand: { colors: Array.from({ length: 900 }, (_, i) => `#${(i % 4096).toString(16).padStart(6, '0')}`), fonts: Array.from({ length: 900 }, (_, i) => `f${i}`) } };
    const s = sanitizeSavedProfile(flood);
    expect(s.business.name.value).toHaveLength(120);
    expect(s.business.email).toBeNull(); expect(s.business.phone).toBeNull();
    expect(s.products.length).toBeLessThanOrEqual(40); expect(s.assets.length).toBeLessThanOrEqual(120);
    expect(Object.keys(s.manual).length).toBeLessThanOrEqual(200); expect(s.warnings.length).toBeLessThanOrEqual(10);
    expect(s.brand.colors.length).toBeLessThanOrEqual(8); expect(s.brand.fonts.length).toBeLessThanOrEqual(6); expect(s.approvedFields).toEqual([]);
    expect(JSON.stringify(s).length).toBeLessThanOrEqual(SAVED_PROFILE_MAX_BYTES);
  });

  it('caps the size at 60 KB by dropping unapproved items first, never the owner\'s approved or rejected decisions', () => {
    const p = reviewed();
    const fat = (i, extra) => ({ ...p.assets[1], id: `a-fat-${i}`, url: `${IMG}fat${i}.jpg`, alt: 'x'.repeat(160), context: 'y'.repeat(240), ...extra });
    p.assets = [...p.assets, ...Array.from({ length: 60 }, (_, i) => fat(i, { approved: false, rights: 'unreviewed' }))];
    p.faqs = Array.from({ length: 20 }, (_, i) => ({ id: `faq-${i}`, q: `Question ${i}?`, a: 'a'.repeat(600), approved: false, source: 'site' }));
    p.products = Array.from({ length: 40 }, (_, i) => ({ id: `prod-${i}`, name: `Product ${i}`, description: 'd'.repeat(400), approved: false, price: 1, currency: 'USD' }));
    expect(JSON.stringify(p).length).toBeGreaterThan(SAVED_PROFILE_MAX_BYTES);
    const s = sanitizeSavedProfile(p);
    expect(JSON.stringify(s).length).toBeLessThanOrEqual(SAVED_PROFILE_MAX_BYTES);
    expect(s.assets.find((a) => /logo/.test(a.url))).toMatchObject({ approved: true, rights: 'owned' });
    expect(s.assets.find((a) => /room/.test(a.url))).toMatchObject({ rejected: true });
    expect(s.testimonials[0]).toMatchObject({ approved: true, permission: 'granted' });
    expect(s.business.name.value).toBe('Disc Bistro');
    expect(s.coverage.assets).toBe(s.assets.length);
    // a profile made only of approved items is also trimmed instead of rejected
    const allApproved = { ...p, assets: p.assets.map((a) => ({ ...a, approved: true, rights: 'owned', rejected: false })), faqs: p.faqs.map((f) => ({ ...f, approved: true })), products: p.products.map((x) => ({ ...x, approved: true })) };
    const t = sanitizeSavedProfile(allApproved);
    expect(JSON.stringify(t).length).toBeLessThanOrEqual(SAVED_PROFILE_MAX_BYTES);
    expect(t.business.name.value).toBe('Disc Bistro');
  });

  it('keeps the revision a whole number that never goes below the one already saved', () => {
    expect(sanitizeSavedProfile({ ...reviewed(), revision: 2.9 }).revision).toBe(2);
    expect(sanitizeSavedProfile({ ...reviewed(), revision: -4 }).revision).toBe(0);
    expect(sanitizeSavedProfile({ ...reviewed(), revision: 'abc' }).revision).toBe(0);
    expect(sanitizeSavedProfile({ ...reviewed(), revision: 2 }, { minRevision: 7 }).revision).toBe(7);
    expect(sanitizeSavedProfile({ ...reviewed(), revision: 9 }, { minRevision: 7 }).revision).toBe(9);
    expect(sanitizeSavedProfile({ ...reviewed(), revision: 1e12 }).revision).toBe(1_000_000);
  });

  it('never stores anything marked private; a rejected picture keeps only the decision, not the text around it', () => {
    const p = reviewed();
    p.assets.push({ ...p.assets[0], id: 'priv', url: IMG + 'secret-plans.jpg', private: true }, { ...p.assets[0], id: 'priv2', url: IMG + 'x.jpg', visibility: 'private' });
    p.testimonials.push({ id: 'q-priv', quote: 'PRIVATE QUOTE', isPrivate: true }); p.faqs.push({ id: 'f-priv', q: 'Q?', a: 'A', rejectedReason: 'private' });
    p.assets.find((a) => /room/.test(a.url)).alt = 'ROOM ALT'; p.assets.find((a) => /room/.test(a.url)).context = 'ROOM CONTEXT';
    const s = sanitizeSavedProfile(p);
    expect(JSON.stringify(s)).not.toMatch(/secret-plans|PRIVATE QUOTE|x\.jpg|ROOM ALT|ROOM CONTEXT/);
    expect(s.assets.find((a) => /room/.test(a.url))).toMatchObject({ rejected: true, rights: 'rejected', approved: false, alt: '', context: '' });
  });

  it('a rejected or broken item can never be approved', () => {
    const p = reviewed();
    p.assets[0].rejected = true; p.assets[0].approved = true; p.assets[1].broken = true; p.assets[1].approved = true; p.services[0].rejected = true; p.services[0].approved = true;
    const s = sanitizeSavedProfile(p);
    expect(s.assets[0].approved).toBe(false); expect(s.assets[1].approved).toBe(false); expect(s.services[0].approved).toBe(false);
    expect(publishable(s).assets).toHaveLength(0);
  });

  it('only an explicit "granted" lets a quote through; unknown permissions become unconfirmed', () => {
    const p = reviewed();
    p.testimonials[0].permission = 'GRANTED'; p.testimonials[1].permission = { granted: true };
    const s = sanitizeSavedProfile(p);
    expect(s.testimonials.map((t) => t.permission)).toEqual(['unconfirmed', 'unconfirmed']);
    expect(publishable(s).testimonials).toHaveLength(0);
  });

  it('savedProfileOf reads the new key and the object an older editor left on imports.profile', () => {
    expect(savedProfileOf({ businessProfile: { a: 1 } })).toEqual({ a: 1 });
    expect(savedProfileOf({ imports: { profile: { b: 2 } } })).toEqual({ b: 2 });
    expect(savedProfileOf({ imports: [{ url: 'https://a.test/a.png' }] })).toBeNull();
    expect(savedProfileOf(null)).toBeNull();
  });
});

describe('config.businessProfile (sanitizeConfig)', () => {
  const base = () => defaultConfig('puck-starter');
  it('persists the profile under its own key and leaves config.imports as the asset list', () => {
    const cfg = sanitizeConfig({ ...base(), imports: [{ path: 'x#src', type: 'image', rights: 'owned', url: 'https://cdn.test/a.png' }], businessProfile: reviewed() });
    expect(cfg.imports).toEqual([{ path: 'x#src', type: 'image', rights: 'owned', url: 'https://cdn.test/a.png' }]);
    expect(cfg.businessProfile.business.name.value).toBe('Disc Bistro');
    expect(sanitizeConfig(cfg)).toEqual(cfg);
  });
  it('profileRevision is the largest of the page revision and the profile revision', () => {
    expect(sanitizeConfig({ ...base(), businessProfile: { ...reviewed(), revision: 4 }, profileRevision: 2 }).profileRevision).toBe(4);
    expect(sanitizeConfig({ ...base(), businessProfile: { ...reviewed(), revision: 1 }, profileRevision: 6 }).profileRevision).toBe(6);
    expect(sanitizeConfig({ ...base() }).profileRevision).toBeUndefined();
  });
  it('accepts the object an older editor sent on imports.profile, without turning imports into anything but a list', () => {
    const cfg = sanitizeConfig({ ...base(), imports: { profile: reviewed() } });
    expect(cfg.imports).toEqual([]);
    expect(cfg.businessProfile.business.name.value).toBe('Disc Bistro');
  });
  it('drops junk and an explicit null', () => {
    expect(sanitizeConfig({ ...base(), businessProfile: 'x' }).businessProfile).toBeUndefined();
    expect(sanitizeConfig({ ...base(), businessProfile: null }).businessProfile).toBeUndefined();
  });
});

// ---------------------------------------------------------------- server data layer
function fakeDb() {
  const tables = { landing_pages: [], landing_page_contacts: [], landing_page_leads: [] };
  const builder = (name) => {
    let op = 'select'; let payload = null; let single = false; let maybe = false; const filters = [];
    const run = () => {
      let out = tables[name].filter((r) => filters.every(([k, v]) => r[k] === v));
      if (op === 'insert') { const made = (Array.isArray(payload) ? payload : [payload]).map((p) => ({ view_count: 0, created_at: 'now', updated_at: 'now', ...p })); tables[name].push(...made); out = made; }
      if (op === 'update') out.forEach((r) => Object.assign(r, payload));
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null };
      return { data: out, error: null };
    };
    const api = {
      select: () => api, order: () => api, limit: () => api,
      insert: (p) => { op = 'insert'; payload = p; return api; }, update: (p) => { op = 'update'; payload = p; return api; },
      eq: (k, v) => { filters.push([k, v]); return api; },
      single: () => { single = true; return Promise.resolve(run()); }, maybeSingle: () => { maybe = true; return Promise.resolve(run()); },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  return { tables, from: builder, rpc: async () => ({ data: null, error: null }) };
}
const input = (config) => ({ title: 'Demo', videoUrl: 'https://cdn.x.io/v.mp4', config });
const rejects = async (p, status, code) => { try { await p; } catch (e) { expect(e).toBeInstanceOf(HttpError); expect(e.status).toBe(status); if (code) expect(e.code).toBe(code); return e; } throw new Error('expected to reject'); };

describe('the saved profile survives a save and a reload (server data layer)', () => {
  it('updatePage -> getOwnedPage returns the same profile', async () => {
    const db = fakeDb();
    const page = await createPage(db, 'user_a', input(defaultConfig('puck-starter')));
    const profile = reviewed();
    const saved = await updatePage(db, 'user_a', page.id, { config: { ...page.config, businessProfile: profile } });
    const again = await getOwnedPage(db, 'user_a', page.id);
    expect(again.config.businessProfile).toEqual(sanitizeSavedProfile(profile));
    expect(again.config.businessProfile.testimonials[0]).toMatchObject({ permission: 'granted', approved: true });
    expect(again.config.businessProfile.website).toBe('https://disc-bistro.test');
    expect(again.config.profileRevision).toBe(3);
    expect(saved.config.businessProfile.revision).toBe(3);
    expect(Array.isArray(again.config.imports)).toBe(true);
  });
  it('a page created from a website (the picker) is stored with its profile', async () => {
    const db = fakeDb();
    const page = await createPage(db, 'user_a', input({ ...defaultConfig('puck-starter'), businessProfile: reviewed() }));
    expect((await getOwnedPage(db, 'user_a', page.id)).config.businessProfile.business.name.value).toBe('Disc Bistro');
  });
  it('a save that does not mention the profile keeps it; an explicit null removes it; the revision never goes down', async () => {
    const db = fakeDb();
    const page = await createPage(db, 'user_a', input({ ...defaultConfig('puck-starter'), businessProfile: reviewed() }));
    const { businessProfile: _drop, ...without } = page.config; void _drop;
    const kept = await updatePage(db, 'user_a', page.id, { config: { ...without, headline: 'New headline' } });
    expect(kept.config.businessProfile.business.name.value).toBe('Disc Bistro');
    const lower = await updatePage(db, 'user_a', page.id, { config: { ...without, businessProfile: { ...reviewed(), revision: 1 } } });
    expect(lower.config.businessProfile.revision).toBe(3);
    expect(lower.config.profileRevision).toBe(3);
    const up = await updatePage(db, 'user_a', page.id, { config: { ...without, businessProfile: { ...reviewed(), revision: 5 } } });
    expect(up.config.profileRevision).toBe(5);
    const gone = await updatePage(db, 'user_a', page.id, { config: { ...without, businessProfile: null } });
    expect(gone.config.businessProfile).toBeUndefined();
  });
  it('is owner-private: another user cannot read or replace it', async () => {
    const db = fakeDb();
    const page = await createPage(db, 'user_a', input({ ...defaultConfig('puck-starter'), businessProfile: reviewed() }));
    await rejects(getOwnedPage(db, 'user_b', page.id), 404);
    await rejects(updatePage(db, 'user_b', page.id, { config: { ...page.config, businessProfile: null } }), 404);
    expect((await getOwnedPage(db, 'user_a', page.id)).config.businessProfile).toBeTruthy();
  });
  it('an older editor that still sends imports.profile gets it saved', async () => {
    const db = fakeDb();
    const page = await createPage(db, 'user_a', input(defaultConfig('puck-starter')));
    const saved = await updatePage(db, 'user_a', page.id, { config: { ...page.config, imports: { profile: reviewed() } } });
    expect(saved.config.businessProfile.business.name.value).toBe('Disc Bistro');
    expect(saved.config.imports).toEqual([]);
  });
});

describe('the profile is never public', () => {
  const MARKS = ['Disc Bistro', 'private@leak.test', '555 010 9999', 'LEAKMARK-QUOTE', 'LEAKMARK-FAQ', 'leakmark-asset', 'Unapproved Service'];
  const leaky = () => {
    let p = normalizeDiscovery({ businessProfile: { name: 'Disc Bistro', phone: '+1 555 010 9999', email: 'private@leak.test', testimonials: [{ quote: 'LEAKMARK-QUOTE' }], faqs: [{ q: 'LEAKMARK-FAQ?', a: 'a' }], services: [{ name: 'Unapproved Service' }] }, discoveredAssets: [{ url: 'https://stock.example/leakmark-asset.jpg', category: 'product' }] }, { websiteUrl: 'https://leak.test' });
    p = { ...p, revision: 2 };
    return p;
  };
  const seedPublished = async (db) => {
    const page = await createPage(db, 'user_a', input({ ...defaultConfig('puck-starter'), businessProfile: leaky(), imports: [{ path: 'x#src', rights: 'unreviewed', url: 'https://stock.example/leakmark-asset.jpg', fact: { value: 'Disc Bistro' } }] }));
    db.tables.landing_pages.find((r) => r.id === page.id).published = true;
    return page;
  };
  it('getPublishedPage and publicRow carry neither businessProfile nor the imported-asset list, and do not change the stored row', async () => {
    const db = fakeDb(); const page = await seedPublished(db);
    expect(db.tables.landing_pages[0].config.businessProfile).toBeTruthy();
    const pub = await getPublishedPage(db, page.id);
    expect(pub.config.businessProfile).toBeUndefined(); expect(pub.config.imports).toBeUndefined();
    expect(pub.config.profileRevision).toBe(2);
    expect(JSON.stringify(pub)).not.toMatch(/LEAKMARK|private@leak|555 010 9999|Disc Bistro/i);
    expect(db.tables.landing_pages[0].config.businessProfile).toBeTruthy();
    expect(publicRow(null)).toBeNull();
    expect((await loadPublicPage(db, page.id)).page.config.businessProfile).toBeUndefined();
  });
  it('the public page (/p/<slug>) HTML and the data it hands the browser contain none of the profile', async () => {
    const db = fakeDb(); const page = await seedPublished(db); dbHolder.db = db;
    const mod = await import('../../../../app/p/[slug]/page.tsx');
    const el = await mod.default({ params: Promise.resolve({ slug: page.id }), searchParams: Promise.resolve({}) });
    const props = JSON.stringify(el.props);
    const html = renderToString(el);
    expect(props.length).toBeGreaterThan(100); expect(html.length).toBeGreaterThan(100);
    MARKS.forEach((m) => { expect(props).not.toContain(m); expect(html).not.toContain(m); });
    expect(Object.keys(el.props).sort()).toEqual(['ab', 'contactId', 'contactLd', 'data', 'isOwner', 'page', 'serverNow', 'tokens']);   // ab: arm ids and weights of a running test, null here
  });
  it('a running A/B test: the HTML holds only the original page, the browser gets arm ids and weights, a personal link gets no test, a draft test is not served', async () => {
    const db = fakeDb();
    const page = await createPage(db, 'user_a', input({ ...defaultConfig('puck-starter'), experiments: [{ id: 'e1', name: 'SECRET-TEST-NAME', goal: 'lead', status: 'running', arms: [{ id: 'a', label: 'SECRET-ORIGINAL-LABEL', weight: 50 }, { id: 'b', label: 'SECRET-LABEL-B', weight: 50, changes: { headline: 'ARM-B-HEADLINE-TEXT', ctaLabel: 'ARM-B-BUTTON' } }] }] }));
    const row = db.tables.landing_pages.find((r) => r.id === page.id); row.published = true; dbHolder.db = db;
    const mod = await import('../../../../app/p/[slug]/page.tsx');
    const el = await mod.default({ params: Promise.resolve({ slug: page.id }), searchParams: Promise.resolve({}) });
    expect(el.props.ab).toEqual({ id: 'e1', arms: [{ id: 'a', weight: 50 }, { id: 'b', weight: 50 }] });
    const everything = JSON.stringify(el.props) + renderToString(el);
    ['ARM-B-HEADLINE-TEXT', 'ARM-B-BUTTON', 'SECRET-LABEL-B', 'SECRET-TEST-NAME', 'SECRET-ORIGINAL-LABEL'].forEach((m) => expect(everything).not.toContain(m));
    const personal = await mod.default({ params: Promise.resolve({ slug: page.id }), searchParams: Promise.resolve({ c: 'contactABC1' }) });
    expect(personal.props.ab).toBeNull();
    row.config = { ...row.config, experiments: [{ ...row.config.experiments[0], status: 'draft' }] };
    expect((await mod.default({ params: Promise.resolve({ slug: page.id }), searchParams: Promise.resolve({}) })).props.ab).toBeNull();
  });
});

describe('publish gate and quality checks read the saved profile', () => {
  const withPicture = (url) => ({ content: [{ type: 'Hero', props: { id: 'h1', headline: 'Hi', image: url } }, { type: 'TextBlock', props: { id: 't1', text: 'Body' } }], root: { props: {} }, zones: {} });
  const cfgWith = (puck, assets) => ({ ...sanitizeConfig({ ...defaultConfig('puck-starter'), puck }), businessProfile: { assets } });
  const A = (url, rights) => ({ id: `a-${rights}`, url, rights, approved: rights === 'owned', rejected: rights === 'rejected' });
  it('blocks publishing when a rejected picture is on the page', () => {
    const e = (() => { try { assertPublishable({ config: cfgWith(withPicture(IMG + 'r.jpg'), [A(IMG + 'r.jpg', 'rejected')]), page: { video_url: 'https://v.test/a.mp4', title: 't' } }); } catch (x) { return x; } return null; })();
    expect(e).toBeInstanceOf(HttpError); expect(e.code).toBe('PUBLISH_BLOCKED'); expect(e.details?.issues ?? e.issues ?? JSON.stringify(e)).toBeTruthy();
    expect(JSON.stringify(e)).toMatch(/rejected-asset/);
  });
  it('warns, without blocking, for an unreviewed picture that is on the page; approved owned pictures pass clean', () => {
    const page = { video_url: 'https://v.test/a.mp4', title: 't' };
    const warn = assertPublishable({ config: cfgWith(withPicture(IMG + 'u.jpg'), [A(IMG + 'u.jpg', 'unreviewed')]), page });
    expect(warn.issues.map((i) => i.rule)).toContain('unreviewed-rights');
    const ok = assertPublishable({ config: cfgWith(withPicture(IMG + 'o.jpg'), [A(IMG + 'o.jpg', 'owned')]), page });
    expect(ok.issues.map((i) => i.rule)).not.toEqual(expect.arrayContaining(['unreviewed-rights', 'rejected-asset']));
  });
  it('a rejected or unreviewed picture that is NOT on the page does not hold anything up', () => {
    const page = { video_url: 'https://v.test/a.mp4', title: 't' };
    const r = assertPublishable({ config: cfgWith(withPicture(IMG + 'other.jpg'), [A(IMG + 'r.jpg', 'rejected'), A(IMG + 'u.jpg', 'unreviewed')]), page });
    expect(r.issues.map((i) => i.rule)).not.toEqual(expect.arrayContaining(['rejected-asset']));
    expect(r.issues.map((i) => i.rule)).not.toContain('unreviewed-rights');
  });
  it('the whole save path: a rejected picture on the page stops publishing through updatePage, the saved profile is what is checked', async () => {
    const db = fakeDb();
    const profile = reviewed();
    const room = profile.assets.find((a) => /room/.test(a.url));
    const cfg = { ...defaultConfig('puck-starter'), puck: withPicture(room.url), businessProfile: profile };
    const page = await createPage(db, 'user_a', input(cfg));
    const e = await rejects(updatePage(db, 'user_a', page.id, { published: true }), 422, 'PUBLISH_BLOCKED');
    expect(JSON.stringify(e)).toMatch(/rejected-asset/);
    expect((await getOwnedPage(db, 'user_a', page.id)).published).toBe(false);
    // the owner un-rejects it and marks it as theirs: the same save now publishes
    const fixed = { ...profile, assets: profile.assets.map((a) => (a.id === room.id ? { ...a, rights: 'owned', rejected: false, approved: true } : a)) };
    const published = await updatePage(db, 'user_a', page.id, { config: { ...cfg, businessProfile: fixed }, published: true });
    expect(published.published).toBe(true);
  });
  it('importsOnPage keeps path-shaped entries as they are and finds a picture by its address', () => {
    expect(importsOnPage(withPicture(IMG + 'a.jpg'), [{ path: 'x#src', rights: 'rejected' }])).toEqual([{ path: 'x#src', rights: 'rejected' }]);
    expect(importsOnPage(withPicture(IMG + 'a.jpg'), [{ url: IMG + 'a.jpg', rights: 'owned' }, { url: IMG + 'b.jpg', rights: 'owned' }])).toEqual([{ url: IMG + 'a.jpg', rights: 'owned', path: 'h1#image' }]);
    expect(checkPage({ puck: withPicture(IMG + 'a.jpg'), imports: [{ url: IMG + 'a.jpg', rights: 'rejected' }] }).ok).toBe(false);
  });
});

describe('templates and saved sections never take the profile', () => {
  it('a template leaves businessProfile out and says so', () => {
    expect(TEMPLATE_LEAVES_OUT).toContain('businessProfile');
    const r = makeSavedTemplate({ config: { ...defaultConfig('puck-starter'), businessProfile: reviewed() }, name: 'T' });
    expect(r.ok).toBe(true);
    expect(r.template.config.businessProfile).toBeUndefined();
    expect(r.template.leftOut).toContain('businessProfile');
    expect(JSON.stringify(r.template)).not.toMatch(/Disc Bistro|private|hello@disc-bistro|555 010/i);
  });
  it('the saved-section scrub removes a businessProfile key wherever it is', () => {
    const { value, removed } = scrubPrivate({ type: 'X', props: { text: 'ok', businessProfile: reviewed(), nested: [{ business_profile: { a: 1 } }] } });
    expect(removed).toBe(2);
    expect(JSON.stringify(value)).not.toMatch(/Disc Bistro|businessProfile|business_profile/);
    expect(value.props.text).toBe('ok');
  });
});
