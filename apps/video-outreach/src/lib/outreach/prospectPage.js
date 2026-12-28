// apps/video-outreach/src/lib/outreach/prospectPage.js
//
// Per-prospect Video Pages (Phase 21), pure logic. Outreach does NOT build a second landing page: the campaign keeps ONE master
// Video Page design (made in Video Pages) and each prospect gets an APPROVED per-contact variant of it (the existing
// landing_page_contacts.fields.variant mechanism). This module decides what may go into a prospect's variant and remembers the page
// link on the prospect record. Nothing here publishes, mails, fetches or writes to a server.
//
//   buildProspectVariant(prospect, profile, extras)  { ok, variant, transfer, warnings } from APPROVED profile items only
//   cleanProspectPage(raw)                            the page link kept on a prospect: ids, https url, status; null when unusable
//   attachPageLink(contacts, links)                   contacts with `page` set (existing ids and every other field preserved)
//   contactIdFor(prospectId)                          a Video Pages contact id for a prospect (kept as-is when already valid)
//   prospectPageColumns(contact) / pageFromRow(row)   the Supabase columns (fail-soft: see supabase/migrations/20261213000000_*.sql)
//   personalPageUrl(pageId, contactId, origin)        the opaque ?c= link (same shape as Video Pages' personalUrl)
//
// Variant keys follow src/lib/landingPages/enhance/variants.js (sanitizeVariant), which re-checks everything on the server.

import { cleanVariantFields } from './research/approvedVars.js';

const clip = (v, n = 160) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
const https = (v) => { const s = clip(v, 2048); return /^https:\/\/[^\s"'<>()\\]+$/i.test(s) && !/[?&#](token|key|secret|sig|signature|password|apikey|access_token)=/i.test(s) ? s : ''; };
/** A thumbnail a page may use: a plain https address, at most 2048 characters, no credentials, and not an animated GIF. The server checks the same rules again. */
function stillThumbnail(v) {
  if (typeof v !== 'string' || v.length > 2048) return '';
  const u = https(v);
  try { const x = new URL(u); return u && !x.username && !x.password && !/\.gif$/i.test(x.pathname) ? u : ''; } catch { return ''; }
}
const HEX6 = /^#[0-9a-f]{6}$/i;
const PAGE_ID = /^[A-Za-z0-9_-]{8,32}$/;
const CONTACT_ID = /^[A-Za-z0-9_-]{6,40}$/;
export const PAGE_STATUSES = Object.freeze(['draft', 'approved', 'published']);
const list = (v) => (Array.isArray(v) ? v : []);
const val = (f) => (f && typeof f === 'object' && 'value' in f ? f.value : f);

const hostOf = (u) => { try { return new URL(/^https?:\/\//i.test(u) ? u : `https://${u}`).hostname.toLowerCase().replace(/^www\./, ''); } catch { return ''; } };
const slug = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]+/g, '');

/** Does this approved profile belong to this prospect's business? Same website host, or (when the prospect has no website) the same company name. */
export function sameBusiness(prospect, profile) {
  const ph = hostOf(prospect?.website || ''); const bh = hostOf(profile?.website || '');
  if (ph && bh) return ph === bh;
  const a = slug(prospect?.company); const b = slug(val(profile?.business?.name));
  return !!a && !!b && a === b;
}

const rightsOk = (a) => a && a.approved && !a.rejected && !a.broken && ['owned', 'licensed'].includes(a.rights);

/**
 * @param {{id?:string,company?:string,website?:string,firstName?:string}} prospect
 * @param {object} profile  the prospect's business profile; ONLY items with approved:true (and rights-cleared pictures) are used
 * @param {{video?:string, thumbnail?:string, personalImage?:string, bookingUrl?:string, ctaLabel?:string, now?:number}} [extras] the campaign's own recording and booking link
 * @returns {{ok:boolean, reason?:string, variant:object, transfer:{included:string[], omitted:{what:string,why:string}[]}, warnings:string[]}}
 */
export function buildProspectVariant(prospect, profile, extras = {}) {
  const none = { included: [], omitted: [] };
  if (!profile || typeof profile !== 'object') return { ok: false, reason: 'No approved business profile for this prospect', variant: {}, transfer: none, warnings: [] };
  // Never put one business's details on another's page.
  if (!sameBusiness(prospect, profile)) return { ok: false, reason: 'The profile belongs to a different business than this prospect', variant: {}, transfer: none, warnings: [] };
  const now = extras.now ?? Date.now();
  const included = []; const omitted = []; const warnings = [];
  const approvedField = new Set(list(profile.approvedFields));
  const name = approvedField.has('business.name') || profile.business?.name?.method === 'manual' ? clip(val(profile.business?.name), 120) : '';
  const tagline = approvedField.has('business.tagline') ? clip(val(profile.business?.tagline), 160) : '';
  const desc = approvedField.has('business.description') ? clip(val(profile.business?.description), 300) : '';
  const assets = list(profile.assets);
  const logo = assets.find((a) => a.id === profile.brand?.logoId && rightsOk(a)) || assets.find((a) => (a.isSiteLogo || a.category === 'logo') && rightsOk(a));
  const pics = assets.filter((a) => rightsOk(a) && a !== logo && !a.isSiteLogo && a.category !== 'logo' && a.category !== 'video' && a.type !== 'video');
  const accent = list(profile.brand?.colors).find((c) => HEX6.test(c));
  const services = list(profile.services).filter((s) => s?.approved && clip(s.name)).map((s) => ({ name: clip(s.name, 80), description: clip(s.description, 200) }));
  const products = list(profile.products).filter((p) => p?.approved && clip(p.name)).map((p) => ({ name: clip(p.name, 80), description: clip(p.description, 200), image: https(p.image) }));
  const offer = list(profile.offers).find((o) => o?.approved && clip(o.name) && !(Number.isFinite(Date.parse(o.endsAt || '')) && Date.parse(`${o.endsAt}T23:59:59Z`) < now));
  const first = clip(prospect?.firstName, 60);

  const variant = {};
  if (name) { variant.headline = clip(first ? `${first}, a video for ${name}` : `A video for ${name}`, 160); included.push('business name'); } else omitted.push({ what: 'business name', why: 'not approved' });
  const sub = tagline || desc;
  if (sub) { variant.subhead = sub; included.push(tagline ? 'tagline' : 'description'); }
  if (logo && https(logo.url)) { variant.logo = https(logo.url); included.push('logo'); } else omitted.push({ what: 'logo', why: logo ? 'not a secure image link' : 'no approved logo' });
  if (accent) { variant.accent = accent.toLowerCase(); included.push('brand colour'); }
  if (pics[0] && https(pics[0].url)) { variant.heroImage = https(pics[0].url); included.push('picture'); } else omitted.push({ what: 'picture', why: 'no approved picture with usage rights' });
  // A picture the user made for THIS prospect in the Personalized Images window (their own design, not scraped) is the page's picture.
  const mine = https(extras.personalImage);
  if (mine) { variant.heroImage = mine; { const k = included.indexOf('picture'); if (k >= 0) included.splice(k, 1); } included.push('personalized picture'); const i = omitted.findIndex((o) => o.what === 'picture'); if (i >= 0) omitted.splice(i, 1); }
  const video = https(extras.video);
  if (video) { variant.video = video; included.push('video'); } else omitted.push({ what: 'video', why: 'no video link yet' });
  if (services.length) { variant.services = services.slice(0, 8); included.push(`${Math.min(8, services.length)} service(s)`); }
  if (products.length) { variant.products = products.slice(0, 8); included.push(`${Math.min(8, products.length)} product(s)`); }
  if (offer) { variant.offer = { name: clip(offer.name, 100), terms: clip(offer.terms, 160), endsAt: offer.endsAt || '' }; included.push('offer'); }
  if (extras.ctaLabel) variant.ctaLabel = clip(extras.ctaLabel, 60);

  // Approved business variables (VO-10): price, the business's own headline, button text, booking / purchase links, brand colour and contact details.
  // Only what the user approved reaches here (personalPage.approvedProfileFor), and each value is checked again; the server checks a third time.
  const av = cleanVariantFields(profile.approvedVars);
  const sender = !!extras.ctaLabel;
  for (const [k, label] of [['price', 'price'], ['subhead', 'business headline'], ['ctaLabel', 'button text'], ['bookingUrl', 'booking link'], ['purchaseUrl', 'purchase link'], ['accent', 'brand colour']]) {
    if (!av[k]) continue;
    if (k === 'ctaLabel' && sender) continue; // the sender's own button wording wins
    if (k === 'subhead' && variant.subhead) continue; // an approved tagline / description already fills it
    if (k === 'accent' && variant.accent) { const i = included.indexOf('brand colour'); if (i >= 0) included.splice(i, 1); }
    variant[k] = av[k]; included.push(label);
    if (k === 'price') { variant.priceMethod = av.priceMethod; if (av.priceReadAt) variant.priceReadAt = av.priceReadAt; }
  }
  for (const o of list(profile.approvedVarsOmitted)) if (o?.what && o?.why) omitted.push({ what: clip(o.what, 40), why: clip(o.why, 160) });
  if (av.contact) { variant.contact = av.contact; included.push(`contact details (${Object.keys(av.contact).join(', ')})`); }

  // Items that exist but were not approved are reported, never transferred.
  const unapproved = ['services', 'products', 'offers'].map((c) => [c, list(profile[c]).filter((i) => i && !i.approved).length]).filter(([, n]) => n);
  unapproved.forEach(([c, n]) => omitted.push({ what: `${n} ${c}`, why: 'not approved' }));
  const unapprovedPics = assets.filter((a) => a && !rightsOk(a) && a !== logo).length;
  if (unapprovedPics) omitted.push({ what: `${unapprovedPics} picture(s)`, why: 'not approved or no usage rights' });
  if (val(profile.business?.phone) || val(profile.business?.email)) { if (!approvedField.has('business.phone') && !approvedField.has('business.email')) omitted.push({ what: 'contact details', why: 'not approved' }); }
  // This prospect's OWN thumbnail (the caller picks it from this prospect's link only): a still https picture. It becomes the video's poster on their page and the picture in their link's preview.
  const still = stillThumbnail(extras.thumbnail);
  if (still) { variant.thumbnail = still; included.push('thumbnail'); }
  else omitted.push({ what: 'thumbnail', why: extras.thumbnail ? 'an animated GIF cannot be a page picture; it needs a still' : 'none made yet' });
  if (!variant.headline) warnings.push('Without an approved business name the page falls back to the standard headline.');
  if (!variant.heroImage && !variant.video) warnings.push('No picture or video: the page keeps the master design’s own.');
  return { ok: !!Object.keys(variant).length, ...(Object.keys(variant).length ? {} : { reason: 'Nothing approved to put on this prospect’s page' }), variant, transfer: { included, omitted }, warnings, ...(https(extras.bookingUrl) ? { bookingUrl: https(extras.bookingUrl) } : {}) };
}

// ---------------------------------------------------------------------------------------------------------------
// the link kept on the prospect

export const personalPageUrl = (pageId, contactId, origin = '') => `${String(origin).replace(/\/$/, '')}/p/${encodeURIComponent(pageId)}?c=${encodeURIComponent(contactId)}`;

/** A Video Pages contact id for a prospect: kept as-is when it already fits (6-40 safe characters), else a deterministic one. */
export function contactIdFor(prospectId) {
  const id = String(prospectId ?? '');
  if (CONTACT_ID.test(id)) return id;
  const safe = id.replace(/[^A-Za-z0-9_-]/g, '').slice(0, 30);
  return `pc_${safe}`.padEnd(6, '0').slice(0, 40);
}

/** The page link stored on a prospect, or null. Only ids and an https address are kept. */
export function cleanProspectPage(raw) {
  const r = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : null;
  if (!r || !PAGE_ID.test(String(r.pageId || '')) || !CONTACT_ID.test(String(r.contactId || ''))) return null;
  const url = https(r.url);
  if (!url) return null;
  return { pageId: r.pageId, contactId: r.contactId, url, status: PAGE_STATUSES.includes(r.status) ? r.status : 'draft', approvedAt: clip(r.approvedAt, 40), updatedAt: clip(r.updatedAt, 40) };
}

/** Set `page` on contacts from { [prospectId]: {pageId, contactId, status} }. Every other contact field and the id are untouched; unusable links are skipped. */
export function attachPageLink(contacts, links, { origin = '', now = new Date().toISOString() } = {}) {
  let attached = 0; let skipped = 0;
  const out = list(contacts).map((c) => {
    const l = links?.[c?.id];
    if (!l) return c;
    const page = cleanProspectPage({ ...l, url: l.url || personalPageUrl(l.pageId, l.contactId, origin), updatedAt: now });
    if (!page) { skipped += 1; return c; }
    attached += 1;
    return { ...c, page };
  });
  return { contacts: out, attached, skipped };
}

/** Columns added to outreach_prospects by the migration. Empty object when the prospect has no page link. */
export function prospectPageColumns(contact) {
  const p = cleanProspectPage(contact?.page);
  return p ? { page_id: p.pageId, page_contact_id: p.contactId, page_url: p.url, page_status: p.status, page_updated_at: p.updatedAt || null } : {};
}
export const PAGE_COLUMNS = Object.freeze(['page_id', 'page_contact_id', 'page_url', 'page_status', 'page_updated_at']);

export const pageFromRow = (row) => cleanProspectPage(row ? { pageId: row.page_id, contactId: row.page_contact_id, url: row.page_url, status: row.page_status, updatedAt: row.page_updated_at || '' } : null);

/** True when a Postgres/PostgREST error means the page columns are not there yet (migration not applied): callers retry without them. */
export const isMissingPageColumn = (err) => !!err && (err.code === '42703' || err.code === 'PGRST204' || /page_(id|url|status|contact_id|updated_at)/.test(String(err.message || '')));
