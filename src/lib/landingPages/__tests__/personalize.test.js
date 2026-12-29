import { describe, it, expect } from 'vitest';
import { fillTokens, stripUnresolved } from '../templates.js';
import { PERSONAL_DEFAULTS, personalText, personalValues, relevantOffering, checkCtaLink, resolvePuckText, senderTokens, senderCta } from '../enhance/personalize.js';
import { prepareVariants, profilesByBusinessKey } from '../enhance/campaign.js';
import { sanitizeVariant, applyVariantToPuck } from '../enhance/variants.js';
import { buildMetadata } from '../enhance/publishing.js';

const BRACES = /\{\{|\}\}/;
const texts = (v) => (typeof v === 'string' ? [v] : v && typeof v === 'object' ? Object.values(v).flatMap(texts) : []).join('\n');

describe('Task 04: personalised words', () => {
  it('fills the example sentence and falls back without leaving a variable', () => {
    const v = personalValues({ fields: { firstname: 'Sarah', company: 'Sunshine Dental' }, industry: 'Dental', product: 'Teeth whitening', sender: 'Bright Smiles Marketing' });
    const t = personalText(PERSONAL_DEFAULTS, v);
    expect(t.headline).toBe('Hey Sarah, we created this video specifically for Sunshine Dental.');
    expect(t.subhead).toContain('Bright Smiles Marketing');
    expect(t.subhead).toContain('Teeth whitening');
    expect(t.ctaLabel).toBe('Book a call for Sunshine Dental');
    expect(t.fallbacks).toEqual([]);
    const bare = personalText(PERSONAL_DEFAULTS, personalValues({ fields: {} }));
    expect(bare.headline).toBe('Hey there, we created this video specifically for your business.');
    expect(bare.fallbacks).toEqual(expect.arrayContaining(['firstname', 'company', 'product', 'sender']));
    [bare.headline, bare.subhead, bare.ctaLabel].forEach((x) => expect(x).not.toMatch(BRACES));
  });

  it('matches loose variable spellings and removes every unknown or broken one', () => {
    expect(fillTokens('Hi {{ First Name }} at {{Company}}', { firstname: 'Ann', company: 'Acme' })).toBe('Hi Ann at Acme');
    expect(fillTokens('Hi {{firstname}} {{nope}} {{a.b}} {{broken', {})).toBe('Hi there');
    expect(fillTokens('x {{company|your team}}', {})).toBe('x your team');
    expect(stripUnresolved('a {{b}} , c }} d')).toBe('a, c d');
    // a value that is itself a variable is never expanded again
    expect(personalValues({ fields: { firstname: '{{company}}', company: 'Acme' } }).firstname || '').not.toMatch(BRACES);
  });

  it('uses only an approved product or service', () => {
    expect(relevantOffering({ products: [{ name: 'Secret', approved: false }, { name: 'Whitening', approved: true }], services: [{ name: 'Cleaning', approved: true }] })).toBe('Whitening');
    expect(relevantOffering({ products: [{ name: 'Secret', approved: false }], services: [{ name: 'Cleaning' }] })).toBe('Cleaning');
    expect(relevantOffering({ products: [{ name: 'Secret', approved: false }] })).toBe('');
  });

  it('prepares one prospect at a time and never mixes two prospects', () => {
    const customers = [
      { id: 'a', business: { name: 'Sunshine Dental', industry: 'Dental' }, tokens: { firstname: 'Sarah' }, profile: { products: [{ name: 'Whitening' }] }, brand: {} },
      { id: 'b', business: { name: 'Beta Bikes', industry: 'Retail' }, tokens: { firstname: 'Ben' }, profile: { services: [{ name: 'Repairs' }] }, brand: {} },
    ];
    const profiles = profilesByBusinessKey(customers);
    const contacts = [{ id: 'c1', fields: { firstname: 'Sarah', company: 'Sunshine Dental' } }, { id: 'c2', fields: { company: 'Beta Bikes' } }, { id: 'c3', fields: {} }];
    const out = prepareVariants(contacts, profiles, { templates: { ...PERSONAL_DEFAULTS, subhead: '{{sender}} for {{industry}}: {{product}}' }, sender: 'Acme Agency' });
    expect(out[0].variant.headline).toBe('Hey Sarah, we created this video specifically for Sunshine Dental.');
    expect(out[0].variant.subhead).toBe('Acme Agency for Dental: Whitening');
    expect(out[1].variant.headline).toBe('Hey there, we created this video specifically for Beta Bikes.');
    expect(out[1].variant.subhead).toBe('Acme Agency for Retail: Repairs');
    expect(out[2].variant.headline).toBe('Hey there, we created this video specifically for your business.');
    const mixed = JSON.stringify(out[1].variant);
    expect(mixed).not.toMatch(/Sarah|Sunshine|Whitening/);
    out.forEach((o) => expect(texts(o.variant)).not.toMatch(BRACES));
    // no business link is carried into a prospect's page unless the owner turns that on
    out.forEach((o) => expect(o.variant.bookingUrl || o.variant.purchaseUrl || '').toBe(''));
  });

  it('a stored variant never carries a variable', () => {
    const v = sanitizeVariant({ headline: 'Hi {{firstname}}!', subhead: '{{x', ctaLabel: 'Go {{company}}' });
    expect(texts(v)).not.toMatch(BRACES);
  });

  it('changes the button words only, never its link', () => {
    const data = { content: [{ type: 'CtaBar', props: { label: 'Book', url: 'https://cal.com/sender/intro' } }], root: { props: {} } };
    const r = applyVariantToPuck(data, { headline: 'x', ctaLabel: 'Book a call for Acme', subhead: 'for Acme' });
    const bar = r.data.content[0].props;
    expect(bar.label).toBe('Book a call for Acme');
    expect(bar.url).toBe('https://cal.com/sender/intro');
    const hero = { content: [{ type: 'Hero', props: { headline: 'h', buttons: [{ label: 'Talk', url: 'https://sender.example/contact' }] } }], root: { props: {} } };
    const h = applyVariantToPuck(hero, { ctaLabel: 'Talk about Acme' }).data.content[0].props.buttons[0];
    expect(h).toEqual({ label: 'Talk about Acme', url: 'https://sender.example/contact' });
    expect(senderCta(hero)).toEqual({ label: 'Talk', url: 'https://sender.example/contact' });
  });

  it('checks the sender link with the URL API', () => {
    expect(checkCtaLink('https://cal.com/a/b')).toMatchObject({ ok: true, host: 'cal.com' });
    expect(checkCtaLink('javascript:alert(1)').ok).toBe(false);
    expect(checkCtaLink('https://').ok).toBe(false);
    expect(checkCtaLink('mailto:me@x.com').ok).toBe(true);
    expect(checkCtaLink('#lead').ok).toBe(true);
  });

  it('resolves the whole page data and the sharing card without a variable', () => {
    const data = { content: [{ type: 'Hero', props: { headline: 'Hi {{firstname}} from {{sender}}', alt: '{{ Company Name }} logo', items: [{ text: '{{custom9}} ok' }] } }] };
    const out = resolvePuckText(data, { ...senderTokens({ brand: { name: 'Acme' } }), firstname: 'Sarah', company: 'Sunshine' });
    expect(texts(out)).not.toMatch(BRACES);
    expect(out.content[0].props.headline).toBe('Hi Sarah from Acme');
    expect(out.content[0].props.alt).toBe('Sunshine logo');
    const meta = buildMetadata({ title: 'For {{company}}', config: { subhead: 'Hey {{firstname}}, {{sender}}' }, id: 'x' }, { tokens: senderTokens({ brand: { name: 'Acme' } }) });
    expect(texts(meta)).not.toMatch(BRACES);
    expect(meta.description).toBe('Hey there, Acme');
  });
});
