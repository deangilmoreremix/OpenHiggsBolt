// @vitest-environment jsdom
import { describe, it, expect, vi } from 'vitest';

vi.hoisted(() => { globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { renderToString } from 'react-dom/server';
import { Render } from '@puckeditor/core';
import { filterHiddenSections } from '../puck/visibilityRules.js';
import { applyVariantToPuck } from '../enhance/variants.js';
import { puckConfig } from '../puck/config.jsx';
import { PageContext } from '../puck/context.js';
import { sanitizePuck } from '../templates.js';

const tb = (id, text, showWhen) => ({ type: 'TextBlock', props: { id, text, showWhen } });
const cards = (id, title) => ({ type: 'FeaturesCard', props: { id, title, items: [{ icon: 'check', title: 'Generic item', text: 'generic text' }] } });
const data = {
  root: { props: { accent: '#2563eb', background: '#ffffff' } },
  content: [
    { type: 'Hero', props: { id: 'hero', headline: 'GENERIC-HEADLINE', subhead: 'generic sub', buttons: [], formFields: [], showForm: 'no' } },
    cards('c1', 'Services'), cards('c2', 'Products'),
    tb('brightline', 'BRIGHTLINE-ONLY-SECTION', { key: 'company', op: 'equals', value: 'Brightline' }),
    tb('open', 'OPEN-SECTION'),
  ],
};
const variant = { headline: 'VARIANT-HEADLINE-MAYA', products: [{ name: 'VARIANT-PRODUCT', description: 'p' }], services: [{ name: 'VARIANT-SERVICE', description: 's' }], video: 'https://cdn.test/maya.mp4', approvedProfileRevision: 1 };

// What app/p/[slug]/page.tsx does for one request.
const serve = ({ tokens = {}, contactId = null, v = null }) => {
  const puck = v ? (sanitizePuck(applyVariantToPuck(data, v).data) || data) : data;
  const d = filterHiddenSections(puck, { tokens, personalLink: !!contactId, now: Date.now() });
  return renderToString(<PageContext.Provider value={{ page: { id: 'p1', video_url: 'https://cdn.test/page.mp4', title: 't' }, tokens, personalLink: !!contactId, now: Date.now(), handlers: {}, preview: false }}><Render config={puckConfig} data={d} /></PageContext.Provider>) + JSON.stringify(d);
};

describe('per-contact variant at render', () => {
  it('shows the variant headline, services and products to that contact only', () => {
    const maya = serve({ tokens: { company: 'Brightline' }, contactId: 'cMaya', v: variant });
    for (const m of ['VARIANT-HEADLINE-MAYA', 'VARIANT-PRODUCT', 'VARIANT-SERVICE']) expect(maya).toContain(m);
    expect(maya).not.toContain('GENERIC-HEADLINE');
  });
  it('the generic page and another contact\'s page carry no variant content at all', () => {
    for (const html of [serve({}), serve({ tokens: { company: "Joe's" }, contactId: 'cJoe' })]) {
      for (const m of ['VARIANT-HEADLINE-MAYA', 'VARIANT-PRODUCT', 'VARIANT-SERVICE', 'maya.mp4']) expect(html).not.toContain(m);
      expect(html).toContain('GENERIC-HEADLINE');
    }
  });
  it('a hidden section stays hidden for the contact who has a variant; a visible one stays visible', () => {
    const joe = serve({ tokens: { company: "Joe's" }, contactId: 'cJoe', v: variant });
    expect(joe).not.toContain('BRIGHTLINE-ONLY-SECTION'); expect(joe).toContain('OPEN-SECTION'); expect(joe).toContain('VARIANT-HEADLINE-MAYA');
    expect(serve({ tokens: { company: 'Brightline' }, contactId: 'cMaya', v: variant })).toContain('BRIGHTLINE-ONLY-SECTION');
  });
  it('an empty or invalid variant leaves the generic page', () => {
    expect(serve({ contactId: 'c', v: { headline: '', video: 'http://x.test/a.mp4' } })).toContain('GENERIC-HEADLINE');
  });
  it('does not change the page data it was given', () => {
    const before = JSON.stringify(data); serve({ contactId: 'c', v: variant }); expect(JSON.stringify(data)).toBe(before);
  });
});
