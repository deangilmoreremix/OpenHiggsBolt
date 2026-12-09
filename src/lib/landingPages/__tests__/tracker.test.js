// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createTracker, captureAttribution, trackingEnabled } from '../tracker.js';

let sent; let t; let live = [];
const mk = (over = {}) => {
  sent = [];
  const win = Object.assign(window, over);
  const tr = createTracker({ pageId: 'Page12345A', contactId: null, send: (body, opts) => sent.push({ body, opts }), win, doc: document, setTimer: () => 0, clearTimer: () => {}, now: () => t });
  live.push(tr); return tr;
};
const all = () => sent.flatMap((s) => s.body.events);
const kinds = () => all().map((e) => e.kind);
const setUrl = (u) => window.history.replaceState({}, '', u);
const setRef = (r) => Object.defineProperty(document, 'referrer', { value: r, configurable: true });

beforeEach(() => { t = 1_000_000; sessionStorage.clear(); localStorage.clear(); setUrl('/p/Page12345A'); setRef(''); document.body.innerHTML = ''; Object.defineProperty(window, 'innerWidth', { value: 1280, configurable: true }); Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true }); });
afterEach(() => { live.forEach((x) => x.stop()); live = []; vi.restoreAllMocks(); });

describe('consent', () => {
  it('collects nothing and sends nothing with Do Not Track, Global Privacy Control or an opt-out', () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true });
    const tr = mk(); tr.track('view'); tr.flush();
    expect(tr.enabled).toBe(false); expect(sent).toEqual([]);
    Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true });
    localStorage.setItem('vp-optout', '1');
    expect(trackingEnabled(window)).toBe(false);
    localStorage.clear();
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: true, configurable: true });
    expect(trackingEnabled(window)).toBe(false);
    Object.defineProperty(navigator, 'globalPrivacyControl', { value: false, configurable: true });
    expect(trackingEnabled(window)).toBe(true);
  });
});

describe('session, device, source, attribution', () => {
  it('uses one random per-visit id kept in sessionStorage (not a cookie) and a view with device and source', () => {
    setUrl('/p/Page12345A?utm_source=newsletter&utm_medium=email&utm_campaign=spring&c=contact1&firstname=Ann'); setRef('https://news.example.com/some/path?token=abc');
    const tr = mk(); tr.flush();
    expect(tr.session).toMatch(/^[a-z0-9]{20}$/);
    expect(sessionStorage.getItem('vp-s-Page12345A')).toBe(tr.session);
    expect(document.cookie).toBe('');
    const view = all().find((e) => e.kind === 'view');
    expect(view).toMatchObject({ device: 'desktop', source: 'newsletter / email' });
    expect(view.eventId).toMatch(/^[a-z0-9]{14}$/);
    expect(sent[0].body.session).toBe(tr.session);
    // a second tracker in the same tab (reload) keeps the same visit id
    expect(mk().session).toBe(tr.session);
  });
  it('captures first-touch attribution from the URL: tags, referring host only, landing path, variant; no query string or personal link', () => {
    setUrl('/p/Page12345A?utm_source=nl&utm_term=shoes&variant=b&c=contactABC1&email=a%40b.co'); setRef('https://www.Google.com/search?q=secret');
    const a = captureAttribution('Page12345A', window, document);
    expect(a).toEqual({ source: 'nl', term: 'shoes', referrerHost: 'google.com', landingPath: '/p/Page12345A', variant: 'b' });
    expect(JSON.stringify(a)).not.toMatch(/secret|contactABC1|a%40b|@/);
    setUrl('/p/Page12345A'); setRef('');   // later pages of the visit keep the first touch
    expect(captureAttribution('Page12345A', window, document)).toEqual(a);
  });
  it('does not treat the page itself as a referrer, and sends an arm exposure when the link names a variant', () => {
    setUrl(`/p/Page12345A?variant=b&exp=headline1`); setRef(`${window.location.origin}/p/Page12345A`);
    const tr = mk(); tr.flush();
    expect(tr.attribution.referrerHost).toBeUndefined();
    expect(all().find((e) => e.kind === 'ab_exposure')).toMatchObject({ variant: 'b', experimentId: 'headline1' });
    expect(all().find((e) => e.kind === 'view').variant).toBe('b');
  });
  it('classes the device from the viewport', () => {
    Object.defineProperty(window, 'innerWidth', { value: 390, configurable: true });
    const tr = mk(); tr.flush();
    expect(all()[0].device).toBe('mobile');
  });
});

describe('batching', () => {
  it('batches up to 20 events per send, dates them by age (not by the browser clock) and uses the beacon on unload', () => {
    const tr = mk();
    for (let i = 0; i < 25; i += 1) tr.track('like');
    expect(sent.length).toBe(1); expect(sent[0].body.events).toHaveLength(20);
    t += 3000; window.dispatchEvent(new Event('pagehide'));
    expect(sent.at(-1).opts).toEqual({ beacon: true });
    const ages = sent.at(-1).body.events.map((e) => e.ago); expect(Math.max(...ages)).toBe(3000);
    expect(sent.at(-1).body.events[0]).not.toHaveProperty('at');
    tr.stop();
  });
  it('keeps going when the send function throws, and ignores unknown kinds', () => {
    sent = [];
    const tr = createTracker({ pageId: 'Page12345A', send: () => { throw new Error('offline'); }, win: window, doc: document, setTimer: () => 0, clearTimer: () => {}, now: () => t });
    expect(() => { tr.track('like'); tr.track('not_a_kind'); tr.flush(); tr.stop(); }).not.toThrow();
  });
});

describe('what the page does', () => {
  it('records scroll milestones once each', () => {
    Object.defineProperty(document.documentElement, 'scrollHeight', { value: 4000, configurable: true });
    Object.defineProperty(window, 'innerHeight', { value: 800, configurable: true });
    const tr = mk();
    [0, 900, 1700, 2500, 3200].forEach((y) => { Object.defineProperty(window, 'scrollY', { value: y, configurable: true }); window.dispatchEvent(new Event('scroll')); });
    window.dispatchEvent(new Event('scroll'));
    tr.flush();
    expect(kinds().filter((k) => k.startsWith('scroll_'))).toEqual(['scroll_25', 'scroll_50', 'scroll_75', 'scroll_100']);
  });
  it('records which button was clicked by its position (never its text) and booking links', () => {
    document.body.innerHTML = '<a class="pk-btn" href="#lead">Secret label one</a><a class="pk-btn" href="https://example.com/x">Two</a><a href="https://calendly.com/me/30">Book</a><a class="pk-btn pk-video-cta" href="https://x.io">v</a>';
    const tr = mk(); const links = document.querySelectorAll('a');
    links[1].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    links[2].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    links[3].dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    tr.flush();
    const clicks = all().filter((e) => ['cta_click', 'booking_click'].includes(e.kind));
    expect(clicks.map((e) => [e.kind, e.componentId])).toEqual([['cta_click', 'button-2'], ['booking_click', 'booking-3']]);
    expect(JSON.stringify(sent)).not.toMatch(/Secret label|calendly|example\.com/);
  });
  it('records form start and how far (field number) but never what was typed', () => {
    document.body.innerHTML = '<form><input name="EMAIL"><input name="NAME"><input type="hidden" name="h"></form>';
    const tr = mk(); const [a, b] = document.querySelectorAll('input');
    a.value = 'dana@example.com'; a.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    b.value = 'Dana Secret'; b.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    a.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    tr.flush();
    expect(all().filter((e) => e.kind === 'form_start').map((e) => [e.componentId, e.value])).toEqual([['form-1', 1], ['form-1', 2]]);
    expect(JSON.stringify(sent)).not.toMatch(/dana|Secret|EMAIL/i);
  });
  it('records watched intervals (only normal playback), seeks, and closes the open stretch on unload', () => {
    document.body.innerHTML = '<video></video>';
    const v = document.querySelector('video'); let cur = 0;
    Object.defineProperty(v, 'currentTime', { get: () => cur, configurable: true });
    Object.defineProperty(v, 'paused', { get: () => false, configurable: true });
    const tr = mk();
    const fire = (type, at) => { cur = at; v.dispatchEvent(new Event(type, { bubbles: false })); };
    fire('playing', 0); [1, 2, 3, 4].forEach((s) => fire('timeupdate', s));
    fire('seeking', 40);                         // a jump is not watching
    fire('seeked', 40); [41, 42, 43].forEach((s) => fire('timeupdate', s));
    window.dispatchEvent(new Event('pagehide'));
    expect(all().filter((e) => e.kind === 'watch').map((e) => [e.from, e.to])).toEqual([[0, 4], [40, 43]]);
    expect(all().find((e) => e.kind === 'seek')).toMatchObject({ from: 4, to: 40 });
    tr.stop();
  });
  it('maps the player and form components’ own events to the known kinds, with ids only', () => {
    const tr = mk();
    tr.interaction('cue', { id: 'c1', type: 'hotspot' }); tr.interaction('answer', { id: 'q1' }); tr.interaction('form_open', { id: 'f1' });
    tr.interaction('chapter', { id: 'ch 2' }); tr.interaction('branch', { to: 'clip-b' }); tr.interaction('playlist', { to: 'clip-c' }); tr.interaction('proposal', { version: 2 }); tr.interaction('unknown', { id: 'x' });
    tr.flush();
    const rest = all().filter((e) => e.kind !== 'view');
    expect(rest.map((e) => [e.kind, e.componentId || e.clipId || ''])).toEqual([['cue_click', 'cue-c1'], ['cue_click', 'answer-q1'], ['form_start', 'video-form-f1'], ['seek', 'chapter-ch-2'], ['seek', 'clip-b'], ['seek', 'clip-c'], ['cue_click', 'proposal-v2']]);
  });
});
