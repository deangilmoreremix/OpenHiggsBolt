import { describe, it, expect } from 'vitest';
import { getContactVariant } from '../server/contactVariant.js';

/** Minimal stand-in for the supabase-js query builder (select/eq/maybeSingle only). */
function fakeDb(tables) {
  const from = (name) => {
    const filters = [];
    const api = {
      select: () => api,
      eq: (k, v) => { filters.push([k, v]); return api; },
      maybeSingle: async () => ({ data: (tables[name] || []).filter((r) => filters.every(([k, v]) => r[k] === v))[0] || null, error: null }),
    };
    return api;
  };
  return { from };
}
const PAGE = 'PageAbc12345'; const OTHER = 'PageXyz98765'; const MAYA = 'contactMaya01'; const JOE = 'contactJoe001';
const variant = { headline: 'Hi Maya, a video for Brightline', heroImage: 'https://img.test/h.png', video: 'https://cdn.test/maya.mp4', accent: '#112233', ctaLabel: 'See yours', products: [{ name: 'Widget', description: 'A widget' }], services: [{ name: 'Setup' }], approvedProfileRevision: 2 };
const mk = (fields = {}, extra = {}) => fakeDb({
  landing_pages: [{ id: PAGE, published: true }, { id: OTHER, published: false }],
  landing_page_contacts: [
    { id: MAYA, page_id: PAGE, fields: { firstname: 'Maya', email: 'maya-private@example.com', notes: 'SECRET', variant, ...fields } },
    { id: JOE, page_id: PAGE, fields: { firstname: 'Joe' } },
    { id: 'contactOther1', page_id: OTHER, fields: { variant } },
  ],
  ...extra,
});

describe('getContactVariant', () => {
  it('returns the sanitized variant of a contact of a published page, never email or notes', async () => {
    const v = await getContactVariant(mk(), PAGE, MAYA);
    expect(v.headline).toBe('Hi Maya, a video for Brightline');
    expect(v.products[0].name).toBe('Widget');
    expect(JSON.stringify(v)).not.toMatch(/maya-private|SECRET|email|notes/);
  });
  it('is null for a contact with no variant, an unknown contact, a bad id or another page\'s contact', async () => {
    const db = mk();
    expect(await getContactVariant(db, PAGE, JOE)).toBeNull();
    expect(await getContactVariant(db, PAGE, 'nobody123456')).toBeNull();
    expect(await getContactVariant(db, PAGE, '../etc')).toBeNull();
    expect(await getContactVariant(db, PAGE, 'contactOther1')).toBeNull();   // belongs to a different page
    expect(await getContactVariant(db, 'bad id', MAYA)).toBeNull();
  });
  it('is null for an unpublished page', async () => {
    expect(await getContactVariant(mk(), OTHER, 'contactOther1')).toBeNull();
  });
  it('strips unsafe pieces: http video/logo and html/css are not kept', async () => {
    const v = await getContactVariant(mk({ variant: { headline: 'ok', video: 'http://x.test/a.mp4', logo: 'javascript:alert(1)', accent: 'red; x' } }), PAGE, MAYA);
    expect(v).toEqual({ headline: 'ok' });
  });
  it('ignores an oversized, non-object or empty variant', async () => {
    expect(await getContactVariant(mk({ variant: { headline: 'x', services: Array.from({ length: 8 }, (_, i) => ({ name: `s${i}`, description: 'd'.repeat(200) })), products: Array.from({ length: 8 }, (_, i) => ({ name: `p${i}`, description: 'd'.repeat(200) })), subhead: 's'.repeat(300), x: 'y'.repeat(30000) } }), PAGE, MAYA)).toBeNull();
    expect(await getContactVariant(mk({ variant: 'string' }), PAGE, MAYA)).toBeNull();
    expect(await getContactVariant(mk({ variant: [1, 2] }), PAGE, MAYA)).toBeNull();
    expect(await getContactVariant(mk({ variant: {} }), PAGE, MAYA)).toBeNull();
  });
  it('ignores a variant approved against an older business profile than the current one', async () => {
    expect(await getContactVariant(mk({ profileRevision: 3 }), PAGE, MAYA)).toBeNull();
    expect((await getContactVariant(mk({ profileRevision: 2 }), PAGE, MAYA)).headline).toBeTruthy();
  });
  it('never throws when the database does', async () => {
    const boom = { from: () => { throw new Error('db down'); } };
    expect(await getContactVariant(boom, PAGE, MAYA)).toBeNull();
  });
});
