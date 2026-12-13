/**
 * Reviewable page patch (VP-013..022, VP-034 as an undoable transaction).
 *
 * buildProposals(profile, puckData)   what the profile would change in THIS page, field by field: old value, new
 *                                     value, where it came from, and whether it may be applied yet.
 * applyProposals(data, proposals, ids, { manualPaths })
 *                                     writes only the chosen proposals, skips conflicts and manual edits, and hands
 *                                     back `previous` so the editor can undo the whole thing in one step.
 *
 * Only existing Puck components and their existing props are written. The sender's conversion buttons and links
 * (CtaBar url, hero buttons, the timed video button) are never touched. Nothing here publishes anything.
 */
import { ICON_KEYS } from '../siteIcons.js';
import { rankAssetsForRole } from './assetIntel.js';
import { cleanPhone, contrastRatio, safeImageUrl } from '../templates.js';

const clone = (v) => JSON.parse(JSON.stringify(v ?? null));
const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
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

/** Days between two ISO dates; used to refuse expired offers. */
const expired = (endsAt, now) => { const t = Date.parse(`${endsAt}T23:59:59Z`); return Number.isFinite(t) && t < now; };

/**
 * @param {object} profile  from normalizeDiscovery (items carry `approved`, `rights`, `permission`)
 * @param {object} puckData the page's Puck data
 * @param {{now?:number, useSuggestions?:boolean, mode?:'light'|'dark'}} [opts]
 * @returns {{proposals:object[], unplaced:{what:string, why:string}[]}}
 */
export function buildProposals(profile, puckData, opts = {}) {
  const now = opts.now ?? Date.now();
  const useSuggestions = opts.useSuggestions !== false;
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
    const blocked = logo.rejected || logo.broken;
    add({ path: `${nav.props.id}#logo`, label: 'Menu bar: logo', group: 'brand', next: logo.url, source: provenanceOf(logo.provenance), status: blocked ? 'blocked' : 'proposed', reason: blocked ? 'This logo was rejected or did not load.' : '', warnings: logo.rights === 'unreviewed' ? ['Confirm you may use this logo before publishing.'] : [] });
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
    if (tag) add({ path: `${hero.props.id}#headline`, label: 'Hero headline', group: 'copy', next: tag, source: provenanceOf(biz.tagline) });
    else if (name && useSuggestions) add({ path: `${hero.props.id}#headline`, label: 'Hero headline (suggestion)', group: 'copy', next: `Welcome to ${name}`, source: { sourceUrl: '', method: 'unknown', kind: 'suggested', observedAt: '' }, warnings: ['A starting point we wrote. Edit it before publishing.'] });
    const desc = clip(factValue(biz.description), 300);
    if (desc) add({ path: `${hero.props.id}#subhead`, label: 'Hero description', group: 'copy', next: desc, source: provenanceOf(biz.description) });
  } else if (factValue(biz.tagline) || factValue(biz.description)) unplaced.push({ what: 'Headline and description', why: 'This design has no Hero section. Pick a design that does, or paste the text into a text block.' });

  // ---- services / products into card sections
  const cards = first('FeaturesCard');
  const icons = (card, i) => card.props.items?.[i]?.icon || ICON_KEYS[0] || 'check';
  const asCard = (card, list, label, group) => {
    const items = list.slice(0, 6).map((s, i) => ({ icon: icons(card, i), title: clip(s.name, 60), text: clip(s.description, 200) + (s.price != null ? `${s.description ? ' ' : ''}${s.currency || ''} ${s.price}`.trimEnd() : '') }));
    add({ path: `${card.props.id}#items`, label, group, next: items, source: provenanceOf(list[0]?.provenance), itemIds: list.slice(0, 6).map((s) => s.id) });
  };
  const services = (profile?.services || []);
  const products = (profile?.products || []);
  let ci = 0;
  if (services.length) { if (cards[ci]) { asCard(cards[ci], services, 'Services section', 'sections'); ci += 1; } else unplaced.push({ what: 'Services', why: 'This design has no feature-card section for them.' }); }
  if (products.length) { if (cards[ci]) { asCard(cards[ci], products, 'Products section', 'sections'); ci += 1; } else unplaced.push({ what: 'Products', why: 'This design has no feature-card section left for them.' }); }

  // ---- FAQ (verified pairs only; suggested questions are never auto-filled)
  const faqCard = first('FaqCard')[0];
  const faqs = (profile?.faqs || []).filter((f) => f.source === 'site');
  if (faqs.length) {
    if (faqCard) add({ path: `${faqCard.props.id}#items`, label: 'FAQ (from your website)', group: 'sections', next: faqs.slice(0, 8).map((f) => ({ q: f.q, a: f.a })), source: provenanceOf(faqs[0].provenance), itemIds: faqs.slice(0, 8).map((f) => f.id) });
    else unplaced.push({ what: 'FAQ', why: 'This design has no FAQ section.' });
  }

  // ---- offers
  const bar = first('CtaBar')[0];
  const offers = profile?.offers || [];
  if (offers.length) {
    const o = offers.find((x) => !(x.endsAt && expired(x.endsAt, now))) || offers[0];
    const isExpired = !!(o.endsAt && expired(o.endsAt, now));
    if (bar) {
      add({ path: `${bar.props.id}#text`, label: 'Offer banner text', group: 'sections', next: clip(o.name + (o.terms ? ` — ${o.terms}` : ''), 140), source: provenanceOf(o.provenance), itemIds: [o.id], status: isExpired ? 'blocked' : 'proposed', reason: isExpired ? `This offer ended on ${o.endsAt}.` : '', warnings: !isExpired && o.validity === 'unknown' ? ['No end date was found on the site. Check the offer is still running.'] : [] });
    } else unplaced.push({ what: 'Offer', why: 'This design has no banner section for it.' });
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
  const pics = rankAssetsForRole((profile?.assets || []).filter((a) => a.type === 'image' && !a.isSiteLogo && !a.rejected && !a.broken && ['product', 'service', 'completed_work', 'storefront', 'office', 'team', 'branded_vehicle', 'brand'].includes(a.category)), 'gallery', { profile }).filter((r) => !r.duplicateOf).map((r) => r.asset);   // best fit first (see assetIntel.rankAssetsForRole); near-duplicates left out when measured
  pics.slice(0, gallery.length).forEach((a, i) => {
    const ok = ['owned', 'licensed'].includes(a.rights);
    add({ path: `${gallery[i].props.id}#src`, label: `Picture ${i + 1}`, group: 'gallery', next: safeImageUrl(a.url), source: provenanceOf(a.provenance), itemIds: [a.id], status: ok ? 'proposed' : 'blocked', reason: ok ? '' : 'Confirm you own or may use this picture.', warnings: a.alt || a.context ? [] : ['No description for screen readers was found. Add one after applying.'] });
    const alt = clip(a.alt || a.context, 120);
    if (ok && alt) add({ path: `${gallery[i].props.id}#alt`, label: `Picture ${i + 1} description`, group: 'gallery', next: alt, source: provenanceOf(a.provenance), itemIds: [a.id] });
  });
  if (pics.length && !gallery.length) unplaced.push({ what: 'Pictures', why: 'This design has no picture section. Use the picture picker in a section instead.' });

  // ---- contact details into the footer (sender buttons and booking links stay untouched)
  const foot = first('Footer')[0];
  if (foot) {
    const phone = cleanPhone(factValue(biz.phone));
    const site = String(profile?.website || '').replace(/^https:\/\//, '');
    const text = [name, phone, site].filter(Boolean).join(' · ');
    if (text) add({ path: `${foot.props.id}#text`, label: 'Footer contact line', group: 'contact', next: text.slice(0, 160), source: provenanceOf(biz.phone || biz.name) });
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
    if (!same(getAt(data, p.path), p.old)) { skipped.push({ id: p.id, reason: 'Changed since the preview; it was kept.' }); return; }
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
