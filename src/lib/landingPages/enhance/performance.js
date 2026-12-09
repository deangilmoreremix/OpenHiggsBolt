/**
 * Page performance, accessibility and reliability helpers (VP-125..133). Browser features are detected, never
 * assumed; every function degrades to the plain behaviour when the feature is missing.
 */
const clip = (v, n) => String(v ?? '').trim().slice(0, n);
export const SRCSET_WIDTHS = Object.freeze([320, 480, 640, 960, 1280, 1600]);

/** Hosts whose URLs accept a width parameter. Others get one URL (no guessed variants). */
const RESIZERS = [
  { test: (u) => /(^|\.)images\.pexels\.com$/.test(u.hostname), at: (u, w) => { const n = new URL(u); n.searchParams.set('w', String(w)); n.searchParams.set('auto', 'compress'); return n.toString(); } },
  { test: (u) => /(^|\.)supabase\.co$/.test(u.hostname) && /\/storage\/v1\/object\/public\//.test(u.pathname), at: (u, w) => { const n = new URL(u.toString().replace('/object/public/', '/render/image/public/')); n.searchParams.set('width', String(w)); n.searchParams.set('quality', '80'); return n.toString(); } },
];

/**
 * srcset/sizes for a picture, only when its host really serves resized versions; otherwise the plain URL with no
 * srcset (a wrong guess would 404). `sizes` defaults to full width on phones and a column on large screens.
 */
export function responsiveImage(url, { sizes = '(max-width: 640px) 100vw, 640px', widths = SRCSET_WIDTHS } = {}) {
  let u; try { u = new URL(String(url)); } catch { return { src: '', srcSet: '', sizes: '' }; }
  if (u.protocol !== 'https:') return { src: '', srcSet: '', sizes: '' };
  const r = RESIZERS.find((x) => x.test(u));
  if (!r) return { src: u.toString(), srcSet: '', sizes: '' };
  return { src: r.at(u, 960), srcSet: widths.map((w) => `${r.at(u, w)} ${w}w`).join(', '), sizes };
}

/** Attributes for an <img>: the first picture on the page is eager with high priority, the rest are lazy and decoded off-thread. Dimensions prevent layout shift. */
export function imageAttrs({ index = 0, width = 0, height = 0, aboveFold = index === 0 } = {}) {
  const w = Math.round(Number(width)); const h = Math.round(Number(height));
  return { loading: aboveFold ? 'eager' : 'lazy', decoding: aboveFold ? 'sync' : 'async', fetchPriority: aboveFold ? 'high' : 'auto', ...(w > 0 && h > 0 ? { width: w, height: h } : {}) };
}

/** Video: only the first video preloads metadata; others fetch nothing until they are close to the viewport or played. */
export const videoPreload = ({ index = 0, nearViewport = false } = {}) => (index === 0 || nearViewport ? 'metadata' : 'none');

/**
 * Start loading a video when it scrolls near the viewport. Falls back to "load now" without IntersectionObserver.
 * @returns {() => void} stop function
 */
export function observeNear(el, onNear, { rootMargin = '300px', win = globalThis.window } = {}) {
  if (!el) return () => {};
  if (!win || typeof win.IntersectionObserver !== 'function') { onNear(); return () => {}; }
  const io = new win.IntersectionObserver((entries) => { if (entries.some((e) => e.isIntersecting)) { io.disconnect(); onNear(); } }, { rootMargin });
  io.observe(el);
  return () => io.disconnect();
}

// ---------------------------------------------------------------------------------------------------------------
// image optimisation in the browser

export const OPTIMISE = Object.freeze({ maxEdge: 2000, quality: 0.82, minSavings: 0.1 });

/** Output size that keeps the aspect ratio and never upscales. */
export function fitWithin(w, h, maxEdge = OPTIMISE.maxEdge) {
  const s = Math.min(1, maxEdge / Math.max(w, h, 1));
  return { width: Math.max(1, Math.round(w * s)), height: Math.max(1, Math.round(h * s)), scaled: s < 1 };
}
/** Keep alpha: pictures that may be transparent stay PNG/WebP; photos can go to JPEG. */
export const outputType = ({ type = '', hasAlpha = false, webp = false } = {}) => (hasAlpha || /png|gif|svg/i.test(type) ? (webp ? 'image/webp' : 'image/png') : (webp ? 'image/webp' : 'image/jpeg'));
/** Does the browser's canvas encode WebP? Tested by trying, not by user-agent. */
export function canEncodeWebp(doc = globalThis.document) {
  try { const c = doc.createElement('canvas'); c.width = c.height = 1; return c.toDataURL('image/webp').startsWith('data:image/webp'); } catch { return false; }
}
/**
 * Re-encode a picture in the browser. Resolves `{ blob, width, height, changed }`; resolves `{ changed:false }` with the
 * original when the picture cannot be read (a cross-origin picture without CORS taints the canvas) or when the result is
 * not meaningfully smaller. Never throws.
 */
export async function optimiseImage(source, { win = globalThis.window, doc = globalThis.document, maxEdge = OPTIMISE.maxEdge, quality = OPTIMISE.quality } = {}) {
  try {
    const bitmap = typeof win.createImageBitmap === 'function' ? await win.createImageBitmap(source) : null;
    if (!bitmap) return { changed: false, reason: 'unsupported' };
    const { width, height } = fitWithin(bitmap.width, bitmap.height, maxEdge);
    const canvas = doc.createElement('canvas'); canvas.width = width; canvas.height = height;
    const ctx = canvas.getContext('2d'); if (!ctx) return { changed: false, reason: 'no-canvas' };
    ctx.drawImage(bitmap, 0, 0, width, height);
    const hasAlpha = /png|gif|webp|svg/i.test(source.type || '');
    const type = outputType({ type: source.type, hasAlpha, webp: canEncodeWebp(doc) });
    const blob = await new Promise((res) => canvas.toBlob(res, type, quality));
    if (!blob) return { changed: false, reason: 'encode-failed' };
    if (source.size && blob.size > source.size * (1 - OPTIMISE.minSavings) && width === bitmap.width) return { changed: false, reason: 'not-smaller' };
    return { changed: true, blob, width, height, type };
  } catch (e) {
    return { changed: false, reason: /secur|taint/i.test(String(e?.message || e?.name)) ? 'cors' : 'error' };
  }
}

// ---------------------------------------------------------------------------------------------------------------
// broken asset detection (browser; no server fetch of arbitrary URLs)

/**
 * Check that an https picture or video loads, by loading it the way a visitor's browser would. Bounded by a timeout. The
 * app server never fetches the URL, so this cannot be used to reach internal addresses.
 * @returns {Promise<{ok:boolean, status:'ok'|'broken'|'timeout'|'blocked'}>}
 */
export function probeAsset(url, { type = 'image', timeoutMs = 8000, doc = globalThis.document } = {}) {
  return new Promise((resolve) => {
    if (!/^https:\/\/[^\s"'<>()\\]+$/i.test(String(url || ''))) { resolve({ ok: false, status: 'blocked' }); return; }
    const el = type === 'video' ? doc.createElement('video') : new globalThis.Image();
    const done = (status) => { clearTimeout(timer); el.onload = el.onerror = el.onloadedmetadata = null; if (type === 'video') { el.removeAttribute?.('src'); el.load?.(); } resolve({ ok: status === 'ok', status }); };
    const timer = setTimeout(() => done('timeout'), timeoutMs);
    el.onerror = () => done('broken');
    if (type === 'video') { el.preload = 'metadata'; el.onloadedmetadata = () => done('ok'); el.src = url; } else { el.onload = () => done('ok'); el.src = url; }
  });
}
/** Probe a list with at most `limit` in flight. Returns url -> result. */
export async function probeAll(items, { limit = 4, probe = probeAsset } = {}) {
  const out = {}; let i = 0;
  const worker = async () => { while (i < items.length) { const it = items[i]; i += 1; out[it.url] = await probe(it.url, { type: it.type }); } };
  await Promise.all(Array.from({ length: Math.min(limit, items.length) }, worker));
  return out;
}

// ---------------------------------------------------------------------------------------------------------------
// diagnostics (measured, labelled, never invented)

/** Read what the browser measured for this page load. Each value is null when the browser does not report it. */
export function measureDiagnostics(win = globalThis.window) {
  const perf = win?.performance;
  const out = { supported: !!perf?.getEntriesByType, navigation: null, paint: {}, lcp: null, cls: null, resources: { count: 0, bytes: 0, images: 0, videos: 0 }, limitations: [] };
  if (!out.supported) { out.limitations.push('This browser does not report page timings.'); return out; }
  const nav = perf.getEntriesByType('navigation')[0];
  if (nav) out.navigation = { domContentLoaded: Math.round(nav.domContentLoadedEventEnd), load: Math.round(nav.loadEventEnd), ttfb: Math.round(nav.responseStart) };
  perf.getEntriesByType('paint').forEach((p) => { out.paint[p.name] = Math.round(p.startTime); });
  const res = perf.getEntriesByType('resource');
  res.forEach((r) => { out.resources.count += 1; out.resources.bytes += r.transferSize || 0; if (r.initiatorType === 'img') out.resources.images += 1; if (r.initiatorType === 'video' || /\.(mp4|webm)(\?|$)/i.test(r.name)) out.resources.videos += 1; });
  try { const l = perf.getEntriesByType('largest-contentful-paint'); if (l.length) out.lcp = Math.round(l[l.length - 1].startTime); else out.limitations.push('Largest-paint timing is not available here.'); } catch { out.limitations.push('Largest-paint timing is not available here.'); }
  try { const sh = perf.getEntriesByType('layout-shift'); if (sh.length) out.cls = Math.round(sh.filter((e) => !e.hadRecentInput).reduce((s, e) => s + e.value, 0) * 1000) / 1000; else out.limitations.push('Layout-shift timing is not available here.'); } catch { out.limitations.push('Layout-shift timing is not available here.'); }
  if (!out.resources.bytes) out.limitations.push('Transfer sizes are hidden for pictures from other sites.');
  return out;
}
/** Compare two diagnostic runs on the SAME page. Returns only differences of measured values. */
export function compareDiagnostics(before, after) {
  const pick = (d) => ({ load: d?.navigation?.load ?? null, fcp: d?.paint?.['first-contentful-paint'] ?? null, lcp: d?.lcp ?? null, cls: d?.cls ?? null, bytes: d?.resources?.bytes ?? null });
  const a = pick(before); const b = pick(after);
  return Object.fromEntries(Object.keys(a).map((k) => [k, { before: a[k], after: b[k], delta: a[k] != null && b[k] != null ? Math.round((b[k] - a[k]) * 1000) / 1000 : null }]));
}
export const prefersReducedMotion = (win = globalThis.window) => !!win?.matchMedia?.('(prefers-reduced-motion: reduce)')?.matches;
export { clip as _clip };
