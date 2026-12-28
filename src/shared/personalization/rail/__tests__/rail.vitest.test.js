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

describe('3D carousel hit-testing', () => {
  it('lifts the tab and the compare bar a pixel forward, on the card before opening and again after the stage closes', async () => {
    document.body.innerHTML = CARD();
    startPersonalizeRails({ store, onPreviewApprove: vi.fn(), onPractice: vi.fn() });
    await tick();
    const rail = document.querySelector('[data-pz-rail]');
    expect(rail.style.transform).toContain('translateZ(1px)');
    const barOnCard = document.querySelector('[data-pz-viewbar]');
    expect(barOnCard).not.toBeNull();
    expect(barOnCard.style.transform).toContain('translateZ(1px)');
    expect(barOnCard.style.transform).toContain('translateX(-50%)');
    rail.querySelector('button').click();
    await tick();
    expect(document.querySelector('[data-pz-stage-root]')).not.toBeNull();
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    await tick();
    expect(document.querySelector('[data-pz-stage-root]')).toBeNull();
    const barBack = document.querySelector('[data-pz-viewbar]');
    expect(barBack).not.toBeNull();
    expect(barBack.style.transform).toContain('translateZ(1px)');
    expect(barBack.closest('[data-pz-frame]')).not.toBeNull();
  });
});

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

  it('opens a pop-out stage with the form beside the same clip, and never puts the form over the card video', async () => {
    document.body.innerHTML = CARD();
    startPersonalizeRails({ store });
    await tick();
    const frame = document.querySelector('[data-pz-frame]');
    document.querySelector('[data-pz-rail] button').click();
    const stage = document.querySelector('[data-pz-stage-root]');
    expect(stage).toBeTruthy();
    expect(stage.querySelector('[role=dialog]').getAttribute('aria-modal')).toBe('true');
    expect(stage.querySelector('input[placeholder="Alex"]')).toBeTruthy(); // the form lives in the stage
    expect(frame.querySelector('input')).toBeNull(); // and not inside the card's video frame
    expect(stage.querySelector('[data-pz-stage]')).toBeTruthy();
    expect(document.querySelectorAll('[data-pz-stage] [data-pz-rail]')).toHaveLength(0); // the stage never gets its own rail
    expect(stage.querySelector('[data-pz-viewbar]')).toBeTruthy(); // Before / After / Split sits on the stage video
  });

  it('closes on Escape and on the backdrop, returns the form to the card and restores page scroll', async () => {
    document.body.innerHTML = CARD();
    document.body.style.overflow = 'auto';
    startPersonalizeRails({ store });
    await tick();
    const tab = document.querySelector('[data-pz-rail] button');
    tab.click();
    expect(document.body.style.overflow).toBe('hidden');
    document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
    expect(document.querySelector('[data-pz-stage-root]')).toBeNull();
    expect(document.body.style.overflow).toBe('auto');
    tab.click();
    document.querySelector('[data-pz-stage-root]').dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
    expect(document.querySelector('[data-pz-stage-root]')).toBeNull();
  });

  it('wears the site palette (#22d3ee), not the modal cyan', async () => {
    document.body.innerHTML = CARD();
    startPersonalizeRails({ store });
    await tick();
    document.querySelector('[data-pz-rail] button').click();
    const html = document.querySelector('[data-pz-stage-root]').outerHTML.toLowerCase();
    expect(html).toContain('rgb(34, 211, 238)');
    expect(html).not.toContain('rgb(41, 211, 242)');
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
    const first = document.querySelector('[data-pz-stage-root] input[placeholder="Alex"]');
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
    // The stage reopens so the message is on screen, not inside a closed panel.
    expect(document.body.textContent).toMatch(/not available for this video/);
    expect(document.querySelector('[data-pz-stage-root]')).toBeTruthy();
  });

  it('plays a nested lazy wrapper\'s source on the stage when the card video has none yet', async () => {
    document.body.innerHTML = `<article><div data-pz-frame data-pz-slug="x" style="width:380px;height:214px;position:relative"><div data-pz-src="/clip-nested.mp4"><video></video></div></div></article>`;
    startPersonalizeRails({ store });
    document.querySelector('[data-pz-rail]').querySelector('button, [role="button"]')?.click();
    const v = document.querySelector('[data-pz-stage] video');
    expect(v?.getAttribute('src') || v?.src || '').toMatch(/clip-nested\.mp4/);
  });

  it('does not reopen a destroyed rail when a launch fails late', async () => {
    const { registerPreviewApprove } = await import('../handoff.js');
    let reject;
    registerPreviewApprove('x', () => new Promise((_r, rej) => { reject = rej; }));
    document.body.innerHTML = CARD();
    startPersonalizeRails({ store });
    document.querySelector('[data-pz-rail]').querySelector('button, [role="button"]')?.click();
    [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Preview and approve')).click();
    stopPersonalizeRails();
    reject(new Error('late'));
    await tick(10);
    expect(document.querySelector('[data-pz-stage-root]')).toBeNull();
  });

  it('does not reopen a destroyed rail when the practice launch rejects late', async () => {
    document.body.innerHTML = CARD();
    let reject;
    startPersonalizeRails({ store, onPractice: () => new Promise((_r, rej) => { reject = rej; }) });
    document.querySelector('[data-pz-rail]').querySelector('button, [role="button"]')?.click();
    [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('See the real video'))?.click();
    stopPersonalizeRails();
    reject(new Error('late'));
    await tick(10);
    expect(document.querySelector('[data-pz-stage-root]')).toBeNull();
  });

  it('does not reopen a destroyed rail when the full preview resolves false late', async () => {
    document.body.innerHTML = CARD();
    let resolve;
    startPersonalizeRails({ store, onPreviewApprove: Object.assign(() => new Promise((r) => { resolve = r; }), { available: () => true }) });
    document.querySelector('[data-pz-rail]').querySelector('button, [role="button"]')?.click();
    [...document.querySelectorAll('button')].find((b) => b.textContent.startsWith('Preview and approve')).click();
    stopPersonalizeRails();
    resolve(false);
    await tick(10);
    expect(document.querySelector('[data-pz-stage-root]')).toBeNull();
  });

  it('stops a demo that is already running when the rails stop', async () => {
    const s = createPersonalizeStore({ load: () => defaultDraft(), save: () => {} });
    document.body.innerHTML = CARD();
    startPersonalizeRails({ store: s });
    s.startDemo();
    expect(s.get().demoing).toBe(true);
    stopPersonalizeRails();
    expect(s.get().demoing).toBeFalsy();
  });

  it('hides the full-editor button on a card whose demo registered no hand-off (studio tour frames)', async () => {
    document.body.innerHTML = CARD().replace('data-pz-slug="x"', 'data-pz-slug="studio-tour-none"');
    startPersonalizeRails({ store });
    document.querySelector('[data-pz-rail] [role="button"], [data-pz-rail] button')?.click();
    const full = [...document.querySelectorAll('[data-pz-stage-root] button, [data-pz-rail] button')].find((b) => b.textContent.startsWith('Preview and approve'));
    expect(full?.style.display).toBe('none');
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

describe('Preview and approve hand-off from the practice studio', () => {
  it('passes the studio settings to the card handler, and nothing extra from the rail', async () => {
    const { registerPreviewApprove, defaultPreviewApprove } = await import('../handoff.js');
    const fn = vi.fn().mockReturnValue(true);
    registerPreviewApprove('x', fn);
    document.body.innerHTML = CARD();
    const frame = document.querySelector('[data-pz-frame]');
    const state = { inputs: { firstName: 'Dana' } };
    const settings = { videoTrimStart: 2, layers: [] };
    await defaultPreviewApprove(frame, state, null, { previewSettings: settings });
    expect(fn).toHaveBeenLastCalledWith(state, null, { previewSettings: settings });
    // The rail path has no studio state: the handler is called with exactly the two arguments it always got.
    await defaultPreviewApprove(frame, state, null);
    expect(fn.mock.calls[1]).toEqual([state, null]);
  });
});

describe('clicks inside the stage never reach the card behind it', () => {
  // React listens at the document and finds the target's owner when the event gets there. Closing the stage moves the form
  // back into the card mid-click, so without the guard the card's own click (open its detail page) would run.
  const clickThrough = async (label, opts) => {
    document.body.innerHTML = CARD();
    const reachedCard = vi.fn();
    document.addEventListener('click', (e) => { if (e.target.closest && e.target.closest('article')) reachedCard(); });
    startPersonalizeRails({ store, onPreviewApprove: vi.fn(async () => true), onPractice: vi.fn(async () => {}), ...opts });
    await tick();
    document.querySelector('[data-pz-rail] button').click();
    await tick();
    expect(document.querySelector('[data-pz-stage-root]')).not.toBeNull();
    const btn = [...document.querySelectorAll('[data-pz-stage-root] button')].find((b) => b.textContent.startsWith(label));
    expect(btn).toBeTruthy();
    btn.click();
    await tick();
    return reachedCard;
  };

  it('"See the real video" opens the studio without opening the card\'s detail page', async () => {
    expect((await clickThrough('See the real video')).mock.calls.length).toBe(0);
  });

  it('"Preview and approve" opens the editor without opening the card\'s detail page', async () => {
    expect((await clickThrough('Preview and approve')).mock.calls.length).toBe(0);
  });
});
