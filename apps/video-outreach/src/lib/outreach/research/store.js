// apps/video-outreach/src/lib/outreach/research/store.js
//
// The shared store of PUBLIC research results, one entry per business, kept in the browser and reused across campaigns (VO-C16, VO-B11).
// It holds only what was found on the business's own public pages; the link between a result and a person stays in the campaign's own draft.
// Bounded (oldest entries are dropped) and tolerant of blocked or full storage: a failed write simply means the next run fetches again.
//
// Limits (measured, see docs/video-outreach/IMPLEMENTATION.md, "Research cache limit"):
//   MAX_ENTRIES = 500  the largest campaign tier (BATCH_TARGETS in state.js), one entry per business at most.
//   MAX_BYTES = 3,000,000 characters  the real limit. A stand-in profile is about 2.5 KB (500 of them are about 1.2 MB); a profile with many products
//   and pictures can be 10 times that, so the byte budget, not the count, decides in practice. localStorage holds about 5 MB per site, shared with the
//   draft, the library and the other studios, so the research store never takes more than 3 MB of it.
// Eviction order: entries NOT used by the current campaign go first (oldest first); only if the campaign's own businesses alone are over the limit
// are the oldest of those dropped too (a prospect whose profile is gone shows "needs research again" in the Research card, never "Done").
import { browserStorage } from '../safeStorage.js';

export const STORE_KEY = 'outreach-research-cache-v1';
export const MAX_ENTRIES = 500;
export const MAX_BYTES = 3_000_000;

const stamp = (e) => String(e?.[1]?.fetchedAt);

/**
 * Which entries stay: at most `maxEntries` and `maxBytes`. Entries named by `isProtected` are dropped last; within each group the oldest go first.
 * Pure: returns the kept [key, value] pairs, newest first.
 */
export function pickEntries(all, { isProtected = () => false, maxEntries = MAX_ENTRIES, maxBytes = MAX_BYTES } = {}) {
  const sized = all.map((e) => ({ e, bytes: JSON.stringify(e[0]).length + JSON.stringify(e[1] ?? null).length + 2, prot: !!isProtected(e[0]) }));
  // Drop order: unprotected before protected, oldest first.
  const order = [...sized].sort((a, b) => (a.prot - b.prot) || stamp(a.e).localeCompare(stamp(b.e)));
  let count = sized.length; let bytes = sized.reduce((n, x) => n + x.bytes, 2);
  const dropped = new Set();
  for (const x of order) { if (count <= maxEntries && bytes <= maxBytes) break; if (count <= 1) break; dropped.add(x); count -= 1; bytes -= x.bytes; }
  return sized.filter((x) => !dropped.has(x)).map((x) => x.e).sort((a, b) => stamp(b).localeCompare(stamp(a)));
}

export function createResearchStore(storage = browserStorage()) {
  let mem = null;
  let protectedSource = () => [];
  const load = () => {
    if (mem) return mem;
    try { const v = JSON.parse(storage?.getItem(STORE_KEY) || 'null'); mem = v && typeof v === 'object' && !Array.isArray(v) ? v : {}; } catch { mem = {}; }
    return mem;
  };
  const save = () => {
    try {
      let keep = new Set(); try { keep = new Set([...(protectedSource() || [])].map(String)); } catch { /* a failing source protects nothing */ }
      const entries = pickEntries(Object.entries(mem || {}), { isProtected: (k) => keep.has(k) });
      const json = JSON.stringify(Object.fromEntries(entries));
      mem = Object.fromEntries(entries);
      storage?.setItem(STORE_KEY, json);
      return true;
    } catch { return false; }
  };
  return {
    get: (key) => load()[key] || null,
    set: (key, value) => { load()[key] = value; save(); },
    delete: (key) => { delete load()[key]; save(); },
    keys: () => Object.keys(load()),
    clear: () => { mem = {}; try { storage?.removeItem(STORE_KEY); } catch { /* storage blocked: nothing to clear */ } },
    /** The businesses the current campaign uses, kept when the store is full. `source` is a list of keys or a function returning one (called on every save). */
    protect: (source) => { protectedSource = typeof source === 'function' ? source : () => source || []; },
    /** What is kept right now: number of businesses and characters written (for the safety plan). */
    stats: () => { const m = load(); return { entries: Object.keys(m).length, bytes: JSON.stringify(m).length, maxEntries: MAX_ENTRIES, maxBytes: MAX_BYTES }; },
  };
}
