import { describe, it, expect } from 'vitest';
import { setContactVariant } from '../server/contactVariantAdmin.js';
import { addContacts, createPage, updatePage } from '../server/pages.js';
import { getContactVariant, resolvePublicContact } from '../server/contactVariant.js';
import { knownContactId, clearKnownContactCache } from '../server/knownContact.js';
import { defaultConfig } from '../templates.js';
import { sanitizeVariant, applyVariantToPuck } from '../enhance/variants.js';

// VO-10 slice B: approved business variables in a per-contact page variant: price, contact facts, plus the headline / button / link / colour fields that already existed.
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
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null };
      return { data: out, error: null };
    };
    const api = {
      select: () => api, order: () => api, limit: () => api,
      insert: (p) => { op = 'insert'; payload = p; return api; },
      update: (p) => { op = 'update'; payload = p; return api; },
      eq: (k, v) => { filters.push([k, v]); return api; },
      single: () => { single = true; return Promise.resolve(run()); },
      maybeSingle: () => { maybe = true; return Promise.resolve(run()); },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  return { tables, from: builder };
}

const A = { headline: 'A video for Acme', subhead: 'Plumbing done right', ctaLabel: 'Book online', price: '$1,200.00', priceMethod: 'typed', accent: '#1a2b3c',
  contact: { phone: '+1 813 555 0100', email: 'info@acme.example', address: '12 Main St, Tampa FL' }, bookingUrl: 'https://cal.com/acme/intro' };
const B = { headline: 'A video for Bobs', price: '$99', priceMethod: 'typed', contact: { phone: '+44 20 7946 0000', email: 'hi@bobs.example' } };

async function setup() {
  const db = fakeDb();
  const a = await createPage(db, 'user_a', { title: 'A', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });
  const b = await createPage(db, 'user_b', { title: 'B', videoUrl: 'https://cdn.x.io/v.mp4', config: defaultConfig('puck-starter') });
  const [ca, cb] = await addContacts(db, 'user_a', a.id, [{ fields: { firstname: 'Ann', company: 'Acme', email: 'ann@acme.co' } }, { fields: { firstname: 'Bob', company: 'Bobs', email: 'bob@bobs.co', custom1: 'private' } }]);
  const [cx] = await addContacts(db, 'user_b', b.id, [{ fields: { firstname: 'Xena', company: 'Other' } }]);
  await updatePage(db, 'user_a', a.id, { published: true }); await updatePage(db, 'user_b', b.id, { published: true });
  await setContactVariant(db, 'user_a', a.id, ca.id, A); await setContactVariant(db, 'user_a', a.id, cb.id, B);
  await setContactVariant(db, 'user_b', b.id, cx.id, { headline: 'X video', price: '$7', priceMethod: 'typed', contact: { email: 'x@other.example' } });
  return { db, a, b, ca, cb, cx };
}

describe('sanitizeVariant: the new approved fields are strict', () => {
  it('keeps a valid price and contact facts', () => {
    const v = sanitizeVariant(A);
    expect(v).toMatchObject({ price: '$1,200.00', contact: { phone: '+1 813 555 0100', email: 'info@acme.example', address: '12 Main St, Tampa FL' }, subhead: 'Plumbing done right', accent: '#1a2b3c', bookingUrl: 'https://cal.com/acme/intro' });
  });
  it('drops anything that is not a plain, valid value; HTML is stripped, no link is ever accepted in a contact field', () => {
    const v = sanitizeVariant({ headline: '<img src=x onerror=alert(1)>Hello', ctaLabel: '<b>Go</b>', price: 'free', accent: 'red', bookingUrl: 'https://evil.example/book', purchaseUrl: 'http://x.example',
      contact: { phone: 'tel:+1', email: 'mailto:a@b.co', address: '<script>x</script>' } });
    expect(v.headline).toBe('Hello'); expect(v.ctaLabel).toBe('Go');
    for (const k of ['price', 'accent', 'bookingUrl', 'purchaseUrl', 'contact']) expect(v[k]).toBeUndefined();
    expect(JSON.stringify(v)).not.toMatch(/[<>]|javascript|mailto|tel:/);
    expect(sanitizeVariant({ contact: { phone: '123', email: 'a b@c.co' } })).toEqual({});
    expect(sanitizeVariant({ price: '1' + 'x'.repeat(500), priceMethod: 'typed' }).price).toHaveLength(40);
  });
  it('contact must be an object; arrays, strings and extra keys are ignored', () => {
    expect(sanitizeVariant({ headline: 'h', contact: 'a@b.co' }).contact).toBeUndefined();
    expect(sanitizeVariant({ headline: 'h', contact: ['a@b.co'] }).contact).toBeUndefined();
    expect(sanitizeVariant({ headline: 'h', contact: { email: 'a@b.co', password: 'x', phone2: '1234567' } }).contact).toEqual({ email: 'a@b.co' });
  });
});

describe('no cross-prospect or cross-account leakage', () => {
  it('prospect A\'s fields and links never return for B, and B\'s never for A', async () => {
    const { db, a, ca, cb } = await setup();
    const va = await getContactVariant(db, a.id, ca.id); const vb = await getContactVariant(db, a.id, cb.id);
    expect(va).toMatchObject({ price: '$1,200.00', bookingUrl: 'https://cal.com/acme/intro', contact: { email: 'info@acme.example' } });
    expect(vb).toMatchObject({ price: '$99', contact: { email: 'hi@bobs.example' } });
    expect(JSON.stringify(vb)).not.toMatch(/acme|cal\.com|1,200|813/i); expect(JSON.stringify(va)).not.toMatch(/bobs|\$99|7946/i);
    expect(vb.bookingUrl).toBeUndefined();
  });
  it('another account\'s page and contact resolve to nothing; a contact id used on the wrong page returns nothing', async () => {
    const { db, a, b, ca, cx } = await setup();
    expect(await getContactVariant(db, b.id, ca.id)).toBeNull();      // A's contact on B's page
    expect(await getContactVariant(db, a.id, cx.id)).toBeNull();      // B-account's contact on A's page
    expect((await getContactVariant(db, b.id, cx.id))?.price).toBe('$7');
    expect(await resolvePublicContact(db, b.id, ca.id)).toEqual({ tokens: {}, variant: null });
  });
  it('an unknown or malformed ?c= returns nothing and is not treated as a known contact', async () => {
    const { db, a } = await setup(); clearKnownContactCache();
    for (const c of ['nope_nope_nope', 'c_unknown1', '../x', '', undefined, null, 5, 'x'.repeat(200)]) {
      expect(await getContactVariant(db, a.id, c)).toBeNull();
      expect(await resolvePublicContact(db, a.id, c)).toEqual({ tokens: {}, variant: null });
    }
    expect(await knownContactId(db, a.id, 'c_unknown1')).toBeNull();
  });
  it('the public contact never carries the contact\'s email next to the variant (only the existing allow-listed tokens)', async () => {
    const { db, a, cb } = await setup();
    const r = await resolvePublicContact(db, a.id, cb.id);
    expect(JSON.stringify(r)).not.toMatch(/bob@bobs\.co/);
    expect(Object.keys(r.variant || {}).every((k) => ['headline', 'price', 'priceMethod', 'contact'].includes(k))).toBe(true);
  });
  it('a stored variant with a forged link in a contact field is cleaned again on the way out', async () => {
    const { db, a, ca } = await setup();
    db.tables.landing_page_contacts.find((c) => c.id === ca.id).fields.variant = { headline: 'h', contact: { email: 'javascript:alert(1)', phone: 'tel:+1', address: '<b></b>' }, price: '<b>free</b>' };
    expect(await getContactVariant(db, a.id, ca.id)).toEqual({ headline: 'h' });
  });
  it('an unapproved fact is simply absent: a variant built without it carries none of its keys end to end', async () => {
    const { db, a, ca } = await setup();
    await setContactVariant(db, 'user_a', a.id, ca.id, { headline: 'A video for Acme', accent: '#1a2b3c' });
    const v = await getContactVariant(db, a.id, ca.id);
    expect(v).toEqual({ headline: 'A video for Acme', accent: '#1a2b3c' });
  });
});

describe('researched price expiry on the public render path', () => {
  it('a researched price read over a day ago is not returned; a fresh one and a typed one are', async () => {
    const { db, a, ca, cb } = await setup();
    const row = (id) => db.tables.landing_page_contacts.find((c) => c.id === id).fields.variant;
    row(ca.id).price = '$5'; row(ca.id).priceMethod = 'researched'; row(ca.id).priceReadAt = new Date(Date.now() - 2 * 86400000).toISOString();
    expect((await getContactVariant(db, a.id, ca.id)).price).toBeUndefined();
    row(ca.id).priceReadAt = new Date(Date.now() - 3600000).toISOString();
    expect((await getContactVariant(db, a.id, ca.id)).price).toBe('$5');
    expect((await getContactVariant(db, a.id, cb.id)).price).toBe('$99'); // typed
  });
});

describe('applyVariantToPuck: where the new fields land', () => {
  const page = () => ({ content: [{ type: 'Hero', props: { id: 'h', headline: 'Generic' } }, { type: 'ContactDetails', props: { id: 'c', items: [{ kind: 'phone', label: 'Phone', text: 'SENDER', to: 'tel:+10000000' }] } }], root: { props: { background: '#ffffff' } } });
  it('puts the price on the hero label and the approved contact facts on the contact block, with tel: / mailto: made from the validated values', () => {
    const r = applyVariantToPuck(page(), A);
    expect(r.data.content[0].props.chip).toBe('$1,200.00');
    expect(r.data.content[1].props.items).toEqual([
      { kind: 'phone', label: 'Phone', text: '+1 813 555 0100', to: 'tel:+18135550100' }, { kind: 'email', label: 'Email', text: 'info@acme.example', to: 'mailto:info@acme.example' }, { kind: 'address', label: 'Address', text: '12 Main St, Tampa FL', to: '' }]);
    expect(r.applied).toEqual(expect.arrayContaining(['price', 'contact details']));
  });
  it('without those blocks it says so and changes nothing; the input page is never mutated', () => {
    const bare = { content: [{ type: 'Hero', props: { id: 'h', headline: 'G', chip: 'Own label' } }], root: { props: {} } };
    const before = JSON.stringify(bare);
    const r = applyVariantToPuck(bare, A);
    expect(JSON.stringify(bare)).toBe(before);
    expect(r.data.content[0].props.chip).toBe('Own label');
    expect(r.data.content[0].props.bullets).toEqual([{ text: 'Price: $1,200.00' }]); // a taken label no longer loses the price: it goes on the hero's bullet list
    expect(r.fallbacks.join('|')).not.toMatch(/price/); expect(r.fallbacks.join('|')).toMatch(/contact details/);
    const noHero = { content: [{ type: 'ContactDetails', props: { id: 'c', items: [] } }], root: { props: {} } };
    expect(applyVariantToPuck(noHero, A).fallbacks.join('|')).toMatch(/price \(this page has no hero/);
  });
  it('is idempotent and keeps every existing bullet and the label when the label is taken', () => {
    const p = { content: [{ type: 'Hero', props: { id: 'h', headline: 'G', chip: 'Hi!', bullets: [{ text: 'one' }, { text: 'two' }] } }], root: { props: {} } };
    const once = applyVariantToPuck(p, A); const twice = applyVariantToPuck(once.data, A);
    expect(once.data.content[0].props.bullets.map((b) => b.text)).toEqual(['one', 'two', 'Price: $1,200.00']);
    expect(twice.data.content[0].props.bullets).toEqual(once.data.content[0].props.bullets); expect(twice.data.content[0].props.chip).toBe('Hi!');
    expect(p.content[0].props.bullets).toHaveLength(2);
  });
  it('an expired researched price and an unapproved one are not placed', () => {
    const p = { content: [{ type: 'Hero', props: { id: 'h', headline: 'G', chip: 'Hi!' } }], root: { props: {} } };
    const old = { price: '$5', priceMethod: 'researched', priceReadAt: new Date(Date.now() - 2 * 86400000).toISOString() };
    const r = applyVariantToPuck(p, old); expect(r.data.content[0].props.bullets).toBeUndefined(); expect(r.fallbacks.join('|')).toMatch(/more than a day old/);
    expect(applyVariantToPuck(p, { price: '$5' }).data.content[0].props.bullets).toBeUndefined();
  });
  it('a variant with no contact or price leaves the sender\'s own contact block untouched', () => {
    const r = applyVariantToPuck(page(), { headline: 'Only a headline' });
    expect(r.data.content[1].props.items[0].text).toBe('SENDER');
  });
});
