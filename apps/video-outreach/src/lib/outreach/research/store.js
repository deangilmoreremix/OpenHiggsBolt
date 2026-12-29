// apps/video-outreach/src/lib/outreach/research/store.js
//
// The shared store of PUBLIC research results, one entry per business, kept in the browser and reused across campaigns (VO-C16, VO-B11).
// It holds only what was found on the business's own public pages; the link between a result and a person stays in the campaign's own draft.
// Bounded (oldest entries are dropped) and tolerant of blocked or full storage: a failed write simply means the next run fetches again.
//
// Limits (measured, see docs/video-outreach/IMPLEMENTATION.md, "Research cache limit"):
//   MAX_ENTRIES = 500  the largest campaign tier (BATCH_TARGETS in state.js), one entry per business at most.
//   MAX_BYTES = 2,500,000 real UTF-8 bytes (not characters)  the real limit. A stand-in profile is about 2.5 KB (500 of them are about 1.2 MB); a profile
//   with many products and pictures can be 10 times that, so the byte budget, not the count, decides in practice. localStorage holds about 5 MB per site
//   (counted in UTF-16 units, so 2.5 MB of text is at most about 5 MB of quota in the worst case, and about 2.5 M of it for plain text), shared with the
//   draft, the library and the other studios, so the research store keeps its budget modest.
// Which entries stay: ranked the current campaign's businesses first, then the newest; each is kept if it still fits, one that does not fit is SKIPPED
// (a smaller one after it may still fit); the entry just written and the newest entry are always kept. A prospect whose profile is gone shows
// "needs research again" in the Research card, never "Done".
import { browserStorage } from '../safeStorage.js';

export const STORE_KEY = 'outreach-research-cache-v1';
export const MAX_ENTRIES = 500;
export const MAX_BYTES = 2_500_000;

/** Number of bytes this text takes in UTF-8 (works in the browser and in tests; no TextEncoder or Buffer needed). */
export function utf8Length(text) {
  let n = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text.charCodeAt(i);
    if (c < 0x80) n += 1;
    else if (c < 0x800) n += 2;
    else if (c >= 0xd800 && c <= 0xdbff && i + 1 < text.length && (text.charCodeAt(i + 1) & 0xfc00) === 0xdc00) { n += 4; i += 1; } // a surrogate pair is one 4-byte character
    else n += 3;
  }
  return n;
}

const stamp = (e) => String(e?.[1]?.fetchedAt);
const newestFirst = (a, b) => stamp(b).localeCompare(stamp(a));
const sizes = new WeakMap(); // entry object -> bytes (an entry is replaced, not edited, so this stays right)
const sizeOf = (key, value) => {
  const isObj = value && typeof value === 'object';
  if (isObj && sizes.has(value)) return utf8Length(JSON.stringify(key)) + sizes.get(value) + 2;
  const bytes = utf8Length(JSON.stringify(value ?? null)); if (isObj) sizes.set(value, bytes);
  return utf8Length(JSON.stringify(key)) + bytes + 2; // "key":value,
};

/**
 * Which entries stay, as [key, value] pairs newest first. Rank: `mustKeep` first, then entries named by `isProtected` (newest first), then the rest
 * (newest first). Walk the ranking and keep what fits `maxEntries` and `maxBytes`; an entry that does not fit is skipped, not the end of the walk.
 * The first ranked entry is always kept, so a single entry bigger than the budget is still kept rather than lost.
 */
export function pickEntries(all, { isProtected = () => false, mustKeep = null, maxEntries = MAX_ENTRIES, maxBytes = MAX_BYTES } = {}) {
  const rank = (e) => (e[0] === mustKeep ? 0 : isProtected(e[0]) ? 1 : 2);
  const ranked = [...all].sort((a, b) => (rank(a) - rank(b)) || newestFirst(a, b));
  const keep = []; let bytes = 2;
  for (const e of ranked) {
    const size = sizeOf(e[0], e[1]);
    if (keep.length === 0 || (keep.length < maxEntries && bytes + size <= maxBytes)) { keep.push(e); bytes += size; }
  }
  return keep.sort(newestFirst);
}

export function createResearchStore(storage = browserStorage()) {
  let mem = null;
  let protectedSource = () => [];
  const load = () => {
    if (mem) return mem;
    try { const v = JSON.parse(storage?.getItem(STORE_KEY) || 'null'); mem = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { mem = {}; }
    return mem;
  };
  const save = (justWritten = null) => {
    try {
      let keep = new Set(); try { keep = new Set([...(protectedSource() || [])].map(String)); } catch { /* a failing source protects nothing */ }
      const entries = pickEntries(Object.entries(mem || {}), { isProtected: (k) => keep.has(k), mustKeep: justWritten });
      const json = JSON.stringify(Object.fromEntries(entries));
      mem = Object.fromEntries(entries);
      storage?.setItem(STORE_KEY, json);
      return true;
    } catch { return false; }
  };
  return {
    get: (key) => load()[key] || null,
    set: (key, value) => { load()[key] = value; save(key); },
    delete: (key) => { delete load()[key]; save(); },
    keys: () => Object.keys(load()),
    clear: () => { mem = {}; try { storage?.removeItem(STORE_KEY); } catch { /* storage blocked: nothing to clear */ } },
    /** The businesses the current campaign uses, kept when the store is full. `source` is a list of keys or a function returning one (called on every save). */
    protect: (source) => { protectedSource = typeof source === 'function' ? source : () => source || []; },
    /** What is kept right now: number of businesses and UTF-8 bytes written (for the safety plan). */
    stats: () => { const m = load(); return { entries: Object.keys(m).length, bytes: utf8Length(JSON.stringify(m)), maxEntries: MAX_ENTRIES, maxBytes: MAX_BYTES }; },
  };
}
