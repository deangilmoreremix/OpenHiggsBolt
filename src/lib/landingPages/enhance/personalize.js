/**
 * Personalised page words for ONE prospect (Task 04): headline, description and button text from the prospect's first
 * name, business, industry, an approved product or service, and the sender's own business name.
 *
 * Deterministic string filling only (templates.js fillTokens): no AI, no network, no crawl. Whatever is missing falls back
 * to plain wording, and nothing that looks like a {{variable}} is ever returned. The button's DESTINATION is not handled
 * here: it is the sender's own booking / contact link and personalisation never rewrites it (variants.js sets the label only).
 */
import { fillTokens, stripUnresolved, safeUrl, TOKEN_FALLBACKS } from '../templates.js';
import { componentsOf } from './profilePatch.js';

/** The starting words offered in Video Pages; the owner can edit each one. Tokens: firstname, company, industry, product, sender. */
export const PERSONAL_DEFAULTS = Object.freeze({
  headline: 'Hey {{firstname}}, we created this video specifically for {{company}}.',
  subhead: '{{sender}} made this short video to show how we can help {{company}} with {{product}}.',
  ctaLabel: 'Book a call for {{company}}',
});
export const PERSONAL_LIMITS = Object.freeze({ headline: 160, subhead: 300, ctaLabel: 60 });
export const PERSONAL_TOKENS = Object.freeze(['firstname', 'company', 'industry', 'product', 'sender']);

const clip = (v, n) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, n);
// A value that is itself a variable (a contact typed "{{company}}" as their name) is dropped, never expanded twice.
const plain = (v, n = 80) => stripUnresolved(clip(v, n));

/** Token values for one prospect. `fields` are that contact's own saved fields; the rest come from their approved profile and the sender's page. */
export function personalValues({ fields = {}, industry = '', product = '', sender = '' } = {}) {
  const out = { firstname: plain(fields.firstname, 40), company: plain(fields.company, 80), industry: plain(industry, 60), product: plain(product, 80), sender: plain(sender, 80) };
  return Object.fromEntries(Object.entries(out).filter(([, v]) => v));
}

/** The first APPROVED product, else the first approved service, from a business profile in prepareVariants' shape. Never an unapproved item. */
export function relevantOffering(profile) {
  const pick = (list) => (Array.isArray(list) ? list.find((x) => x && x.approved !== false && clip(x.name, 80)) : null);
  const hit = pick(profile?.products) || pick(profile?.services);
  return hit ? clip(hit.name, 80) : '';
}

/**
 * Headline, description and button text for one prospect.
 * @param {{headline?:string, subhead?:string, ctaLabel?:string}} templates owner-edited words (PERSONAL_DEFAULTS when empty)
 * @returns {{headline:string, subhead:string, ctaLabel:string, fallbacks:string[]}} `fallbacks` names the details that were not known
 */
export function personalText(templates, values) {
  const t = { ...PERSONAL_DEFAULTS, ...Object.fromEntries(Object.entries(templates || {}).filter(([, v]) => typeof v === 'string' && v.trim())) };
  const used = new Set();
  const norm = (s) => String(s).toLowerCase().replace(/[^a-z0-9]/g, '');
  ['headline', 'subhead', 'ctaLabel'].forEach((k) => {
    for (const m of String(t[k]).matchAll(/\{\{\s*([^{}|]{1,60}?)\s*(?:\|[^{}]*)?\}\}/g)) {
      const key = PERSONAL_TOKENS.find((p) => p === norm(m[1])); if (key && !values?.[key]) used.add(key);
    }
  });
  const make = (k) => clip(fillTokens(t[k], values || {}), PERSONAL_LIMITS[k]);
  return { headline: make('headline'), subhead: make('subhead'), ctaLabel: make('ctaLabel'), fallbacks: [...used] };
}

/** Plain words for a fallback, shown in the preview ("no industry saved: 'your industry' is used"). */
export const fallbackWords = (token) => TOKEN_FALLBACKS[token] || '';

/**
 * The sender's own button destination, checked with the URL API: https, mailto: or tel: only.
 * @returns {{ok:boolean, href:string, host:string, reason:string}}
 */
export function checkCtaLink(url) {
  const raw = String(url ?? '').trim();
  if (!raw || raw === '#lead' || raw.startsWith('#')) return { ok: true, href: raw || '#lead', host: 'this page', reason: '' };
  const s = safeUrl(raw);
  if (!s) return { ok: false, href: '', host: '', reason: 'The button link must start with https://, mailto: or tel:' };
  try {
    const u = new URL(s);
    if (u.protocol === 'https:' || u.protocol === 'http:') return { ok: true, href: s, host: u.host, reason: '' };
    return { ok: true, href: s, host: u.pathname, reason: '' };
  } catch { return { ok: false, href: '', host: '', reason: 'That link is not a valid address' }; }
}

/** What every visitor may see about the sender: the page's own business name (never the private business profile). */
export function senderTokens(cfg) {
  const name = clip(cfg?.brand?.name || cfg?.sender?.name, 80);
  return name ? { sender: name, brand: name } : {};
}

/**
 * A copy of the page data with every {{variable}} in any text filled or removed, so neither the HTML nor the data sent to the
 * browser carries one. Only strings that contain `{{` or `}}` are touched; keys, numbers and links without braces are as they were.
 */
export function resolvePuckText(value, tokens) {
  if (typeof value === 'string') return /\{\{|\}\}/.test(value) ? fillTokens(value, tokens || {}) : value;
  if (Array.isArray(value)) return value.map((v) => resolvePuckText(v, tokens));
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([k, v]) => [k, resolvePuckText(v, tokens)]));
  return value;
}

/**
 * The page's own button as the sender set it (the bottom bar, else the hero's first linked button): its words and where it goes.
 * This is exactly what a personal link keeps; only the words may change per prospect.
 */
export function senderCta(puckData) {
  const comps = componentsOf(puckData);
  const bar = comps.find((c) => c.type === 'CtaBar');
  if (bar) return { label: clip(bar.props?.label, 60), url: clip(bar.props?.url, 2048) || '#lead' };
  const hero = comps.find((c) => c.type === 'Hero');
  const btn = Array.isArray(hero?.props?.buttons) ? hero.props.buttons.find((b) => b && b.url) : null;
  return btn ? { label: clip(btn.label, 60), url: clip(btn.url, 2048) } : { label: '', url: '' };
}

/** The hero's own headline and sub-headline as the sender wrote or generated them (accent marks removed): a starting point the owner can personalise. */
export function heroWords(puckData) {
  const hero = componentsOf(puckData).find((c) => c.type === 'Hero');
  const clean = (v, n) => clip(String(v ?? '').replace(/\[\[|\]\]/g, ''), n);
  return { headline: clean(hero?.props?.headline, PERSONAL_LIMITS.headline), subhead: clean(hero?.props?.subhead, PERSONAL_LIMITS.subhead) };
}
