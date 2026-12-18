// apps/video-outreach/src/lib/outreach/research/itemShape.js
//
// The one small shape every generated line in the personalization area carries, so the approval workflow can review it:
//   { text, sources: [{ label, url }], missing: [ 'first name', ... ] }
// (plus `kind` and `label` for display). `sources` says where each fact in the text came from (a page address, or "Typed by you");
// `missing` lists facts the text needed but did not have. A missing fact is left as a visible gap marker in the text, never filled with a guess.
// Pure: no network, no storage, nothing is sent.
import { safeUrl, cleanText } from './profile.js';

/** A visible gap in generated text. */
export const gap = (name) => `[add: ${name}]`;

/** One source. `url` is '' when the fact did not come from a web page (typed by you, your contact list). */
export const src = (label, url = '') => ({ label: cleanText(label, 120), url: safeUrl(url) || '' });

export function uniqueSources(list) {
  const seen = new Set(); const out = [];
  for (const s of list || []) {
    if (!s || !cleanText(s.label, 120)) continue;
    const k = `${s.label}|${s.url || ''}`;
    if (!seen.has(k)) { seen.add(k); out.push({ label: cleanText(s.label, 120), url: safeUrl(s.url) || '' }); }
  }
  return out;
}

export function makeItem({ kind = 'text', label = '', text = '', sources = [], missing = [] } = {}) {
  return { kind, label, text: String(text || '').trim(), sources: uniqueSources(sources), missing: [...new Set((missing || []).filter(Boolean))] };
}

export const isItem = (x) => !!x && typeof x.text === 'string' && Array.isArray(x.sources) && Array.isArray(x.missing)
  && x.sources.every((s) => s && typeof s.label === 'string' && typeof s.url === 'string');
