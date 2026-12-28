// VO-10 slice C: a prospect's own thumbnail on their page. The allow-list (strict https still), the page poster, the per-contact server read (A's picture never for B,
// unknown or revoked links give nothing) and the social preview picture (only a personal link, only that contact's validated thumbnail).
import { describe, it, expect } from 'vitest';
import { sanitizeVariant, applyVariantToPuck, stripUnapprovedAssets, variantThumbnail } from '../enhance/variants.js';
import { buildMetadata } from '../enhance/publishing.js';
import { getContactVariant, resolvePublicContact } from '../server/contactVariant.js';
import { setContactVariant } from '../server/contactVariantAdmin.js';
import { addContacts, updatePage, createPage } from '../server/pages.js';
import { defaultConfig } from '../templates.js';

const A_THUMB = 'https://cdn.example/thumbs/ann-acme.jpg';
const B_THUMB = 'https://cdn.example/thumbs/bob-bobs.jpg';

function fakeDb() {
  const tables = { landing_pages: [], landing_page_contacts: [] };
  const asRows = (p) => (Array.isArray(p) ? p : [p]);
  const builder = (name) => {
    let op = 'select'; let payload = null; let single = false; let maybe = false; const filters = [];
    const run = () => {
      let out = tables[name].filter((r) => filters.every(([k, v]) => r[k] === v));
      if (op === 'insert') { const made = asRows(payload).map((p) => ({ ...p, view_count: 0, created_at: 'now', updated_at: 'now' })); tables[name].push(...made); out = made; }
      if (op === 'update') out.forEach((r) => Object.assign(r, payload));
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null };
      return { data: out, error: null };
    };
    const api = { select: () => api, order: () => api, limit: () => api, insert: (p) => { op = 'insert'; payload = p; return api; }, update: (p) => { op = 'update'; payload = p; return api; }, eq: (k, v) => { filters.push([k, v]); return api; }, single: () => { single = true; return Promise.resolve(run()); }, maybeSingle: () => { maybe = true; return Promise.resolve(run()); }, then: (res, rej) => Promise.resolve(run()).then(res, rej) };
    return api;
  };
  return { tables, from: builder };
}

describe('the thumbnail is on the allow-list as a strict https still', () => {
  it('keeps a plain https picture', () => { expect(sanitizeVariant({ headline: 'h', thumbnail: A_THUMB }).thumbnail).toBe(A_THUMB); });
  it.each([
    ['http', 'http://cdn.example/t.jpg'], ['javascript', 'javascript:alert(1)'], ['data url', 'data:image/png;base64,AAAA'], ['protocol-relative', '//cdn.example/t.jpg'],
    ['credentials', 'https://user:pw@cdn.example/t.jpg'], ['an animated GIF', 'https://cdn.example/t.gif'], ['a secret in the address', 'https://cdn.example/t.jpg?token=abc'],
    ['an HTML break-out', 'https://cdn.example/t.jpg"><script>'], ['spaces', 'https://cdn.example/a b.jpg'], ['an object', { url: A_THUMB }], ['an array', [A_THUMB]], ['too long', `https://cdn.example/${'a'.repeat(2100)}.jpg`],
  ])('drops %s', (_n, bad) => { expect(sanitizeVariant({ headline: 'h', thumbnail: bad }).thumbnail).toBeUndefined(); expect(variantThumbnail(bad)).toBe(''); });
  it('is dropped with the other pictures the page owner has not approved', () => {
    expect(stripUnapprovedAssets({ headline: 'h', thumbnail: A_THUMB }, new Set([A_THUMB])).thumbnail).toBeUndefined();
    expect(stripUnapprovedAssets({ headline: 'h', thumbnail: A_THUMB }, new Set([B_THUMB])).thumbnail).toBe(A_THUMB);
  });
});

describe('the thumbnail becomes the video poster in the page', () => {
  const page = () => ({ root: { props: {} }, content: [{ type: 'Hero', props: { id: 'h', headline: 'G', slotImage: 'https://cdn.example/generic.jpg' } }] });
  it('sets the hero picture slot (the video poster) and says so', () => {
    const r = applyVariantToPuck(page(), { headline: 'Hi', thumbnail: A_THUMB });
    expect(r.data.content[0].props.slotImage).toBe(A_THUMB); expect(r.applied).toContain('thumbnail');
  });
  it('wins over the approved hero picture (the one they clicked in the email), and a variant without one leaves the page picture alone', () => {
    expect(applyVariantToPuck(page(), { heroImage: 'https://cdn.example/hero.jpg', thumbnail: A_THUMB }).data.content[0].props.slotImage).toBe(A_THUMB);
    expect(applyVariantToPuck(page(), { heroImage: 'https://cdn.example/hero.jpg' }).data.content[0].props.slotImage).toBe('https://cdn.example/hero.jpg');
    expect(applyVariantToPuck(page(), { headline: 'Hi' }).data.content[0].props.slotImage).toBe('https://cdn.example/generic.jpg');
  });
  it('a page without a hero says the thumbnail has no place to go instead of inventing one', () => {
    const r = applyVariantToPuck({ root: { props: {} }, content: [{ type: 'Text', props: { id: 't' } }] }, { thumbnail: A_THUMB });
    expect(r.fallbacks.join()).toMatch(/thumbnail/); expect(JSON.stringify(r.data)).not.toContain(A_THUMB);
  });
});

describe('the social preview picture', () => {
  const pg = { id: 'pg', slug: 'x', title: 'Our video', poster_url: 'https://cdn.example/poster.jpg', config: { publish: { visibility: 'unlisted' } } };
  it('a personal link shows that contact\u2019s own thumbnail, with the generic title and description', () => {
    const m = buildMetadata(pg, { personal: true, origin: 'https://go.example', personalImage: A_THUMB });
    expect(m.openGraph.images).toEqual([A_THUMB]); expect(m.twitter.images).toEqual([A_THUMB]); expect(m.twitter.card).toBe('summary_large_image');
    expect(m.title).toBe('Our video'); expect(m.robots).toEqual({ index: false, follow: false });
  });
  it('the generic link never takes a personal picture, and a personal link without one keeps the page\u2019s own', () => {
    expect(buildMetadata(pg, { personal: false, personalImage: A_THUMB }).openGraph.images).toEqual(['https://cdn.example/poster.jpg']);
    expect(buildMetadata(pg, { personal: true }).openGraph.images).toEqual(['https://cdn.example/poster.jpg']);
  });
  it('refuses a picture that is not https', () => { expect(buildMetadata(pg, { personal: true, personalImage: 'http://cdn.example/t.jpg' }).openGraph.images).toEqual(['https://cdn.example/poster.jpg']); });
});

describe('the server reads ONE contact\u2019s thumbnail for that contact\u2019s link only', () => {
  async function setup() {
    const db = fakeDb();
    const page = await createPage(db, 'user_a', { title: 'Campaign', videoUrl: 'https://cdn.example/v.mp4', config: defaultConfig('puck-starter') });
    const other = await createPage(db, 'user_b', { title: 'Other', videoUrl: 'https://cdn.example/v.mp4', config: defaultConfig('puck-starter') });
    const [ann, bob] = await addContacts(db, 'user_a', page.id, [{ fields: { firstname: 'Ann', company: 'Acme' } }, { fields: { firstname: 'Bob', company: 'Bobs' } }]);
    const [eve] = await addContacts(db, 'user_b', other.id, [{ fields: { firstname: 'Eve', company: 'Evil' } }]);
    await setContactVariant(db, 'user_a', page.id, ann.id, { headline: 'For Acme', thumbnail: A_THUMB });
    await setContactVariant(db, 'user_a', page.id, bob.id, { headline: 'For Bobs', thumbnail: B_THUMB });
    await setContactVariant(db, 'user_b', other.id, eve.id, { headline: 'For Evil', thumbnail: 'https://cdn.example/thumbs/eve.jpg' });
    await updatePage(db, 'user_a', page.id, { published: true }); await updatePage(db, 'user_b', other.id, { published: true });
    return { db, page, other, ann, bob, eve };
  }
  it('A gets A\u2019s thumbnail and B gets B\u2019s: neither ever sees the other\u2019s', async () => {
    const { db, page, ann, bob } = await setup();
    expect((await getContactVariant(db, page.id, ann.id)).thumbnail).toBe(A_THUMB);
    expect((await getContactVariant(db, page.id, bob.id)).thumbnail).toBe(B_THUMB);
    const a = JSON.stringify(await resolvePublicContact(db, page.id, ann.id)); const b = JSON.stringify(await resolvePublicContact(db, page.id, bob.id));
    expect(a).not.toContain(B_THUMB); expect(b).not.toContain(A_THUMB);
  });
  it('an unknown ?c=, another account\u2019s contact, a malformed id and a revoked link return nothing', async () => {
    const { db, page, ann, eve } = await setup();
    for (const id of ['nosuchcontact1', eve.id, '../x', '', 'a b c d e f']) {
      const r = await resolvePublicContact(db, page.id, id);
      expect(r).toEqual({ tokens: {}, variant: null }); expect(JSON.stringify(r)).not.toMatch(/thumbs\//);
    }
    db.tables.landing_page_contacts.find((c) => c.id === ann.id).fields.linkRevoked = true;
    expect(await resolvePublicContact(db, page.id, ann.id)).toEqual({ tokens: {}, variant: null });
  });
  it('an unpublished page gives nothing, and a thumbnail stored in a bad form is dropped (the server checks again)', async () => {
    const { db, page, ann } = await setup();
    const row = db.tables.landing_page_contacts.find((c) => c.id === ann.id);
    row.fields.variant.thumbnail = 'javascript:alert(1)';
    expect((await getContactVariant(db, page.id, ann.id)).thumbnail).toBeUndefined();
    db.tables.landing_pages.find((p) => p.id === page.id).published = false;
    expect(await getContactVariant(db, page.id, ann.id)).toBeNull();
  });
  it('the picture reaches the preview only through the validated variant', async () => {
    const { db, page, ann } = await setup();
    const { variant } = await resolvePublicContact(db, page.id, ann.id);
    expect(buildMetadata({ id: page.id, title: 'T', config: {} }, { personal: true, personalImage: variant?.thumbnail }).openGraph.images).toEqual([A_THUMB]);
  });
});
