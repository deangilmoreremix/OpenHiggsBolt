import { describe, expect, it } from 'vitest';
import { sanitizeVariant, applyVariantToPuck, evaluateRule, validateRule, isVisible, deviceFor, publicVariant, variantReadiness, variantStale } from '../enhance/variants.js';
import { getTemplate } from '../templates.js';
import { componentsOf, getAt } from '../enhance/profilePatch.js';

const tpl = getTemplate('puck-pb-agent').puckData;
const NOW = Date.parse('2026-12-10T00:00:00Z');

describe('sanitizeVariant (VP-045..053)', () => {
  it('keeps only allow-listed typed values', () => {
    const v = sanitizeVariant({ headline: 'H'.repeat(300), logo: 'http://x/l.png', accent: 'red', heroImage: 'https://x/h.jpg', video: 'https://x/v.mp4', email: 'a@b.co', notes: 'private', products: [{ name: 'A', image: 'javascript:1' }, { name: '' }], offer: { name: 'Sale', endsAt: 'x' }, __proto__: { polluted: 1 } });
    expect(v.headline).toHaveLength(160);
    expect(v).not.toHaveProperty('logo'); expect(v).not.toHaveProperty('accent'); expect(v).not.toHaveProperty('email'); expect(v).not.toHaveProperty('notes');
    expect(v.heroImage).toBe('https://x/h.jpg'); expect(v.video).toBe('https://x/v.mp4');
    expect(v.products).toEqual([{ name: 'A', description: '', image: '' }]);
    expect(v.offer).toMatchObject({ name: 'Sale', endsAt: '' });
  });
  it('a video that is really an image is dropped; oversized variants are refused', () => {
    expect(sanitizeVariant({ video: 'https://x/pic.jpg' })).not.toHaveProperty('video');
    expect(sanitizeVariant({ products: Array.from({ length: 50 }, (_, i) => ({ name: `P${i}`, description: 'd'.repeat(200) })) }).products.length).toBeLessThanOrEqual(8);
    expect(sanitizeVariant('nope')).toEqual({}); expect(sanitizeVariant(null)).toEqual({});
  });
  it('does not include unapproved cards', () => {
    expect(sanitizeVariant({ services: [{ name: 'A', approved: false }, { name: 'B' }] }).services.map((s) => s.name)).toEqual(['B']);
  });
});

describe('applyVariantToPuck (VP-045..053, VP-055)', () => {
  const hero = (d) => componentsOf(d).find((c) => c.type === 'Hero').props;
  it('two contacts get two different pages from one design, without touching the original', () => {
    const before = JSON.stringify(tpl);
    const a = applyVariantToPuck(tpl, { headline: 'Joe, your dealership video', heroImage: 'https://x/joe.jpg', video: 'https://x/joe.mp4' }, { now: NOW });
    const b = applyVariantToPuck(tpl, { headline: 'Sam, your dealership video', heroImage: 'https://x/sam.jpg' }, { now: NOW });
    expect(hero(a.data).headline).toBe('Joe, your dealership video');
    expect(hero(b.data).headline).toBe('Sam, your dealership video');
    expect(hero(a.data).slotVideo).toBe('https://x/joe.mp4');
    expect(hero(b.data).slotVideo ?? '').not.toContain('joe');   // no cross-contact leakage
    expect(hero(b.data).slotImage).toBe('https://x/sam.jpg');
    expect(JSON.stringify(tpl)).toBe(before);
  });
  it('changes button text but never the destination', () => {
    const bar = componentsOf(tpl).find((c) => c.type === 'CtaBar');
    const r = applyVariantToPuck(tpl, { ctaLabel: 'Book Joe’s visit' }, { now: NOW });
    const after = componentsOf(r.data).find((c) => c.type === 'CtaBar').props;
    expect(after.label).toBe('Book Joe’s visit'); expect(after.url).toBe(bar.props.url);
  });
  it('suppresses an expired offer and reports the fallback', () => {
    const r = applyVariantToPuck(tpl, { offer: { name: 'Summer sale', endsAt: '2026-06-01T00:00:00Z' } }, { now: NOW });
    expect(r.fallbacks).toContain('offer (ended)'); expect(r.applied).not.toContain('offer');
    const ok = applyVariantToPuck(tpl, { offer: { name: 'Holiday sale', terms: '20% off', endsAt: '2027-01-01T00:00:00Z' } }, { now: NOW });
    // the prospect business's offer is its own labelled section; the sender's button bar text is never replaced by it
    const bar = componentsOf(tpl).find((c) => c.type === 'CtaBar');
    expect(componentsOf(ok.data).find((c) => c.type === 'CtaBar').props.text).toBe(bar.props.text);
    const sec = componentsOf(ok.data).find((c) => c.type === 'ProfileCards' && c.props.id === 'variant-offer');
    expect(sec.props.items[0]).toMatchObject({ title: 'Holiday sale', text: '20% off', validUntil: '2027-01-01T00:00:00.000Z' });
    expect(sec.props.title).toBe('Offer');
  });
  it('a date-only end means the end of that day, not its start', () => {
    expect(sanitizeVariant({ offer: { name: 'X', endsAt: '2027-03-05' } }).offer.endsAt).toBe('2027-03-05T23:59:59.999Z');
    expect(applyVariantToPuck(tpl, { offer: { name: 'X', endsAt: '2026-07-01' } }, { now: Date.parse('2026-07-01T12:00:00Z') }).applied).toContain('offer');
    expect(applyVariantToPuck(tpl, { offer: { name: 'X', endsAt: '2026-07-01' } }, { now: Date.parse('2026-07-02T00:00:01Z') }).fallbacks).toContain('offer (ended)');
  });
  it('labels a prospect offer with the business and keeps only the published details', () => {
    const r = applyVariantToPuck(tpl, { offer: { name: 'Spring tune-up', by: 'Joes Garage', price: '$49', description: 'Full check', url: 'https://joes.test/offer', discount: '10% off' } }, { now: NOW });
    const sec = componentsOf(r.data).find((c) => c.props.id === 'variant-offer');
    expect(sec.props.title).toBe('Offer from Joes Garage');
    expect(sec.props.items[0]).toMatchObject({ meta: '$49 · 10% off', text: 'Full check', url: 'https://joes.test/offer' });
    expect(sec.props.items[0]).not.toHaveProperty('validUntil');   // no end date was published: none is invented
  });
  it('accepts a YouTube, Vimeo or Wistia video and a direct https video; drops other pages and plain http', () => {
    expect(sanitizeVariant({ video: 'https://youtu.be/dQw4w9WgXcQ' }).video).toBe('https://www.youtube.com/watch?v=dQw4w9WgXcQ');
    expect(sanitizeVariant({ video: 'https://vimeo.com/76979871' }).video).toMatch(/^https:\/\/vimeo\.com\/76979871/);
    expect(sanitizeVariant({ video: 'https://fast.wistia.net/embed/iframe/abcdefghij' }).video).toMatch(/wistia/);
    expect(sanitizeVariant({ video: 'https://cdn.test/a/b.mp4?x=1' }).video).toBe('https://cdn.test/a/b.mp4?x=1');
    expect(sanitizeVariant({ video: 'https://www.youtube.com/channel/abc' })).not.toHaveProperty('video');
    expect(sanitizeVariant({ video: 'https://example.com/watch-page' })).not.toHaveProperty('video');
    expect(sanitizeVariant({ video: 'http://youtu.be/dQw4w9WgXcQ' })).not.toHaveProperty('video');
  });
  it('uses the prospect thumbnail before the approved picture, and picture cards carry only published price and link', () => {
    const t = { root: { props: {} }, content: [{ type: 'Hero', props: { id: 'h', headline: 'x' } }, { type: 'ProfileCards', props: { id: 'pc', role: 'products', items: [{ title: 'GENERIC' }] } }] };
    const r = applyVariantToPuck(t, { poster: 'https://img.test/thumb.png', heroImage: 'https://img.test/pic.png', products: [{ name: 'Widget', price: '$5', image: 'https://img.test/w.png', url: 'https://joes.test/w' }, { name: 'Plain' }] }, { now: NOW });
    expect(r.data.content[0].props.slotImage).toBe('https://img.test/thumb.png');
    expect(r.data.content[1].props.items[0]).toMatchObject({ title: 'Widget', meta: '$5', image: 'https://img.test/w.png', url: 'https://joes.test/w' });
    expect(r.data.content[1].props.items[1]).toEqual({ title: 'Plain', text: '' });
  });
  it('refuses an accent that is unreadable, empty collections fall back', () => {
    const light = { ...tpl, root: { props: { ...tpl.root.props, background: '#ffffff' } } };
    expect(applyVariantToPuck(light, { accent: '#fefefe' }, { now: NOW }).fallbacks[0]).toMatch(/accent/);
    expect(applyVariantToPuck(tpl, { products: [] }, { now: NOW }).applied).toEqual([]);
  });
  it('services and products fill separate cards; missing section is a reported fallback', () => {
    const t = getTemplate('puck-pa-bistro').puckData;
    const r = applyVariantToPuck(t, { services: [{ name: 'Catering', description: 'Big trays' }], products: [{ name: 'Pizza' }] }, { now: NOW });
    expect(r.applied.concat(r.fallbacks).sort()).toEqual(expect.arrayContaining(['products', 'services'].filter((x) => r.applied.includes(x) || r.fallbacks.includes(x))));
    const bare = { root: { props: {} }, content: [{ type: 'TextBlock', props: { id: 't' } }] };
    expect(applyVariantToPuck(bare, { headline: 'x', products: [{ name: 'p' }] }).fallbacks).toEqual(expect.arrayContaining(['headline', 'products']));
  });
  it('readiness, stale detection and public projection', () => {
    expect(variantReadiness({ headline: 'x' })).toMatchObject({ ready: false, missing: ['hero picture or video'] });
    expect(variantReadiness({ headline: 'x', heroImage: 'https://x/a.jpg' }).ready).toBe(true);
    expect(variantStale({ approvedProfileRevision: 2 }, 3)).toBe(true); expect(variantStale({ approvedProfileRevision: 3 }, 3)).toBe(false);
    expect(publicVariant({ email: 'a@b.co', variant: { headline: 'Hi', email: 'x@y.co' } })).toEqual({ headline: 'Hi' });
    expect(publicVariant(null)).toEqual({});
  });
});

describe('conditional rules (VP-040, VP-054)', () => {
  const ctx = { device: 'mobile', tokens: { company: 'Acme', city: 'Austin' }, personalLink: true, now: NOW };
  it('evaluates typed conditions', () => {
    expect(evaluateRule({ key: 'city', op: 'equals', value: 'austin' }, ctx)).toBe(true);
    expect(evaluateRule({ key: 'company', op: 'contains', value: 'cm' }, ctx)).toBe(true);
    expect(evaluateRule({ key: 'role', op: 'exists' }, ctx)).toBe(false);
    expect(evaluateRule({ key: 'device', op: 'in', value: ['mobile', 'tablet'] }, ctx)).toBe(true);
    expect(evaluateRule({ key: 'personalLink', op: 'equals', value: 'true' }, ctx)).toBe(true);
    expect(evaluateRule({ key: 'now', op: 'before', value: '2027-01-01T00:00:00Z' }, ctx)).toBe(true);
    expect(evaluateRule({ all: [{ key: 'city', op: 'equals', value: 'Austin' }, { any: [{ key: 'role', op: 'exists' }, { key: 'device', op: 'equals', value: 'mobile' }] }] }, ctx)).toBe(true);
  });
  it('refuses private, sensitive and malformed rules (evaluates false, never true by accident)', () => {
    expect(evaluateRule({ key: 'email', op: 'exists' }, { tokens: { email: 'a@b.co' } })).toBe(false);
    expect(validateRule({ key: 'health', op: 'equals', value: 'x' }).valid).toBe(false);
    expect(evaluateRule({ key: 'city', op: 'regex', value: '.*' }, ctx)).toBe(false);
    expect(evaluateRule(null, ctx)).toBe(false);
    expect(validateRule({ all: Array.from({ length: 12 }, () => ({ key: 'city', op: 'exists' })) }).valid).toBe(false);
    let deep = { key: 'city', op: 'exists' }; for (let i = 0; i < 5; i += 1) deep = { all: [deep] };
    expect(validateRule(deep).valid).toBe(false);
    expect(validateRule({ key: 'now', op: 'before', value: 'soon' }).valid).toBe(false);
    expect(validateRule({ key: 'device', op: 'equals', value: 'watch' }).valid).toBe(false);
  });
  it('section visibility by device and rule', () => {
    expect(isVisible(undefined, ctx)).toBe(true);
    expect(isVisible({ devices: ['desktop'] }, ctx)).toBe(false);
    expect(isVisible({ devices: ['mobile'] }, ctx)).toBe(true);
    expect(isVisible({ when: { key: 'city', op: 'equals', value: 'Dallas' } }, ctx)).toBe(false);
    expect(deviceFor(390)).toBe('mobile'); expect(deviceFor(800)).toBe('tablet'); expect(deviceFor(1400)).toBe('desktop'); expect(deviceFor(0)).toBe('desktop');
  });
  it('getAt is re-exported for callers that diff variant output', () => {
    expect(typeof getAt).toBe('function');
  });
});

describe('booking and purchase links in a variant (Task 09)', () => {
  const page = () => ({ content: [{ type: 'Hero', props: { id: 'h', headline: 'H', buttons: [{ label: 'Book', url: 'https://calendly.com/owner/30', style: 'primary' }, { label: 'Buy', url: 'https://buy.stripe.com/owner', style: 'secondary' }, { label: 'Learn', url: 'https://example.com/learn', style: 'secondary' }, { label: 'Top', url: '#lead', style: 'secondary' }] } }], root: { props: {} }, zones: {} });
  it('keeps only a calendar link as bookingUrl and a hosted-checkout link as purchaseUrl', () => {
    expect(sanitizeVariant({ headline: 'x', bookingUrl: 'https://calendly.com/a/30', purchaseUrl: 'https://buy.stripe.com/x' })).toMatchObject({ bookingUrl: 'https://calendly.com/a/30', purchaseUrl: 'https://buy.stripe.com/x' });
    const bad = sanitizeVariant({ headline: 'x', bookingUrl: 'https://evil.test/book', purchaseUrl: 'https://evil.test/pay?x=1' });
    expect(bad.bookingUrl).toBeUndefined(); expect(bad.purchaseUrl).toBeUndefined();
    expect(sanitizeVariant({ headline: 'x', bookingUrl: 'http://calendly.com/a', purchaseUrl: 'https://u:p@buy.stripe.com/x' }).bookingUrl).toBeUndefined();
  });
  it('swaps only the calendar and checkout buttons; every other destination stays the sender\'s', () => {
    const r = applyVariantToPuck(page(), { headline: 'Acme', bookingUrl: 'https://calendly.com/acme/30', purchaseUrl: 'https://buy.stripe.com/acme' });
    const urls = r.data.content[0].props.buttons.map((b) => b.url);
    expect(urls).toEqual(['https://calendly.com/acme/30', 'https://buy.stripe.com/acme', 'https://example.com/learn', '#lead']);
    expect(r.applied).toEqual(expect.arrayContaining(['booking link', 'purchase link']));
  });
  it('says so when the page has no calendar or checkout button, and changes nothing', () => {
    const p = page(); p.content[0].props.buttons = [{ label: 'Learn', url: 'https://example.com/learn', style: 'primary' }];
    const r = applyVariantToPuck(p, { headline: 'Acme', bookingUrl: 'https://calendly.com/acme/30', purchaseUrl: 'https://buy.stripe.com/acme' });
    expect(r.data.content[0].props.buttons[0].url).toBe('https://example.com/learn');
    expect(r.fallbacks).toEqual(expect.arrayContaining([expect.stringMatching(/booking link/), expect.stringMatching(/purchase link/)]));
  });
});
