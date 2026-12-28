// apps/video-outreach/src/lib/outreach/review/dedupe.js
//
// Business-level duplicate detection for the prospect list. It FLAGS and offers choices; it never blocks, never removes anything on
// its own and never merges people silently (two people at one business are a normal case: "Keep both").
//
// Sources compared: the current campaign draft, and `known` lists of other prospects (saved library campaigns, the business registry
// from the account store). Both are plain data passed in, so this module has no storage of its own.
import { businessKey, labelOf } from './business.js';

/**
 * @param {{ contacts:object[], known?:{ source:string, sourceId?:string, sourceName?:string, contacts?:object[], businesses?:{ key:string, label?:string }[] }[], dismissed?:string[] }} o
 * @returns {{ key:string, reason:string, ids:string[], within:string[], elsewhere:{ source:string, sourceId:string, sourceName:string, label:string }[], dismissed:boolean }[]}
 *   `ids`: every contact id in THIS draft at that business; `within`: the same list when it has 2+ (they share the business with each other).
 *   `elsewhere`: the same business already in another list.
 */
export function findDuplicates({ contacts = [], known = [], dismissed = [] } = {}) {
  const skip = new Set(dismissed);
  const draft = new Map();
  for (const c of contacts) { const k = businessKey(c); if (k) draft.set(k, [...(draft.get(k) || []), String(c.id)]); }
  const other = new Map();
  const seen = new Set();
  for (const src of known) {
    const add = (k, label) => {
      if (!k || !draft.has(k)) return;
      const id = `${src.source}|${src.sourceId || ''}|${k}`; if (seen.has(id)) return; seen.add(id);
      other.set(k, [...(other.get(k) || []), { source: String(src.source || 'saved'), sourceId: String(src.sourceId || ''), sourceName: String(src.sourceName || ''), label }]);
    };
    for (const c of src.contacts || []) add(businessKey(c), labelOf(c));
    for (const b of src.businesses || []) add(b.key, b.label || '');
  }
  const out = [];
  for (const [key, ids] of draft) {
    const within = ids.length > 1 ? ids : [];
    const elsewhere = other.get(key) || [];
    if (!within.length && !elsewhere.length) continue;
    out.push({ key, reason: key.startsWith('d:') ? 'same website' : 'same name and address', ids, within, elsewhere, dismissed: skip.has(key) });
  }
  return out;
}

const FILL = ['firstName', 'lastName', 'email', 'company', 'jobTitle', 'website', 'address', 'backgroundImage', 'linkedin'];

/**
 * Merge several prospects of one business into the first one. Nothing the kept prospect already has is replaced; its empty fields are filled
 * from the others, in order. Returns the new list plus which ids were removed (so the caller can drop their research and review records).
 */
export function mergeProspects(contacts, ids) {
  const want = ids.map(String);
  const inList = want.filter((id) => contacts.some((c) => String(c.id) === id));
  if (inList.length < 2) return { contacts, keptId: inList[0] || '', removedIds: [] };
  const [keepId, ...drop] = inList;
  const dropSet = new Set(drop);
  const fromOthers = drop.map((id) => contacts.find((c) => String(c.id) === id));
  const merged = contacts.filter((c) => !dropSet.has(String(c.id))).map((c) => {
    if (String(c.id) !== keepId) return c;
    const next = { ...c };
    for (const f of FILL) if (!String(next[f] ?? '').trim()) { const v = fromOthers.map((o) => o?.[f]).find((x) => String(x ?? '').trim()); if (v) next[f] = v; }
    return next;
  });
  return { contacts: merged, keptId: keepId, removedIds: drop };
}

/** Skip (remove) these prospects from the draft. */
export function skipProspects(contacts, ids) {
  const s = new Set(ids.map(String));
  return { contacts: contacts.filter((c) => !s.has(String(c.id))), removedIds: contacts.filter((c) => s.has(String(c.id))).map((c) => String(c.id)) };
}

/** Plain sentence for the notice. */
export function describeDuplicate(g, contacts) {
  const names = g.within.map((id) => labelOf(contacts.find((c) => String(c.id) === id) || {}));
  const parts = [];
  if (g.within.length) parts.push(`${g.within.length} prospects in this campaign share a business (${g.reason}): ${names.slice(0, 3).join(', ')}${names.length > 3 ? ', ...' : ''}.`);
  if (g.elsewhere.length) { const e = g.elsewhere[0]; parts.push(`This business is already in ${e.sourceName || 'another list'}${g.elsewhere.length > 1 ? ` and ${g.elsewhere.length - 1} more` : ''}.`); }
  return parts.join(' ');
}
