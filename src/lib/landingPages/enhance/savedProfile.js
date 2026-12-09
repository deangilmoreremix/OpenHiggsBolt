/**
 * The business profile as it is SAVED with a page (config.businessProfile).
 *
 * The profile is the owner's reviewed facts, pictures with their rights, quote permissions and approvals, built by
 * businessProfile.js. It is private to the owner: it is kept on the page row the owner alone can read, shared with the
 * owner's other tools (Video Outreach, Personalization) and never sent to a visitor of the public page.
 *
 *   sanitizeSavedProfile(raw, { minRevision })   rebuild a profile from allow-listed shapes only
 *   SAVED_PROFILE_MAX_BYTES                      hard size cap of the saved profile (JSON text)
 *
 * Nothing is trusted: the stored value may come from the browser, an older app version or a hand-edited row. Every
 * field is rebuilt from the shapes normalizeDiscovery produces; unknown keys are dropped, strings and lists are clipped,
 * addresses must be https without credentials or secrets, and an over-size profile loses its least important items
 * (unapproved first) instead of failing. Pure and idempotent: sanitizeSavedProfile(sanitizeSavedProfile(x)) equals it.
 */
import {
  PROFILE_SCHEMA_VERSION, DISCOVERY_SCOPES, PROFILE_LIMITS, ASSET_CATEGORIES, RIGHTS, FACT_METHODS,
  makeFact, normalizeAsset, normalizeWebsite, hashId,
  clipText as clip, cleanHttpsUrl, cleanHex, cleanPhone, cleanEmail, cleanMoney, cleanCurrency, cleanIsoDate,
} from './businessProfile.js';

export const SAVED_PROFILE_MAX_BYTES = 60000;
const MAX_REVISION = 1_000_000;
const MAX_MANUAL = 200;

const rec = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const toList = (v) => (Array.isArray(v) ? v : []);

/** A value whose address carries a secret: ...?token=abc, &key=..., &sig=... */
const SECRET_IN_URL = /[?&#](token|key|secret|sig|signature|auth|password|apikey|api_key|access_token|x-amz-signature)=/i;

/** https only, at most 2048 characters, no username/password, no secret in the query. '' when not acceptable. */
export function safeProfileUrl(v) {
  if (typeof v !== 'string' || v.trim().length > 2048) return '';
  const s = cleanHttpsUrl(v);
  if (!s || SECRET_IN_URL.test(s)) return '';
  try { const u = new URL(s); return u.username || u.password ? '' : s; } catch { return ''; }
}

const BUSINESS_FIELDS = Object.freeze({ name: 120, tagline: 160, description: 600, industry: 80, phone: 40, email: 254, address: 200, hours: 240 });
const COLLECTIONS = Object.freeze(['products', 'services', 'offers', 'testimonials', 'faqs', 'locations', 'assets']);
const KINDS = ['observed', 'inferred', 'suggested'];

/** Anything the owner or the reader marked private never reaches storage. */
const markedPrivate = (r) => r.private === true || r.isPrivate === true || r.visibility === 'private' || r.category === 'private' || r.rejectedReason === 'private' || r.reason === 'private';

const idOf = (v, prefix, seed) => {
  const s = clip(v, 80).replace(/[^A-Za-z0-9_.:-]/g, '');
  return s || `${prefix}-${hashId(String(seed).toLowerCase())}`;
};

/** One fact: value, where it came from, how it was read. Always rebuilt through makeFact. */
function fact(raw, max, validate) {
  const r = rec(raw);
  const value = typeof r.value === 'string' ? clip(r.value, max) : '';
  const v = value && validate ? validate(value) : value;
  if (!v) return null;
  return makeFact(v, { sourceUrl: safeProfileUrl(r.sourceUrl), method: FACT_METHODS.includes(r.method) ? r.method : 'unknown', observedAt: r.observedAt, confidence: r.confidence, kind: KINDS.includes(r.kind) ? r.kind : 'observed', locationId: r.locationId });
}

/** The provenance of an item: its own value is always the item's label, so it can never carry other text. */
const provenance = (raw, value) => {
  const r = rec(raw);
  return makeFact(value, { sourceUrl: safeProfileUrl(r.sourceUrl), method: FACT_METHODS.includes(r.method) ? r.method : 'unknown', observedAt: r.observedAt, confidence: r.confidence, kind: KINDS.includes(r.kind) ? r.kind : 'observed', locationId: r.locationId });
};

const flags = (r) => {
  const rejected = r.rejected === true;
  const broken = r.broken === true;
  return { approved: r.approved === true && !rejected && !broken, ...(rejected ? { rejected: true } : {}), ...(broken ? { broken: true } : {}) };
};

function entity(raw, prefix) {
  const r = rec(raw);
  if (markedPrivate(r)) return null;
  const name = clip(r.name, 120);
  if (!name) return null;
  return { id: idOf(r.id, prefix, `${prefix}:${name}`), name, ...flags(r), provenance: provenance(r.provenance, name), description: clip(r.description, 400), image: safeProfileUrl(r.image), url: safeProfileUrl(r.url) };
}

function product(raw) {
  const e = entity(raw, 'prod');
  if (!e) return null;
  const r = rec(raw);
  const price = cleanMoney(r.price);
  return { ...e, price, currency: price == null ? '' : cleanCurrency(r.currency), buyUrl: safeProfileUrl(r.buyUrl) };
}

function offer(raw) {
  const e = entity(raw, 'offer');
  if (!e) return null;
  const r = rec(raw);
  const endsAt = cleanIsoDate(r.endsAt);
  return { ...e, terms: clip(r.terms, 300), startsAt: cleanIsoDate(r.startsAt), endsAt, validity: endsAt ? 'dated' : 'unknown' };
}

function testimonial(raw) {
  const r = rec(raw);
  if (markedPrivate(r)) return null;
  const quote = clip(r.quote, 400);
  if (!quote) return null;
  return { id: idOf(r.id, 'quote', quote), quote, by: clip(r.by, 120), permission: r.permission === 'granted' ? 'granted' : 'unconfirmed', ...flags(r), provenance: provenance(r.provenance, quote) };
}

function faqItem(raw) {
  const r = rec(raw);
  if (markedPrivate(r)) return null;
  const q = clip(r.q, 200); const a = clip(r.a, 600);
  if (!q || !a) return null;
  return { id: idOf(r.id, 'faq', q), q, a, source: 'site', ...flags(r), provenance: provenance(r.provenance, q) };
}

function location(raw) {
  const r = rec(raw);
  if (markedPrivate(r)) return null;
  const name = clip(r.name, 120);
  if (!name) return null;
  return { id: idOf(r.id, 'loc', `${name}|${clip(r.address, 200)}`), name, address: clip(r.address, 200), phone: cleanPhone(r.phone), hours: clip(r.hours, 240), sourceUrl: safeProfileUrl(r.sourceUrl), ...flags(r), provenance: provenance(r.provenance, name) };
}

/** A picture or video. A rejected one keeps only the decision (id, address, rights), not the text found around it. */
function asset(raw) {
  const r = rec(raw);
  if (markedPrivate(r)) return null;
  const url = safeProfileUrl(r.url);
  if (!url) return null;
  const rights = RIGHTS.includes(r.rights) ? r.rights : 'unreviewed';
  const rejected = r.rejected === true || rights === 'rejected';
  const cat = ASSET_CATEGORIES.includes(r.category) ? r.category : 'other';
  const a = normalizeAsset({
    id: idOf(r.id, 'a', url), url, previewUrl: rejected ? '' : safeProfileUrl(r.previewUrl), category: cat, isSiteLogo: r.isSiteLogo === true,
    alt: rejected ? '' : r.alt, contextText: rejected ? '' : r.context, width: r.width, height: r.height, sourcePage: rejected ? '' : safeProfileUrl(r.sourcePage), rights, rejected,
  });
  if (!a) return null;
  const broken = r.broken === true;
  return { ...a, approved: r.approved === true && !rejected && !broken, rejected, broken, provenance: provenance(r.provenance, url) };
}

function brand(raw) {
  const r = rec(raw);
  let tone = null;
  if (typeof r.tone === 'string') tone = clip(r.tone, 40) || null;
  else if (r.tone && typeof r.tone === 'object' && !Array.isArray(r.tone)) {
    const t = clip(r.tone.tone, 40);
    tone = t ? { tone: t, kind: KINDS.includes(r.tone.kind) ? r.tone.kind : 'inferred', evidence: Math.max(0, Math.min(10000, Math.floor(Number(r.tone.evidence)) || 0)), note: clip(r.tone.note, 160) } : null;
  }
  return {
    colors: [...new Set(toList(r.colors).slice(0, 24).map((c) => cleanHex(c)).filter(Boolean))].slice(0, PROFILE_LIMITS.colors),
    fonts: [...new Set(toList(r.fonts).slice(0, 24).map((f) => clip(f, 60)).filter(Boolean))].slice(0, PROFILE_LIMITS.fonts),
    logoId: clip(r.logoId, 80).replace(/[^A-Za-z0-9_.:-]/g, ''),
    tone,
  };
}

/** The profile saved on a page config: config.businessProfile, or the object an older editor left on config.imports.profile. */
export function savedProfileOf(config) {
  const c = rec(config);
  const legacy = Array.isArray(c.imports) ? null : rec(c.imports).profile;
  const p = c.businessProfile || legacy;
  return p && typeof p === 'object' && !Array.isArray(p) ? p : null;
}

const MANUAL_PATH = new RegExp(`^(?:business\\.(?:${Object.keys(BUSINESS_FIELDS).join('|')})|(?:${COLLECTIONS.join('|')})\\.[A-Za-z0-9_.:-]{1,80})$`);

/** Items of one collection: rebuilt, de-duplicated by id, limited. */
const rebuild = (raw, limit, make) => {
  const seen = new Set();
  return toList(raw).slice(0, limit * 3).map(make).filter((it) => it && !seen.has(it.id) && seen.add(it.id)).slice(0, limit);
};

/**
 * @param {*} raw whatever was stored or sent as the page's business profile
 * @param {{ minRevision?: number }} [opts] the revision never goes below this (the revision already saved)
 * @returns {object|null} a clean profile, or null when there is nothing worth keeping
 */
export function sanitizeSavedProfile(raw, { minRevision = 0 } = {}) {
  const r = rec(raw);
  if (!Object.keys(r).length) return null;
  const site = normalizeWebsite(typeof r.website === 'string' ? r.website : '');
  const website = site.ok && !SECRET_IN_URL.test(site.url) ? site.url : '';
  const biz = rec(r.business);
  const business = {};
  Object.entries(BUSINESS_FIELDS).forEach(([k, max]) => { business[k] = fact(biz[k], max, k === 'phone' ? cleanPhone : k === 'email' ? cleanEmail : null); });
  const scope = DISCOVERY_SCOPES.includes(r.scope) ? r.scope : 'quick';
  const discoveredAt = typeof r.discoveredAt === 'string' && Number.isFinite(Date.parse(r.discoveredAt)) ? clip(r.discoveredAt, 40) : '';
  const revision = Math.min(MAX_REVISION, Math.max(0, Math.floor(Number(r.revision)) || 0, Math.floor(Number(minRevision)) || 0));

  const out = {
    schemaVersion: PROFILE_SCHEMA_VERSION,
    id: idOf(r.id, 'bp', website || discoveredAt),
    revision,
    website,
    locationId: clip(r.locationId, 80),
    scope,
    jobId: clip(r.jobId, 80),
    discoveredAt,
    coverage: { pagesCrawled: Math.min(100000, Math.max(0, Math.floor(Number(rec(r.coverage).pagesCrawled)) || 0)), assets: 0, products: 0, services: 0, offers: 0, testimonials: 0, faqs: 0, locations: 0 },
    warnings: toList(r.warnings).slice(0, 10).map((w) => clip(w, 160)).filter(Boolean),
    business,
    products: rebuild(r.products, PROFILE_LIMITS.products, product),
    services: rebuild(r.services, PROFILE_LIMITS.services, (x) => entity(x, 'svc')),
    offers: rebuild(r.offers, PROFILE_LIMITS.offers, offer),
    testimonials: rebuild(r.testimonials, PROFILE_LIMITS.testimonials, testimonial),
    faqs: rebuild(r.faqs, PROFILE_LIMITS.faqs, faqItem),
    locations: rebuild(r.locations, PROFILE_LIMITS.locations, location),
    assets: rebuild(r.assets, PROFILE_LIMITS.assets, asset),
    brand: brand(r.brand),
    manual: Object.fromEntries(Object.entries(rec(r.manual)).slice(0, MAX_MANUAL * 2).filter(([k, v]) => v === true && MANUAL_PATH.test(k)).slice(0, MAX_MANUAL).map(([k]) => [k, true])),
    approvedFields: [...new Set(toList(r.approvedFields).slice(0, 40).map((f) => String(f)).filter((f) => /^business\./.test(f) && Object.prototype.hasOwnProperty.call(BUSINESS_FIELDS, f.slice(9))))],
  };

  const empty = !out.website && !revision && !Object.values(business).some(Boolean) && COLLECTIONS.every((c) => !out[c].length);
  if (empty) return null;
  return fitToSize(out);
}

// Items go in this order when the profile is too big: what the owner has not approved first, the owner's decisions last.
const DROP_ORDER = [
  ['assets', (a) => !a.approved && !a.rejected], ['faqs', (x) => !x.approved], ['locations', (x) => !x.approved], ['offers', (x) => !x.approved],
  ['products', (x) => !x.approved], ['services', (x) => !x.approved], ['testimonials', (x) => !x.approved],
  ['warnings'], ['assets', (a) => a.rejected], ['assets', () => true], ['faqs', () => true], ['locations', () => true], ['offers', () => true], ['products', () => true], ['services', () => true], ['testimonials', () => true],
];

function fitToSize(out) {
  const size = () => {
    out.coverage = { ...out.coverage, assets: out.assets.length, products: out.products.length, services: out.services.length, offers: out.offers.length, testimonials: out.testimonials.length, faqs: out.faqs.length, locations: out.locations.length };
    return JSON.stringify(out).length;
  };
  let bytes = size();
  for (const [key, test] of DROP_ORDER) {
    if (bytes <= SAVED_PROFILE_MAX_BYTES) break;
    if (!test) { out[key] = []; bytes = size(); continue; }
    while (bytes > SAVED_PROFILE_MAX_BYTES) {
      let at = -1;
      for (let i = out[key].length - 1; i >= 0; i -= 1) if (test(out[key][i])) { at = i; break; }
      if (at < 0) break;
      out[key].splice(at, 1);
      bytes = size();
    }
  }
  return out;
}
