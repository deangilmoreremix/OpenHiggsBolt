import { describe, it, expect } from 'vitest';
import { setContactVariant, clearContactVariant } from '../server/contactVariantAdmin.js';
import { addContacts, listContacts, getContactTokens, updatePage, createPage, HttpError } from '../server/pages.js';
import { getContactVariant } from '../server/contactVariant.js';
import { defaultConfig, sanitizeConfig } from '../templates.js';
import { variantStale } from '../enhance/variants.js';

/** Minimal in-memory stand-in for the supabase-js query builder (same shape as serverPages.test.js). */
function fakeDb() {
  const tables = { landing_pages: [], landing_page_contacts: [] };
  const asRows = (p) => (Array.isArray(p) ? p : [p]);
  const builder = (name) => {
    let op = 'select'; let payload = null; let single = false; let maybe = false; const filters = [];
    const run = () => {
      let out = tables[name].filter((r) => filters.every(([k, v]) => r[k] === v));
      if (op === 'insert') { const made = asRows(payload).map((p) => ({ ...p, view_count: 0, created_at: 'now', updated_at: 'now' })); tables[name].push(...made); out = made; }
      if (op === 'update') out.forEach((r) => Object.assign(r, payload));
      if (op === 'delete') { tables[name] = tables[name].filter((r) => !out.includes(r)); return { data: out, error: null }; }
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null };
      return { data: out, error: null };
    };
    const api = {
      select: () => api, order: () => api, limit: () => api,
      insert: (p) => { op = 'insert'; payload = p; return api; },
      update: (p) => { op = 'update'; payload = p; return api; },
      delete: () => { op = 'delete'; return api; },
      eq: (k, v) => { filters.push([k, v]); return api; },
      single: () => { single = true; return Promise.resolve(run()); },
      maybeSingle: () => { maybe = true; return Promise.resolve(run()); },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  return { tables, from: builder };
}
const rejects = async (p, status, code) => { try { await p; } catch (e) { expect(e).toBeInstanceOf(HttpError); expect(e.status).toBe(status); if (code) expect(e.code).toBe(code); return; } throw new Error('expected to reject'); };
const GOOD = { headline: 'A video for Acme', heroImage: 'https://img.test/a.png', services: [{ name: 'Cakes', description: 'Fresh' }] };

async function setup() {
  const db = fakeDb();
  const a = await createPage(db, 'user_a', { title: 'A', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });
  const b = await createPage(db, 'user_b', { title: 'B', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });
  const [ca] = await addContacts(db, 'user_a', a.id, [{ fields: { firstname: 'Ann', company: 'Acme', email: 'ann@acme.co', custom1: 'keep me' } }]);
  const [cb] = await addContacts(db, 'user_b', b.id, [{ fields: { firstname: 'Bob', company: 'Bobs' } }]);
  return { db, a, b, ca, cb };
}

describe('contact variant authoring (owner only)', () => {
  it('stores a sanitized variant, keeps the contact\'s other fields, and stamps the saved profile revision itself', async () => {
    const { db, a, ca } = await setup();
    await updatePage(db, 'user_a', a.id, { config: { ...a.config, profileRevision: 3 } });
    const row = await setContactVariant(db, 'user_a', a.id, ca.id, { ...GOOD, approvedProfileRevision: 99, evil: '<script>', headline: 'A video for Acme' });
    expect(row.fields).toMatchObject({ firstname: 'Ann', company: 'Acme', email: 'ann@acme.co', custom1: 'keep me', profileRevision: 3 });
    expect(row.fields.variant.headline).toBe('A video for Acme');
    expect(row.fields.variant.approvedProfileRevision).toBe(3);   // the browser's 99 is ignored
    expect(row.fields.variant.evil).toBeUndefined();
    expect(Object.keys(row.fields).sort()).toEqual(['company', 'custom1', 'email', 'firstname', 'profileRevision', 'variant']);
  });

  it('is owner-only: another user, another page and a bad id all get a 404 or 400 and change nothing', async () => {
    const { db, a, b, ca, cb } = await setup();
    await rejects(setContactVariant(db, 'user_b', a.id, ca.id, GOOD), 404);
    await rejects(clearContactVariant(db, 'user_b', a.id, ca.id), 404);
    await rejects(setContactVariant(db, 'user_a', a.id, cb.id, GOOD), 404);           // a contact of someone else's page
    await rejects(setContactVariant(db, 'user_a', b.id, cb.id, GOOD), 404);           // someone else's page
    await rejects(setContactVariant(db, 'user_a', a.id, '../x', GOOD), 400, 'BAD_CONTACT');
    await rejects(setContactVariant(db, 'user_a', 'nope!', ca.id, GOOD), 404);
    expect(db.tables.landing_page_contacts.some((c) => c.fields.variant)).toBe(false);
  });

  it('rejects an invalid, empty or oversized variant with 400 and keeps what was stored', async () => {
    const { db, a, ca } = await setup();
    await setContactVariant(db, 'user_a', a.id, ca.id, GOOD);
    for (const bad of [undefined, null, 'text', 7, ['x'], {}, { headline: '' }, { evil: 'x' }]) await rejects(setContactVariant(db, 'user_a', a.id, ca.id, bad), 400);
    await rejects(setContactVariant(db, 'user_a', a.id, ca.id, { headline: 'ok', filler: 'x'.repeat(30000) }), 400, 'VARIANT_TOO_LARGE');
    const manyCards = Array.from({ length: 8 }, (_, i) => ({ name: `Item ${i}`, description: 'd'.repeat(200), image: `https://img.test/${'p'.repeat(700)}${i}.png` }));
    await rejects(setContactVariant(db, 'user_a', a.id, ca.id, { headline: 'ok', products: manyCards, services: manyCards }), 400);
    expect(db.tables.landing_page_contacts.find((c) => c.id === ca.id).fields.variant.headline).toBe('A video for Acme');
  });

  it('refuses a variant that would push the contact row past the 8 KB database limit, but saves the same variant on a small contact', async () => {
    const { db, a, ca } = await setup();
    const cards = Array.from({ length: 8 }, (_, i) => ({ name: `Item ${i} ${'n'.repeat(60)}`, description: 'd'.repeat(190) }));
    const big = { headline: 'h'.repeat(160), subhead: 's'.repeat(300), products: cards, services: cards };
    expect((await setContactVariant(db, 'user_a', a.id, ca.id, big)).fields.variant.products).toHaveLength(8);   // fits next to a few short fields
    const long = Object.fromEntries(['firstname', 'lastname', 'company', 'role', 'city', 'custom1', 'custom2', 'custom3', 'email'].map((k) => [k, 'x'.repeat(190)]));
    const [fat] = await addContacts(db, 'user_a', a.id, [{ fields: long }]);
    await rejects(setContactVariant(db, 'user_a', a.id, fat.id, big), 400, 'VARIANT_TOO_LARGE');
    expect(db.tables.landing_page_contacts.find((c) => c.id === fat.id).fields.variant).toBeUndefined();
  });

  it('clears the variant and its revision, keeping the other fields; the owner list shows the variant, the public tokens never do', async () => {
    const { db, a, ca } = await setup();
    await updatePage(db, 'user_a', a.id, { published: true, title: 'A', config: { ...a.config } }).catch(() => {});
    await setContactVariant(db, 'user_a', a.id, ca.id, GOOD);
    expect((await listContacts(db, 'user_a', a.id))[0].fields.variant.headline).toBe('A video for Acme');
    const tokens = await getContactTokens(db, a.id, ca.id);
    expect(JSON.stringify(tokens)).not.toMatch(/variant|Acme"?,"headline|video for/);
    const cleared = await clearContactVariant(db, 'user_a', a.id, ca.id);
    expect(cleared.fields).toEqual({ firstname: 'Ann', company: 'Acme', email: 'ann@acme.co', custom1: 'keep me' });
  });

  it('a later profile edit makes the variant stale on the render path; no profile means it stays valid', async () => {
    const { db, a, ca } = await setup();
    await updatePage(db, 'user_a', a.id, { published: true });
    await setContactVariant(db, 'user_a', a.id, ca.id, GOOD);                       // no profile yet: revision 0, never stale
    expect((await getContactVariant(db, a.id, ca.id))?.headline).toBe('A video for Acme');
    await updatePage(db, 'user_a', a.id, { config: { ...a.config, profileRevision: 2 } });
    await setContactVariant(db, 'user_a', a.id, ca.id, GOOD);                       // approved at revision 2
    expect(db.tables.landing_page_contacts[0].fields.variant.approvedProfileRevision).toBe(2);
    expect((await getContactVariant(db, a.id, ca.id))?.headline).toBe('A video for Acme');
    await updatePage(db, 'user_a', a.id, { config: { ...a.config, profileRevision: 3 } });  // the owner edits or refreshes the profile
    expect(await getContactVariant(db, a.id, ca.id)).toBeNull();
    expect(variantStale(db.tables.landing_page_contacts[0].fields.variant, 3)).toBe(true);
  });

  it('the page\'s profile revision never goes down, whatever the browser sends', async () => {
    const { db, a } = await setup();
    await updatePage(db, 'user_a', a.id, { config: { ...a.config, profileRevision: 5 } });
    const again = await updatePage(db, 'user_a', a.id, { config: { ...a.config, profileRevision: 1 } });
    expect(again.config.profileRevision).toBe(5);
    expect(sanitizeConfig({ ...a.config, profileRevision: -4 }).profileRevision).toBeUndefined();
  });
});

describe('addContacts with a variant', () => {
  it('drops unknown field keys (including a variant smuggled into fields) and stores only a sanitized sibling variant', async () => {
    const { db, a } = await setup();
    const rows = await addContacts(db, 'user_a', a.id, [
      { fields: { firstname: 'Cy', variant: { headline: 'smuggled' }, profileRevision: 99, role: 'x' } },
      { fields: { firstname: 'Di' }, variant: { ...GOOD, evil: 'x' } },
    ]);
    expect(rows[0].fields).toEqual({ firstname: 'Cy', role: 'x' });
    expect(rows[1].fields.variant).toMatchObject({ headline: 'A video for Acme' });
    expect(rows[1].fields.variant.evil).toBeUndefined();
  });
  it('one bad variant rejects the whole batch before anything is stored', async () => {
    const { db, a } = await setup();
    const before = db.tables.landing_page_contacts.length;
    await rejects(addContacts(db, 'user_a', a.id, [{ fields: { firstname: 'Ok' } }, { fields: { firstname: 'Bad' }, variant: { evil: 'x' } }]), 400);
    expect(db.tables.landing_page_contacts.length).toBe(before);
  });
});

describe('public contact resolution (allowlist, isolation, assets, revocation)', () => {
  it('a variant for contact A never contains contact B data, and no private fields leak', async () => {
    const { resolvePublicContact } = await import('../server/contactVariant.js');
    const db = fakeDb();
    const a = await createPage(db, 'user_a', { title: 'A', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });
    await updatePage(db, 'user_a', a.id, { published: true });
    const [ca, cb] = await addContacts(db, 'user_a', a.id, [
      { fields: { firstname: 'Ann', company: 'Acme', email: 'ann@secret.co', custom1: 'AnnOnly' } },
      { fields: { firstname: 'Bob', company: 'Bobs', email: 'bob@secret.co', custom1: 'BobOnly' } },
    ]);
    await setContactVariant(db, 'user_a', a.id, ca.id, { headline: 'For Acme', heroImage: 'https://img.test/acme.png' });
    await setContactVariant(db, 'user_a', a.id, cb.id, { headline: 'For Bobs', heroImage: 'https://img.test/bobs.png' });
    const r = await resolvePublicContact(db, a.id, ca.id);
    const out = JSON.stringify(r);
    expect(r.variant.headline).toBe('For Acme');
    for (const leak of ['Bob', 'Bobs', 'BobOnly', 'bobs.png', 'secret.co', 'For Bobs']) expect(out).not.toContain(leak);
    expect(Object.keys(r.tokens).every((k) => ['firstname', 'lastname', 'company', 'companylogo', 'role', 'city', 'custom1', 'custom2', 'custom3'].includes(k))).toBe(true);
    expect(r.tokens.email).toBeUndefined();
  });

  it('an unapproved profile asset is absent from the public variant; approved ones stay', async () => {
    const { resolvePublicContact } = await import('../server/contactVariant.js');
    const db = fakeDb();
    const cfg = { ...defaultConfig('puck-starter'), businessProfile: { assets: [
      { url: 'https://img.test/ok.png', approved: true, rights: 'owned' },
      { url: 'https://img.test/nope.png', approved: false, rights: 'owned' },
      { url: 'https://img.test/unsure.png', approved: true, rights: 'unreviewed' },
    ] } };
    const a = await createPage(db, 'user_a', { title: 'A', videoUrl: 'https://cdn.x.io/v.mp4', config: cfg });
    await updatePage(db, 'user_a', a.id, { published: true, config: { ...a.config, ...cfg } });
    const [c] = await addContacts(db, 'user_a', a.id, [{ fields: { firstname: 'Ann' } }]);
    await setContactVariant(db, 'user_a', a.id, c.id, { headline: 'Hi', heroImage: 'https://img.test/nope.png', logo: 'https://img.test/ok.png', products: [{ name: 'P', image: 'https://img.test/unsure.png' }] });
    const { variant } = await resolvePublicContact(db, a.id, c.id);
    const out = JSON.stringify(variant);
    expect(out).not.toContain('nope.png');
    expect(out).not.toContain('unsure.png');
    expect(variant.logo).toBe('https://img.test/ok.png');
  });

  it('a revoked link resolves to nothing and can be restored; only the owner can revoke', async () => {
    const { resolvePublicContact } = await import('../server/contactVariant.js');
    const { setLinkRevoked } = await import('../server/contactVariantAdmin.js');
    const db = fakeDb();
    const a = await createPage(db, 'user_a', { title: 'A', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });
    await updatePage(db, 'user_a', a.id, { published: true });
    const [c] = await addContacts(db, 'user_a', a.id, [{ fields: { firstname: 'Ann' } }]);
    await setContactVariant(db, 'user_a', a.id, c.id, GOOD);
    expect((await resolvePublicContact(db, a.id, c.id)).variant).toBeTruthy();
    await rejects(setLinkRevoked(db, 'user_b', a.id, c.id, true), 404);
    await setLinkRevoked(db, 'user_a', a.id, c.id, true);
    expect(await resolvePublicContact(db, a.id, c.id)).toEqual({ tokens: {}, variant: null });
    await setLinkRevoked(db, 'user_a', a.id, c.id, false);
    expect((await resolvePublicContact(db, a.id, c.id)).tokens.firstname).toBe('Ann');
  });

  it('regenerating a link makes a new id with the same fields and page; the old id resolves to nothing; others are untouched; only the owner can', async () => {
    const { resolvePublicContact } = await import('../server/contactVariant.js');
    const { regenerateContactLink } = await import('../server/contactVariantAdmin.js');
    const db = fakeDb();
    const a = await createPage(db, 'user_a', { title: 'A', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });
    await updatePage(db, 'user_a', a.id, { published: true });
    const [c1, c2] = await addContacts(db, 'user_a', a.id, [{ fields: { firstname: 'Ann', company: 'Acme' } }, { fields: { firstname: 'Bob', company: 'Beta' } }]);
    await setContactVariant(db, 'user_a', a.id, c1.id, GOOD);
    await rejects(regenerateContactLink(db, 'user_b', a.id, c1.id), 404);
    const fresh = await regenerateContactLink(db, 'user_a', a.id, c1.id);
    expect(fresh.id).not.toBe(c1.id);
    expect(fresh.fields.firstname).toBe('Ann');
    expect(fresh.fields.variant.headline).toBe(GOOD.headline);
    expect(await resolvePublicContact(db, a.id, c1.id)).toEqual({ tokens: {}, variant: null });
    expect((await resolvePublicContact(db, a.id, fresh.id)).variant.headline).toBe(GOOD.headline);
    expect((await resolvePublicContact(db, a.id, c2.id)).tokens.firstname).toBe('Bob');
    expect((await listContacts(db, 'user_a', a.id)).length).toBe(2);
    await rejects(regenerateContactLink(db, 'user_a', a.id, c1.id), 404);
  });
});
