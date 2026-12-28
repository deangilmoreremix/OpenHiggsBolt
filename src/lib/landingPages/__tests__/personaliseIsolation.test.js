import { describe, it, expect } from 'vitest';
import { renderToStaticMarkup } from 'react-dom/server';
import { createElement } from 'react';
import { resolvePublicContact, renderableVariant } from '../server/contactVariant.js';
import { applyVariantToPuck, sanitizeVariant } from '../enhance/variants.js';
import { fillTokens, sanitizePuck } from '../templates.js';
import { buildMetadata, stripPii } from '../enhance/publishing.js';
import nextConfig from '../../../../next.config.mjs';

function fakeDb(tables) {
  return { from: (name) => { const f = []; const api = { select: () => api, eq: (k, v) => { f.push([k, v]); return api; }, maybeSingle: async () => ({ data: (tables[name] || []).filter((r) => f.every(([k, v]) => r[k] === v))[0] || null, error: null }) }; return api; } };
}
const PAGE = 'PageAbc12345';
const A = 'contactAlice1'; const B = 'contactBob0001';
const SENDER_BOOKING = 'https://calendly.com/sender/intro';
const puck = () => ({ root: { props: { accent: '#0044aa', background: '#ffffff' } }, content: [
  { type: 'NavBar', props: { id: 'n', logo: 'https://sender.test/logo.png' } },
  { type: 'Hero', props: { id: 'h', headline: 'Hi {{firstname}}, welcome', subhead: 'For {{company|your business}}', buttons: [{ label: 'Book', url: SENDER_BOOKING }] } },
  { type: 'CtaBar', props: { id: 'c', label: 'Book now', url: SENDER_BOOKING } },
] });
const db = () => fakeDb({
  landing_pages: [{ id: PAGE, published: true, config: { businessProfile: { assets: [{ url: 'https://img.test/private.png', approved: false, rights: 'owned' }] } } }],
  landing_page_contacts: [
    { id: A, page_id: PAGE, fields: { firstname: 'Alice', company: 'AlphaCorp', email: 'alice@alpha.test', phone: '+1555', website: 'https://alpha.test', variant: { headline: 'Alice, AlphaCorp video', ctaLabel: 'Book AlphaCorp', logo: 'https://img.test/alpha.png', accent: '#112233', heroImage: 'https://img.test/private.png', bookingUrl: 'https://calendly.com/alpha/evil', purchaseUrl: 'https://alpha.test/pay' } } },
    { id: B, page_id: PAGE, fields: { firstname: 'Bob', company: 'BetaCo', variant: { headline: 'Bob, BetaCo video' } } },
  ],
});
const render = async (id) => {
  const r = await resolvePublicContact(db(), PAGE, id);
  let data = puck();
  const v = renderableVariant(r.variant);
  if (v) data = sanitizePuck(applyVariantToPuck(data, v).data) || data;
  return { r, data, json: JSON.stringify({ data, tokens: r.tokens }) };
};

describe('server isolation between prospects', () => {
  it('A never appears in B, unknown or no-token output (data payload)', async () => {
    const a = await render(A); const b = await render(B); const u = await render('nobody123456'); const n = await render(undefined);
    expect(a.json).toMatch(/AlphaCorp/);
    for (const o of [b, u, n]) expect(o.json).not.toMatch(/Alice|AlphaCorp|alpha\.test|alpha\.png|#112233|alice@/i);
    expect(b.json).toMatch(/Bob/);
    expect(u.json).not.toMatch(/Bob|BetaCo/);
    expect(n.r).toEqual({ tokens: {}, variant: null });
  });
  it('metadata is generic and identical for every prospect (cannot carry any variant)', () => {
    const page = { id: PAGE, title: 'Video for {{firstname}} at [company]', config: { subhead: 'Hello {first_name}, %NAME%', publish: { visibility: 'public' } } };
    const m = buildMetadata(page, { personal: true });
    expect([m.title, m.description, m.openGraph.title, m.openGraph.description, m.twitter.title, m.twitter.description].join('|')).not.toMatch(/[{}\[\]%]|Alice|AlphaCorp/);
    expect(m.robots).toEqual({ index: false, follow: false });
    expect(JSON.stringify(buildMetadata(page, { personal: true }))).toBe(JSON.stringify(m));
  });
  it('route sends no-store so a CDN or browser cannot serve A\'s HTML to B', () => {
    return nextConfig.headers().then((h) => {
      const r = h.find((x) => x.source === '/p/:slug*').headers.map((x) => `${x.key}:${x.value}`).join('|');
      expect(r).toMatch(/Cache-Control:private, no-cache, no-store/);
      expect(r).toMatch(/CDN-Cache-Control:no-store/);
    });
  });
});

describe('unapproved assets and private data', () => {
  it('drops unapproved picture; never returns email, phone, website or profile', async () => {
    const a = await render(A);
    expect(a.json).not.toMatch(/private\.png|alice@|\+1555|businessProfile/);
    expect(a.r.variant.logo).toBe('https://img.test/alpha.png');
  });
});

describe('CTA destination is the sender\'s', () => {
  it('button text may carry the prospect business; contact details never become a link', async () => {
    const a = await render(A);
    const cta = a.data.content.find((c) => c.type === 'CtaBar');
    expect(cta.props.label).toBe('Book AlphaCorp');
    expect(a.json).not.toMatch(/tel:|mailto:|alice@alpha|\+1555/);
  });
  it('a booking link reaches the page only when the owner stored it in the variant (opt-in); without one the sender link stays', async () => {
    const b = await render(B);
    expect(b.data.content.find((c) => c.type === 'CtaBar').props.url).toBe(SENDER_BOOKING);
    const a = await render(A);
    expect(a.data.content.find((c) => c.type === 'CtaBar').props.url).toBe('https://calendly.com/alpha/evil');
  });
  it('variant sanitiser refuses javascript: and data: links', () => {
    const v = sanitizeVariant({ headline: 'x', bookingUrl: 'javascript:alert(1)', purchaseUrl: 'data:text/html,hi', logo: 'data:image/png;base64,AA', heroImage: 'javascript:1' });
    expect(v).toEqual({ headline: 'x' });
  });
});

describe('unresolved placeholders never reach output', () => {
  const syntaxes = ['{{first_name}}', '{{firstname}}', '{first_name}', '${firstname}', '[name]', '[First Name]', '%NAME%', '%first_name%', '<<name>>', '*|FNAME|*', '{{ firstname | friend }}'];
  it.each(syntaxes)('%s falls back safely', (t) => {
    const out = fillTokens(`Hi ${t}, welcome`, {});
    expect(out).toMatch(/^Hi (there|friend), welcome$/);
  });
  it('known tokens fill through any syntax; business and unknown fall back', () => {
    expect(fillTokens('{business_name} / [company] / %COMPANY%', { company: 'Acme' })).toBe('Acme / Acme / Acme');
    expect(fillTokens('For {{company}} and {industry}', {})).toBe('For your business and your industry');
    expect(fillTokens('Unknown {{zzz}} and {zzz}', {})).toBe('Unknown and');
  });
  it('leaves normal text, percentages and accent markers alone', () => {
    expect(fillTokens('Save 50% on [[sale]] items, 20% off', {})).toBe('Save 50% on [[sale]] items, 20% off');
  });
  it('metadata strips every spelling', () => {
    expect(stripPii('Hi [name] {{firstname}} %NAME% {x}')).not.toMatch(/[\[\]{}%]/);
  });
});

describe('escaping and clamping', () => {
  it('clamps long text; markup is removed from the stored words, rtl/emoji stay plain text that React escapes', () => {
    const evil = '<script>alert(1)</script> "q" \u202Eevil 😀 ' + 'x'.repeat(500);
    const v = sanitizeVariant({ headline: evil, ctaLabel: evil });
    expect(v.headline.length).toBeLessThanOrEqual(160);
    expect(v.ctaLabel.length).toBeLessThanOrEqual(60);
    const html = renderToStaticMarkup(createElement('h1', null, fillTokens(v.headline, {})));
    // VO-10 on main: tags are stripped when the variant is stored (plain()), so no markup survives, escaped or not.
    expect(v.headline).not.toMatch(/[<>]/);
    expect(html).not.toMatch(/<script/i);
    expect(html).not.toMatch(/&lt;script/i);
    expect(html).toMatch(/alert\(1\)/);
  });
  it('contact tokens are clamped to 200 chars', async () => {
    const r = await resolvePublicContact(fakeDb({ landing_pages: [{ id: PAGE, published: true }], landing_page_contacts: [{ id: A, page_id: PAGE, fields: { firstname: 'a'.repeat(900) } }] }), PAGE, A);
    expect(r.tokens.firstname.length).toBe(200);
  });
});
