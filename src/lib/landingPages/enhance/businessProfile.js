/**
 * Business profile adapter (VP-001..012, 031, 032).
 *
 * Turns what discovery found about a business (the existing /api/personalization/discover-assets job result, the
 * research-business / enrich-business answers, or a Beam "complete profile") into ONE versioned, reviewable shape.
 *
 *   normalizeWebsite(input)          owned-site check done in the browser; the server still applies its own SSRF gate
 *   profileCacheKey(identity)        website + path + location + scope + schema -> same business, same key; branches differ
 *   normalizeDiscovery(raw, opts)    raw discovery answer -> profile (every fact carries provenance; nothing is invented)
 *   dedupeAssets(list)               one entry per picture, even when it was found under several URLs
 *   approveProfile(profile, ids)     owner approval; only approved items can ever reach a page
 *   diffProfiles(prev, next, manual) per-field changes between two revisions; manual edits win
 *   isStaleRequest(token, current)   a late answer for another business/page is dropped
 *
 * Pure functions: no network, storage or React. Everything is clipped and URL-checked here.
 */

import { adaptWorkerProfile } from './workerProfile.js';

export const PROFILE_SCHEMA_VERSION = 1;
export const DISCOVERY_SCOPES = Object.freeze(['quick', 'deep', 'complete_profile']);

const clip = (v, n = 200) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const httpsUrl = (v) => { const s = clip(v, 2048); return /^https:\/\/[^\s"'<>()\\]+$/i.test(s) ? s : ''; };
const hex = (v) => { const s = clip(v, 9).toLowerCase(); return /^#[0-9a-f]{6}$/.test(s) ? s : (/^#[0-9a-f]{3}$/.test(s) ? `#${s[1]}${s[1]}${s[2]}${s[2]}${s[3]}${s[3]}` : ''); };
const toList = (v) => (Array.isArray(v) ? v : []);
const rec = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});

export const PROFILE_LIMITS = Object.freeze({ products: 40, services: 24, offers: 12, testimonials: 12, faqs: 20, locations: 20, assets: 120, colors: 8, fonts: 6 });
const MAX = PROFILE_LIMITS;

// ---------------------------------------------------------------------------------------------------------------
// website identity

const PRIVATE_HOST = /^(localhost|.*\.(local|localhost|internal|lan|home|corp|intranet))$/i;

function privateIpv4(host) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/.exec(host);
  if (!m) return false;
  const [a, b] = [Number(m[1]), Number(m[2])];
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127) || a >= 224;
}

/**
 * Normalise what a person typed into a public https website. Bare domains get https://. Anything that points at a
 * private network, carries credentials or is not http(s) is rejected. This is a first, friendly check only: the
 * server route repeats it with the shared SSRF gate (DNS, redirects), which is the one that protects the fetch.
 * @returns {{ok:true,url:string,host:string,origin:string,path:string}|{ok:false,error:string}}
 */
export function normalizeWebsite(input) {
  let s = clip(input, 2100);
  if (!s) return { ok: false, error: 'Enter your business website' };
  if (s.length > 2048) return { ok: false, error: 'That address is too long' };
  if (/^[a-z][a-z0-9+.-]*:/i.test(s) && !/^https?:\/\//i.test(s)) return { ok: false, error: 'Use a normal web address (https://...)' };
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  let u;
  try { u = new URL(s); } catch { return { ok: false, error: 'That does not look like a web address' }; }
  if (u.username || u.password) return { ok: false, error: 'Remove the username or password from the address' };
  const host = u.hostname.toLowerCase().replace(/\.$/, '');
  if (!host.includes('.') && !host.includes(':')) return { ok: false, error: 'Enter a full address such as example.com' };
  if (PRIVATE_HOST.test(host) || privateIpv4(host) || host.includes(':') || /^\[/.test(host) || /^\d+$/.test(host) || /^0x/i.test(host)) return { ok: false, error: 'That address is not a public website' };
  if (u.port && !['80', '443', ''].includes(u.port)) return { ok: false, error: 'Use a standard web address without a port' };
  const path = u.pathname.replace(/\/+$/, '') || '';
  return { ok: true, url: `https://${host}${path}`, host: host.replace(/^www\./, ''), origin: `https://${host}`, path };
}

/**
 * Cache identity. Same business site + same branch + same depth => same key; different branches on one domain or a
 * different scope never share a result. `schema` invalidates every key when the profile shape changes.
 */
export function profileCacheKey({ website, locationId = '', scope = 'quick', schema = PROFILE_SCHEMA_VERSION } = {}) {
  const w = normalizeWebsite(website);
  if (!w.ok) return '';
  const sc = DISCOVERY_SCOPES.includes(scope) ? scope : 'quick';
  const loc = clip(locationId, 80).toLowerCase().replace(/[^a-z0-9_-]+/g, '-');
  return ['bp', `v${schema}`, w.host, w.path || '/', loc || '_', sc].join('|');
}

/** Does a cached profile already answer the scope that is being asked for? (deep covers quick; complete covers both) */
export function scopeSatisfies(have, want) {
  const order = { quick: 1, deep: 2, complete_profile: 3 };
  return (order[have] || 0) >= (order[want] || 99);
}

/** Freshness: a profile older than `maxAgeMs` should be refreshed (default 14 days). */
export function isFresh(profile, now = Date.now(), maxAgeMs = 14 * 864e5) {
  const t = Date.parse(profile?.discoveredAt || '');
  return Number.isFinite(t) && now - t >= 0 && now - t < maxAgeMs;
}

// ---------------------------------------------------------------------------------------------------------------
// facts

const METHODS = ['structured-data', 'page-text', 'meta-tag', 'image-context', 'css', 'manual', 'worker', 'unknown'];

/**
 * One observed value with where it came from. `kind`: observed (read from the site), inferred (worked out from what
 * was read, e.g. a tone) or suggested (written by us as a starting point). Only observed facts may be shown as
 * "from your website".
 */
export function makeFact(value, { sourceUrl = '', method = 'unknown', observedAt = '', confidence = null, kind = 'observed', locationId = '' } = {}) {
  const c = confidence === null || confidence === undefined || confidence === '' ? NaN : Number(confidence);   // no score stays "unknown", never 0%
  return {
    value,
    sourceUrl: httpsUrl(sourceUrl),
    method: METHODS.includes(method) ? method : 'unknown',
    observedAt: clip(observedAt, 40),
    confidence: Number.isFinite(c) ? Math.max(0, Math.min(1, c)) : null,   // a heuristic score, not a probability
    kind: ['observed', 'inferred', 'suggested'].includes(kind) ? kind : 'observed',
    ...(locationId ? { locationId: clip(locationId, 80) } : {}),
  };
}

const factOf = (value, ctx, extra = {}) => makeFact(value, { sourceUrl: ctx.sourceUrl, method: ctx.method, observedAt: ctx.observedAt, confidence: ctx.confidence, ...extra });

/** Stable short hash for ids (FNV-1a, 32 bit). Not security. */
export function hashId(text) {
  let h = 0x811c9dc5;
  const s = String(text);
  for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(36).padStart(7, '0');
}

// ---------------------------------------------------------------------------------------------------------------
// assets

const TRACKING = /^(utm_|fbclid|gclid|mc_|ref$|_ga|v$|ver$|cb$|t$|timestamp)/i;

/** The identity of a picture regardless of host case, fragments, tracking parameters and a trailing size suffix. */
export function assetKey(url) {
  const s = httpsUrl(url);
  if (!s) return '';
  try {
    const u = new URL(s);
    const keep = [...u.searchParams.entries()].filter(([k]) => !TRACKING.test(k)).sort(([a], [b]) => a.localeCompare(b));
    const q = keep.length ? `?${keep.map(([k, v]) => `${k}=${v}`).join('&')}` : '';
    const path = u.pathname.replace(/-\d{2,4}x\d{2,4}(?=\.[a-z0-9]+$)/i, '');
    return `${u.hostname.toLowerCase().replace(/^www\./, '')}${path}${q}`;
  } catch { return ''; }
}

export const ASSET_CATEGORIES = Object.freeze(['logo', 'hero', 'gallery', 'product', 'service', 'completed_work', 'storefront', 'office', 'branded_vehicle', 'team', 'person', 'brand', 'video', 'other']);
export const RIGHTS = Object.freeze(['unreviewed', 'owned', 'licensed', 'third_party', 'rejected']);

/** One asset in the profile shape. Rights start as `unreviewed`: third-party imagery needs review before publishing. */
export function normalizeAsset(raw, ctx = {}) {
  const r = rec(raw);
  const url = httpsUrl(r.sourceUrl || r.source_url || r.url || r.previewUrl || r.preview_url);
  if (!url) return null;
  let cat = clip(r.category, 40);
  const sub = clip(r.subtype, 30).toLowerCase();
  if (cat !== 'logo' && ['other', 'brand', ''].includes(cat) && ['hero', 'banner'].includes(sub)) cat = 'hero';
  else if (['other', 'brand', ''].includes(cat) && sub === 'gallery') cat = 'gallery';
  const isVideo = /\.(mp4|webm|mov|m4v)(\?|#|$)/i.test(url) || cat === 'video';
  const w = Number(r.width); const h = Number(r.height);
  return {
    id: clip(r.id, 80) || `a-${hashId(assetKey(url) || url)}`,
    key: assetKey(url) || url,
    url,
    previewUrl: httpsUrl(r.previewUrl || r.preview_url) || url,
    type: isVideo ? 'video' : 'image',
    category: ASSET_CATEGORIES.includes(cat) ? cat : (r.isSiteLogo ? 'logo' : 'other'),
    isSiteLogo: !!(r.isSiteLogo || cat === 'logo'),
    alt: clip(r.altText || r.alt_text || r.alt, 160),
    context: clip(r.contextText || r.context_text || r.ogContext, 240),
    width: Number.isFinite(w) && w > 0 ? Math.round(w) : 0,
    height: Number.isFinite(h) && h > 0 ? Math.round(h) : 0,
    sourcePage: httpsUrl(r.sourcePage || r.source_page),
    provenance: factOf(url, { ...ctx, method: ctx.method || 'image-context', sourceUrl: httpsUrl(r.sourcePage || r.source_page) || ctx.sourceUrl, confidence: r.confidence ?? r.relevanceScore ?? r.relevance_score ?? null }),
    rights: RIGHTS.includes(r.rights) ? r.rights : 'unreviewed',
    approved: false,
    rejected: !!r.rejected || cat === 'irrelevant',
    broken: false,
    ...(clip(r.relatedName || r.related_name, 120) && ['product', 'service', 'team'].includes(clip(r.relatedKind || r.related_kind, 12))
      ? { relatedName: clip(r.relatedName || r.related_name, 120), relatedKind: clip(r.relatedKind || r.related_kind, 12) } : {}),
    ...(rec(r.linkedTo).id && ['products', 'services'].includes(rec(r.linkedTo).coll) ? { linkedTo: { coll: rec(r.linkedTo).coll, id: clip(rec(r.linkedTo).id, 80) } } : {}),
  };
}

/** One entry per picture (see assetKey). The richer entry wins: logo flag, alt text, dimensions, a category other than `other`. */
export function dedupeAssets(list) {
  const out = new Map();
  const richness = (a) => (a.isSiteLogo ? 4 : 0) + (a.alt ? 2 : 0) + (a.width ? 1 : 0) + (a.category !== 'other' ? 2 : 0) + (a.context ? 1 : 0);
  toList(list).filter(Boolean).forEach((a) => {
    const k = a.key || assetKey(a.url) || a.url;
    const had = out.get(k);
    if (!had) { out.set(k, a); return; }
    if (richness(a) > richness(had)) out.set(k, { ...a, approved: had.approved || a.approved, rights: had.rights !== 'unreviewed' ? had.rights : a.rights });
  });
  return [...out.values()];
}

// ---------------------------------------------------------------------------------------------------------------
// normalising a discovery answer

/** Worker-only lists whose items carry their own `approved` flag (see ITEM_LISTS below). */
export const EXTRA_LISTS = Object.freeze(['jobs', 'menuItems', 'listings', 'credentials']);
export const MAX_EXTRA_ITEMS = 12;

/**
 * One loosely shaped worker fact (a job, menu item, listing or credential: the worker sends plain dicts) as a reviewable
 * item. `title`, `name`, `text` and `kind` of the worker's own item are kept so older readers still find them.
 */
function extraItem(raw, prefix, ctx) {
  const r = typeof raw === 'string' ? { title: raw } : rec(raw);
  const title = clip(r.title || r.name, 120);
  const text = clip(r.text || r.description || r.summary, 300);
  const kind = clip(r.kind, 30);
  const label = title || text || kind;
  if (!label) return null;
  const detail = clip([title && text && text !== title ? text : '', clip(r.price, 40), clip(r.location || r.city, 80)].filter(Boolean).join(' · '), 300);
  return {
    id: `${prefix}-${hashId(`${prefix}:${label.toLowerCase()}`)}`, label, ...(title ? { title } : {}), ...(clip(r.name, 120) ? { name: clip(r.name, 120) } : {}), ...(kind ? { kind } : {}), detail,
    url: httpsUrl(r.url || r.link), approved: false,
    provenance: factOf(label, { ...ctx, sourceUrl: httpsUrl(r.sourceUrl || r.source_url) || ctx.sourceUrl, ...itemProv(r) }),
  };
}

/**
 * Every item of the worker-only lists, in one place: `fn(item, key)` maps each. Used by approval and by the refresh
 * merges so a decision on a selling point, call to action, video or extra fact is handled like one on a product.
 */
export const WORKER_FACT_LISTS = Object.freeze(['sellingPoints', 'ctas', 'videos', 'ratings', 'events', 'team', 'headlines', 'industryHints']);
export const WORKER_FACT_LIMITS = Object.freeze({ ratings: 10, events: 20, team: 30, headlines: 12, industryHints: 12 });
const numOrNull = (v, max = 1e9) => { const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^0-9.]/g, '')); return Number.isFinite(n) && n >= 0 && n <= max && String(v ?? '').trim() !== '' ? n : null; };
/** A rating label such as "4.6 out of 5"; shared with the saved-profile sanitizer so both agree. */
export const ratingLabel = (value, best, reviewCount) => `${value} out of ${best || 5}${reviewCount ? ` (${reviewCount} reviews)` : ''}`;
export { numOrNull as cleanRatingNumber };
function mapWorkerItems(profile, fn) {
  const out = { ...profile };
  [...WORKER_FACT_LISTS].forEach((k) => { if (Array.isArray(profile[k])) out[k] = profile[k].map((it) => fn(it, k)); });
  if (profile.extras && typeof profile.extras === 'object') {
    out.extras = { ...profile.extras };
    EXTRA_LISTS.forEach((k) => { if (Array.isArray(profile.extras[k])) out.extras[k] = profile.extras[k].map((it) => fn(it, `extras.${k}`)); });
  }
  return out;
}

/** The value an approval id of the social links / brand wording stands for (`social.facebook`, `brand.messaging`); '' when there is none. */
export function extraApprovalValue(profile, id) {
  const [group, key] = String(id).split('.');
  if (group === 'social') return clip(rec(profile?.socialProfiles)[key], 2048);
  if (group === 'brand' && BRAND_APPROVABLE.includes(key)) { const v = rec(profile?.brand)[key]; return Array.isArray(v) ? v.join(', ') : clip(v, 300); }
  return '';
}
export const BRAND_APPROVABLE = Object.freeze(['slogan', 'headline', 'messaging', 'personality', 'toneOfVoice', 'fonts']);
export const isExtraApprovalId = (id) => /^(social\.[a-z0-9_-]{1,30}|brand\.(slogan|headline|messaging|personality|toneOfVoice|fonts))$/.test(String(id));

const phone = (v) => { const s = clip(v, 40).replace(/[^\d+()\-.\s]/g, '').trim(); return /\d{6,}/.test(s.replace(/\D/g, '')) ? s : ''; };
const email = (v) => { const s = clip(v, 254); return /^[^\s@<>"']{1,64}@[^\s@<>"']{1,190}\.[^\s@<>"']{2,}$/.test(s) ? s.toLowerCase() : ''; };
const money = (v) => { const n = typeof v === 'number' ? v : Number(String(v ?? '').replace(/[^0-9.]/g, '')); return Number.isFinite(n) && n >= 0 && n < 1e9 && String(v ?? '').trim() !== '' ? n : null; };
const currency = (v) => { const s = clip(v, 3).toUpperCase(); return /^[A-Z]{3}$/.test(s) ? s : ''; };
const isoDate = (v) => { const t = Date.parse(String(v ?? '')); return Number.isFinite(t) ? new Date(t).toISOString().slice(0, 10) : ''; };

/** Per-item provenance a source supplied (the Beam worker's `method` and `confidence`); absent means the profile-level default. */
const itemProv = (r) => ({ ...(METHODS.includes(r.method) ? { method: r.method } : {}), ...(typeof r.confidence === 'number' ? { confidence: r.confidence } : {}) });

function entity(raw, ctx, fields) {
  const r = typeof raw === 'string' ? { name: raw } : rec(raw);
  const name = clip(r.name || r.title, 120);
  if (!name) return null;
  const out = { id: `${fields.prefix}-${hashId(`${fields.prefix}:${name.toLowerCase()}`)}`, name, approved: false, provenance: factOf(name, { ...ctx, sourceUrl: httpsUrl(r.sourceUrl || r.url) || ctx.sourceUrl, ...itemProv(r) }) };
  out.description = clip(r.description || r.text || r.summary, 400);
  out.images = itemImages(r);
  out.image = out.images[0] || '';
  out.url = httpsUrl(r.url || r.link || r.itemUrl || r.item_url);
  return out;
}

export const MAX_ITEM_IMAGES = 6;
/** The pictures of one product or service the source published (main picture first), https only, no repeats. */
function itemImages(r) {
  const all = [r.image, r.imageUrl, r.image_url, ...toList(r.images), ...toList(r.imageUrls), ...toList(r.image_urls)].map(httpsUrl).filter(Boolean);
  return all.filter((u, i) => all.findIndex((x) => assetKey(x) === assetKey(u)) === i).slice(0, MAX_ITEM_IMAGES);
}

/** A price the page published: the number, its currency when stated, and the text as shown. Nothing published gives null / '' (never a guess). */
function itemPrice(r) {
  const price = money(r.amount ?? r.price);
  const shown = clip(r.price, 40);
  return { price, currency: price == null ? '' : currency(r.currency || r.priceCurrency || (/^([A-Z]{3})\s/.exec(shown) || [])[1]), priceText: price == null ? '' : shown };
}

const nameKey = (n) => String(n || '').toLowerCase().replace(/&/g, ' and ').replace(/[^a-z0-9]+/g, ' ').trim();
const richer = (a, b) => (a != null && a !== '' && !(Array.isArray(a) && !a.length) ? a : b);

/** One entry per product or service: the same name (ignoring case and punctuation) found on several pages is merged, keeping every field either copy published. */
export function dedupeItems(list) {
  const out = new Map();
  toList(list).filter(Boolean).forEach((it) => {
    const k = nameKey(it.name);
    const had = out.get(k);
    if (!had) { out.set(k, it); return; }
    const [a, b] = (it.provenance?.confidence ?? 0) > (had.provenance?.confidence ?? 0) ? [it, had] : [had, it];
    const images = [...a.images || [], ...b.images || []].filter((u, i, all) => all.findIndex((x) => assetKey(x) === assetKey(u)) === i).slice(0, MAX_ITEM_IMAGES);
    out.set(k, { ...b, ...a, description: richer(a.description, b.description), url: richer(a.url, b.url), images, image: images[0] || '',
      ...('price' in a || 'price' in b ? { price: a.price != null ? a.price : b.price ?? null, currency: a.price != null ? a.currency : b.currency || '', priceText: a.price != null ? a.priceText : b.priceText || '' } : {}),
      ...('buyUrl' in a || 'buyUrl' in b ? { buyUrl: richer(a.buyUrl, b.buyUrl) } : {}), ...('bookingUrl' in a || 'bookingUrl' in b ? { bookingUrl: richer(a.bookingUrl, b.bookingUrl) } : {}) });
  });
  return [...out.values()];
}

/**
 * Connect pictures with the product or service they belong to, and make sure every picture a product or service published is
 * also in the picture list (unapproved) so the owner can approve it. A link is made only from an exact picture address match or
 * from the name the worker attached to the picture; nothing is guessed from looks.
 * @returns {object[]} assets, each with `linkedTo: {coll,id}` when it belongs to an item
 */
const looseKey = (url) => { const k = assetKey(url); return k.split('?')[0]; };   // a CDN resize query string does not make it another picture (the worker matches the same way)
export function linkItemImages(assets, products, services, ctx = {}) {
  const items = [['products', toList(products)], ['services', toList(services)]];
  const byImage = new Map();
  const byName = new Map();
  items.forEach(([coll, list]) => list.forEach((it) => {
    toList(it.images).forEach((u) => { const k = looseKey(u); if (k && !byImage.has(k)) byImage.set(k, { coll, id: it.id, name: it.name }); });
    const nk = `${coll === 'products' ? 'product' : 'service'}|${nameKey(it.name)}`;
    if (!byName.has(nk)) byName.set(nk, { coll, id: it.id, name: it.name });
  }));
  const out = toList(assets).map((a) => {
    if (a.linkedTo) return a;
    const hit = byImage.get(looseKey(a.url)) || (a.relatedName ? byName.get(`${a.relatedKind}|${nameKey(a.relatedName)}`) : null);
    if (!hit) return a;
    const cat = ['other', 'brand'].includes(a.category) ? (hit.coll === 'products' ? 'product' : 'service') : a.category;
    return { ...a, category: cat, linkedTo: { coll: hit.coll, id: hit.id }, relatedName: a.relatedName || hit.name, relatedKind: a.relatedKind || (hit.coll === 'products' ? 'product' : 'service') };
  });
  const have = new Set(out.map((a) => looseKey(a.url)));
  items.forEach(([coll, list]) => list.forEach((it) => toList(it.images).forEach((u) => {
    const k = looseKey(u);
    if (!k || have.has(k)) return;
    const a = normalizeAsset({ url: u, category: coll === 'products' ? 'product' : 'service', alt: it.name, sourcePage: it.provenance?.sourceUrl, relatedName: it.name, relatedKind: coll === 'products' ? 'product' : 'service', linkedTo: { coll, id: it.id } }, { ...ctx, method: 'structured-data', confidence: it.provenance?.confidence ?? null });
    if (a) { have.add(k); out.push(a); }
  })));
  return out;
}

/**
 * @param {object} raw  a discovery answer: the discover-assets job (`discoveredAssets`, `pagesCrawled`, ...) and/or a
 *                      business profile (`business_profile`, `businessProfile`, `profile`) from research/enrich/Beam.
 * @param {{websiteUrl?:string, scope?:string, locationId?:string, now?:string, jobId?:string, previousRevision?:number}} [opts]
 */
export function normalizeDiscovery(raw, opts = {}) {
  const r = rec(raw);
  const result = rec(r.result);
  const bp = adaptWorkerProfile(rec(r.business_profile || r.businessProfile || r.profile || result.business_profile || result.businessProfile));
  const prov = rec(bp._prov);   // per-field provenance the Beam worker supplied (see workerProfile.js)
  const site = normalizeWebsite(opts.websiteUrl || r.websiteUrl || r.website_url || bp.website);
  const observedAt = clip(opts.now || new Date().toISOString(), 40);
  const ctx = { sourceUrl: site.ok ? site.url : '', method: bp.method || 'page-text', observedAt, confidence: null };
  const warnings = [];

  const assetsRaw = [...toList(r.discoveredAssets), ...toList(r.discovered_assets), ...toList(result.discoveredAssets), ...toList(result.discovered_assets), ...toList(bp.assets)];
  const assets = dedupeAssets(assetsRaw.map((a) => normalizeAsset(a, ctx)).filter(Boolean)).slice(0, MAX.assets);

  const name = clip(bp.name || bp.businessName || bp.business_name, 120);
  const bf = (v, key) => factOf(v, ctx, rec(prov[key]).sourceUrl ? { sourceUrl: prov[key].sourceUrl, method: prov[key].method || ctx.method, confidence: prov[key].confidence ?? null } : {});
  const field = (v, key) => (v ? bf(v, key) : null);
  const business = {
    name: field(name, 'name'),
    tagline: field(clip(bp.tagline || bp.slogan, 160), 'tagline'),
    description: field(clip(bp.description || bp.about || bp.summary, 600), 'description'),
    industry: field(clip(bp.industry || bp.category, 80), 'industry'),
    phone: field(phone(bp.phone || bp.telephone), 'phone'),
    email: field(email(bp.email), 'email'),
    address: field(clip(bp.address || bp.location, 200), 'address'),
    hours: field(clip(bp.hours || bp.openingHours, 240), 'hours'),
  };

  const productsAll = dedupeItems(toList(bp.products).map((p) => {
    const e = entity(p, ctx, { prefix: 'prod' });
    if (!e) return null;
    const pr = rec(p);
    return { ...e, ...itemPrice(pr), buyUrl: httpsUrl(pr.buyUrl || pr.checkoutUrl || pr.purchaseUrl || pr.purchase_url) };
  }).filter(Boolean));
  const products = productsAll.slice(0, MAX.products);

  const servicesAll = dedupeItems(toList(bp.services).map((s) => {
    const e = entity(s, ctx, { prefix: 'svc' });
    if (!e) return null;
    const sr = rec(s);
    return { ...e, ...itemPrice(sr), bookingUrl: httpsUrl(sr.bookingUrl || sr.booking_url) };
  }).filter(Boolean));
  const services = servicesAll.slice(0, MAX.services);
  if (productsAll.length > products.length) warnings.push(`${productsAll.length - products.length} more products were found than can be reviewed here. The first ${products.length} are shown.`);
  if (servicesAll.length > services.length) warnings.push(`${servicesAll.length - services.length} more services were found than can be reviewed here. The first ${services.length} are shown.`);

  const offers = toList(bp.offers || bp.promotions).map((o) => {
    const e = entity(o, ctx, { prefix: 'offer' });
    if (!e) return null;
    const or = rec(o);
    const startsAt = isoDate(or.startsAt || or.validFrom);
    const endsAt = isoDate(or.endsAt || or.validThrough || or.expires);
    return { ...e, terms: clip(or.terms, 300), startsAt, endsAt, validity: endsAt ? 'dated' : 'unknown' };
  }).filter(Boolean).slice(0, MAX.offers);

  const testimonials = toList(bp.testimonials || bp.reviews).map((t) => {
    const tr = typeof t === 'string' ? { quote: t } : rec(t);
    const quote = clip(tr.quote || tr.text, 400);
    if (!quote) return null;
    const by = clip(tr.by || tr.author || tr.attribution, 120);
    return { id: `quote-${hashId(quote)}`, quote, by, permission: 'unconfirmed', approved: false, provenance: factOf(quote, { ...ctx, sourceUrl: httpsUrl(tr.sourceUrl || tr.url) || ctx.sourceUrl, ...itemProv(tr) }) };
  }).filter(Boolean).slice(0, MAX.testimonials);

  const faqs = toList(bp.faqs || bp.faq).map((f) => {
    const fr = rec(f);
    const q = clip(fr.q || fr.question, 200); const a = clip(fr.a || fr.answer, 600);
    return q && a ? { id: `faq-${hashId(q.toLowerCase())}`, q, a, source: 'site', approved: false, provenance: factOf(q, { ...ctx, sourceUrl: httpsUrl(fr.sourceUrl || fr.url) || ctx.sourceUrl, ...itemProv(fr) }) } : null;
  }).filter(Boolean).slice(0, MAX.faqs);

  const locations = toList(bp.locations || bp.branches).map((l) => {
    const lr = rec(l);
    const label = clip(lr.name || lr.label, 120) || clip(lr.address, 120);
    if (!label) return null;
    return {
      id: `loc-${hashId(`${label.toLowerCase()}|${clip(lr.address, 200).toLowerCase()}`)}`, name: label, address: clip(lr.address, 200), phone: phone(lr.phone), hours: clip(lr.hours, 240),
      sourceUrl: httpsUrl(lr.sourceUrl || lr.url), approved: false, provenance: factOf(label, { ...ctx, sourceUrl: httpsUrl(lr.sourceUrl || lr.url) || ctx.sourceUrl, ...itemProv(lr) }),
    };
  }).filter(Boolean).slice(0, MAX.locations);

  // Worker-only facts (see workerProfile.js): selling points, calls to action, videos, social links, extra structured lists.
  const sellingPoints = toList(bp.sellingPoints).map((sp) => {
    const sr = rec(sp); const text = clip(sr.text, 180);
    return text ? { id: `sell-${hashId(text.toLowerCase())}`, text, kind: clip(sr.kind, 20) || 'other', approved: false, provenance: factOf(text, { ...ctx, sourceUrl: httpsUrl(sr.sourceUrl) || ctx.sourceUrl, ...itemProv(sr) }) } : null;
  }).filter(Boolean).slice(0, 20);
  const ctas = toList(bp.ctas).map((c) => {
    const cr = rec(c); const url = httpsUrl(cr.url);
    const text = clip(cr.text, 80);
    return url ? { id: `cta-${hashId(url)}`, url, text, intent: ['booking', 'purchase', 'contact', 'quote'].includes(cr.intent) ? cr.intent : 'other', approved: false, provenance: factOf(url, { ...ctx, sourceUrl: httpsUrl(cr.sourceUrl) || ctx.sourceUrl, ...itemProv(cr) }) } : null;
  }).filter(Boolean).slice(0, 30);
  const videos = toList(bp.videos).map((v) => httpsUrl(typeof v === 'string' ? v : rec(v).url)).filter(Boolean)
    .filter((u, i, all) => all.indexOf(u) === i).slice(0, 12)
    .map((url) => ({ id: `vid-${hashId(url)}`, url, approved: false, rights: 'unreviewed', provenance: factOf(url, ctx) }));
  // Published ratings, events, team members (name and role only), headlines and industry hints: shown and approvable, never turned into claims.
  const dedupe = (list, limit) => list.filter(Boolean).filter((it, i, all) => all.findIndex((o) => o.id === it.id) === i).slice(0, limit);
  const provOf = (r, label) => factOf(label, { ...ctx, sourceUrl: httpsUrl(r.sourceUrl) || ctx.sourceUrl, ...itemProv(r) });
  const ratings = dedupe(toList(bp.ratings).map((x) => {
    const r = rec(x); const value = numOrNull(r.value, 1000);
    if (value === null) return null;
    const best = numOrNull(r.best, 1000) || 5;
    if (value > best) return null;
    const reviewCount = numOrNull(r.reviewCount ?? r.ratingCount, 1e8);
    const itemName = clip(r.itemName, 120); const sourceName = clip(r.sourceName, 60);
    const publishedBy = r.publishedBy === 'third_party' ? 'third_party' : 'site';
    return { id: `rate-${hashId(`${r.kind}|${itemName}|${value}|${best}|${reviewCount}|${sourceName}`.toLowerCase())}`, label: ratingLabel(value, best, reviewCount), kind: clip(r.kind, 30), value, best, ...(numOrNull(r.worst, 1000) !== null ? { worst: numOrNull(r.worst, 1000) } : {}), ...(reviewCount !== null ? { reviewCount } : {}), itemName, sourceName, publishedBy, date: isoDate(r.date), approved: false, provenance: provOf(r, ratingLabel(value, best, reviewCount)) };
  }), WORKER_FACT_LIMITS.ratings);
  const events = dedupe(toList(bp.events).map((x) => {
    const r = rec(x); const name = clip(r.name, 120);
    if (!name) return null;
    const startDate = isoDate(r.startDate);
    return { id: `event-${hashId(`${name}|${startDate}`.toLowerCase())}`, name, startDate, endDate: isoDate(r.endDate), location: clip(r.location, 120), url: httpsUrl(r.url), description: clip(r.description, 300), status: clip(r.status, 30), approved: false, provenance: provOf(r, name) };
  }), WORKER_FACT_LIMITS.events);
  const team = dedupe(toList(bp.team).map((x) => {
    const r = rec(x); const name = clip(r.name, 100);
    return name ? { id: `team-${hashId(`${name}|${clip(r.role, 100)}`.toLowerCase())}`, name, role: clip(r.role, 100), approved: false, provenance: provOf(r, name) } : null;
  }), WORKER_FACT_LIMITS.team);
  const headlines = dedupe(toList(bp.headlines).map((x) => {
    const r = rec(x); const text = clip(r.text, 160);
    return text ? { id: `head-${hashId(text.toLowerCase())}`, text, subtext: clip(r.subtext, 200), kind: clip(r.kind, 20), approved: false, provenance: provOf(r, text) } : null;
  }), WORKER_FACT_LIMITS.headlines);
  const industryHints = dedupe(toList(bp.industryHints).map((x) => {
    const r = rec(x); const value = clip(r.value, 60);
    return value ? { id: `hint-${hashId(value.toLowerCase())}`, value, label: clip(r.label, 80) || value, kind: clip(r.kind, 20), approved: false, provenance: provOf(r, value) } : null;
  }), WORKER_FACT_LIMITS.industryHints);
  const socialProfiles = Object.fromEntries(Object.entries(rec(bp.socialProfiles)).map(([k, v]) => [clip(k, 30).toLowerCase(), httpsUrl(v)]).filter(([k, v]) => k && v).slice(0, 12));
  const brandBp = rec(bp.brand);
  const brandText = (v, n) => clip(v, n);
  const extras = rec(bp.extras);
  const extraList = (v, prefix) => toList(v).map((x) => extraItem(x, prefix, ctx)).filter(Boolean).filter((it, i, all) => all.findIndex((o) => o.id === it.id) === i).slice(0, MAX_EXTRA_ITEMS);
  const workerMeta = rec(bp.workerMeta);

  const colorsRaw = [...toList(bp.colors), ...toList(rec(bp.brand).colors), ...(bp.brandColor ? [bp.brandColor] : [])];
  const colors = [...new Set(colorsRaw.map((c) => hex(typeof c === 'string' ? c : c?.hex)).filter(Boolean))].slice(0, MAX.colors);
  const fontsRaw = [...toList(bp.fonts), ...toList(rec(bp.brand).fonts)];
  const fonts = [...new Set(fontsRaw.map((f) => clip(typeof f === 'string' ? f : f?.family, 60)).filter(Boolean))].slice(0, MAX.fonts);

  const pagesCrawled = Number(r.pagesCrawled ?? r.pages_crawled ?? result.pagesCrawled ?? 0) || 0;
  if (!assets.length) warnings.push('No pictures were found on the pages that could be read.');
  if (!business.name) warnings.push('No business name was found. Type it in.');
  if (r.error || r.errorMessage) warnings.push(clip(r.errorMessage || r.error, 160));
  const scope = DISCOVERY_SCOPES.includes(opts.scope) ? opts.scope : (DISCOVERY_SCOPES.includes(r.depth) ? r.depth : 'quick');

  // Logo variants the worker reports (JSON-LD logo, logo-category images) join the pictures, unapproved like any other.
  const variantAssets = toList(brandBp.logoVariants).map((u) => normalizeAsset({ url: u, category: 'logo', sourcePage: brandBp.sourceUrl }, { ...ctx, method: 'worker' })).filter(Boolean);
  const withItems = linkItemImages(dedupeAssets([...assets, ...variantAssets]), products, services, ctx);
  const allAssets = withItems.slice(0, MAX.assets);
  if (withItems.length > allAssets.length) warnings.push(`${withItems.length - allAssets.length} more pictures were found than can be reviewed here. The first ${allAssets.length} are shown.`);
  const logo = allAssets.find((a) => a.isSiteLogo) || allAssets.find((a) => a.category === 'logo');
  return {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    id: `bp-${hashId(profileCacheKey({ website: site.ok ? site.url : '', locationId: opts.locationId, scope }) || observedAt)}`,
    revision: Math.max(0, Number(opts.previousRevision) || 0) + 1,
    website: site.ok ? site.url : '',
    locationId: clip(opts.locationId, 80),
    scope,
    jobId: clip(opts.jobId || r.jobId || r.job_id || r.id, 80),
    discoveredAt: observedAt,
    coverage: { pagesCrawled, assets: allAssets.length, products: products.length, services: services.length, offers: offers.length, testimonials: testimonials.length, faqs: faqs.length, locations: locations.length },
    warnings,
    business,
    products, services, offers, testimonials, faqs, locations,
    assets: allAssets,
    sellingPoints, ctas, videos, socialProfiles, ratings, events, team, headlines, industryHints,
    extras: { jobs: extraList(extras.jobs, 'job'), menuItems: extraList(extras.menuItems, 'menu'), listings: extraList(extras.listings, 'listing'), credentials: extraList(extras.credentials, 'cred') },
    workerMeta: { contentHash: clip(workerMeta.contentHash, 40), extractedAt: clip(workerMeta.extractedAt, 40), extractionMethod: clip(workerMeta.extractionMethod, 40), multiLocation: !!workerMeta.multiLocation },
    brand: {
      colors, fonts, logoId: logo?.id || '', tone: null,
      slogan: brandText(brandBp.slogan, 160), headline: brandText(brandBp.headline, 160), messaging: brandText(brandBp.messaging, 300),
      personality: brandText(brandBp.personality, 120), toneOfVoice: brandText(brandBp.toneOfVoice, 120),
      logoVariantIds: variantAssets.map((a) => a.id),
      source: brandBp.sourceUrl ? factOf('brand', { ...ctx, sourceUrl: httpsUrl(brandBp.sourceUrl) || ctx.sourceUrl, method: 'worker', confidence: typeof brandBp.confidence === 'number' ? brandBp.confidence : null }) : null,
    },
    approvedExtras: [],   // ids of the social links and brand wording the owner approved ("social.facebook", "brand.messaging" ...)
    manual: {},   // field path -> true once the owner typed it; refreshes never overwrite these
    dismissed: {},   // `products.<id>` / `services.<id>` -> true once the owner removed a found item; a refresh does not bring it back
  };
}

// ---------------------------------------------------------------------------------------------------------------
// review, approval, manual edits

export const PROFILE_COLLECTIONS = ['products', 'services', 'offers', 'testimonials', 'faqs', 'locations', 'assets'];
const COLLECTIONS = PROFILE_COLLECTIONS;

/** Mark items approved by id. `ids` is a Set/array of item ids and business field names ("business.phone"). Never un-approves anything. */
export function approveProfile(profile, ids) {
  const want = new Set(toList(ids instanceof Set ? [...ids] : ids));
  const next = JSON.parse(JSON.stringify(profile));
  COLLECTIONS.forEach((c) => { next[c] = toList(next[c]).map((it) => (want.has(it.id) && !it.broken && !it.rejected ? { ...it, approved: true } : it)); });
  const withWorker = mapWorkerItems(next, (it) => (want.has(it?.id) && !it.broken && !it.rejected ? { ...it, approved: true } : it));
  withWorker.approvedFields = [...new Set([...toList(profile.approvedFields), ...[...want].filter((i) => /^business\./.test(i))])];
  // Social links and brand wording: approved only when there is a value to approve.
  if (profile.approvedExtras !== undefined || [...want].some(isExtraApprovalId)) {
    withWorker.approvedExtras = [...new Set([...toList(profile.approvedExtras), ...[...want].filter((i) => isExtraApprovalId(i) && extraApprovalValue(profile, i))])];
  }
  return withWorker;
}

/** An owner edit of a business field: marks it manual so a refresh keeps it. */
export function editBusinessField(profile, field, value) {
  const next = JSON.parse(JSON.stringify(profile));
  const v = clip(value, 600);
  next.business = { ...next.business, [field]: v ? makeFact(v, { method: 'manual', observedAt: new Date().toISOString(), kind: 'observed', sourceUrl: '' }) : null };
  next.manual = { ...rec(next.manual), [`business.${field}`]: true };
  next.approvedFields = [...new Set([...toList(next.approvedFields), `business.${field}`])];
  return next;
}

/**
 * An item the owner typed in because the website had none (a service, product, offer or branch). It is marked manual, so a refresh
 * never removes or renames it, and it starts approved because the owner wrote it. Nothing is invented: a blank name adds nothing.
 */
export const MANUAL_COLLECTIONS = Object.freeze(['services', 'products', 'offers', 'locations']);
const MANUAL_PREFIX = { services: 'svc', products: 'prod', offers: 'offer', locations: 'loc' };
export function addManualItem(profile, coll, name, { now = new Date().toISOString() } = {}) {
  const label = clip(name, 120);
  if (!label || !MANUAL_COLLECTIONS.includes(coll) || !profile || typeof profile !== 'object') return profile;
  if (toList(profile[coll]).some((i) => nameKey(i.name) === nameKey(label))) return profile;   // already there (same name, ignoring case and punctuation)
  const id = `${MANUAL_PREFIX[coll]}-${hashId(`manual:${coll}:${label.toLowerCase()}`)}`;
  const item = { id, name: label, approved: true, description: '', image: '', images: [], url: '', provenance: makeFact(label, { method: 'manual', observedAt: now, kind: 'observed' }), ...(coll === 'locations' ? { address: '', phone: '', hours: '' } : {}), ...(coll === 'products' ? { price: null, currency: '', priceText: '', buyUrl: '' } : {}), ...(coll === 'services' ? { price: null, currency: '', priceText: '', bookingUrl: '' } : {}), ...(coll === 'offers' ? { terms: '', startsAt: '', endsAt: '', validity: 'unknown' } : {}) };
  return { ...profile, [coll]: [...toList(profile[coll]), item].slice(0, MAX[coll] || 40), manual: { ...rec(profile.manual), [`${coll}.${id}`]: true } };
}

export const CATALOG_COLLECTIONS = Object.freeze(['products', 'services']);

/**
 * An owner edit of one product or service: name, description, price, currency, address of its page, main picture. The item is marked
 * manual so a refresh keeps what the owner typed. An empty price clears it (a price is never invented). Unknown keys are ignored.
 */
export function editItem(profile, coll, id, patch) {
  if (!profile || !CATALOG_COLLECTIONS.includes(coll) || !patch || typeof patch !== 'object') return profile;
  if (!toList(profile[coll]).some((i) => i.id === id)) return profile;
  const p = rec(patch);
  const apply = (it) => {
    const next = { ...it };
    if ('name' in p && clip(p.name, 120)) next.name = clip(p.name, 120);
    if ('description' in p) next.description = clip(p.description, 400);
    if ('price' in p) {
      const n = money(p.price);
      next.price = n;
      next.priceText = '';
      if (n == null) next.currency = ''; else if ('currency' in p) next.currency = currency(p.currency);
    } else if ('currency' in p && next.price != null) { next.currency = currency(p.currency); next.priceText = ''; }
    if ('url' in p) next.url = httpsUrl(p.url);
    if ('image' in p) { const u = httpsUrl(p.image); next.images = u ? [u, ...toList(it.images).filter((x) => x !== u)].slice(0, MAX_ITEM_IMAGES) : toList(it.images).slice(1); next.image = next.images[0] || ''; }
    return next;
  };
  return { ...profile, [coll]: toList(profile[coll]).map((i) => (i.id === id ? apply(i) : i)), manual: { ...rec(profile.manual), [`${coll}.${id}`]: true } };
}

/**
 * Take a product or service out of the profile. A found item is remembered in `dismissed` so a refresh does not bring it back;
 * one the owner typed is simply gone. Pictures that belonged to it stay in the picture list, unlinked.
 */
export function removeItem(profile, coll, id) {
  if (!profile || !CATALOG_COLLECTIONS.includes(coll)) return profile;
  const item = toList(profile[coll]).find((i) => i.id === id);
  if (!item) return profile;
  const manual = { ...rec(profile.manual) };
  const typed = item.provenance?.method === 'manual';
  delete manual[`${coll}.${id}`];
  return {
    ...profile,
    [coll]: toList(profile[coll]).filter((i) => i.id !== id),
    assets: toList(profile.assets).map((a) => (a.linkedTo?.coll === coll && a.linkedTo.id === id ? (({ linkedTo, ...rest }) => rest)(a) : a)),
    manual,
    dismissed: typed ? rec(profile.dismissed) : { ...rec(profile.dismissed), [`${coll}.${id}`]: true },
  };
}

/** A picture's link to the item it came from, as `{ coll, id, name }` (or null). */
export function linkedItemOf(profile, asset) {
  const l = asset?.linkedTo;
  if (!l) return null;
  const it = toList(profile?.[l.coll]).find((i) => i.id === l.id);
  return it ? { coll: l.coll, id: it.id, name: it.name } : null;
}

/** Pictures grouped for the picture grid: `[category, count]` for every category present, most common first. */
export function assetCategoryCounts(profile) {
  const m = new Map();
  toList(profile?.assets).forEach((a) => m.set(a.category, (m.get(a.category) || 0) + 1));
  return [...m.entries()].sort((a, b) => b[1] - a[1]);
}

/**
 * The owner's answer to "may we show this customer quote?". Only an explicit `granted` lets a testimonial reach a
 * page; taking permission away also un-approves it. Anything else is stored as `unconfirmed`.
 */
export function setTestimonialPermission(profile, id, granted) {
  return { ...profile, testimonials: toList(profile.testimonials).map((t) => (t.id !== id ? t : { ...t, permission: granted === true ? 'granted' : 'unconfirmed', ...(granted === true ? {} : { approved: false }) })) };
}

/** Items the owner has approved and rights-cleared, ready to publish. Testimonials need permission; third-party assets need a rights decision. */
export function publishable(profile) {
  const ok = (it) => it.approved;
  return {
    products: toList(profile.products).filter(ok),
    services: toList(profile.services).filter(ok),
    offers: toList(profile.offers).filter(ok),
    faqs: toList(profile.faqs).filter(ok),
    locations: toList(profile.locations).filter(ok),
    testimonials: toList(profile.testimonials).filter((t) => t.approved && t.permission === 'granted'),
    assets: toList(profile.assets).filter((a) => a.approved && !a.rejected && !a.broken && ['owned', 'licensed'].includes(a.rights)),
  };
}

// ---------------------------------------------------------------------------------------------------------------
// refresh

const brief = (f) => (f && typeof f === 'object' && 'value' in f ? f.value : f ?? null);

/**
 * Compare two revisions field by field. `manual` (the previous profile's manual map) always wins: a manually edited
 * field is reported as `kept`, never as a change to apply.
 * @returns {{path:string,kind:'added'|'removed'|'changed'|'kept',before:any,after:any}[]}
 */
export function diffProfiles(prev, next, manual = rec(prev?.manual)) {
  const out = [];
  const keys = new Set([...Object.keys(rec(prev?.business)), ...Object.keys(rec(next?.business))]);
  keys.forEach((k) => {
    const [a, b] = [brief(prev?.business?.[k]), brief(next?.business?.[k])];
    const path = `business.${k}`;
    if (JSON.stringify(a) === JSON.stringify(b)) return;
    if (manual[path]) { out.push({ path, kind: 'kept', before: a, after: b }); return; }
    out.push({ path, kind: a == null ? 'added' : b == null ? 'removed' : 'changed', before: a, after: b });
  });
  COLLECTIONS.forEach((c) => {
    const before = new Map(toList(prev?.[c]).map((i) => [i.id, i]));
    const gone = rec(prev?.dismissed);   // products and services the owner removed are not offered back as new
    const after = new Map(toList(next?.[c]).filter((i) => !gone[`${c}.${i.id}`]).map((i) => [i.id, i]));
    after.forEach((item, id) => {
      if (!before.has(id)) out.push({ path: `${c}.${id}`, kind: 'added', before: null, after: item.name || item.q || item.quote || item.url });
      else {
        const [x, y] = [before.get(id), item];
        const sig = (i) => JSON.stringify([i.description, i.price, i.currency, (i.images || []).join(), i.endsAt, i.a, i.address, i.hours, i.alt]);
        if (sig(x) !== sig(y)) out.push({ path: `${c}.${id}`, kind: manual[`${c}.${id}`] ? 'kept' : 'changed', before: x.name || x.q || x.url, after: y.name || y.q || y.url });
      }
    });
    before.forEach((item, id) => { if (!after.has(id) && !(manual[`${c}.${id}`] && item.provenance?.method === 'manual')) out.push({ path: `${c}.${id}`, kind: 'removed', before: item.name || item.q || item.quote || item.url, after: null }); });
  });
  return out;
}

/**
 * Merge a refreshed profile into the previous one: new/changed items arrive unapproved, approved flags and manual
 * edits of unchanged items are kept. The revision goes up by one.
 */
export function mergeRefresh(prev, next) {
  const merged = JSON.parse(JSON.stringify(next));
  const manual = rec(prev.manual);
  merged.manual = { ...manual };
  Object.keys(manual).forEach((path) => {
    const [group, field] = path.split('.');
    if (group === 'business' && prev.business?.[field]) merged.business[field] = prev.business[field];
  });
  COLLECTIONS.forEach((c) => {
    const old = new Map(toList(prev[c]).map((i) => [i.id, i]));
    merged[c] = toList(merged[c]).map((i) => (old.has(i.id) ? carryDecisions(i, old.get(i.id), manual, c) : i));
    merged[c] = keepTypedItems(merged[c], prev[c], manual, c);
  });
  merged.dismissed = { ...rec(prev.dismissed), ...rec(merged.dismissed) };
  CATALOG_COLLECTIONS.forEach((c) => { merged[c] = toList(merged[c]).filter((i) => !merged.dismissed[`${c}.${i.id}`]); });
  const out = carryWorkerDecisions(prev, merged);
  out.approvedFields = toList(prev.approvedFields);
  out.revision = (Number(prev.revision) || 0) + 1;
  return out;
}

/** The owner's decisions on selling points, calls to action, videos and extra facts, laid over a fresh read; social links and wording stay ticked only while their value is unchanged. */
function carryWorkerDecisions(prev, merged) {
  const old = new Map();
  mapWorkerItems(prev, (it, k) => { if (it?.id) old.set(`${k}|${it.id}`, it); return it; });
  const out = mapWorkerItems(merged, (it, k) => {
    const was = old.get(`${k}|${it?.id}`);
    if (!was) return it;
    const next = { ...it, approved: !!was.approved && !was.rejected && !was.broken };
    if (was.rights) next.rights = was.rights;
    if (was.rejected) next.rejected = true;
    return next;
  });
  out.approvedExtras = toList(prev.approvedExtras).filter((id) => {
    const now = extraApprovalValue(merged, id);
    return !!now && now === extraApprovalValue(prev, id);
  });
  return out;
}

/** Items the owner typed in by hand are theirs: a fresh read of the website never removes them. */
function keepTypedItems(list, prevList, manual, coll) {
  const out = toList(list);
  const have = new Set(out.map((i) => i.id));
  const names = new Set(out.map((i) => String(i.name || '').toLowerCase()));
  toList(prevList).forEach((i) => {
    if (manual[`${coll}.${i.id}`] && i.provenance?.method === 'manual' && !have.has(i.id) && !names.has(String(i.name || '').toLowerCase())) out.push(i);
  });
  return out;
}

/** The owner's decisions on one item (approval, rights, permission, rejection, a typed name) laid over a freshly read copy of it. */
function carryDecisions(fresh, old, manual, coll) {
  const out = { ...fresh, approved: !!old.approved };
  if (old.rights) out.rights = old.rights;
  if (old.permission) out.permission = old.permission;
  if (old.rejected) out.rejected = true;
  if (old.broken) out.broken = true;
  if (manual[`${coll}.${old.id}`] && old.name) out.name = old.name;
  if (manual[`${coll}.${old.id}`] && ['products', 'services'].includes(coll)) {
    ['description', 'price', 'currency', 'priceText', 'url', 'images', 'image'].forEach((k) => { if (k in old) out[k] = old[k]; });
  }
  if (old.linkedTo && !out.linkedTo) out.linkedTo = old.linkedTo;
  if (out.broken || out.rejected) out.approved = false;
  return out;
}

/**
 * Lay the owner's decisions made on an earlier (partial) read of the same website over the full result: ticks, rights,
 * permissions, rejections and typed values are kept for everything that still exists; items that are gone are dropped;
 * new items arrive unapproved. A ticked business fact stays ticked only while its value is the same (or the owner typed it).
 */
export function mergeOwnerDecisions(prev, next) {
  if (!prev) return next;
  if (!next) return prev;
  const merged = JSON.parse(JSON.stringify(next));
  const manual = { ...rec(next.manual), ...rec(prev.manual) };
  merged.manual = manual;
  Object.keys(rec(prev.business)).forEach((k) => { if (manual[`business.${k}`] && prev.business[k]) merged.business[k] = prev.business[k]; });
  merged.approvedFields = toList(prev.approvedFields).filter((path) => {
    const k = String(path).replace(/^business\./, '');
    const now = merged.business?.[k];
    return !!now && (!!manual[path] || JSON.stringify(brief(now)) === JSON.stringify(brief(prev.business?.[k])));
  });
  COLLECTIONS.forEach((c) => {
    const old = new Map(toList(prev[c]).map((i) => [i.id, i]));
    merged[c] = toList(merged[c]).map((i) => (old.has(i.id) ? carryDecisions(i, old.get(i.id), manual, c) : i));
    merged[c] = keepTypedItems(merged[c], prev[c], manual, c);
  });
  merged.dismissed = { ...rec(prev.dismissed), ...rec(merged.dismissed) };
  CATALOG_COLLECTIONS.forEach((c) => { merged[c] = toList(merged[c]).filter((i) => !merged.dismissed[`${c}.${i.id}`]); });
  return carryWorkerDecisions(prev, merged);
}

const ITEM_WORD = { products: 'product', services: 'service', offers: 'offer', testimonials: 'testimonial', faqs: 'question', locations: 'branch', assets: 'picture' };
const FIELD_WORD = { name: 'business name', tagline: 'tagline', description: 'description', industry: 'industry', phone: 'phone', email: 'email', address: 'address', hours: 'opening hours' };
const readable = (v) => { const s = String(v ?? ''); try { const u = new URL(s); return u.protocol === 'https:' ? decodeURIComponent(u.pathname.split('/').filter(Boolean).pop() || u.hostname) : s; } catch { return s; } };

/**
 * A change from diffProfiles in plain words: `{verb, what, detail}`. Never exposes an internal id.
 * "Changed: phone (a to b)", "New: service \"Wine pairing\"", "Gone: picture \"dish.jpg\"", "Kept your edit: tagline".
 */
export function describeChange(change) {
  const [group, ...rest] = String(change?.path || '').split('.');
  const verb = change.kind === 'added' ? 'New' : change.kind === 'removed' ? 'Gone' : change.kind === 'kept' ? 'Kept your edit' : 'Changed';
  if (group === 'business') {
    const key = rest.join('.');
    const what = FIELD_WORD[key] || key;
    const detail = change.kind === 'changed' ? `${clip(change.before, 80)} to ${clip(change.after, 80)}` : change.kind === 'added' ? clip(change.after, 80) : '';
    return { verb, what, detail };
  }
  const word = ITEM_WORD[group] || 'item';
  const name = clip(readable(change.after ?? change.before), 80);
  return { verb, what: `${word}${name ? ` "${name}"` : ''}`, detail: '' };
}

/**
 * A request token is `{ key, seq }` made when the request starts. When the person switches business/page/contact the
 * current token changes; an answer that arrives with an older one is stale and must not be applied.
 */
export const makeRequestToken = (key, seq) => ({ key: String(key || ''), seq: Number(seq) || 0 });
export const isStaleRequest = (token, current) => !token || !current || token.key !== current.key || token.seq !== current.seq;

/**
 * Keep the revision going up when the owner edits the profile. A refresh already raises it (mergeRefresh); any other change
 * that comes back with the same revision is bumped past `knownRevision` (the larger of the profile in hand and the number
 * saved on the page), so approved contact variants made against the older one are noticed as out of date.
 */
export function withNextRevision(next, knownRevision) {
  if (!next || typeof next !== 'object') return next;
  const known = Math.max(0, Math.floor(Number(knownRevision)) || 0);
  return (Number(next.revision) || 0) > known ? next : { ...next, revision: known + 1 };
}

// Small cleaners shared with the saved-profile sanitizer (savedProfile.js), so both agree on what a clean value is.
export { clip as clipText, httpsUrl as cleanHttpsUrl, hex as cleanHex, phone as cleanPhone, email as cleanEmail, money as cleanMoney, currency as cleanCurrency, isoDate as cleanIsoDate, METHODS as FACT_METHODS };
