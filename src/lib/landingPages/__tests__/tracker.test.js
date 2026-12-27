// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { createTracker, captureAttribution, trackingEnabled, linkKind } from '../tracker.js';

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
  it('a jump that never shows the 25% marker still records 25% when the 50% marker is reached (anchor button, fast fling)', () => {
    let cb = null;
    class FakeIO { constructor(f) { cb = f; } observe() {} unobserve() {} disconnect() {} }
    vi.useFakeTimers();
    const tr = mk({ IntersectionObserver: FakeIO });
    vi.advanceTimersByTime(2100);   // the markers are placed two seconds after the page opens
    const el = (m) => document.querySelector(`[data-vp-depth="${m}"]`);
    cb([{ isIntersecting: true, target: el(50) }]);   // only the 50% marker ever entered the viewport
    tr.flush();
    expect(kinds().filter((k) => k.startsWith('scroll_'))).toEqual(['scroll_25', 'scroll_50']);
    cb([{ isIntersecting: true, target: el(100) }]);
    tr.flush();
    expect(kinds().filter((k) => k.startsWith('scroll_'))).toEqual(['scroll_25', 'scroll_50', 'scroll_75', 'scroll_100']);
    delete window.IntersectionObserver; vi.useRealTimers();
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
  it('records a hosted-checkout link as a purchase click on its own, not as a button click or booking', () => {
    document.body.innerHTML = '<a class="pk-btn" href="https://buy.stripe.com/abc">Buy secret</a><a class="pk-btn" href="https://shop.stripe.com.evil.test/x">Not a checkout</a><a href="https://calendly.com/me/30">Book</a>';
    const tr = mk(); const links = document.querySelectorAll('a');
    links.forEach((l) => l.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true })));
    tr.flush();
    const clicks = all().filter((e) => ['cta_click', 'booking_click'].includes(e.kind));
    expect(clicks.map((e) => [e.kind, e.componentId])).toEqual([['cta_click', 'purchase-1'], ['cta_click', 'button-2'], ['booking_click', 'booking-3']]);
    expect(JSON.stringify(sent)).not.toMatch(/Buy secret|stripe/);
    expect([linkKind('https://pay.gumroad.com/x'), linkKind('https://calendly.com/a'), linkKind('/local'), linkKind('https://example.com'), linkKind('javascript:void(0)')]).toEqual(['purchase', 'booking', '', '', '']);
  });
  it('records form start and how far (field number) but never what was typed', () => {
    document.body.innerHTML = '<form><input name="EMAIL"><input name="NAME"><input type="hidden" name="h"></form>';
    const tr = mk(); const [a, b] = document.querySelectorAll('input');
    a.value = 'dana@example.com'; a.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    b.value = 'Dana Secret'; b.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    a.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    tr.flush();
    expect(all().filter((e) => e.kind === 'form_start' && /^form-/.test(e.componentId)).map((e) => [e.componentId, e.value])).toEqual([['form-1', 1], ['form-1', 2]]);
    expect(JSON.stringify(sent)).not.toMatch(/dana|Secret|example\.com/i);   // the box NAMES are reported (see the field-name tests), never what was typed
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

describe('live A/B test: arm assignment and exposure', () => {
  const exp = { id: 'headline1', arms: [{ id: 'a', weight: 50 }, { id: 'b', weight: 50 }] };
  it('gives the same arm for the same visit (a reload), records the exposure once per visit, with the experiment and arm only', () => {
    const tr = mk(); const arm = tr.assign(exp);
    expect(['a', 'b']).toContain(arm);
    tr.exposure(exp.id, arm); tr.flush();
    expect(all().filter((e) => e.kind === 'ab_exposure')).toEqual([expect.objectContaining({ variant: arm, experimentId: 'headline1' })]);
    expect(tr.arm).toBe(arm);
    const first = all().filter((e) => e.kind === 'ab_exposure').length;
    const again = mk();                                      // a reload in the same visit
    expect(again.assign(exp)).toBe(arm);
    again.exposure(exp.id, arm); again.flush();
    expect(first).toBe(1);
    expect(all().filter((e) => e.kind === 'ab_exposure')).toEqual([]);   // nothing new was sent on the reload
    expect(all().find((e) => e.kind === 'view')).toMatchObject({ variant: arm });
    expect(JSON.parse(sessionStorage.getItem('vp-a-Page12345A')).variant).toBe(arm);
  });
  it('splits fresh visits by the weights', () => {
    const counts = { a: 0, b: 0 };
    for (let i = 0; i < 400; i += 1) { sessionStorage.clear(); localStorage.clear(); const tr = mk(); counts[tr.assign({ id: 'x1', arms: [{ id: 'a', weight: 75 }, { id: 'b', weight: 25 }] })] += 1; tr.stop(); }
    expect(counts.a / 400).toBeGreaterThan(0.65); expect(counts.a / 400).toBeLessThan(0.85);
  });
  it('assigns nothing and sends nothing with Do Not Track, and nothing when the link names its own arm', () => {
    Object.defineProperty(navigator, 'doNotTrack', { value: '1', configurable: true });
    const off = mk(); expect(off.assign(exp)).toBe(''); off.exposure('headline1', 'b'); off.flush(); expect(sent).toEqual([]);
    Object.defineProperty(navigator, 'doNotTrack', { value: null, configurable: true });
    setUrl('/p/Page12345A?variant=b&exp=old1');
    expect(mk().assign(exp)).toBe('');
  });
  it('rejects bad ids', () => { const tr = mk(); tr.exposure('bad id!', 'b'); tr.flush(); expect(all().filter((e) => e.kind === 'ab_exposure')).toEqual([]); });
});

describe('cue shown', () => {
  it('records cue_shown once per cue per visit (also after a reload) with ids only, and the click uses the same id', () => {
    const tr = mk();
    tr.interaction('cue_shown', { id: 'c1' }); tr.interaction('cue_shown', { id: 'c1' }); tr.interaction('cue_shown', { id: 'c2', label: 'Secret text' }); tr.interaction('cue_shown', { component: 'video-button' });
    tr.interaction('cue', { id: 'c1' }); tr.flush();
    expect(all().filter((e) => e.kind === 'cue_shown').map((e) => e.componentId)).toEqual(['cue-c1', 'cue-c2', 'video-button']);
    expect(all().find((e) => e.kind === 'cue_click').componentId).toBe('cue-c1');
    const shownBefore = JSON.stringify(sent);
    const again = mk(); again.interaction('cue_shown', { id: 'c1' }); again.flush();
    expect(all().filter((e) => e.kind === 'cue_shown')).toEqual([]);
    expect(shownBefore).not.toMatch(/Secret/);
  });
});

describe('form progress in steps', () => {
  it('counts boxes already used, so a later step that shows fewer boxes still reports how far the visitor got', () => {
    document.body.innerHTML = '<form><input name="a"><input name="b"></form>';
    const tr = mk(); const form = document.querySelector('form');
    const focus = (el) => el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
    focus(form.querySelector('[name=a]')); focus(form.querySelector('[name=b]'));
    form.innerHTML = '<input name="c">';            // step 2 renders only its own box
    focus(form.querySelector('[name=c]')); tr.flush();
    expect(all().filter((e) => e.kind === 'form_start' && /^form-/.test(e.componentId)).map((e) => e.value)).toEqual([1, 2, 3]);
  });
});

describe('stable per-visitor arm (first-party id, no fingerprinting)', () => {
  const exp = { id: 'headline1', arms: [{ id: 'a', weight: 50 }, { id: 'b', weight: 50 }] };
  it('keeps the same arm for the same browser across new visits (sessionStorage cleared), from a random localStorage id that is never sent', () => {
    const first = mk(); const arm = first.assign(exp); first.exposure(exp.id, arm); first.flush();
    const vid = localStorage.getItem('vp-vid');
    expect(vid).toMatch(/^[a-z0-9]{24}$/);
    expect(JSON.stringify(sent)).not.toContain(vid);
    first.stop();
    for (let i = 0; i < 5; i += 1) { sessionStorage.clear(); const again = mk(); expect(again.assign(exp)).toBe(arm); expect(again.session).not.toBe(first.session); again.stop(); }
    expect(localStorage.getItem('vp-vid')).toBe(vid);
  });
  it('different browsers split by the weights and the id is not derived from the device', () => {
    const ids = new Set(); const counts = { a: 0, b: 0 };
    for (let i = 0; i < 300; i += 1) { sessionStorage.clear(); localStorage.clear(); const tr = mk(); counts[tr.assign(exp)] += 1; ids.add(localStorage.getItem('vp-vid')); tr.stop(); }
    expect(ids.size).toBe(300);
    expect(counts.a).toBeGreaterThan(110); expect(counts.b).toBeGreaterThan(110);
  });
  it('falls back to the visit id when storage is blocked, and creates no id with Do Not Track or an opt-out (an old one is removed)', () => {
    const spy = vi.spyOn(Storage.prototype, 'getItem').mockImplementation((k) => { if (k === 'vp-vid') throw new Error('blocked'); return null; });
    const tr = mk(); expect(['a', 'b']).toContain(tr.assign(exp)); tr.stop(); spy.mockRestore();
    localStorage.clear(); localStorage.setItem('vp-vid', 'abcdefghij0123456789abcd');
    localStorage.setItem('vp-optout', '1');
    const off = mk(); expect(off.enabled).toBe(false); expect(localStorage.getItem('vp-vid')).toBeNull();
  });
  it('with deferView the first view is sent only after the arm is applied, and names the arm; all later events carry it', () => {
    sent = [];
    const tr = (() => { const win = window; return createTracker({ pageId: 'Page12345A', deferView: true, send: (body, opts) => sent.push({ body, opts }), win, doc: document, setTimer: () => 0, clearTimer: () => {}, now: () => t }); })();
    live.push(tr);
    tr.flush(); expect(kinds()).toEqual([]);                       // nothing, not even a view, before the arm is known
    const arm = tr.assign(exp); tr.exposure(exp.id, arm); tr.view(); tr.view();
    tr.track('play'); tr.flush();
    expect(kinds().filter((k) => k === 'view')).toHaveLength(1);
    expect(all().find((e) => e.kind === 'view')).toMatchObject({ variant: arm });
    expect(all().find((e) => e.kind === 'play')).toMatchObject({ variant: arm });
    expect(all().find((e) => e.kind === 'ab_exposure')).toMatchObject({ variant: arm, experimentId: 'headline1' });
  });
  it('without deferView (a page with no test) the view is immediate and carries no arm: unchanged behaviour', () => {
    const tr = mk(); tr.flush();
    expect(kinds()).toEqual(['view']); expect(all()[0].variant).toBeUndefined();
  });
});

describe('form box names (names and counts only)', () => {
  const focus = (el) => el.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
  const touches = () => all().filter((e) => e.kind === 'form_start' && /^ff-/.test(e.componentId)).map((e) => e.componentId);
  it('sends the box NAME each time the visitor moves to a different box, never the value, skipping password and nameless boxes', () => {
    document.body.innerHTML = '<form><input name="Email"><input name="phone"><input type="password" name="pw"><input><textarea name="Your Message!"></textarea></form>';
    const tr = mk(); const [em, ph, pw, none, msg] = document.querySelectorAll('input, textarea');
    em.value = 'dana@example.com'; ph.value = '555 0100'; pw.value = 'hunter2'; msg.value = 'Secret note';
    [em, em, ph, pw, none, msg, em].forEach(focus);
    tr.flush();
    expect(touches()).toEqual(['ff-1-email', 'ff-1-phone', 'ff-1-your_message', 'ff-1-email']);
    // The random session id is base36, so a short word like 'pw' or '555' can occur in it by chance: match the typed values, and check the password box by name.
    expect(JSON.stringify(sent)).not.toMatch(/dana@example|555 0100|hunter2|Secret note/i);
    expect(touches().join(' ')).not.toMatch(/pw|password/i);
  });
  it('is capped so one visit cannot flood the table', () => {
    document.body.innerHTML = `<form>${Array.from({ length: 60 }, (_, i) => `<input name="f${i}">`).join('')}</form>`;
    const tr = mk(); document.querySelectorAll('input').forEach(focus); tr.flush();
    expect(touches().length).toBe(40);
  });
});
