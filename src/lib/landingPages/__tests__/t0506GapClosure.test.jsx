// @vitest-environment jsdom
// Task 05/06 gap closure: card detail toggles (image, price, description, link) and the thank-you booking link.
import { describe, it, expect, vi } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { PageContext } from '../puck/context.js';
import { ProfileCards } from '../puck/profileBlocks.jsx';
import { sanitizeProfileBlockProps } from '../enhance/profileBlocks.js';
import { applyVariantToPuck } from '../enhance/variants.js';
import { afterSubmitPlan } from '../puck/formOptions.jsx';
import { normalizeOptions } from '../puck/formOptions.jsx';

const items = [{ title: 'Whitening', text: 'Brighter smile', meta: '$99', image: 'https://cdn.test/w.jpg', imageAlt: 'w', url: 'https://x.test/w', linkLabel: 'Learn more' }];
async function html(props) {
  const el = document.createElement('div'); document.body.appendChild(el); const root = createRoot(el);
  await act(async () => { root.render(<PageContext.Provider value={{ page: {}, tokens: {}, handlers: {}, preview: false }}><ProfileCards role="products" title="P" items={items} {...props} /></PageContext.Provider>); });
  return el;
}

describe('ProfileCards detail toggles', () => {
  it('shows everything by default', async () => {
    const el = await html({});
    expect(el.querySelector('img')).toBeTruthy(); expect(el.textContent).toContain('$99'); expect(el.textContent).toContain('Brighter smile'); expect(el.querySelector('a.pk-pcard-link')).toBeTruthy();
  });
  it('each toggle hides only its own detail', async () => {
    expect((await html({ showImage: false })).querySelector('img')).toBeNull();
    const np = await html({ showPrice: false }); expect(np.textContent).not.toContain('$99'); expect(np.textContent).toContain('Brighter smile');
    const nd = await html({ showDescription: false }); expect(nd.textContent).not.toContain('Brighter smile'); expect(nd.textContent).toContain('$99');
    expect((await html({ showLink: false })).querySelector('a.pk-pcard-link')).toBeNull();
  });
  it('sanitizer stores only the off switches', () => {
    const p = sanitizeProfileBlockProps('ProfileCards', { role: 'products', items, showPrice: false, showImage: true, showLink: 'no' });
    expect(p.showPrice).toBe(false); expect('showImage' in p).toBe(false); expect('showLink' in p).toBe(false);
  });
  it('a prospect variant keeps the owner toggles and invents no price', () => {
    const data = { content: [{ type: 'ProfileCards', props: { id: 'p', role: 'products', showPrice: false, items: [] } }], root: { props: {} } };
    const out = applyVariantToPuck(data, { products: [{ name: 'Crown', description: 'd', price: '$5' }, { name: 'Cleaning', description: 'e' }] });
    const c = out.data.content.find((x) => x.type === 'ProfileCards');
    expect(c.props.showPrice).toBe(false);
    expect(c.props.items[1].meta).toBeUndefined();
  });
});

describe('thank-you booking button', () => {
  it('is an ordinary https link, never unsafe', () => {
    expect(afterSubmitPlan(normalizeOptions({}), { action: 'calendar', url: 'https://calendly.com/a/b' })).toMatchObject({ action: 'button', url: 'https://calendly.com/a/b' });
    expect(afterSubmitPlan(normalizeOptions({}), { action: 'calendar', url: 'javascript:alert(1)' }).action).toBe('message');
  });
});
