/**
 * Browser tracker for a PUBLISHED landing page: anonymous detail events for the owner's Insights panel.
 *
 * What leaves the browser: a random per-visit id (sessionStorage, not a cookie, never tied to a person), an event kind from
 * the analytics model's list, a device class, a short traffic-source label (campaign tag or referring host), the A/B arm (from
 * the link, or the arm this visit was given in a live test), scroll milestones, which button was clicked (its number on the page, never its text), watched video seconds,
 * and counts (a form was started, a question was answered, the NAME of the form box last touched). NEVER: form values, keystrokes, typed or visible text, IP addresses,
 * full URLs or query strings.
 *
 * Respects Do Not Track, Global Privacy Control and an explicit opt-out (localStorage `vp-optout` = "1"): then nothing is
 * collected or sent. Never blocks rendering and fails silently: every listener body is wrapped.
 */
import { EVENT_KINDS, PURCHASE_PREFIX, assignVariant, trackingAllowed } from './enhance/analyticsModel.js';
import { CHECKOUT_HOSTS } from './enhance/checkoutHosts.js';
import { sanitizeAttribution, sourceBucket } from './enhance/formRules.js';
import { viewportClass } from './heat.js';
import { EMBED_PROVIDER_IDS } from './enhance/embedProviders.js';

const FLUSH_MS = 4000;
const MAX_BATCH = 20;
const MAX_QUEUE = 200;
const WATCH_SLICE = 15;          // seconds: a long stretch is reported in slices so a closed tab loses little
const MAX_FORM_FIELD_EVENTS = 20;
const MAX_FIELD_TOUCH_EVENTS = 40;
const FIELD_PREFIX = 'ff-';   // form_start componentId `ff-<form number>-<box name>`
const BOOKING_HOST = /(^|\.)(calendly\.com|cal\.com|savvycal\.com|tidycal\.com|youcanbook\.me|acuityscheduling\.com|meetings\.hubspot\.com)$/i;
const ID = /^[A-Za-z0-9_-]{1,40}$/;
const isCheckoutHost = (host) => CHECKOUT_HOSTS.some((h) => host === h || host.endsWith(`.${h}`));
/** 'booking' for a calendar link, 'purchase' for a hosted-checkout link, '' for anything else. The page's own button counter uses it too, so these are never also counted as plain button clicks. */
export function linkKind(href, base = 'https://x.invalid/') {
  let host = ''; try { host = new URL(href, base).hostname.toLowerCase(); } catch { return ''; }
  return host && BOOKING_HOST.test(host) ? 'booking' : host && isCheckoutHost(host) ? 'purchase' : '';
}
const idOf = (v, max = 40) => String(v ?? '').replace(/[^A-Za-z0-9_-]/g, '-').slice(0, max);

/** The box's own name as a short lowercase token (a-z, 0-9, _), or '' when it should not be reported. */
const fieldNameOf = (el) => {
  if (!el || el.type === 'password') return '';
  const raw = String(el.getAttribute?.('name') || el.name || el.id || '');
  const name = raw.toLowerCase().replace(/[^a-z0-9_]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 32);
  return /^[a-z][a-z0-9_]*$/.test(name) ? name : '';
};

const randomId = (n, win) => {
  try {
    const bytes = (win?.crypto || globalThis.crypto).getRandomValues(new Uint8Array(n));
    return Array.from(bytes, (b) => (b % 36).toString(36)).join('');
  } catch { return Array.from({ length: n }, () => Math.floor(Math.random() * 36).toString(36)).join(''); }
};

/** Do Not Track / Global Privacy Control / explicit opt-out. */
export function trackingEnabled(win = globalThis.window) {
  try {
    const nav = win?.navigator || {};
    const dnt = [nav.doNotTrack, win?.doNotTrack, nav.msDoNotTrack].some((v) => v === '1' || v === 'yes' || v === true) || nav.globalPrivacyControl === true;
    let optedOut = false;
    try { optedOut = win?.localStorage?.getItem('vp-optout') === '1'; } catch { /* storage blocked: not opted out */ }
    return trackingAllowed({ doNotTrack: dnt, optedOut });
  } catch { return true; }
}

/**
 * A stable, random, first-party id for this browser (localStorage `vp-vid`), used ONLY to decide a live A/B test's arm so a
 * returning visitor keeps their arm across visits. It is never sent to the server, never joined to a person, not derived from
 * the device (no fingerprinting) and is not created when tracking is off. Falls back to the visit id when storage is blocked.
 */
const VISITOR_KEY = 'vp-vid';
const VISITOR_RE = /^[a-z0-9]{16,40}$/;
function visitorId(win, fallback) {
  try {
    const s = win.localStorage;
    const saved = s.getItem(VISITOR_KEY);
    if (saved && VISITOR_RE.test(saved)) return saved;
    const fresh = randomId(24, win);
    s.setItem(VISITOR_KEY, fresh);
    return fresh;
  } catch { return fallback; }
}
/** Drop the stored visitor id (used when a visitor opts out or sends Do Not Track). */
export function forgetVisitor(win = globalThis.window) {
  try { win?.localStorage?.removeItem(VISITOR_KEY); } catch { /* storage blocked */ }
}

const store = (win, key, value) => {
  try {
    const s = win.sessionStorage;
    if (value === undefined) return s.getItem(key);
    s.setItem(key, value);
  } catch { /* private mode */ }
  return null;
};

/**
 * First-touch attribution of this visit, captured once from the URL on the first view and kept for the lead:
 * { source, medium, campaign, term, content, referrerHost, landingPath, variant } (only what exists).
 */
export function captureAttribution(pageId, win = globalThis.window, doc = globalThis.document) {
  const key = `vp-a-${pageId}`;
  try {
    const saved = store(win, key);
    if (saved) { const v = JSON.parse(saved); if (v && typeof v === 'object') return v; }
  } catch { /* recapture */ }
  let attr = {};
  try {
    attr = sanitizeAttribution({ search: win?.location?.search || '', referrer: doc?.referrer || '' });
    // a visit that arrived from the page itself (reload / in-site) is not a referral
    if (attr.referrerHost && attr.referrerHost === String(win?.location?.hostname || '').toLowerCase().replace(/^www\./, '')) delete attr.referrerHost;
    const path = String(win?.location?.pathname || '');
    if (/^\/[A-Za-z0-9/_.-]{0,119}$/.test(path)) attr.landingPath = path;
    const variant = new URLSearchParams(win?.location?.search || '').get('variant') || '';
    if (ID.test(variant)) attr.variant = variant;
  } catch { /* no attribution */ }
  store(win, key, JSON.stringify(attr));
  return attr;
}

/**
 * @param {{ pageId: string, contactId?: string|null, send: (body:{session:string,events:object[],contactId:string|null}, opts:{beacon:boolean}) => void,
 *           win?: any, doc?: any, setTimer?: any, clearTimer?: any, now?: () => number, deferView?: boolean }} o
 * @returns {{ session: string, attribution: object, track: (kind:string, extra?:object) => void, interaction: (kind:string, detail?:object) => void, flush: () => void, stop: () => void, enabled: boolean,
 *           assign: (experiment:{id:string,arms:{id:string,weight:number}[]}) => string, exposure: (experimentId:string, arm:string) => void, view: () => void, arm: string }}
 */
export function createTracker({ pageId, contactId = null, send, win = globalThis.window, doc = globalThis.document, setTimer = setInterval, clearTimer = clearInterval, now = () => Date.now(), deferView = false } = {}) {
  const off = { enabled: false, session: '', attribution: {}, arm: '', track() {}, interaction() {}, assign: () => '', exposure() {}, view() {}, flush() {}, stop() {} };
  if (!win || !doc || typeof send !== 'function' || !pageId) return off;
  if (!trackingEnabled(win)) { forgetVisitor(win); return off; }

  let session = String(store(win, `vp-s-${pageId}`) || '');
  if (!/^[A-Za-z0-9_-]{6,40}$/.test(session)) { session = randomId(20, win); store(win, `vp-s-${pageId}`, session); }
  const attribution = captureAttribution(pageId, win, doc);
  const device = viewportClass(win.innerWidth || 1280);
  const source = (() => { const s = sourceBucket(attribution); return s === 'Direct or unknown' ? '' : s; })();
  let variant = attribution.variant || '';
  // an arm named by the link itself (the manual path); an arm the page gave this visit is kept in `attribution.variant` too, but is not this
  const linkVariant = (() => { try { const v = new URLSearchParams(win.location.search).get('variant') || ''; return ID.test(v) ? v : ''; } catch { return ''; } })();
  const experimentId = (() => { try { const x = new URLSearchParams(win.location.search).get('exp') || ''; return ID.test(x) ? x : ''; } catch { return ''; } })();

  let queue = [];
  let stopped = false;
  let armId = '';
  const safe = (fn) => (...a) => { try { return fn(...a); } catch { return undefined; } };

  const flush = safe((beacon = false) => {
    closeAllWatching();
    while (queue.length) {
      const sentAt = now();
      const batch = queue.splice(0, MAX_BATCH).map(({ at, ...e }) => ({ ...e, ago: Math.max(0, sentAt - at) }));
      send({ session, events: batch, contactId }, { beacon });
    }
  });

  const track = safe((kind, extra = {}) => {
    if (stopped || !EVENT_KINDS.includes(kind) || queue.length >= MAX_QUEUE) return;
    const e = { kind, eventId: randomId(14, win), at: now(), device, ...(source ? { source } : {}), ...(variant ? { variant } : {}), ...extra };
    queue.push(e);
    if (queue.length >= MAX_BATCH) flush();
  });

  // ---- video watching: only stretches where the playhead moved like normal playback
  const watching = new Map();   // video -> { from, last }
  function closeWatch(v) {
    const w = watching.get(v); watching.delete(v);
    if (w && w.last - w.from >= 1) track('watch', { from: Math.round(w.from * 10) / 10, to: Math.round(w.last * 10) / 10 });
  }
  function closeAllWatching() { [...watching.keys()].forEach(closeWatch); }
  const isVideo = (t) => t && t.tagName === 'VIDEO';
  // The page's player marks a video `data-vp-gate="wait"` until the visitor interacts: an autoplayed (muted) start is not watching, so nothing is recorded for it.
  const waiting = (v) => !!v.getAttribute && v.getAttribute('data-vp-gate') === 'wait';
  const onPlaying = safe((e) => { if (isVideo(e.target) && !waiting(e.target)) { closeWatch(e.target); const t = e.target.currentTime || 0; watching.set(e.target, { from: t, last: t }); } });
  const onTime = safe((e) => {
    const v = e.target; if (!isVideo(v) || v.paused || waiting(v)) return;
    if (doc.visibilityState === 'hidden') { closeWatch(v); return; }   // a hidden tab is not watching: the stretch ends when the tab is hidden and a new one starts when it shows again
    const t = v.currentTime || 0; const w = watching.get(v);
    if (!w) { watching.set(v, { from: t, last: t }); return; }
    if (t < w.last || t - w.last > 2.5) { closeWatch(v); watching.set(v, { from: t, last: t }); return; }   // a jump, not watching
    w.last = t;
    if (w.last - w.from >= WATCH_SLICE) { closeWatch(v); watching.set(v, { from: t, last: t }); }
  });
  const onStop = safe((e) => { if (isVideo(e.target)) closeWatch(e.target); });
  const seekFrom = new WeakMap();
  const onSeeking = safe((e) => {
    const v = e.target; if (!isVideo(v) || waiting(v)) return;
    const w = watching.get(v); closeWatch(v);
    track('seek', { from: Math.round((w ? w.last : seekFrom.get(v) || 0) * 10) / 10, to: Math.round((v.currentTime || 0) * 10) / 10 });
  });
  const onSeeked = safe((e) => { const v = e.target; if (isVideo(v) && !v.paused) watching.set(v, { from: v.currentTime || 0, last: v.currentTime || 0 }); });

  // ---- scroll milestones
  const done = new Set(); let markerObserver = null;
  const onScroll = safe(() => {
    if (markerObserver) return;   // the markers below do the measuring when the browser has IntersectionObserver
    const root = doc.documentElement; const h = Math.max(root.scrollHeight || 0, 1);
    const seen = (win.scrollY || root.scrollTop || 0) + (win.innerHeight || root.clientHeight || 0);
    const pct = Math.min(100, Math.round((seen / h) * 100));
    [25, 50, 75, 100].forEach((m) => { if (!done.has(m) && pct >= (m === 100 ? 98 : m)) { done.add(m); track(`scroll_${m}`); } });
  });

  // Scroll depth through IntersectionObserver (VP-098): four invisible markers at 25/50/75/100 percent of the page height; the milestone is
  // recorded when its marker enters the viewport. Browsers without it (and the test DOM) keep the scroll listener above.
  const markers = [];
  const watchMarkers = safe(() => {
    const IO = win.IntersectionObserver; const body = doc.body;
    if (typeof IO !== 'function' || !body || !doc.createElement) return;
    const h = Math.max(doc.documentElement.scrollHeight || 0, 1);
    markerObserver = new IO((entries) => entries.forEach((en) => { if (en.isIntersecting) { const m = Number(en.target.getAttribute('data-vp-depth')); [25, 50, 75, 100].forEach((k) => { if (k <= m && !done.has(k)) { done.add(k); track(`scroll_${k}`); } }); /* a jump (an anchor button, a fast fling) can pass a marker without ever showing it: reaching 50% means 25% was reached too */ markerObserver.unobserve(en.target); } }));
    [25, 50, 75, 100].forEach((m) => {
      const el = doc.createElement('div');
      el.setAttribute('data-vp-depth', String(m)); el.setAttribute('aria-hidden', 'true');
      el.style.cssText = `position:absolute;left:0;width:1px;height:1px;pointer-events:none;visibility:hidden;top:${Math.max(0, Math.round((h * m) / 100) - (m === 100 ? 2 : 0))}px`;
      body.appendChild(el); markers.push(el); markerObserver.observe(el);
    });
  });

  // ---- buttons (by position on the page, never by text) and booking links
  const buttonNo = (el) => { const all = [...doc.querySelectorAll('a.pk-btn')].filter((a) => !a.matches('.pk-video-cta, .pk-cuebox-cta')); return all.indexOf(el) + 1; };
  const onClick = safe((e) => {
    const a = e.target?.closest?.('a[href]'); if (!a) return;
    const lk = linkKind(a.getAttribute('href'), win.location.href);
    if (lk === 'booking') { track('booking_click', { componentId: `booking-${Math.max(1, [...doc.querySelectorAll('a[href]')].indexOf(a) + 1)}` }); return; }
    // a hosted-checkout link is a purchase click (interest, not a sale); it is not also counted as a plain button click
    if (lk === 'purchase') { track('cta_click', { componentId: `${PURCHASE_PREFIX}${Math.max(1, [...doc.querySelectorAll('a[href]')].indexOf(a) + 1)}` }); return; }
    if (a.matches('a.pk-btn') && !a.matches('.pk-video-cta, .pk-cuebox-cta')) { const n = buttonNo(a); if (n > 0) track('cta_click', { componentId: `button-${n}` }); }
  });

  // ---- form: started, how far (field number only), never what was typed. Steps show only their own boxes, so the number
  // reached is the larger of the box's place in the form on screen and how many different boxes this visitor has used.
  const formStarts = new WeakMap(); const formSeen = new WeakMap(); const lastField = new WeakMap(); let fieldEvents = 0; let touchEvents = 0;
  const onFocusIn = safe((e) => {
    const f = e.target?.closest?.('form'); if (!f || !e.target.matches('input, select, textarea') || e.target.type === 'hidden') return;
    const fields = [...f.querySelectorAll('input, select, textarea')].filter((x) => x.type !== 'hidden');
    const seen = formSeen.get(f) || new Set(); seen.add(e.target.name || e.target.id || `#${fields.indexOf(e.target)}`); formSeen.set(f, seen);
    const idx = Math.max(fields.indexOf(e.target) + 1, seen.size); const forms = [...doc.querySelectorAll('form')];
    const comp = `form-${forms.indexOf(f) + 1}`; const reached = formStarts.get(f) || 0;
    if (idx > reached && fieldEvents < MAX_FORM_FIELD_EVENTS) { formStarts.set(f, idx); fieldEvents += 1; track('form_start', { componentId: comp, value: idx }); }
    // Which box the visitor touched, by its NAME only (never what was typed): one event each time the visitor moves to a different box,
    // so the last one before leaving a started form says where they stopped. Password boxes and boxes with no usable name are skipped.
    const name = fieldNameOf(e.target);
    if (name && lastField.get(f) !== name && touchEvents < MAX_FIELD_TOUCH_EVENTS) { lastField.set(f, name); touchEvents += 1; track('form_start', { componentId: `${FIELD_PREFIX}${forms.indexOf(f) + 1}-${name}` }); }
  });

  // ---- events the player and form components report (kind + an id, never a value)
  const interaction = safe((kind, detail = {}) => {
    const id = idOf(detail?.id || detail?.to);
    if (kind === 'cue_shown') {
      // Once per cue per visit (kept in sessionStorage with the visit id): ids only, never the cue's text.
      const comp = detail?.component ? idOf(detail.component, 60) : `cue-${id || 'x'}`.slice(0, 60);
      const key = `vp-c-${pageId}`; let shown = []; try { shown = JSON.parse(store(win, key) || '[]'); } catch { shown = []; }
      if (!Array.isArray(shown) || shown.includes(comp) || shown.length >= 60) return;
      shown.push(comp); store(win, key, JSON.stringify(shown));
      track('cue_shown', { componentId: comp });
    }
    else if (kind === 'cue' || kind === 'answer') track('cue_click', { componentId: `${kind === 'answer' ? 'answer' : 'cue'}-${id || 'x'}`.slice(0, 60) });
    else if (kind === 'form_open') track('form_start', { componentId: `video-form-${id || 'x'}`.slice(0, 60), value: 1 });
    else if (kind === 'chapter') track('seek', { componentId: `chapter-${id || 'x'}`.slice(0, 60) });
    else if (kind === 'transcript') track('seek', { componentId: 'transcript' });
    else if (kind === 'branch' || kind === 'playlist') track('seek', { clipId: id });
    // An embedded video (YouTube, Vimeo, Wistia): the same watch / seek events the native player sends, with the provider.
    else if (kind === 'embed_watch' || kind === 'embed_seek') {
      const provider = EMBED_PROVIDER_IDS.includes(detail?.provider) ? detail.provider : '';
      const num = (v) => Math.max(0, Math.min(86400, Math.round((Number(v) || 0) * 10) / 10));
      if (!provider) return;
      if (kind === 'embed_watch') { if (num(detail.to) > num(detail.from)) track('watch', { from: num(detail.from), to: num(detail.to), provider, componentId: `embed-${provider}` }); }
      else track('seek', { from: num(detail.from), to: num(detail.to), provider, componentId: `embed-${provider}` });
    }
    else if (kind === 'proposal') track('cue_click', { componentId: `proposal-v${Math.max(1, Math.min(99, Number(detail?.version) || 1))}` });
  });

  const onHide = safe(() => { if (doc.visibilityState === 'hidden') flush(true); });
  const onPageHide = safe(() => flush(true));
  doc.addEventListener('playing', onPlaying, true);
  doc.addEventListener('timeupdate', onTime, true);
  doc.addEventListener('pause', onStop, true);
  doc.addEventListener('ended', onStop, true);
  doc.addEventListener('seeking', onSeeking, true);
  doc.addEventListener('seeked', onSeeked, true);
  doc.addEventListener('click', onClick, true);
  doc.addEventListener('focusin', onFocusIn, true);
  doc.addEventListener('visibilitychange', onHide);
  win.addEventListener('pagehide', onPageHide);
  win.addEventListener('scroll', onScroll, { passive: true });
  // the first scroll reading waits until the page has rendered (a short, still-empty page would look fully scrolled)
  const first = setTimeout(() => { watchMarkers(); onScroll(); }, 2000);
  const timer = setTimer(() => flush(false), FLUSH_MS);

  // `deferView`: a live A/B test first picks and applies the visitor's arm, then calls view(), so the first view already carries the arm.
  let viewSent = false;
  const view = safe(() => { if (viewSent) return; viewSent = true; track('view'); });
  if (!deferView) view();
  if (linkVariant) track('ab_exposure', { variant: linkVariant, ...(experimentId ? { experimentId } : {}) });

  /**
   * Live A/B test: the arm this visit belongs to (the same browser, by its first-party visitor id, always gets the same arm, split by the arms' weights).
   * The page asks for it, applies the arm, THEN calls exposure(), which records `ab_exposure` once per visit. A reload in the
   * same visit keeps the arm and does not record a second exposure. Returns '' when the visit is not eligible.
   */
  const assign = safe((exp) => {
    if (!exp || !ID.test(String(exp.id || '')) || !Array.isArray(exp.arms) || linkVariant) return '';   // a link that names its own arm is the old, manual path
    // keyed by the stable first-party visitor id, so the same browser keeps its arm on every visit
    return assignVariant(visitorId(win, session), exp.id, exp.arms.filter((a) => a && ID.test(String(a.id || '')))) || '';
  });
  const exposure = safe((expId, arm) => {
    if (!ID.test(String(expId || '')) || !ID.test(String(arm || ''))) return;
    armId = arm; variant = arm;
    try { attribution.variant = arm; store(win, `vp-a-${pageId}`, JSON.stringify(attribution)); } catch { /* keep going */ }
    const key = `vp-x-${pageId}-${expId}`;
    if (store(win, key) === arm) return;
    store(win, key, arm);
    track('ab_exposure', { variant: arm, experimentId: expId });
  });

  return {
    enabled: true, session, attribution, track, interaction, flush, assign, exposure, view, get arm() { return armId; },
    stop: safe(() => {
      if (stopped) return;
      flush(true); stopped = true;
      clearTimer(timer); clearTimeout(first);
      try { markerObserver?.disconnect(); markers.forEach((m) => m.remove()); } catch { /* gone */ }
      doc.removeEventListener('playing', onPlaying, true); doc.removeEventListener('timeupdate', onTime, true);
      doc.removeEventListener('pause', onStop, true); doc.removeEventListener('ended', onStop, true);
      doc.removeEventListener('seeking', onSeeking, true); doc.removeEventListener('seeked', onSeeked, true);
      doc.removeEventListener('click', onClick, true); doc.removeEventListener('focusin', onFocusIn, true);
      doc.removeEventListener('visibilitychange', onHide); win.removeEventListener('pagehide', onPageHide); win.removeEventListener('scroll', onScroll);
    }),
  };
}
