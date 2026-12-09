/**
 * Publishing and sharing (VP-105..114). Stored in `config.publish` so no database column is needed for the settings
 * themselves; only slug uniqueness is claimed in a table (landing_page_slugs) because that has to be atomic.
 *
 *   validateSlug / sanitizePublish        what the owner may store (bounded, allow-listed)
 *   scheduleState / accessFor             decided at READ time on the server, so a closed browser or a cached page
 *                                         cannot keep an expired page alive or show a scheduled one early
 *   buildMetadata                         the <title>, description, robots and social card of the public page
 *   embedHtml / allowedFrameAncestors     responsive embed code and the origin allow-list behind it
 *   qrTargetFor                           the only URL a QR code may carry: the approved, published https page URL
 */
import { safeImageUrl } from '../templates.js';

// Every top-level route of the app (app/ folders, groups flattened), every top-level folder of public/, and the file routes
// the app serves. A link name can never shadow any of them (src/lib/landingPages/__tests__/serverPublish.test.js checks this
// against the real folders, and that supabase/migrations/20261210000000_landing_page_publish.sql carries the same list).
export const RESERVED_SLUGS = Object.freeze([
  'api', 'admin', 'studio', 'p', 'sign-in', 'sign-up', 'login', 'logout', 'dashboard', 'pricing', 'academy', 'static', 'assets', 'public', 'new', 'edit', 'embed', 'preview', 'www', 'app', 'help', 'support', 'null', 'undefined',
  'account', 'actions', 'agents', 'assistant', 'demo', 'env-error', 'forgot-password', 'go-ai-viral', 'how-to-create', 'personalization-demo', 'reseller', 'vfx', 'vidbee', 'workflow',
  'animate', 'asset', 'brand', 'brand-studio', 'campaign', 'photo-studio',
  'caption-looks', 'deep-dives', 'demos', 'fonts', 'landing', 'landing-art', 'layers-demo', 'lottie', 'media', 'mediapipe', 'motion-studio', 'thumbnails', 'vfx-effects', 'vfx-thumbs', 'vsl', 'zackd',
  'sitemap', 'robots', 'favicon', 'manifest',
]);
export const VISIBILITY = Object.freeze(['public', 'unlisted', 'private']);

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);

/** Lowercase letters, digits and single hyphens; 3-60 chars; not reserved; never looks like a generated page id. */
export function validateSlug(input) {
  const slug = String(input ?? '').trim().toLowerCase();
  if (!slug) return { ok: false, error: 'Enter a link name' };
  if (slug.length < 3 || slug.length > 60) return { ok: false, error: 'Use 3 to 60 characters' };
  if (!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(slug)) return { ok: false, error: 'Use only letters, numbers and single hyphens' };
  if (RESERVED_SLUGS.includes(slug)) return { ok: false, error: 'That name is reserved' };
  return { ok: true, slug };
}

/** "My Pizza Page!" -> "my-pizza-page" (a suggestion only; the owner confirms it). */
export function slugify(text) {
  return String(text ?? '').normalize('NFKD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').replace(/-{2,}/g, '-').slice(0, 60).replace(/-+$/g, '');
}

const validZone = (tz) => { try { new Intl.DateTimeFormat('en-US', { timeZone: tz }); return typeof tz === 'string' && tz.length <= 64; } catch { return false; } };
const isoOrEmpty = (v) => { const t = Date.parse(String(v ?? '')); return Number.isFinite(t) ? new Date(t).toISOString() : ''; };

/**
 * Convert a wall-clock time in an IANA zone ("2026-12-24T09:00" in "America/New_York") to a UTC ISO string.
 * Handles daylight saving by checking the zone's own offset at that instant. '' for invalid input.
 */
export function zonedToUtc(local, timeZone) {
  const m = /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})/.exec(String(local ?? ''));
  if (!m || !validZone(timeZone)) return '';
  const [y, mo, d, h, mi] = m.slice(1).map(Number);
  const asUtc = Date.UTC(y, mo - 1, d, h, mi);
  const offsetAt = (t) => {
    const parts = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' }).formatToParts(new Date(t)).map((p) => [p.type, p.value]));
    return Date.UTC(+parts.year, +parts.month - 1, +parts.day, +parts.hour, +parts.minute, +parts.second) - t;
  };
  let t = asUtc - offsetAt(asUtc);
  t = asUtc - offsetAt(t);
  return new Date(t).toISOString();
}

const originOk = (o) => { try { const u = new URL(o); return u.protocol === 'https:' && !u.username && !u.password && !u.search && (u.pathname === '/' || u.pathname === '') ? u.origin : ''; } catch { return ''; } };

/** The publish settings stored in config.publish. Anything unknown is dropped. */
export function sanitizePublish(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
  const slug = validateSlug(r.slug);
  const publishAt = isoOrEmpty(r.publishAt); let expiresAt = isoOrEmpty(r.expiresAt);
  if (publishAt && expiresAt && Date.parse(expiresAt) <= Date.parse(publishAt)) expiresAt = '';
  const fallback = typeof r.expiredUrl === 'string' && /^https:\/\/[^\s"'<>]{1,2000}$/i.test(r.expiredUrl.trim()) ? r.expiredUrl.trim() : '';
  const origins = (Array.isArray(r.embedOrigins) ? r.embedOrigins : []).map(originOk).filter(Boolean);
  return {
    slug: slug.ok ? slug.slug : '',
    seoTitle: clip(r.seoTitle, 70),
    metaDescription: clip(r.metaDescription, 160),
    ogTitle: clip(r.ogTitle, 70),
    ogDescription: clip(r.ogDescription, 200),
    ogImage: safeImageUrl(r.ogImage),
    visibility: VISIBILITY.includes(r.visibility) ? r.visibility : 'public',
    publishAt,
    expiresAt,
    timeZone: validZone(r.timeZone) ? r.timeZone : '',
    expiredMessage: clip(r.expiredMessage, 160),
    expiredUrl: fallback,
    embedOrigins: [...new Set(origins)].slice(0, 10),
    embedAnywhere: r.embedAnywhere === undefined ? true : !!r.embedAnywhere,
  };
}

/** 'live' | 'scheduled' | 'expired'. Evaluated against the clock of the server that serves the page. */
export function scheduleState(publish, now = Date.now()) {
  const p = publish || {};
  const start = Date.parse(p.publishAt || ''); const end = Date.parse(p.expiresAt || '');
  if (Number.isFinite(start) && now < start) return 'scheduled';
  if (Number.isFinite(end) && now >= end) return 'expired';
  return 'live';
}

/**
 * Who may see the public page right now. The owner always can (to keep editing). `unlisted` means "anyone with the
 * link" - it is NOT private; `private` needs a signed-in owner or a viewer the page explicitly lists.
 * @returns {{allowed:boolean, status:number, reason:string, fallbackUrl?:string, message?:string}}
 */
export function accessFor(page, { isOwner = false, now = Date.now() } = {}) {
  if (!page?.published) return isOwner ? { allowed: true, status: 200, reason: 'owner-draft-preview' } : { allowed: false, status: 404, reason: 'unpublished' };
  if (isOwner) return { allowed: true, status: 200, reason: 'owner' };
  const pub = sanitizePublish(page.config?.publish);
  const state = scheduleState(pub, now);
  if (state === 'scheduled') return { allowed: false, status: 404, reason: 'scheduled' };
  if (state === 'expired') return { allowed: false, status: 410, reason: 'expired', fallbackUrl: pub.expiredUrl, message: pub.expiredMessage || 'This page is no longer available.' };
  if (pub.visibility === 'private') return { allowed: false, status: 404, reason: 'private' };
  return { allowed: true, status: 200, reason: pub.visibility };
}

// ---------------------------------------------------------------------------------------------------------------
// metadata

const PII = [/[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[^\s@<>"']{2,}/g, /\+?\d[\d\s().-]{7,}\d/g];
/** Remove anything that looks like an email address or phone number, and any {{token}}; public metadata must not carry them. */
export function stripPii(text) {
  let s = String(text ?? '').replace(/\{\{[^}]*\}\}/g, '');
  PII.forEach((re) => { s = s.replace(re, ''); });
  return s.replace(/\s{2,}/g, ' ').trim();
}

/**
 * Metadata for the public route. The social preview is always the GENERIC page: the personal link (?c=) is never
 * indexed and never contributes a name, picture or company.
 */
export function buildMetadata(page, { personal = false, origin = '' } = {}) {
  const cfg = page?.config || {};
  const pub = sanitizePublish(cfg.publish);
  const title = clip(stripPii(pub.seoTitle || page?.title || 'Video'), 70) || 'Video';
  const description = clip(stripPii(pub.metaDescription || cfg.subhead || ''), 160);
  const ogTitle = clip(stripPii(pub.ogTitle || title), 70) || title;
  const ogDescription = clip(stripPii(pub.ogDescription || description), 200);
  const image = pub.ogImage || safeImageUrl(page?.poster_url);
  const noindex = personal || pub.visibility !== 'public';
  // `page.slug` is the CLAIMED link name (landing_pages.slug); the saved-but-unclaimed config.publish.slug is never canonical.
  const canonical = origin ? `${origin}/p/${encodeURIComponent(page?.slug || page?.id || '')}` : '';
  return {
    title, description: description || undefined,
    robots: noindex ? { index: false, follow: false } : { index: true, follow: true },
    ...(canonical && !personal ? { alternates: { canonical } } : {}),
    openGraph: { title: ogTitle, description: ogDescription || undefined, type: 'video.other', ...(image ? { images: [image] } : {}) },
    twitter: { card: image ? 'summary_large_image' : 'summary', title: ogTitle, description: ogDescription || undefined },
  };
}

// ---------------------------------------------------------------------------------------------------------------
// embed + QR

/** Responsive iframe: fluid width, fixed aspect ratio, optional max width. `?embed=1` hides the page chrome. */
export function embedHtml(url, { maxWidth = 960, aspect = '16/9', title = 'Video' } = {}) {
  const u = String(url || '');
  if (!/^https:\/\/[^\s"'<>]+$/i.test(u)) return '';
  const w = Math.max(240, Math.min(1920, Math.round(Number(maxWidth)) || 960));
  const ar = /^\d{1,2}\/\d{1,2}$/.test(aspect) ? aspect : '16/9';
  const src = `${u}${u.includes('?') ? '&' : '?'}embed=1`.replace(/"/g, '&quot;');
  const safeTitle = clip(title, 80).replace(/[<>"&]/g, '');
  return `<div style="max-width:${w}px;width:100%"><iframe src="${src}" title="${safeTitle || 'Video'}" loading="lazy" style="border:0;width:100%;aspect-ratio:${ar.replace('/', ' / ')};height:auto" allow="autoplay; fullscreen; picture-in-picture" allowfullscreen referrerpolicy="strict-origin-when-cross-origin"></iframe></div>`;
}

/** Value for the Content-Security-Policy `frame-ancestors` directive of the page when it is loaded with ?embed=1. */
export function allowedFrameAncestors(publish) {
  const p = sanitizePublish(publish);
  if (p.visibility === 'private') return "'none'";
  if (p.embedAnywhere || !p.embedOrigins.length) return '*';
  return `'self' ${p.embedOrigins.join(' ')}`;
}

/** The one URL a QR code may carry: this page's published https URL on the app's own origin. Throws otherwise. */
export function qrTargetFor(pageUrl, origin) {
  let u; let o;
  try { u = new URL(String(pageUrl || '').trim()); o = new URL(String(origin || '').trim()); } catch { throw new Error('That is not a web link.'); }
  if (u.protocol !== 'https:' || u.username || u.password || !u.hostname.includes('.')) throw new Error('A QR code needs a secure (https) link.');
  if (u.origin !== o.origin) throw new Error('A QR code can only point at this page.');
  if (!/^\/p\/[A-Za-z0-9_-]{3,64}\/?$/.test(u.pathname)) throw new Error('A QR code can only point at a published page.');
  u.search = ''; u.hash = '';
  return u.toString();
}

/** Browser: the QR as SVG text via the `qrcode` package already in the app. */
export async function qrSvgFor(pageUrl, origin, { margin = 2 } = {}) {
  const QR = (await import('qrcode')).default;
  return QR.toString(qrTargetFor(pageUrl, origin), { type: 'svg', errorCorrectionLevel: 'M', margin });
}

/**
 * The public URL path that works today: always the page id. Custom link names (publish.slug) are validated and saved,
 * but the public route does not resolve them yet, so sharing one would give visitors a "not found". Use `slugPath` only
 * to show the saved name.
 */
export const publicPath = (page) => `/p/${encodeURIComponent(page?.id || '')}`;
/** The path the saved custom link name will have once custom links are switched on ('' when none is saved). */
export const slugPath = (page) => { const s = sanitizePublish(page?.config?.publish).slug; return s ? `/p/${encodeURIComponent(s)}` : ''; };
/** Plain-words status of the custom link name, shown next to the field. */
export const SLUG_PENDING_NOTE = 'Saved. It goes live when custom links are switched on. Until then, share the link shown above.';
/** Shown instead of a QR code / embed code when the page is not on a secure (https) address. */
export const NEEDS_HTTPS_NOTE = 'Needs a secure (https) link; available on your live site.';
/** Why an "end" time was cleared, or '' when both are fine. Mirrors sanitizePublish. */
export const endBeforeStart = (publishAt, expiresAt) => { const a = Date.parse(publishAt || ''); const b = Date.parse(expiresAt || ''); return Number.isFinite(a) && Number.isFinite(b) && b <= a; };
