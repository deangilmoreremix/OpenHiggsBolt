// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React, { act } from 'react';
import { createRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';

vi.hoisted(() => { globalThis.IS_REACT_ACT_ENVIRONMENT = true; globalThis.ResizeObserver = class { observe() {} unobserve() {} disconnect() {} }; });
import { puckConfig } from '../puck/config.jsx';
import { PageContext } from '../puck/context.js';
import { ViewerContext } from '../puck/context.js';
import { VideoPlayer, LeadForm, PageImage, ImageScope } from '../puck/components.jsx';
import { PackagesCard, CalculatorBlock } from '../puck/salesBlocks.jsx';
import { visibilityOf, hiddenWhen } from '../puck/visibility.jsx';
import { isVisible } from '../enhance/variants.js';
import { sanitizeConfig } from '../templates.js';
import { sanitizeExtras } from '../enhance/configExtras.js';

const VIDEO = 'https://x.supabase.co/storage/v1/object/public/uploads/u/clip.mp4';
const ctx = (extra = {}) => ({ page: { id: 'page1234', video_url: VIDEO, title: 'Demo' }, tokens: {}, handlers: {}, preview: false, ...extra });
const wrap = (c, viewer, node) => <PageContext.Provider value={c}><ViewerContext.Provider value={viewer}>{node}</ViewerContext.Provider></PageContext.Provider>;
const ssr = (c, viewer, node) => renderToString(wrap(c, viewer, node));
const roots = [];
const mount = (c, viewer, node) => { const root = document.createElement('div'); document.body.appendChild(root); const r = createRoot(root); roots.push(r); act(() => r.render(wrap(c, viewer, node))); return { root }; };
beforeEach(() => {
  roots.splice(0).forEach((r) => { try { act(() => r.unmount()); } catch { /* gone */ } });
  document.body.innerHTML = '';
  window.history.replaceState({}, '', '/');
  vi.spyOn(window.HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
  vi.spyOn(window.HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
});
const tick = (video, t) => { Object.defineProperty(video, 'currentTime', { value: t, writable: true, configurable: true }); act(() => { video.dispatchEvent(new Event('timeupdate')); }); };
const start = (video) => { act(() => { video.dispatchEvent(new Event('pointerdown', { bubbles: true })); }); act(() => { video.dispatchEvent(new Event('play')); }); };   // the visitor presses play (a gesture), then it plays
const type = (el, value) => { const proto = Object.getPrototypeOf(el); Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, value); act(() => { el.dispatchEvent(new Event(el.tagName === 'SELECT' ? 'change' : 'input', { bubbles: true })); }); };
const click = (el) => act(() => { el.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })); });

describe('legacy single timed button', () => {
  const legacy = { ctaAt: 5, ctaLabel: 'Book now', ctaUrl: 'https://example.com/book' };
  it('renders exactly the same markup whether or not the new options exist', () => {
    const plain = ssr(ctx({ preview: true }), legacy, <VideoPlayer />);
    const withEmpty = ssr(ctx({ preview: true }), { ...legacy, cues: '', branching: '', playlist: '', extras: 'no' }, <VideoPlayer />);
    expect(withEmpty).toBe(plain);
    expect(plain).toContain('pk-video-cta'); expect(plain).not.toContain('pk-cues'); expect(plain).not.toContain('pk-vbar');
  });
  it('still shows at its moment and fires onCta once clicked', () => {
    const onCta = vi.fn();
    const { root } = mount(ctx({ handlers: { onCta } }), legacy, <VideoPlayer />);
    expect(root.querySelector('.pk-video-cta')).toBeNull();
    const video = root.querySelector('video'); start(video); tick(video, 6);
    const link = root.querySelector('.pk-video-cta'); expect(link.getAttribute('href')).toBe('https://example.com/book');
    click(link); expect(onCta).toHaveBeenCalledTimes(1);
  });
});

describe('interactive cues', () => {
  const cues = JSON.stringify([
    { id: 'b', type: 'cta', start: 20, label: 'Second', action: { kind: 'link', value: 'https://example.com/2' } },
    { id: 'a', type: 'cta', start: 5, end: 15, label: 'First', action: { kind: 'link', value: 'https://example.com/1' } },
    { id: 'h', type: 'hotspot', start: 5, label: 'Pricing', x: 0.3, y: 0.4, action: { kind: 'scroll', value: '#pricing' } },
    { id: 'c1', type: 'chapter', start: 0, label: 'Intro' },
    { id: 'c2', type: 'chapter', start: 30, label: 'Offer' },
    { id: 'e', type: 'end', start: 0, label: 'Book a call', action: { kind: 'link', value: 'https://example.com/call' } },
  ]);
  it('shows cues in time order, removes one at its end and brings back none after a seek back', () => {
    const { root } = mount(ctx(), { cues }, <VideoPlayer />);
    const video = root.querySelector('video'); start(video);
    expect(root.querySelectorAll('.pk-cuebox-cta').length).toBe(0);
    tick(video, 6); expect([...root.querySelectorAll('.pk-cuebox-cta')].map((a) => a.textContent)).toEqual(['First']);
    tick(video, 21); expect([...root.querySelectorAll('.pk-cuebox-cta')].map((a) => a.textContent)).toEqual(['Second']);
    tick(video, 2); expect(root.querySelectorAll('.pk-cuebox-cta').length).toBe(0);
  });
  it('chapters seek and mark the current one', () => {
    const { root } = mount(ctx(), { cues }, <VideoPlayer />);
    const video = root.querySelector('video'); start(video);
    const buttons = [...root.querySelectorAll('nav[aria-label="Chapters"] button')];
    expect(buttons.map((b) => b.textContent)).toEqual(['0:00 Intro', '0:30 Offer']);
    click(buttons[1]); expect(video.currentTime).toBe(30);
    tick(video, 31); expect(root.querySelector('nav[aria-label="Chapters"] button[aria-current="true"]').textContent).toContain('Offer');
  });
  it('every hotspot is a real button in a labelled list, so the keyboard can reach and use it', () => {
    const html = ssr(ctx({ preview: true }), { cues }, <VideoPlayer />);
    expect(html).toMatch(/<ul class="pk-hotspots" aria-label="Links in this video"><li[^>]*><button type="button" class="pk-hotspot" aria-label="Pricing"/);
    const scrolled = vi.fn(); const target = document.createElement('section'); target.id = 'pricing'; target.scrollIntoView = scrolled; document.body.appendChild(target);
    const { root } = mount(ctx(), { cues }, <VideoPlayer />);
    start(root.querySelector('video')); tick(root.querySelector('video'), 6);
    const btn = root.querySelector('ul[aria-label="Links in this video"] button'); expect(btn.tagName).toBe('BUTTON'); expect(btn.tabIndex).toBe(0);
    click(btn); expect(scrolled).toHaveBeenCalled();
  });
  it('shows the end screen when the video ends and reports interactions only through onInteraction', () => {
    const onInteraction = vi.fn(); const onComplete = vi.fn();
    const { root } = mount(ctx({ handlers: { onInteraction, onComplete } }), { cues }, <VideoPlayer />);
    const video = root.querySelector('video'); start(video); act(() => { video.dispatchEvent(new Event('ended')); });
    expect(root.querySelector('.pk-endscreen a').getAttribute('href')).toBe('https://example.com/call'); expect(onComplete).toHaveBeenCalledTimes(1);
    click([...root.querySelectorAll('.pk-endscreen button')].find((b) => b.textContent === 'Watch again')); expect(root.querySelector('.pk-endscreen')).toBeNull();
  });
  it('works with no onInteraction handler at all', () => {
    const { root } = mount(ctx({ handlers: {} }), { cues }, <VideoPlayer />);
    start(root.querySelector('video')); expect(() => click(root.querySelectorAll('nav[aria-label="Chapters"] button')[1])).not.toThrow();
  });
  it('a timed lead form pauses the video, sends the lead and resumes', async () => {
    const onLead = vi.fn(async () => ({}));
    const formCues = JSON.stringify([{ id: 'f', type: 'form', start: 3, label: 'Get the checklist' }]);
    const { root } = mount(ctx({ handlers: { onLead } }), { cues: formCues }, <VideoPlayer />);
    const video = root.querySelector('video'); start(video); tick(video, 4);
    expect(window.HTMLMediaElement.prototype.pause).toHaveBeenCalled();
    type(root.querySelector('.pk-cueform input[name=email]'), 'dana@example.com');
    await act(async () => { root.querySelector('.pk-cueform').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onLead).toHaveBeenCalledTimes(1);
    expect(onLead.mock.calls[0][0].email).toBe('dana@example.com'); expect(onLead.mock.calls[0][1].submissionId).toMatch(/^[a-f0-9]{24}$/);
    expect(root.querySelector('.pk-cueform')).toBeNull(); expect(window.HTMLMediaElement.prototype.play).toHaveBeenCalled();
  });
  it('speed menu is there; picture-in-picture only when the browser has it', () => {
    const { root } = mount(ctx(), { extras: 'yes' }, <VideoPlayer />);
    expect(root.querySelector('select option[value="1.5"]')).not.toBeNull(); expect(root.querySelector('.pk-vctl-pip')).toBeNull();
    document.pictureInPictureEnabled = true;
    const again = mount(ctx(), { extras: 'yes' }, <VideoPlayer />);
    document.pictureInPictureEnabled = undefined;
    expect(again.root.querySelector('.pk-vctl-pip')).toBeNull();   // the element itself has no requestPictureInPicture in jsdom
  });
});

describe('question cues with answers (VP-064)', () => {
  const run = async (cue, handlers = {}) => {
    const onLead = vi.fn(async () => ({}));
    const m = mount(ctx({ handlers: { onLead, ...handlers } }), { cues: JSON.stringify([{ id: 'q', type: 'question', start: 1, label: 'Which fits you best?', ...cue }]) }, <VideoPlayer />);
    const video = m.root.querySelector('video'); start(video); tick(video, 2);
    return { ...m, onLead };
  };
  it('a plain question (no choices configured) gets a short answer box and sends it to the lead endpoint', async () => {
    const { root, onLead } = await run({});
    type(root.querySelector('.pk-question input[type=text]'), 'Installation');
    await act(async () => { root.querySelector('.pk-question form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onLead).toHaveBeenCalledTimes(1);
    const [fields, meta] = onLead.mock.calls[0];
    expect(fields).toEqual({ 'Which fits you best': 'Installation', message: 'Video question: Which fits you best?' });
    expect(meta.submissionId).toMatch(/^[a-f0-9]{24}$/);
    expect(root.querySelector('.pk-question [role=status]').textContent).toContain('answer was sent');
  });
  it('choices are radio buttons; an answer is needed first, and a configured consent must be ticked', async () => {
    const { root, onLead } = await run({ choices: ['Service', 'Product'], consent: 'You may contact me about my answer' });
    const send = async () => { await act(async () => { root.querySelector('.pk-question form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); }); };
    expect([...root.querySelectorAll('.pk-question input[type=radio]')].map((r) => r.value)).toEqual(['Service', 'Product']);
    await send(); expect(onLead).not.toHaveBeenCalled(); expect(root.querySelector('.pk-question [role=status]').textContent).toContain('Choose');
    click(root.querySelectorAll('.pk-question input[type=radio]')[1]);
    await send(); expect(onLead).not.toHaveBeenCalled(); expect(root.querySelector('.pk-question [role=status]').textContent).toContain('tick');
    click(root.querySelector('.pk-question input[type=checkbox]'));
    await send(); expect(onLead).toHaveBeenCalledTimes(1);
    expect(onLead.mock.calls[0][0]).toEqual({ 'Which fits you best': 'Product', Consent: 'Yes', message: 'Video question: Which fits you best?' });
  });
  it('a failed send keeps the answer open and says so; a question marked answer:none keeps only Continue', async () => {
    const failing = await run({}, { onLead: async () => ({ error: 'x' }) });
    type(failing.root.querySelector('.pk-question input[type=text]'), 'Hello');
    await act(async () => { failing.root.querySelector('.pk-question form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(failing.root.querySelector('.pk-question [role=status]').textContent).toContain('Could not send');
    const none = await run({ answer: 'none', action: { kind: 'seek', value: '4' } });
    expect(none.root.querySelector('.pk-question input')).toBeNull(); expect(none.root.querySelector('.pk-question button').textContent).toBe('Continue');
  });
  it('a question holds the video: it pauses when the question appears, again when a seek back re-arms it, and resumes once the answer is sent', async () => {
    const pause = window.HTMLMediaElement.prototype.pause; const play = window.HTMLMediaElement.prototype.play; pause.mockClear();
    const { root } = await run({ choices: ['A', 'B'] });
    expect(root.querySelector('.pk-question')).not.toBeNull();
    expect(pause).toHaveBeenCalledTimes(1);
    const video = root.querySelector('video');
    tick(video, 2.5); expect(pause).toHaveBeenCalledTimes(1);   // still the same open question: no repeated pause while the viewer keeps watching
    tick(video, 0.2); expect(root.querySelector('.pk-question')).toBeNull();   // seeking back disarms it
    tick(video, 2); expect(pause).toHaveBeenCalledTimes(2);   // and re-arms (and pauses) it
    play.mockClear();
    click(root.querySelectorAll('.pk-question input[type=radio]')[0]);
    await act(async () => { root.querySelector('.pk-question form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(play).toHaveBeenCalledTimes(1);
  });
  it('a question marked answer:none (text plus Continue) does not pause the video', async () => {
    const pause = window.HTMLMediaElement.prototype.pause; pause.mockClear();
    await run({ answer: 'none', action: { kind: 'seek', value: '4' } });
    expect(pause).not.toHaveBeenCalled();
  });
  const both = JSON.stringify([{ id: 'c', type: 'cta', start: 1, label: 'Book now', action: { kind: 'link', value: 'https://example.com/b' } }, { id: 'h', type: 'hotspot', start: 1, label: 'Mug', x: 0.7, y: 0.6, action: { kind: 'link', value: 'https://example.com/m' } }]);
  it('wide screens: the timed button sits in its own box on the picture, apart from the hotspot overlay', () => {
    const { root } = mount(ctx(), { cues: both }, <VideoPlayer />);
    const video = root.querySelector('video'); start(video); tick(video, 2);
    expect(root.querySelector('.pk-cues .pk-hotspot')).not.toBeNull(); expect(root.querySelector('.pk-cues .pk-cuebox')).toBeNull();
    expect(root.querySelector('.pk-video > .pk-cuebox:not(.pk-cuebox--below) .pk-cuebox-cta')).not.toBeNull();
  });
  it('narrow screens: the timed button and the hotspot are laid out apart (button under the picture), both still real controls', () => {
    const mm = vi.fn((query) => ({ matches: /max-width: 900px/.test(query), media: query, addEventListener() {}, removeEventListener() {} }));
    vi.stubGlobal('matchMedia', mm); window.matchMedia = mm;
    try {
      const { root } = mount(ctx(), { cues: both }, <VideoPlayer />);
      const video = root.querySelector('video'); start(video); tick(video, 2);
      const box = root.querySelector('.pk-cuebox.pk-cuebox--below');
      expect(box).not.toBeNull(); expect(box.parentElement.classList.contains('pk-video')).toBe(false); expect(box.previousElementSibling.classList.contains('pk-video')).toBe(true);
      expect(root.querySelector('.pk-video .pk-hotspot').tagName).toBe('BUTTON'); expect(box.querySelector('a').getAttribute('href')).toBe('https://example.com/b');
    } finally { vi.unstubAllGlobals(); delete window.matchMedia; }
  });
});

describe('branching and playlists', () => {
  const A = 'https://cdn.test/a.mp4'; const B = 'https://cdn.test/b.mp4';
  const branching = JSON.stringify({ start: 'a', nodes: [{ id: 'a', title: 'A', url: A, choices: [{ label: 'Go to B', to: 'b' }] }, { id: 'b', title: 'B', url: B, choices: [] }] });
  it('is off unless configured, and a looping graph is ignored', () => {
    expect(ssr(ctx(), {}, <VideoPlayer />)).toContain(`src="${VIDEO}"`);
    const loop = JSON.stringify({ start: 'a', nodes: [{ id: 'a', url: A, choices: [{ label: 'x', to: 'b' }] }, { id: 'b', url: B, choices: [{ label: 'y', to: 'a' }] }] });
    expect(ssr(ctx(), { branching: loop }, <VideoPlayer />)).toContain(`src="${VIDEO}"`);
  });
  it('plays the first clip, offers the choice at the end and moves on', () => {
    const onComplete = vi.fn();
    const { root } = mount(ctx({ handlers: { onComplete } }), { branching }, <VideoPlayer />);
    const video = root.querySelector('video'); expect(video.getAttribute('src')).toBe(A);
    start(video); act(() => { video.dispatchEvent(new Event('ended')); });
    expect(onComplete).not.toHaveBeenCalled();
    click([...root.querySelectorAll('.pk-endscreen button')].find((b) => b.textContent === 'Go to B'));
    expect(root.querySelector('video').getAttribute('src')).toBe(B);
  });
  it('the last clip of a path still has an end screen: Watch again restarts from the first clip', () => {
    const { root } = mount(ctx(), { branching }, <VideoPlayer />);
    let video = root.querySelector('video'); start(video); act(() => { video.dispatchEvent(new Event('ended')); });
    click([...root.querySelectorAll('.pk-endscreen button')].find((b) => b.textContent === 'Go to B'));
    expect(root.querySelector('video').getAttribute('src')).toBe(B);
    video = root.querySelector('video'); start(video); act(() => { video.dispatchEvent(new Event('ended')); });
    expect([...root.querySelectorAll('.pk-endscreen button')].map((b) => b.textContent)).toEqual(['Watch again']);
    click(root.querySelector('.pk-endscreen button'));
    expect(root.querySelector('video').getAttribute('src')).toBe(A); expect(root.querySelector('.pk-endscreen')).toBeNull();
  });
  it('the last clip also shows a configured end-screen button', () => {
    const cues = JSON.stringify([{ id: 'e', type: 'end', start: 0, label: 'Book a call', action: { kind: 'link', value: 'https://example.com/call' } }]);
    const { root } = mount(ctx(), { branching, cues }, <VideoPlayer />);
    let video = root.querySelector('video'); start(video); act(() => { video.dispatchEvent(new Event('ended')); });
    click([...root.querySelectorAll('.pk-endscreen button')].find((b) => b.textContent === 'Go to B'));
    video = root.querySelector('video'); start(video); act(() => { video.dispatchEvent(new Event('ended')); });
    expect(root.querySelector('.pk-endscreen a').getAttribute('href')).toBe('https://example.com/call');
    expect([...root.querySelectorAll('.pk-endscreen button')].map((b) => b.textContent)).toEqual(['Watch again']);
  });
  it('a playlist lists its clips and offers the next one', () => {
    const playlist = JSON.stringify([{ title: 'One', url: A }, { title: 'Two', url: B }]);
    const { root } = mount(ctx(), { playlist }, <VideoPlayer />);
    expect([...root.querySelectorAll('nav[aria-label="Playlist"] button')].map((b) => b.textContent)).toEqual(['One', 'Two']);
    const video = root.querySelector('video'); start(video); act(() => { video.dispatchEvent(new Event('ended')); });
    click([...root.querySelectorAll('.pk-endscreen button')].find((b) => b.textContent.startsWith('Up next')));
    expect(root.querySelector('video').getAttribute('src')).toBe(B);
  });
});

describe('section visibility', () => {
  const sw = { mobile: false, tablet: true, desktop: true };
  it('turns the choices into a rule that isVisible evaluates per device', () => {
    const vis = visibilityOf(sw);
    expect(isVisible(vis, { device: 'mobile' })).toBe(false); expect(isVisible(vis, { device: 'tablet' })).toBe(true); expect(isVisible(vis, { device: 'desktop' })).toBe(true);
    expect(visibilityOf({ mobile: true, tablet: true, desktop: true, personal: 'any' })).toBeNull(); expect(visibilityOf(undefined)).toBeNull();
    const tok = visibilityOf({ key: 'company', op: 'exists' });
    expect(isVisible(tok, { tokens: { company: 'Acme' } })).toBe(true); expect(isVisible(tok, { tokens: {} })).toBe(false);
    const dated = visibilityOf({ after: '2026-12-01', before: '2026-12-31' });
    expect(isVisible(dated, { now: Date.parse('2026-12-10') })).toBe(true); expect(isVisible(dated, { now: Date.parse('2027-01-02') })).toBe(false);
  });
  const Text = puckConfig.components.TextBlock.render;
  const base = { eyebrow: '', title: 'Hello there', text: 'Body', align: 'center' };
  it('every component has the showWhen field', () => { Object.values(puckConfig.components).forEach((c) => expect(c.fields.showWhen).toBeTruthy()); });
  it('device rules are CSS (server HTML already right); personal-link rules are decided at render', () => {
    const html = renderToString(<PageContext.Provider value={ctx()}><Text {...base} showWhen={sw} /></PageContext.Provider>);
    expect(html).toContain('data-hide-mobile="1"'); expect(html).not.toContain('data-hide-desktop');
    const personal = { personal: 'yes' };
    expect(renderToString(<PageContext.Provider value={ctx()}><Text {...base} showWhen={personal} /></PageContext.Provider>)).toBe('');
    expect(renderToString(<PageContext.Provider value={ctx({ personalLink: true })}><Text {...base} showWhen={personal} /></PageContext.Provider>)).toContain('Hello there');
    expect(renderToString(<PageContext.Provider value={ctx()}><Text {...base} /></PageContext.Provider>)).not.toContain('pk-vis');
  });
  it('in the editor a hidden section is still drawn, with a badge that says when it is hidden', () => {
    const html = renderToString(<PageContext.Provider value={ctx({ preview: true })}><Text {...base} showWhen={{ personal: 'yes', mobile: false }} /></PageContext.Provider>);
    expect(html).toContain('Hello there'); expect(html).toContain('Hidden when viewed on a phone or it is not a personal link');
    expect(hiddenWhen({ key: 'city', op: 'equals', value: 'Oslo' })).toBe('Hidden when city does not equal “Oslo”');
  });
});

describe('pictures', () => {
  it('first picture eager, the rest lazy with width and height; focal point and fit as variables', () => {
    const html = renderToString(<ImageScope><PageImage src="https://cdn.test/a.jpg" alt="A" ratio="16/9" fit="contain" focusX={20} focusY={80} /><PageImage src="https://cdn.test/b.jpg" alt="B" ratio="4/3" /></ImageScope>);
    const [first, second] = html.match(/<img[^>]*>/g);
    expect(first).toContain('loading="eager"'); expect(first).toContain('width="1600"'); expect(first).toContain('--pk-fx:20%'); expect(first).toContain('--pk-fit:contain'); expect(first).toContain('--pk-ar:16/9');
    expect(second).toContain('loading="lazy"'); expect(second).toContain('height="1200"');
  });
  it('a plain picture keeps its old markup', () => {
    expect(renderToString(<PageImage src="https://cdn.test/a.jpg" alt="A" />)).toBe('<img class="pk-image pk-image--round" src="https://cdn.test/a.jpg" alt="A" loading="lazy"/>');
  });
});

describe('sales blocks', () => {
  const plans = [
    { name: 'Starter', price: '29', currency: 'USD', interval: 'month', features: 'One video\nAnalytics', url: 'https://buy.stripe.com/abc', highlighted: false },
    { name: 'Pro', price: '99', currency: 'USD', interval: 'once', features: 'Everything', url: 'https://evil.example.com/pay', highlighted: true },
    { name: 'Custom', price: '', currency: '', features: '', url: '' },
  ];
  it('shows formatted prices, the highlighted plan, and links only to allow-listed checkout hosts', () => {
    const html = renderToString(<PageContext.Provider value={ctx()}><PackagesCard title="Plans" plans={plans} /></PageContext.Provider>);
    expect(html).toContain('$29 / month'); expect(html).toContain('$99'); expect(html).toContain('Contact us');
    expect(html).toContain('pk-pkg--hot'); expect(html).toContain('href="https://buy.stripe.com/abc"'); expect(html).not.toContain('evil.example.com');
  });
  const calc = { title: 'Save', inputs: [{ key: 'n', label: 'Calls', unit: 'calls', min: 0, max: 100, step: 1, default: 10 }], resultLabel: 'Hours', resultUnit: 'h', decimals: 1, expression: '{"op":"mul","args":[{"in":"n"},2]}', assumptions: 'An estimate.' };
  it('calculates with the visitor numbers into a polite live region, with labelled inputs', () => {
    const { root } = mount(ctx(), {}, <CalculatorBlock {...calc} />);
    const live = root.querySelector('[aria-live="polite"]'); expect(live.textContent).toContain('20.0 h');
    expect(root.querySelector('label').textContent).toContain('Calls');
    type(root.querySelector('input[type=number]'), '30'); expect(root.querySelector('[aria-live="polite"]').textContent).toContain('60.0 h');
    type(root.querySelector('input[type=number]'), '9999'); expect(root.querySelector('[aria-live="polite"]').textContent).toContain('200.0 h');   // clamped to the input's range
  });
  it('refuses a formula it cannot validate (no eval)', () => {
    expect(renderToString(<PageContext.Provider value={ctx()}><CalculatorBlock {...calc} expression='alert(1)' /></PageContext.Provider>)).toBe('');
  });
});

describe('multi-step and conditional lead form', () => {
  const fields = [
    { key: 'name', label: 'Name', type: 'text', required: true, step: 1 },
    { key: 'email', label: 'Email', type: 'email', required: true, step: 1 },
    { key: 'kind', label: 'You are', type: 'select', options: 'Owner\nAgency', required: true, step: 2 },
    { key: 'agencyname', label: 'Agency name', type: 'text', required: true, step: 2, showIf: { key: 'kind', op: 'equals', value: 'Agency' } },
  ];
  it('validates each step, shows progress, goes back, and sends one stable submission id with the attribution', async () => {
    window.history.replaceState({}, '', '/?utm_source=newsletter&utm_medium=email');
    const onLead = vi.fn(async () => ({}));
    const { root } = mount(ctx({ handlers: { onLead } }), {}, <LeadForm title="T" fields={fields} />);
    expect(root.querySelector('.pk-steps-progress').textContent).toBe('Step 1 of 2');
    click([...root.querySelectorAll('button')].find((b) => b.textContent === 'Next'));
    expect(root.textContent).toContain('Name is required'); expect(root.querySelector('.pk-steps-progress').textContent).toBe('Step 1 of 2');
    type(root.querySelector('input[name=name]'), 'Dana'); type(root.querySelector('input[name=email]'), 'nope');
    click([...root.querySelectorAll('button')].find((b) => b.textContent === 'Next')); expect(root.textContent).toContain('Enter a valid email');
    type(root.querySelector('input[name=email]'), 'dana@example.com');
    click([...root.querySelectorAll('button')].find((b) => b.textContent === 'Next'));
    expect(root.querySelector('.pk-steps-progress').textContent).toBe('Step 2 of 2'); expect(root.querySelector('input[name=agencyname]')).toBeNull();
    click([...root.querySelectorAll('button')].find((b) => b.textContent === 'Back')); expect(root.querySelector('input[name=name]').value).toBe('Dana');
    click([...root.querySelectorAll('button')].find((b) => b.textContent === 'Next'));
    type(root.querySelector('select[name=kind]'), 'Agency'); expect(root.querySelector('input[name=agencyname]')).not.toBeNull();
    const form = root.querySelector('form');
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onLead).not.toHaveBeenCalled(); expect(root.textContent).toContain('Agency name is required');
    type(root.querySelector('input[name=agencyname]'), 'Acme Co');
    await act(async () => { form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onLead).toHaveBeenCalledTimes(1);
    const [data, meta] = onLead.mock.calls[0];
    expect(data).toMatchObject({ NAME: 'Dana', EMAIL: 'dana@example.com', 'AGENCY NAME': 'Acme Co' });
    expect(meta.submissionId).toMatch(/^[a-f0-9]{24}$/); expect(meta.attribution).toEqual({ source: 'newsletter', medium: 'email' }); expect(meta.kind).toBe('lead-form');
  });
  it('Next only moves on: it never sends the form, only the last step does', async () => {
    const onLead = vi.fn(async () => ({}));
    const { root } = mount(ctx({ handlers: { onLead } }), {}, <LeadForm fields={fields} />);
    type(root.querySelector('input[name=name]'), 'Dana'); type(root.querySelector('input[name=email]'), 'dana@example.com');
    const nextBtn = [...root.querySelectorAll('button')].find((b) => b.textContent === 'Next');
    expect(nextBtn.type).toBe('button');
    await act(async () => { nextBtn.click(); });   // a real click, including the browser's own submit behaviour
    expect(onLead).not.toHaveBeenCalled();
    expect(root.querySelector('.pk-steps-progress').textContent).toBe('Step 2 of 2'); expect(root.querySelector('.pk-thanks')).toBeNull();
    expect(nextBtn.isConnected).toBe(false);   // the Next button is replaced, not turned into a submit button
    const send = root.querySelector('button[type=submit]'); expect(send).not.toBeNull();
    type(root.querySelector('select[name=kind]'), 'Owner');
    await act(async () => { send.click(); });
    expect(onLead).toHaveBeenCalledTimes(1);
  });
  it('boxes the personal link already answers are not shown again but are still sent; unanswered boxes stay', async () => {
    const onLead = vi.fn(async () => ({}));
    const simple = [{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }, { key: 'company', label: 'Company', type: 'text' }];
    const { root } = mount(ctx({ tokens: { firstname: 'Maya', lastname: 'Chen', company: 'Brightline' }, handlers: { onLead } }), {}, <LeadForm fields={simple} />);
    expect(root.querySelector('input[name=name][type=text]')).toBeNull(); expect(root.querySelector('input[name=company][type=text]')).toBeNull();
    expect(root.querySelector('input[name=email]')).not.toBeNull();
    type(root.querySelector('input[name=email]'), 'maya@example.org');
    await act(async () => { root.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onLead.mock.calls[0][0]).toMatchObject({ NAME: 'Maya Chen', EMAIL: 'maya@example.org', COMPANY: 'Brightline' });
  });
  it('the same holds for a multi-step form, and an anonymous visitor is asked everything', async () => {
    const onLead = vi.fn(async () => ({}));
    const { root } = mount(ctx({ tokens: { firstname: 'Maya' }, handlers: { onLead } }), {}, <LeadForm fields={fields} />);
    expect(root.querySelector('input[name=name]')).toBeNull(); expect(root.querySelector('input[name=email]')).not.toBeNull();
    type(root.querySelector('input[name=email]'), 'maya@example.org');
    await act(async () => { [...root.querySelectorAll('button')].find((b) => b.textContent === 'Next').click(); });
    type(root.querySelector('select[name=kind]'), 'Owner');
    await act(async () => { root.querySelector('button[type=submit]').click(); });
    expect(onLead.mock.calls[0][0]).toMatchObject({ NAME: 'Maya', EMAIL: 'maya@example.org', 'YOU ARE': 'Owner' });
    const anon = mount(ctx(), {}, <LeadForm fields={fields} />);
    expect(anon.root.querySelector('input[name=name]')).not.toBeNull();
  });
  it('drops the answer of a box that is hidden again', async () => {
    const onLead = vi.fn(async () => ({}));
    const one = [{ key: 'kind', label: 'You are', type: 'select', options: 'Owner\nAgency', required: true }, { key: 'agencyname', label: 'Agency name', type: 'text', required: false, showIf: { key: 'kind', op: 'equals', value: 'Agency' } }];
    const { root } = mount(ctx({ handlers: { onLead } }), {}, <LeadForm fields={one} />);
    type(root.querySelector('select[name=kind]'), 'Agency'); type(root.querySelector('input[name=agencyname]'), 'Acme'); type(root.querySelector('select[name=kind]'), 'Owner');
    await act(async () => { root.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onLead.mock.calls[0][0]).toEqual({ 'YOU ARE': 'Owner' });
  });
  it('a qualification question from the form options is added as a dropdown on the last step', () => {
    const { root } = mount(ctx(), {}, <LeadForm fields={[{ key: 'email', label: 'Email', type: 'email', required: true }]} options={{ qualification: 'budget' }} />);
    expect(root.querySelector('select[name=budget]')).not.toBeNull();
  });
  it('an old single-step form still posts the original meta', async () => {
    const onLead = vi.fn(async () => ({}));
    const { root } = mount(ctx({ handlers: { onLead } }), {}, <LeadForm fields={[{ key: 'name', label: 'Name', type: 'text' }]} />);
    expect(root.querySelector('.pk-steps-progress')).toBeNull();
    await act(async () => { root.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(onLead).toHaveBeenCalledWith({}, { kind: 'lead-form', submissionId: expect.any(String) });
  });
});

describe('after-submit and thank-you wiring', () => {
  it('a calendar or download choice becomes a thank-you button only for safe links; a name token is filled only when known', async () => {
    const { afterSubmitPlan } = await import('../puck/formOptions.jsx');
    const o = { afterAction: 'message', afterUrl: '' };
    expect(afterSubmitPlan(o, { action: 'calendar', url: 'https://calendly.com/x/30min' })).toMatchObject({ action: 'button', url: 'https://calendly.com/x/30min' });
    expect(afterSubmitPlan(o, { action: 'calendar', url: 'https://evil.example.com/x' }).action).toBe('message');
    expect(afterSubmitPlan(o, { action: 'scroll', url: '#pricing' })).toMatchObject({ action: 'scroll', url: '#pricing' });
    expect(afterSubmitPlan(o, { action: 'redirect', url: 'https://example.com/ty' }).action).toBe('redirect');
    const ok = mount(ctx({ tokens: { firstname: 'Ann' }, handlers: { onLead: async () => ({}) } }), {}, <LeadForm successMessage="Thanks{{ name}}!" fields={[{ key: 'name', label: 'Name', type: 'text' }]} />);
    await act(async () => { ok.root.querySelector('form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true })); });
    expect(ok.root.querySelector('.pk-thanks').textContent).toBe('Thanks, Ann!');
  });
});

describe('config extras', () => {
  const good = {
    imports: [{ path: 'a#b', type: 'image', rights: 'owned', url: 'https://cdn.test/a.png', fact: { value: 'Acme', sourceUrl: 'https://acme.test', method: 'meta', confidence: 0.9, observedAt: 'x', extra: 1 } }],
    publish: { slug: 'my-page', visibility: 'unlisted' },
    experiments: [{ id: 'e1', name: 'Headline', arms: [{ id: 'a', weight: 50 }, { id: 'b', weight: 50 }] }],
    packages: [{ name: 'Pro', price: 99, currency: 'USD', url: 'https://buy.stripe.com/x' }],
    calculator: { inputs: [{ key: 'n', label: 'N', min: 0, max: 10, default: 1 }], result: { expr: { in: 'n' } }, assumptions: ['x'] },
    afterSubmit: { kind: 'redirect', url: 'https://example.com/ty' },
    qualification: { presets: ['budget', 'nope'], rules: [{ key: 'budget', op: 'equals', value: 'over-20k', points: 50 }] },
    brandKit: { name: 'Acme', colors: ['#112233', 'red'], logoUrl: 'https://cdn.test/l.png' },
    interactive: { cues: [{ type: 'chapter', start: 0, label: 'Intro' }], playlist: [{ url: 'https://cdn.test/a.mp4', title: 'A' }] },
  };
  it('round trips every key through sanitizeConfig and drops unknown keys', () => {
    const once = sanitizeConfig({ ...good, evil: { x: 1 }, __proto: 'x' });
    expect(once.evil).toBeUndefined(); expect(once.__proto).toBeUndefined();
    expect(once.publish.slug).toBe('my-page'); expect(once.packages[0].url).toBe('https://buy.stripe.com/x');
    expect(once.imports[0].fact).toEqual({ value: 'Acme', sourceUrl: 'https://acme.test', method: 'meta', confidence: 0.9 });
    expect(once.qualification.presets).toEqual(['budget']); expect(once.brandKit.colors).toEqual(['#112233']);
    expect(once.interactive.cues[0].id).toBeTruthy(); expect(once.experiments[0].arms.length).toBe(2); expect(once.calculator.inputs[0].key).toBe('n');
    const twice = sanitizeConfig(once);
    ['imports', 'publish', 'experiments', 'packages', 'calculator', 'afterSubmit', 'qualification', 'brandKit', 'interactive'].forEach((k) => expect(twice[k]).toEqual(once[k]));
  });
  it('gives safe defaults for junk and only returns the additive keys', () => {
    [null, undefined, 'x', 5, [], { imports: 'no', packages: 7, experiments: {}, calculator: [], afterSubmit: 3 }].forEach((junk) => {
      const x = sanitizeExtras(junk);
      expect(Object.keys(x).sort()).toEqual(['afterSubmit', 'brandKit', 'calculator', 'experiments', 'imports', 'interactive', 'packages', 'publish', 'qualification']);
      expect(x.imports).toEqual([]); expect(x.packages).toEqual([]); expect(x.calculator).toBeNull(); expect(x.afterSubmit.kind).toBe('message');
    });
  });
  it('bounds and cleans imports: https only, 20 KB at most', () => {
    const big = Array.from({ length: 60 }, (_, i) => ({ path: `p${i}`, url: `https://cdn.test/${i}.png`, fact: { value: 'x'.repeat(290), sourceUrl: 'https://a.test' } }));
    const x = sanitizeExtras({ imports: [{ url: 'http://insecure.test/a.png' }, { url: 'javascript:alert(1)' }, ...big] });
    expect(JSON.stringify(x.imports).length).toBeLessThanOrEqual(20000); expect(JSON.stringify(x.imports)).not.toContain('insecure'); expect(JSON.stringify(x.imports)).not.toContain('javascript');
  });
});

describe('tokens in the video slot and the nav-bar logo (VP-049, VP-046)', () => {
  const PAGE_VIDEO = 'https://cdn.test/clip.webm';
  const c = (tokens) => ctx({ page: { id: 'page1234', video_url: PAGE_VIDEO, title: 'Demo' }, tokens });
  const srcOf = (tokens, slotVideo = '{{custom2}}') => (ssr(c(tokens), {}, <VideoPlayer slotVideo={slotVideo} />).match(/<video[^>]*\ssrc="([^"]+)"/) || [])[1];
  it('plays the contact\'s own video from {{custom2}}', () => {
    expect(srcOf({ custom2: 'https://cdn.test/maya.mp4' })).toBe('https://cdn.test/maya.mp4');
    expect(srcOf({ custom2: 'https://cdn.test/joe.mp4' })).toBe('https://cdn.test/joe.mp4');
  });
  it('falls back to the page video when the token is empty or not an https video', () => {
    expect(srcOf({})).toBe(PAGE_VIDEO);
    expect(srcOf({ custom2: 'http://insecure.test/a.mp4' })).toBe(PAGE_VIDEO);
    expect(srcOf({ custom2: 'javascript:alert(1)' })).toBe(PAGE_VIDEO);
    expect(srcOf({ custom2: 'https://cdn.test/pic.png' })).toBe(PAGE_VIDEO);
  });
  const NavBar = puckConfig.components.NavBar.render;
  const logoOf = (tokens, logo = '{{companylogo}}') => (ssr(c(tokens), {}, <NavBar id="n" brand="Acme" logo={logo} links={[]} />).match(/<img[^>]*\ssrc="([^"]+)"/) || [])[1];
  it('fills {{companylogo}} in the nav-bar logo with safe images only', () => {
    expect(logoOf({ companylogo: 'https://img.test/maya-logo.svg' })).toBe('https://img.test/maya-logo.svg');
    expect(logoOf({})).toBeUndefined();
    expect(logoOf({ companylogo: 'javascript:alert(1)' })).toBeUndefined();
    expect(logoOf({ companylogo: 'data:image/svg+xml,<svg/>' })).toBeUndefined();
    expect(logoOf({ companylogo: 'http://img.test/a.png' })).toBeUndefined();
  });
  it('fills {{companylogo}} in a page picture too', () => {
    const html = ssr(c({ companylogo: 'https://img.test/maya-logo.svg' }), {}, <PageImage src="{{companylogo}}" alt="" />);
    expect(html).toContain('https://img.test/maya-logo.svg');
  });
});
