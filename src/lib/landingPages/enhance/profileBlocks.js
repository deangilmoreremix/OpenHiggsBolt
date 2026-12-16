/**
 * Props of the two Puck sections that carry discovered, owner-approved facts which no older component can hold:
 *
 *   ProfileCards   cards with an optional picture, a title, a line of text, a short fact (price, date, rating) and a link.
 *                  `role` says what they show: products, services, team, events or ratings.
 *   ImageGallery   a grid of pictures with descriptions (alt text) and optional captions.
 *
 * `sanitizeProfileBlockProps` is the allow-list for both: only known keys survive, text is clipped and stripped of
 * markup and {{token}} / [[accent]] markers, links must be https (mailto: and tel: for contact links), pictures must be
 * https and free of characters that could leave an attribute or a CSS url(). `sanitizePuckBlocks` walks a Puck content
 * tree and applies it to every such section (sanitizePuck in templates.js calls it). Pure and idempotent.
 */
import { sanitizeVideoSlot } from './embedProviders.js';
import { ICON_KEYS } from '../siteIcons.js';

export const PROFILE_BLOCK_TYPES = Object.freeze(['ProfileCards', 'ImageGallery']);
export const PROFILE_CARD_ROLES = Object.freeze(['products', 'services', 'team', 'events', 'ratings', 'offers', 'locations']);
export const PROFILE_BLOCK_LIMITS = Object.freeze({ cards: 12, images: 12 });
export const AUTO_FILLED_KEY = 'autoFilled';          // props.autoFilled   = { kind, mode, ids, pin, limit, sig }   a products / services section filled from the approved profile (catalogItems.js)
export const AUTO_TEXT_KEY = 'autoFilledText';        // props.autoFilledText = { <prop>: { sig, cid } }            a description written from the approved profile (pageDescriptions.js)

const TAG = /<\/?[a-z!][^>]*>/gi;
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f]/g;
const SCRIPTLIKE = /<(script|style|iframe|object|template)\b[^>]*>[\s\S]*?<\/\1\s*>/gi;   // the element and what is inside it
const TOKENS = /\{\{[^}]*\}\}/g;                                  // {{firstname|there}} placeholders filled at view time
const MARKERS = /\{\{|\}\}|\[\[|\]\]/g;                       // what is left of a broken placeholder, and [[accent]] brackets

/** Plain, single-line text: no tags, no control characters, no token or accent markers. Never throws. */
export function plainText(v, n = 200) {
  let s = String(v ?? '');
  for (let i = 0; i < 3; i += 1) s = s.replace(SCRIPTLIKE, ' ').replace(TAG, ' ');   // repeated so "<scr<script>ipt>" cannot rebuild a tag
  return s.replace(CONTROL, ' ').replace(TOKENS, '').replace(MARKERS, '').replace(/\s+/g, ' ').trim().slice(0, n);
}

/** https link without characters that could end an attribute, a CSS url() or a script string. '' when unsafe. */
export function httpsLink(v) {
  const s = String(v ?? '').trim();
  return s.length <= 2048 && /^https:\/\/[^\s"'<>()\\`]+$/i.test(s) ? s : '';
}

/** https, mailto: or tel: (a contact link). */
export function contactLink(v) {
  const s = String(v ?? '').trim();
  if (httpsLink(s)) return s;
  return s.length <= 254 && (/^mailto:[^\s"'<>()\\`,;?]+@[^\s"'<>()\\`,;?]+$/i.test(s) || /^tel:\+?[0-9]{5,15}$/.test(s)) ? s : '';
}

const rec = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? v : {});
const list = (v) => (Array.isArray(v) ? v : []);
const isDay = (v) => /^\d{4}-\d{2}-\d{2}$/.test(String(v ?? '')) && Number.isFinite(Date.parse(`${v}T00:00:00Z`));
const idOf = (v) => String(v ?? '').replace(/[^a-z0-9_-]/gi, '').slice(0, 60);
const hex = (v, n) => String(v ?? '').replace(/[^a-f0-9]/g, '').slice(0, n);

/** The `autoFilled` marker of a products / services section, or null: only known keys, ids and terms cleaned and bounded. Idempotent. */
export function sanitizeAutoFilled(raw) {
  const m = rec(raw);
  if (!['products', 'services'].includes(m.kind) || typeof m.sig !== 'string' || !hex(m.sig, 20)) return null;
  const pin = list(m.pin).map((t) => plainText(t, 40)).filter((t) => t.length >= 2).filter((t, i, all) => all.indexOf(t) === i).slice(0, 5);
  const limit = Math.max(1, Math.min(PROFILE_BLOCK_LIMITS.cards, Math.round(Number(m.limit)) || 6));
  return { kind: m.kind, mode: m.mode === 'picked' ? 'picked' : 'auto', ids: list(m.ids).map(idOf).filter(Boolean).slice(0, PROFILE_BLOCK_LIMITS.cards), pin, limit, sig: hex(m.sig, 20) };
}

/** The `autoFilledText` marker of a section's description props: { prop: { sig, cid, lim } } for up to 4 props; null when empty. */
export function sanitizeAutoText(raw) {
  const m = rec(raw); const out = {};
  Object.keys(m).slice(0, 4).forEach((k) => {
    const prop = String(k).replace(/[^a-zA-Z]/g, '').slice(0, 24); const v = rec(m[k]);
    if (prop && hex(v.sig, 20)) out[prop] = { sig: hex(v.sig, 20), cid: idOf(v.cid), ...(Number.isFinite(Number(v.lim)) && Number(v.lim) > 0 ? { lim: Math.min(600, Math.round(Number(v.lim))) } : {}) };
  });
  return Object.keys(out).length ? out : null;
}

function card(raw) {
  const c = rec(raw);
  return {
    image: httpsLink(c.image), imageAlt: plainText(c.imageAlt, 120), title: plainText(c.title, 100), text: plainText(c.text, 300),
    meta: plainText(c.meta, 80), url: contactLink(c.url), linkLabel: plainText(c.linkLabel, 40),
    ...(ICON_KEYS.includes(c.icon) ? { icon: c.icon } : {}),   // a card without a picture may carry an icon of the fixed set
    // An offer's own published window (see enhance/offerWindow.js): dates only, and an offer badge for a product or service card.
    ...(isDay(c.validFrom) ? { validFrom: c.validFrom } : {}), ...(isDay(c.validUntil) ? { validUntil: c.validUntil } : {}), ...(plainText(c.offerMeta, 80) ? { offerMeta: plainText(c.offerMeta, 80) } : {}),
  };
}
const image = (raw) => { const c = rec(raw); return { src: httpsLink(c.src), alt: plainText(c.alt, 160), caption: plainText(c.caption, 120) }; };

/** The allow-listed props of a ProfileCards or ImageGallery section. */
export function sanitizeProfileBlockProps(type, props) {
  const p = rec(props);
  const base = { id: idOf(p.id), ...(p.showWhen && typeof p.showWhen === 'object' && !Array.isArray(p.showWhen) ? { showWhen: p.showWhen } : {}) };
  if (type === 'ProfileCards') {
    return {
      ...base,
      role: PROFILE_CARD_ROLES.includes(p.role) ? p.role : 'services',
      title: plainText(p.title, 120), text: plainText(p.text, 300),
      items: list(p.items).slice(0, PROFILE_BLOCK_LIMITS.cards).map(card).filter((c) => c.title || c.text || c.image),
      ...(sanitizeAutoFilled(p.autoFilled) ? { autoFilled: sanitizeAutoFilled(p.autoFilled) } : {}),
      ...(sanitizeAutoText(p.autoFilledText) ? { autoFilledText: sanitizeAutoText(p.autoFilledText) } : {}),
    };
  }
  if (type === 'ImageGallery') {
    return {
      ...base,
      title: plainText(p.title, 120),
      images: list(p.images).slice(0, PROFILE_BLOCK_LIMITS.images).map(image).filter((i) => i.src),
    };
  }
  return p;
}

/** Sanitize every ProfileCards / ImageGallery in a Puck content list (also those nested in slots). Returns a new list. */
export function sanitizePuckBlocks(content) {
  return list(content).map((c) => {
    if (!c || typeof c !== 'object') return c;
    if (PROFILE_BLOCK_TYPES.includes(c.type)) return { ...c, props: sanitizeProfileBlockProps(c.type, c.props) };
    const props = rec(c.props);
    let changed = false;
    const next = {};
    Object.entries(props).forEach(([k, v]) => {
      if (Array.isArray(v) && v.length && v.every((x) => x && typeof x.type === 'string' && x.props)) { next[k] = sanitizePuckBlocks(v); changed = true; }
      // The video slot may hold an embedded video (YouTube, Vimeo, Wistia): only its canonical address is ever kept; a provider address that is not a video is dropped.
      else if (k === 'slotVideo' && typeof v === 'string') { next[k] = sanitizeVideoSlot(v); if (next[k] !== v) changed = true; }
      else next[k] = v;
    });
    return changed ? { ...c, props: next } : c;
  });
}
