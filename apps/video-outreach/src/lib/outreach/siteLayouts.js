// src/lib/outreach/siteLayouts.js
//
// Presenter-over-website layouts for the prospect video: how the website screenshot (their home page, a product page or a service page,
// captured by the existing /api/outreach/site-shot) and your camera share the frame. They map onto the editor's Multi-Cam
// picture-in-picture / split-screen (lib/editor/multiCam.js), which the preview, the export and the published player already draw.
// Pure: no capture happens here. A page that cannot be captured (login wall, blocked, not on their site) is explained, never bypassed.

export const SITE_LAYOUTS = Object.freeze([
  { id: 'bubble', label: 'Round bubble', hint: 'You in a round bubble over their website (the default).' },
  { id: 'window', label: 'Rounded window', hint: 'You in a small rectangular window over their website.' },
  { id: 'split', label: 'Side by side', hint: 'Their website on the left, you on the right.' },
  { id: 'stack', label: 'Website on top', hint: 'Their website on top, you below.' },
]);
export const SITE_LAYOUT_IDS = SITE_LAYOUTS.map((l) => l.id);
export const normalizeLayout = (id) => (SITE_LAYOUT_IDS.includes(id) ? id : 'bubble');

const CORNERS = ['bottom-left', 'bottom-right', 'top-left', 'top-right'];

/**
 * The published `multiCam` for a layout. `bubble` = { mode:'fixed'|'spotlight', corner } (the existing setting).
 * Side-by-side and stacked use the split-screen, so the corner does not apply.
 */
export function siteMultiCam(layout, bubble = {}, { mainTrackId, secondTrackId } = {}) {
  const l = normalizeLayout(layout);
  const corner = CORNERS.includes(bubble.corner) ? bubble.corner : 'bottom-left';
  const base = { mainTrackId, secondTrackId };
  if (l === 'split') return { ...base, mode: 'split', split: { orientation: 'vertical', ratio: 0.62 } };
  if (l === 'stack') return { ...base, mode: 'split', split: { orientation: 'horizontal', ratio: 0.66 } };
  if (l === 'window') return { ...base, mode: 'pip', pip: bubble.mode === 'spotlight' ? { corner: 'bottom-center', size: 44, shape: 'rect' } : { corner, size: 30, shape: 'rect' } };
  return { ...base, mode: 'pip', pip: bubble.mode === 'spotlight' ? { corner: 'bottom-center', size: 40, shape: 'circle' } : { corner, size: 26, shape: 'circle' } };
}

/**
 * Where things sit in the editor's 16:9 preview, as CSS percentages: { site, presenter } style objects.
 * (`site` is set only when the website does not fill the frame.)
 */
export function previewStyles(layout, bubble = {}) {
  const l = normalizeLayout(layout);
  if (l === 'split') return { site: { right: '38%' }, presenter: { left: '62%', top: '0', width: '38%', height: '100%', aspectRatio: 'auto', borderRadius: '0', bottom: 'auto' } };
  if (l === 'stack') return { site: { bottom: '34%' }, presenter: { left: '0', top: '66%', width: '100%', height: '34%', aspectRatio: 'auto', borderRadius: '0', bottom: 'auto' } };
  const spot = bubble.mode === 'spotlight';
  const w = l === 'window' ? (spot ? 44 : 30) : (spot ? 40 : 26);
  const radius = l === 'window' ? '10px' : '9999px';
  const vertical = bubble.corner?.startsWith('top') ? { top: '5.4%' } : { bottom: '5.4%' };
  const horizontal = spot ? { left: `${(100 - w) / 2}%` } : bubble.corner?.endsWith('right') ? { right: '3%' } : { left: '3%' };
  return { site: {}, presenter: { width: `${w}%`, aspectRatio: l === 'window' ? '16 / 9' : '1 / 1', borderRadius: radius, ...vertical, ...horizontal } };
}

// ---- Which page of their website to show.
export const PAGE_KINDS = Object.freeze([
  { id: 'home', label: 'Home page' },
  { id: 'product', label: 'A product page' },
  { id: 'service', label: 'A service page' },
]);

const origin = (u) => { try { const x = new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`); return x.hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };

/**
 * Pages of THEIR website the business profile found for products and services (same host only), best first.
 * @param {string} website  the prospect's website
 * @param {object} profile  business profile: products/services lists whose items have { value:{name}, sourceUrl }
 * @returns {{ kind:'home'|'product'|'service', url:string, label:string }[]}  `home` is always first (url '' = the home page)
 */
export function candidatePages(website, profile) {
  const host = origin(website);
  const out = [{ kind: 'home', url: '', label: 'Home page' }];
  if (!host) return out;
  const seen = new Set();
  const add = (kind, items) => (items || []).forEach((it) => {
    const url = String(it?.sourceUrl || '');
    if (!/^https:\/\//i.test(url) || origin(url) !== host || seen.has(url)) return;
    try { const u = new URL(url); if (u.pathname === '/' && !u.search) return; } catch { return; }
    seen.add(url);
    const name = String(it?.value?.name || '').trim();
    out.push({ kind, url, label: `${kind === 'product' ? 'Product' : 'Service'}${name ? `: ${name}` : ''}`.slice(0, 80) });
  });
  add('product', profile?.products); add('service', profile?.services);
  return out;
}

/** Plain-language explanation when a page could not be captured. We never try to get around a login, a block or an embed restriction. */
export function captureProblem(input) {
  const code = typeof input === 'string' ? input : input?.code || '';
  const status = typeof input === 'object' ? input?.status : 0;
  if (code === 'CONTENT_RESTRICTED' || status === 422) return 'That page asks visitors to log in, or blocks automated viewing, so it cannot be shown. Choose another page of their website, or use a picture instead.';
  if (code === 'LINKEDIN_NOT_SUPPORTED') return 'LinkedIn pages cannot be captured. Use the profile card background instead.';
  if (code === 'PAGE_NOT_ON_SITE') return 'That page is not on this prospect’s own website, so it is not used. Choose a page of their site.';
  if (code === 'CAPTURE_FAILED' || status === 502) return 'The page could not be captured (it may be slow, down, or not allow it). Your fallback background is used instead.';
  if (status === 429) return 'Too many captures just now. Wait a minute and try again.';
  return 'That page could not be captured. Your fallback background is used instead.';
}

/** Whether a website can be shown in a frame at all. Most sites forbid it (X-Frame-Options / CSP), which is why a screenshot is used, never a live frame. */
export const usesScreenshotNotFrame = () => true;
