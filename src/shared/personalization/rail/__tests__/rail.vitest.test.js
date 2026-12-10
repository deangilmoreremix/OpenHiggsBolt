// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { createPersonalizeStore } from '../personalizeStore.js';
import { startPersonalizeRails, stopPersonalizeRails } from '../personalizeRails.js';
import { defaultDraft } from '../personalizeDraft.js';
import { resolveRecipe, SAMPLE_INPUTS } from '../recipes.js';
import { isComparisonDemo } from '../eligibility.ts';

const CARD = (frameAttrs = 'data-pz-frame data-pz-slug="x"') => `
  <article><div ${frameAttrs} style="width:380px;height:214px;position:relative"><video></video></div>
  <div class="actions"><button>View prompt</button><button>Personalize This Demo</button></div></article>`;
const tick = (ms = 200) => vi.advanceTimersByTimeAsync(ms);
let store;

beforeEach(() => {
  document.body.setAttribute('data-pz-scope', 'landing');
  vi.useFakeTimers();
  globalThis.IntersectionObserver = class { constructor(cb) { this.cb = cb; } observe(el) { this.cb([{ target: el, isIntersecting: true }]); } unobserve() {} disconnect() {} };
  globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} };
  store = createPersonalizeStore({ load: defaultDraft, save: () => {} });
});
afterEach(() => { stopPersonalizeRails(); vi.useRealTimers(); document.body.innerHTML = ''; });

describe('recipes', () => {
  it('only the landing page gets rails: other pages never do', async () => {
    document.body.removeAttribute('data-pz-scope');
    document.body.innerHTML = CARD();
    startPersonalizeRails({ store, onPreviewApprove: vi.fn(), onPractice: vi.fn() });
    await tick();
    expect(document.querySelectorAll('[data-pz-rail]')).toHaveLength(0);
    document.body.setAttribute('data-pz-scope', 'landing');
  });

  it('resolves tokens and drops boxes with missing fields', () => {
    const boxes = resolveRecipe(null, { ...SAMPLE_INPUTS, painPoint: '' });
    expect(boxes.map((b) => b.text)).toEqual(['Hi Alex, this one is for you', 'ACME CO']);
    expect(resolveRecipe(null, {})[0].text).toBe('Hi there, this one is for you');
  });
});

describe('eligibility', () => {
  it('skips comparison demos only', () => {
    expect(isComparisonDemo({ slug: 'grok-vs-seedance-2-0-comparison-skateboarder' })).toBe(true);
    expect(isComparisonDemo({ slug: 'luxury-perfume-commercial', title: 'Luxury perfume' })).toBe(false);
  });
});

describe('sidebar on OpenHiggsBolt demo cards', () => {
  it('adds a left-edge sidebar only to marked frames and leaves the buttons alone', () => {
    document.body.innerHTML = CARD() + CARD('data-no-personalize');
    const actions = document.querySelector('.actions').outerHTML;
    startPersonalizeRails({ store });
    expect(document.querySelectorAll('[data-pz-rail]')).toHaveLength(1);
    expect(document.querySelector('.actions').outerHTML).toBe(actions);
    expect(document.querySelector('[data-pz-rail]').style.left).toBe('0px');
  });

  it('slides out as a column beside the video instead of covering it, and keeps the Before/After bar', async () => {
    document.body.innerHTML = CARD();
    startPersonalizeRails({ store });
    await tick();
    document.querySelector('[data-pz-rail] button').click();
    const root = document.querySelector('[data-pz-rail]');
    expect(root.style.width).toBe('300px'); // a bounded column, not the whole frame
    expect(root.style.maxWidth).toBe('58%');
    expect(root.style.right).toBe('auto');
    expect(document.querySelector('[data-pz-viewbar]').style.display).toBe('flex');
  });

  it('narrow cards use a bottom sheet with a link to the bigger window; wide cards use the side column', async () => {
    document.body.innerHTML = CARD();
    const onPractice = vi.fn();
    startPersonalizeRails({ store, onPractice });
    await tick();
    const frame = document.querySelector('[data-pz-rail]').parentElement;
    const link = () => [...document.querySelectorAll('[data-pz-rail] button')].find((b) => b.textContent.startsWith('Type in a bigger'));
    Object.defineProperty(frame, 'clientWidth', { configurable: true, value: 400 });
    document.querySelector('[data-pz-rail] button').click();
    expect(document.querySelector('[data-pz-rail]').style.height).toBe('66%');
    expect(link().style.display).toBe('block');
    link().click();
    expect(onPractice).toHaveBeenCalledTimes(1);
    Object.defineProperty(frame, 'clientWidth', { configurable: true, value: 640 });
    document.querySelector('[data-pz-rail] button').click();
    expect(document.querySelector('[data-pz-rail]').style.width).toBe('300px');
    expect(link().style.display).toBe('none');
  });

  it('disconnects the auto-demo observers when the rails stop', async () => {
    const made = [];
    globalThis.IntersectionObserver = class { constructor() { this.disconnect = vi.fn(); made.push(this); } observe() {} unobserve() {} };
    document.body.innerHTML = CARD() + CARD();
    startPersonalizeRails({ store });
    await tick();
    expect(made.length).toBeGreaterThan(0);
    stopPersonalizeRails();
    for (const io of made) expect(io.disconnect).toHaveBeenCalled();
  });

  it('expands on click, shows overlays for typed details, and stops clicks reaching the card', async () => {
    document.body.innerHTML = CARD();
    const onCard = vi.fn();
    document.querySelector('article').addEventListener('click', onCard);
    startPersonalizeRails({ store });
    document.querySelector('[data-pz-rail] button').click();
    expect(onCard).not.toHaveBeenCalled();
    const first = document.querySelector('[data-pz-rail] input[placeholder="Alex"]');
    first.value = 'Dana'; first.dispatchEvent(new Event('input', { bubbles: true }));
    await tick(300);
    expect(document.querySelector('[data-pz-overlay]').textContent).toContain('Hi Dana');
  });
});

describe('Before / After / Split and approve', () => {
  it('hides, shows and clips the overlays, and flags a change after approving', async () => {
    document.body.innerHTML = CARD();
    startPersonalizeRails({ store });
    store.setInput('firstName', 'Dana');
    await tick(300);
    const frame = document.querySelector('[data-pz-frame]');
    const layer = () => frame.querySelector('[data-pz-overlay]');
    expect(frame.querySelector('[data-pz-viewbar]').style.display).toBe('flex');
    store.setView('before'); await tick(10);
    expect(layer().style.visibility).toBe('hidden');
    store.setView('split'); await tick(10);
    expect(layer().style.clipPath).toBe('inset(0 0 0 50%)');
    expect(frame.querySelector('[data-pz-divider] [role=slider]')).not.toBeNull();
    store.approve();
    store.setInput('company', 'Globex');
    expect(store.get().approved).toBe(true);
  });
});

describe('Preview and approve hand-off', () => {
  it('calls the handler registered for the card slug with the typed details', async () => {
    const { registerPreviewApprove, clientFromDetails } = await import('../handoff.js');
    const fn = vi.fn().mockReturnValue(true);
    registerPreviewApprove('x', fn);
    document.body.innerHTML = CARD();
    startPersonalizeRails({ store });
    store.setInput('firstName', 'Dana');
    [...document.querySelectorAll('[data-pz-rail] button')].find((b) => b.textContent.startsWith('Preview and approve')).click();
    await tick(10);
    expect(fn).toHaveBeenCalledTimes(1);
    expect(clientFromDetails(fn.mock.calls[0][0]).name).toBe('Dana');
  });

  it('says so when no full-editor handler is registered for the card', async () => {
    const { registerPreviewApprove } = await import('../handoff.js');
    registerPreviewApprove('x', () => false); // a handler that declines, as when none applies to this card
    document.body.innerHTML = CARD();
    startPersonalizeRails({ store });
    [...document.querySelectorAll('[data-pz-rail] button')].find((b) => b.textContent.startsWith('Preview and approve')).click();
    await tick(10);
    expect(document.querySelector('[data-pz-rail]').textContent).toMatch(/not available for this video/);
  });

  it('carries the discovered logo and accent colour into the editor hand-off', async () => {
    const { assetsFromDetails, brandColorsFromDetails } = await import('../handoff.js');
    const state = { brand: { logo: 'https://acme.test/logo.png', accent: '#ff8800' } };
    expect(brandColorsFromDetails(state)).toEqual({ primary: '#ff8800' });
    expect(assetsFromDetails(state)).toBeTruthy();
    expect(brandColorsFromDetails({ brand: { accent: 'red' } })).toBeUndefined();
    expect(assetsFromDetails({ brand: { logo: '' } })).toBeUndefined();
  });
});
