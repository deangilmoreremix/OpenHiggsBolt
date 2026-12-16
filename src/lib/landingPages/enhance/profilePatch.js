/**
 * Reviewable page patch (VP-013..022, VP-034 as an undoable transaction).
 *
 * buildProposals(profile, puckData)   what the profile would change in THIS page, field by field: old value, new
 *                                     value, where it came from, and whether it may be applied yet.
 * applyProposals(data, proposals, ids, { manualPaths })
 *                                     writes only the chosen proposals, skips conflicts and manual edits, and hands
 *                                     back `previous` so the editor can undo the whole thing in one step.
 *
 * Existing Puck components and their existing props are written first. When a design has no place for approved
 * products, services, team, events, ratings or extra pictures and `opts.insert` is on, a ProfileCards / ImageGallery
 * section (puck/profileBlocks.jsx) is added before the closing sections; without `insert` they are reported as unplaced.
 * The sender's conversion buttons and links (CtaBar url, hero buttons, the timed video button, the lead form) are never
 * touched. All text is stripped of markup and {{token}} markers, links and pictures must be https. Nothing here publishes anything.
 */
import { ICON_KEYS } from '../siteIcons.js';
import { rankAssetsForRole } from './assetIntel.js';
import { cleanPhone, contrastRatio } from '../templates.js';
import { assetKey, ratingLabel } from './businessProfile.js';
import { videoPlayerSource, videoKindLabel, offerStatus, validatePhone, PROVIDER_LABEL } from './factUtils.js';
import { plainText, httpsLink } from './profileBlocks.js';

const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
const clip = (v, n) => plainText(v, n);
const BLOCK_ANCHORS = ['ContactBand', 'CtaBar', 'Footer'];   // new sections go before the first of these
const HEX6 = /^#[0-9a-f]{6}$/i;

/** Every component in the page (including those nested in Grid-like slots), with the id it can be found by. */
export function componentsOf(data) {
  const out = [];
  const walk = (list) => (Array.isArray(list) ? list : []).forEach((c) => {
    if (!c || typeof c.type !== 'string') return;
    out.push(c);
    Object.values(c.props || {}).forEach((v) => { if (Array.isArray(v) && v.length && v.every((x) => x && typeof x.type === 'string' && x.props)) walk(v); });
  });
  walk(data?.content);
  return out;
}

export const findComponent = (data, id) => componentsOf(data).find((c) => c.props?.id === id) || null;

/** Read "id#prop", "id#prop[2].title" or "root#accent" from the page data. */
export function getAt(data, path) {
  const [id, rest] = String(path).split('#');
  const holder = id === 'root' ? data?.root : findComponent(data, id);
  const target = holder?.props;
  if (!target || !rest) return undefined;
  return rest.split(/\.|\[|\]/).filter(Boolean).reduce((o, k) => (o == null ? undefined : o[k]), target);
}

function setAt(data, path, value) {
  const [id, rest] = String(path).split('#');
  const holder = id === 'root' ? data?.root : findComponent(data, id);
  if (!holder?.props || !rest) return false;
  const keys = rest.split(/\.|\[|\]/).filter(Boolean);
  let o = holder.props;
  for (let i = 0; i < keys.length - 1; i += 1) {
    if (o[keys[i]] == null) o[keys[i]] = /^\d+$/.test(keys[i + 1]) ? [] : {};
    o = o[keys[i]];
  }
  o[keys[keys.length - 1]] = value;
  return true;
}

const same = (a, b) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
const factValue = (f) => (f && typeof f === 'object' && 'value' in f ? f.value : null);
const provenanceOf = (f) => (f ? { sourceUrl: f.sourceUrl || '', method: f.method || 'unknown', kind: f.kind || 'observed', observedAt: f.observedAt || '' } : { sourceUrl: '', method: 'unknown', kind: 'suggested', observedAt: '' });

let seq = 0;
const proposal = (o) => ({ status: 'proposed', warnings: [], approved: false, ...o, id: `p${(seq += 1)}-${String(o.path).replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}` });

/** The component data of a section this module may add (props are the ones its Puck fields edit). */
const newBlock = (type, role, props) => ({ type, props: { id: `${type === 'ProfileCards' ? 'pc' : 'ig'}-${role}`, ...props } });

/** Days between two ISO dates; used to refuse expired offers. */
const expired = (endsAt, now) => { const t = Date.parse(`${endsAt}T23:59:59Z`); return Number.isFinite(t) && t < now; };

/**
 * @param {object} profile  from normalizeDiscovery (items carry `approved`, `rights`, `permission`)
 * @param {object} puckData the page's Puck data
 * @param {{now?:number, useSuggestions?:boolean, mode?:'light'|'dark', insert?:boolean}} [opts]  `insert`: add a ProfileCards / ImageGallery section when the design has no place for approved items
 * @returns {{proposals:object[], unplaced:{what:string, why:string}[]}}
 */
export function buildProposals(profile, puckData, opts = {}) {
  const now = opts.now ?? Date.now();
  const useSuggestions = opts.useSuggestions !== false;
  const insert = opts.insert === true;
  const comps = componentsOf(puckData);
  const first = (type) => comps.filter((c) => c.type === type);
  const out = [];
  const unplaced = [];
  const biz = profile?.business || {};
  const name = clip(factValue(biz.name), 120);
  const add = (o) => { const old = getAt(puckData, o.path); if (!same(old, o.next)) out.push(proposal({ old, ...o })); };

  // ---- brand slots (the same slots applyCustomerToPuck owns)
  const nav = first('NavBar')[0];
  if (nav && name) add({ path: `${nav.props.id}#brand`, label: 'Menu bar: business name', group: 'brand', next: name, source: provenanceOf(biz.name) });
  const logo = (profile?.assets || []).find((a) => a.id === profile?.brand?.logoId) || (profile?.assets || []).find((a) => a.isSiteLogo);
  if (nav && logo) {
    const blocked = logo.rejected || logo.broken || !httpsLink(logo.url);
    add({ path: `${nav.props.id}#logo`, label: 'Menu bar: logo', group: 'brand', next: httpsLink(logo.url), source: provenanceOf(logo.provenance), status: blocked ? 'blocked' : 'proposed', reason: blocked ? 'This logo was rejected or did not load.' : '', warnings: logo.rights === 'unreviewed' ? ['Confirm you may use this logo before publishing.'] : [] });
  }
  const accent = (profile?.brand?.colors || []).find((c) => HEX6.test(c));
  if (accent && puckData?.root?.props) {
    const bg = HEX6.test(puckData.root.props.background || '') ? puckData.root.props.background : '#ffffff';
    const low = contrastRatio(accent, bg) < 3;
    add({ path: 'root#accent', label: 'Page accent colour', group: 'brand', next: accent.toLowerCase(), source: provenanceOf({ ...biz.name, method: 'css', kind: 'observed' }), warnings: low ? [`Low contrast with the page background (${contrastRatio(accent, bg).toFixed(1)}:1). Buttons may be hard to read.`] : [] });
  }

  // ---- headline and description (observed text first, clearly labelled suggestion otherwise)
  const hero = first('Hero')[0];
  if (hero) {
    const tag = clip(factValue(biz.tagline), 160);
    const hl = (profile?.headlines || []).find((h) => ['h1', 'hero', 'headline'].includes(h.kind) && clip(h.text, 160)) || (profile?.headlines || []).find((h) => clip(h.text, 160));
    if (!tag && hl) add({ path: `${hero.props.id}#headline`, label: 'Hero headline (from your website)', group: 'copy', next: clip(hl.text, 160), source: provenanceOf(hl.provenance), itemIds: [hl.id] });
    else if (tag) add({ path: `${hero.props.id}#headline`, label: 'Hero headline', group: 'copy', next: tag, source: provenanceOf(biz.tagline) });
    else if (name && useSuggestions) add({ path: `${hero.props.id}#headline`, label: 'Hero headline (suggestion)', group: 'copy', next: `Welcome to ${name}`, source: { sourceUrl: '', method: 'unknown', kind: 'suggested', observedAt: '' }, warnings: ['A starting point we wrote. Edit it before publishing.'] });
    const desc = clip(factValue(biz.description), 300);
    if (desc) add({ path: `${hero.props.id}#subhead`, label: 'Hero description', group: 'copy', next: desc, source: provenanceOf(biz.description) });
    else if (hl && clip(hl.subtext, 300)) add({ path: `${hero.props.id}#subhead`, label: 'Hero description (from your website)', group: 'copy', next: clip(hl.subtext, 300), source: provenanceOf(hl.provenance), itemIds: [hl.id] });
    // Approved selling points become the tick list under the headline (opt-in when it would replace words already there).
    const points = (profile?.sellingPoints || []).map((sp) => ({ sp, text: clip(sp.text, 90) })).filter((x) => x.text).slice(0, 4);
    if (points.length) {
      const had = (hero.props.bullets || []).some((b) => clip(b?.text, 90));
      add({ path: `${hero.props.id}#bullets`, label: 'Hero tick list (selling points)', group: 'copy', next: points.map((x) => ({ text: x.text })), source: provenanceOf(points[0].sp.provenance), itemIds: points.map((x) => x.sp.id), warnings: had ? ['Replaces the tick list under the headline.'] : [] });
    }
  } else if (factValue(biz.tagline) || factValue(biz.description)) unplaced.push({ what: 'Headline and description', why: 'This design has no Hero section. Pick a design that does, or paste the text into a text block.' });

  // ---- about text: the first heading-and-text block (opt-in: it replaces the design's own wording there)
  const textBlock = first('TextBlock')[0];
  const about = clip(factValue(biz.description), 400);
  if (textBlock && about && name) {
    add({ path: `${textBlock.props.id}#title`, label: 'Text block heading', group: 'copy', next: `About ${name}`.slice(0, 120), source: { sourceUrl: '', method: 'unknown', kind: 'suggested', observedAt: '' }, warnings: ['A heading we wrote. It replaces the design\'s own heading.'] });
    add({ path: `${textBlock.props.id}#text`, label: 'Text block (about the business)', group: 'copy', next: about, source: provenanceOf(biz.description), warnings: ['Replaces the design\'s own text in this block.'] });
  }

  // ---- services / products: a feature-card section, else (with `insert`) a ProfileCards section with pictures and prices
  const cards = first('FeaturesCard');
  const icons = (card, i) => card.props.items?.[i]?.icon || ICON_KEYS[0] || 'check';
  const rightsOk = (a) => a && !a.rejected && !a.broken && ['owned', 'licensed'].includes(a.rights);
  const assetFor = (url) => { const k = assetKey(url); return k ? (profile?.assets || []).find((a) => a.type !== 'video' && rightsOk(a) && assetKey(a.url) === k) : null; };
  // The first of the item's pictures the owner approved (and cleared the rights for): its main picture, else another one it published, else one the crawl linked to it.
  const pictureOf = (s, coll) => {
    for (const u of [s.image, ...(s.images || [])]) { const a = assetFor(u); if (a) return a; }
    return (profile?.assets || []).find((a) => a.type !== 'video' && rightsOk(a) && a.linkedTo && a.linkedTo.coll === coll && a.linkedTo.id === s.id) || null;
  };
  const priceOf = (s) => (s.price != null ? (s.priceText || `${s.currency || ''} ${s.price}`.trim()) : '');   // only a price the page published (or the owner typed)
  const asCard = (card, list, label, group) => {
    const items = list.slice(0, 6).map((s, i) => ({ icon: icons(card, i), title: clip(s.name, 60), text: clip(s.description, 200) + (s.price != null ? `${s.description ? ' ' : ''}${priceOf(s)}` : '') }));
    add({ path: `${card.props.id}#items`, label, group, next: items, source: provenanceOf(list[0]?.provenance), itemIds: list.slice(0, 6).map((s) => s.id) });
  };
  const catalogItem = (s) => { const a = pictureOf(s, s.id && String(s.id).startsWith('prod') ? 'products' : 'services'); return { image: a ? httpsLink(a.url) : '', imageAlt: a ? clip(a.alt || a.context || s.name, 120) : '', title: clip(s.name, 100), text: clip(s.description, 300), meta: clip(priceOf(s), 80), url: httpsLink(s.buyUrl || s.bookingUrl), linkLabel: s.buyUrl ? 'Buy now' : s.bookingUrl ? 'Book now' : '' }; };
  /** Fill the section for `role` (an existing ProfileCards, else a new one when `insert`). Returns false when there was no place. */
  const asProfileCards = (role, heading, list, label, group = 'sections', mk = catalogItem, limit = 8) => {
    const items = list.slice(0, limit).map(mk).filter((c) => c.title || c.text);
    if (!items.length) return true;
    const own = first('ProfileCards').find((c) => c.props.role === role);
    const src = provenanceOf(list[0]?.provenance);
    const itemIds = list.slice(0, limit).map((x) => x.id).filter(Boolean);
    if (own) { add({ path: `${own.props.id}#items`, label, group, next: items, source: src, itemIds }); return true; }
    if (!insert) return false;
    const blk = newBlock('ProfileCards', role, { role, title: heading, text: '', items: [] });
    out.push(proposal({ path: `${blk.props.id}#items`, label: `${label} (new section)`, group, old: undefined, next: items, source: src, itemIds, insert: { block: blk, before: BLOCK_ANCHORS } }));
    return true;
  };
  const services = (profile?.services || []);
  const products = (profile?.products || []);
  let ci = 0;
  const catalog = (role, heading, list, noun, label) => {
    if (!list.length) return;
    if (first('ProfileCards').some((c) => c.props.role === role) || !cards[ci]) {
      if (!asProfileCards(role, heading, list, label)) unplaced.push({ what: noun, why: noun === 'Services' ? 'This design has no feature-card section for them.' : 'This design has no feature-card section left for them.' });
    } else { asCard(cards[ci], list, label, 'sections'); ci += 1; }
  };
  catalog('services', 'Our services', services, 'Services', 'Services section');
  catalog('products', 'Our products', products, 'Products', 'Products section');

  // ---- team (name and role only), upcoming events, published ratings (value and count only; never a reviewer's words)
  const team = profile?.team || [];
  if (team.length && !asProfileCards('team', 'Meet the team', team, 'Team section', 'sections', (m) => ({ image: '', imageAlt: '', title: clip(m.name, 100), text: clip(m.role, 120), meta: '', url: '', linkLabel: '' }), 8)) unplaced.push({ what: 'Team', why: 'This design has no section for people.' });
  const upcoming = (profile?.events || []).filter((e) => { const t = Date.parse(e.endDate || e.startDate || ''); return !/cancel/i.test(e.status || '') && !(Number.isFinite(t) && t < now - 864e5); });
  if (upcoming.length && !asProfileCards('events', 'Upcoming events', upcoming, 'Events section', 'sections', (e) => ({ image: '', imageAlt: '', title: clip(e.name, 100), text: clip([e.location, e.description].filter(Boolean).join(' · '), 300), meta: clip([String(e.startDate || '').slice(0, 10), e.endDate && e.endDate !== e.startDate ? String(e.endDate).slice(0, 10) : ''].filter(Boolean).join(' to '), 80), url: httpsLink(e.url), linkLabel: e.url ? 'Details' : '' }), 6)) unplaced.push({ what: 'Events', why: 'This design has no section for events.' });
  const rated = (profile?.ratings || []).filter((r) => typeof r.value === 'number' && (r.kind === 'aggregate' || r.reviewCount || r.ratingCount));
  if (rated.length && !asProfileCards('ratings', 'What people say about us', rated, 'Ratings section', 'sections', (r) => ({ image: '', imageAlt: '', title: clip(r.label || ratingLabel(r.value, r.best, r.reviewCount), 80), text: clip([r.itemName, r.sourceName && `via ${r.sourceName}`].filter(Boolean).join(' · '), 160), meta: '', url: '', linkLabel: '' }), 4)) unplaced.push({ what: 'Ratings', why: 'This design has no section for ratings.' });

  // ---- FAQ (verified pairs only; suggested questions are never auto-filled)
  const faqCard = first('FaqCard')[0];
  const faqs = (profile?.faqs || []).filter((f) => f.source === 'site');
  if (faqs.length) {
    if (faqCard) add({ path: `${faqCard.props.id}#items`, label: 'FAQ (from your website)', group: 'sections', next: faqs.slice(0, 8).map((f) => ({ q: f.q, a: f.a })), source: provenanceOf(faqs[0].provenance), itemIds: faqs.slice(0, 8).map((f) => f.id) });
    else unplaced.push({ what: 'FAQ', why: 'This design has no FAQ section.' });
  }

  // ---- offers (approved ones only; the words, discount and dates are the ones the site published; an ended offer is never put on a page)
  const bar = first('CtaBar')[0];
  const offers = profile?.offers || [];
  if (offers.length) {
    const statusOf = (x) => offerStatus(x, now);
    const live = offers.filter((x) => statusOf(x) !== 'expired');
    const o = live[0] || offers[0];
    const isExpired = statusOf(o) === 'expired';
    const line = (x) => clip([x.name, x.discount && !String(x.name).toLowerCase().includes(String(x.discount).toLowerCase()) ? x.discount : '', x.terms].filter(Boolean).join(' — '), 140);
    if (bar) {
      add({ path: `${bar.props.id}#text`, label: 'Offer banner text', group: 'sections', next: line(o), source: provenanceOf(o.provenance), itemIds: [o.id], status: isExpired ? 'blocked' : 'proposed', reason: isExpired ? `This offer ended on ${o.endsAt}.` : '', warnings: !isExpired && o.validity === 'unknown' ? ['No end date was found on the site. Check the offer is still running.'] : [] });
    } else if (live.length && !asProfileCards('offers', 'Current offers', live, 'Offers section', 'sections', (x) => ({ image: '', imageAlt: '', title: clip(x.name, 100), text: clip([x.discount, x.terms, x.promoCode ? `Code ${x.promoCode}` : ''].filter(Boolean).join(' · '), 300), meta: clip(x.endsAt ? `Until ${x.endsAt}` : '', 80), url: httpsLink(x.url), linkLabel: x.url ? 'Details' : '' }), 4)) unplaced.push({ what: 'Offer', why: 'This design has no banner or card section for it.' });
    else if (!live.length) unplaced.push({ what: 'Offer', why: `Every approved offer has ended${o.endsAt ? ` (the latest on ${o.endsAt})` : ''}.` });
    // A dated offer also sets the deadline of a countdown section and of a packages section's offer clock, when the design has one.
    const ends = /^\d{4}-\d{2}-\d{2}$/.test(String(o.endsAt || '')) ? `${o.endsAt}T23:59:00Z` : '';
    const clock = first('Countdown')[0];
    if (clock && ends) add({ path: `${clock.props.id}#endsAt`, label: 'Countdown deadline', group: 'sections', next: ends, source: provenanceOf(o.provenance), itemIds: [o.id], status: isExpired ? 'blocked' : 'proposed', reason: isExpired ? `This offer ended on ${o.endsAt}.` : '' });
    const pack = first('PackagesCard')[0];
    if (pack && ends) {
      add({ path: `${pack.props.id}#offerEndsAt`, label: 'Packages: offer deadline', group: 'sections', next: ends, source: provenanceOf(o.provenance), itemIds: [o.id], status: isExpired ? 'blocked' : 'proposed', reason: isExpired ? `This offer ended on ${o.endsAt}.` : '' });
      add({ path: `${pack.props.id}#offerLabel`, label: 'Packages: offer name', group: 'sections', next: clip(o.name, 60), source: provenanceOf(o.provenance), itemIds: [o.id], status: isExpired ? 'blocked' : 'proposed', reason: isExpired ? `This offer ended on ${o.endsAt}.` : '' });
    }
  }

  // ---- testimonials (need permission)
  const quoteCard = first('QuoteCard')[0];
  const quotes = profile?.testimonials || [];
  if (quotes.length) {
    if (quoteCard) {
      const allowed = quotes.filter((q) => q.permission === 'granted');
      if (allowed.length) add({ path: `${quoteCard.props.id}#quotes`, label: 'Testimonials (permission confirmed)', group: 'sections', next: allowed.slice(0, 4).map((q) => ({ text: q.quote, name: q.by || 'Customer', role: '' })), source: provenanceOf(allowed[0].provenance), itemIds: allowed.slice(0, 4).map((q) => q.id) });
      else out.push(proposal({ path: `${quoteCard.props.id}#quotes`, label: 'Testimonials', group: 'sections', old: getAt(puckData, `${quoteCard.props.id}#quotes`), next: [], source: provenanceOf(quotes[0].provenance), status: 'blocked', reason: 'Confirm you have the customer’s permission to show each quote.' }));
    } else unplaced.push({ what: 'Testimonials', why: 'This design has no testimonial section.' });
  }

  // ---- gallery pictures (rights reviewed, alt text required)
  const gallery = first('PageImage');
  const pics = rankAssetsForRole((profile?.assets || []).filter((a) => a.type === 'image' && !a.isSiteLogo && !a.rejected && !a.broken && ['product', 'service', 'completed_work', 'storefront', 'office', 'team', 'branded_vehicle', 'brand', 'hero', 'gallery'].includes(a.category)), 'gallery', { profile }).filter((r) => !r.duplicateOf).map((r) => r.asset);   // best fit first (see assetIntel.rankAssetsForRole); near-duplicates left out when measured
  pics.slice(0, gallery.length).forEach((a, i) => {
    const ok = ['owned', 'licensed'].includes(a.rights);
    add({ path: `${gallery[i].props.id}#src`, label: `Picture ${i + 1}`, group: 'gallery', next: httpsLink(a.url), source: provenanceOf(a.provenance), itemIds: [a.id], status: ok ? 'proposed' : 'blocked', reason: ok ? '' : 'Confirm you own or may use this picture.', warnings: a.alt || a.context ? [] : ['No description for screen readers was found. Add one after applying.'] });
    const alt = clip(a.alt || a.context, 120);
    if (ok && alt) add({ path: `${gallery[i].props.id}#alt`, label: `Picture ${i + 1} description`, group: 'gallery', next: alt, source: provenanceOf(a.provenance), itemIds: [a.id] });
  });
  // Pictures the design has no single-picture slot for go into one gallery section (rights-cleared pictures only).
  const spare = pics.slice(gallery.length).filter(rightsOk).slice(0, 8);
  const ownGallery = first('ImageGallery')[0];
  if (spare.length && (ownGallery || insert)) {
    const images = spare.map((a) => ({ src: httpsLink(a.url), alt: clip(a.alt || a.context || name, 160), caption: '' })).filter((i) => i.src);
    const src = provenanceOf(spare[0].provenance); const itemIds = spare.map((a) => a.id);
    if (ownGallery) add({ path: `${ownGallery.props.id}#images`, label: 'Picture gallery', group: 'gallery', next: images, source: src, itemIds });
    else { const blk = newBlock('ImageGallery', 'gallery', { title: '', images: [] }); out.push(proposal({ path: `${blk.props.id}#images`, label: 'Picture gallery (new section)', group: 'gallery', old: undefined, next: images, source: src, itemIds, insert: { block: blk, before: BLOCK_ANCHORS } })); }
  } else if (pics.length && !gallery.length) unplaced.push({ what: 'Pictures', why: 'This design has no picture section. Use the picture picker in a section instead.' });

  // ---- an approved, rights-cleared video file into the video player (opt-in: it plays INSTEAD of the page's own video, so it is never ticked for the owner)
  const playable = (profile?.videos || []).map((v) => ({ v, src: videoPlayerSource(v) })).filter((x) => x.src);
  const player = comps.find((c) => c.props && (c.type === 'Hero' || /Video/.test(c.type) || Object.prototype.hasOwnProperty.call(c.props, 'slotVideo')));   // a design's video card keeps `slotVideo` (slotFields) even when the saved data omits the empty prop
  if (playable.length && player) {
    const { v, src } = playable[0];
    const had = String(player.props.slotVideo || '').trim();
    add({ path: `${player.props.id}#slotVideo`, label: `Video player: ${clip(v.title, 60) || videoKindLabel(v)}`, group: 'sections', next: src, source: provenanceOf(v.provenance), itemIds: [v.id], warnings: [had ? 'Replaces the video already in this player.' : 'This video plays instead of the page\'s own video. Tick it only if you want that.'] });
  } else if (playable.length) unplaced.push({ what: 'Video', why: 'This design has no video player section for it.' });

  // ---- contact details into the footer (sender buttons and booking links stay untouched). Only approved details get here (approvedView).
  const foot = first('Footer')[0];
  const approvedContacts = profile?.contacts || [];
  const ofKind = (k) => approvedContacts.filter((c) => c.kind === k);
  const phoneFact = factValue(biz.phone);
  const phones = [...(phoneFact ? [phoneFact] : []), ...ofKind('phone').map((c) => c.value)].map((v) => { const r = validatePhone(v); return r.ok ? cleanPhone(r.value) : ''; }).filter((v, i, all) => v && all.indexOf(v) === i);
  const emails = [...(factValue(biz.email) ? [factValue(biz.email)] : []), ...ofKind('email').map((c) => c.value)].map((v) => clip(v, 80)).filter((v, i, all) => v && all.indexOf(v) === i);
  const addresses = [...(factValue(biz.address) ? [factValue(biz.address)] : []), ...ofKind('address').map((c) => c.value)].map((v) => clip(v, 120)).filter((v, i, all) => v && all.indexOf(v) === i);
  const hoursText = [...(factValue(biz.hours) ? [factValue(biz.hours)] : []), ...ofKind('hours').map((c) => c.value)].map((v) => clip(v, 120)).filter(Boolean);
  const firstPhone = phones[0] || '';
  if (foot) {
    const phone = firstPhone;
    const site = String(profile?.website || '').replace(/^https:\/\//, '');
    const text = [name, phone, site].filter(Boolean).join(' · ');
    if (text) add({ path: `${foot.props.id}#text`, label: 'Footer contact line', group: 'contact', next: text.slice(0, 160), source: provenanceOf(biz.phone || biz.name) });
    // Approved social profiles and booking / contact links join the footer links (the ones already there are kept).
    const nice = (k) => clip(k, 20).replace(/^./, (c) => c.toUpperCase());
    const wanted = [
      ...Object.entries(profile?.socialProfiles || {}).map(([k, u]) => ({ label: nice(k), url: httpsLink(u) })),
      ...(profile?.ctas || []).filter((c) => ['booking', 'contact', 'quote'].includes(c.intent)).map((c) => ({ label: clip(c.text, 30) || (c.intent === 'booking' ? 'Book online' : 'Contact us'), url: httpsLink(c.url) })),
      ...ofKind('contact_page').map((c) => ({ label: clip(c.label, 30) || 'Contact us', url: httpsLink(c.value) })),
      ...ofKind('contact_form').map((c) => ({ label: clip(c.label, 30) || 'Send us a message', url: httpsLink(c.value) })),
      // An approved video the page's player cannot play (an embed) is offered as a link to it, never embedded.
      ...(profile?.videos || []).filter((v) => !videoPlayerSource(v)).map((v) => ({ label: clip(`Watch: ${v.title || PROVIDER_LABEL[v.provider] || 'video'}`, 30), url: httpsLink(v.url) })),
    ].filter((l) => l.url && l.label);
    const have = Array.isArray(foot.props.links) ? foot.props.links : [];
    const merged = [...have];
    wanted.forEach((l) => { if (merged.length < 8 && !merged.some((m) => m.url === l.url)) merged.push({ label: l.label, url: l.url }); });
    if (wanted.length) add({ path: `${foot.props.id}#links`, label: 'Footer links (social, booking, contact and video pages)', group: 'contact', next: merged, source: provenanceOf((profile?.ctas || [])[0]?.provenance) });
  }
  // Address, phone, email and opening hours under the contact form heading (opt-in: it replaces the sentence there).
  const contactBand = first('ContactBand')[0];
  if (contactBand) {
    const details = [addresses.slice(0, 2).join(' / '), phones.slice(0, 2).join(' / '), emails.slice(0, 2).join(' / '), hoursText.slice(0, 2).join(' / ')].filter(Boolean).join(' · ').slice(0, 300);
    if (details) add({ path: `${contactBand.props.id}#text`, label: 'Contact form text (address, phone, email, hours)', group: 'contact', next: details, source: provenanceOf(biz.phone || biz.address || biz.email || approvedContacts[0]?.provenance), warnings: contactBand.props.text ? ['Replaces the sentence under the contact heading.'] : [] });
  }
  return { proposals: out, unplaced };
}

/**
 * Apply the chosen proposals. A proposal is skipped when it is blocked, when the page's current value is no longer the
 * one the proposal was based on (the person edited it meanwhile), or when its path is a manual override.
 * @returns {{data:object, applied:string[], skipped:{id:string, reason:string}[], previous:object}}
 */
export function applyProposals(puckData, proposals, selectedIds, { manualPaths = [] } = {}) {
  const chosen = new Set(selectedIds instanceof Set ? [...selectedIds] : selectedIds || []);
  const manual = new Set(manualPaths);
  const data = clone(puckData);
  const applied = [];
  const skipped = [];
  (proposals || []).filter((p) => chosen.has(p.id)).forEach((p) => {
    if (p.status === 'blocked') { skipped.push({ id: p.id, reason: p.reason || 'Blocked' }); return; }
    if (manual.has(p.path)) { skipped.push({ id: p.id, reason: 'You edited this by hand; it was kept.' }); return; }
    const missing = !!p.insert && !findComponent(data, String(p.path).split('#')[0]);
    if (!missing && !same(getAt(data, p.path), p.old)) { skipped.push({ id: p.id, reason: 'Changed since the preview; it was kept.' }); return; }
    if (missing) {
      // A new section: placed before the first closing section (contact form, button bar, footer), else at the end.
      const at = (data.content || []).findIndex((c) => (p.insert.before || []).includes(c?.type));
      data.content = Array.isArray(data.content) ? data.content : [];
      data.content.splice(at < 0 ? data.content.length : at, 0, clone(p.insert.block));
    }
    if (!setAt(data, p.path, clone(p.next))) { skipped.push({ id: p.id, reason: 'That section is no longer on the page.' }); return; }
    applied.push(p.id);
  });
  return { data, applied, skipped, previous: clone(puckData) };
}

/** Paths the owner changed by hand since a snapshot (so a later profile refresh can leave them alone). */
export function manualPathsSince(before, after, proposals) {
  return (proposals || []).filter((p) => !same(getAt(before, p.path), getAt(after, p.path))).map((p) => p.path);
}

/** Group proposals for the review list: brand, copy, sections, gallery, contact. */
export function groupProposals(proposals) {
  const order = ['brand', 'copy', 'sections', 'gallery', 'contact'];
  return order.map((g) => ({ group: g, items: (proposals || []).filter((p) => p.group === g) })).filter((g) => g.items.length);
}

/** The ids that are safe to tick by default: not blocked, no warnings, observed (not suggested) text. */
export const defaultSelection = (proposals) => (proposals || []).filter((p) => p.status !== 'blocked' && !p.warnings.length && p.source?.kind !== 'suggested').map((p) => p.id);
