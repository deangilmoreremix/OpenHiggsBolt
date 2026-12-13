// apps/video-outreach/src/lib/outreach/review/sync.js
//
// Where review records live and how they stay in step. Three layers, one rule per layer:
//   1. this device (IndexedDB via idb-keyval, key per signed-in user and campaign): always written first, always readable offline;
//   2. the account store (Supabase, see remote.js): authoritative when it is reachable; reached only when someone is signed in;
//   3. a merge (merge.js) that is revision-aware and never silently overwrites either side.
//
// FAIL-SOFT: if the tables do not exist yet (migration not applied), if there is no network, or if nobody is signed in, nothing throws and
// nothing is lost. The status says which of those it is and the studio shows "Not synced yet" with the reason. A missing table is
// remembered for this session (no repeated failing requests); `retry()` forgets that.
//
// ACCOUNT ISOLATION: the local key includes the user id and no read happens without one, so another account on the same browser never sees
// these records. (The studio also keeps `draft.reviews` inside the campaign draft, which has always been per browser profile.)
import { mergeAll, mergeBusiness } from './merge.js';
import { SyncError, classifyError } from './remote.js';

const PREFIX = 'smartvideo-outreach-review-v1';
export const STATUS = Object.freeze({
  synced: 'synced', syncing: 'syncing', local: 'local-only', missing: 'not-synced-table-missing', offline: 'offline', signedOut: 'signed-out', error: 'error', conflict: 'conflict',
});
const TEXT = {
  [STATUS.synced]: 'Synced to your account.',
  [STATUS.syncing]: 'Syncing...',
  [STATUS.local]: 'Not synced yet. Saved on this device.',
  [STATUS.missing]: 'Not synced yet. Account storage for reviews is not switched on, so approvals are saved on this device only.',
  [STATUS.offline]: 'Not synced yet. You are offline; approvals are saved on this device and will sync when you are back online.',
  [STATUS.signedOut]: 'Not synced. Sign in to keep approvals on your account.',
  [STATUS.error]: 'Not synced yet. Saved on this device; the account store could not be reached.',
  [STATUS.conflict]: 'Synced, with changes from another device that need your review.',
};
export const statusText = (s) => TEXT[s] || TEXT[STATUS.error];

const defaultIdb = () => ({
  async get(k) { const m = await import('idb-keyval'); return m.get(k); },
  async set(k, v) { const m = await import('idb-keyval'); return m.set(k, v); },
  async del(k) { const m = await import('idb-keyval'); return m.del(k); },
});

export const emptyState = () => ({ records: {}, synced: {}, businesses: {}, bsynced: {} });

/**
 * @param {{ userId:()=>string|null, remote?:object|null, idb?:{get,set,del}, online?:()=>boolean, now?:()=>string }} o
 */
export function createReviewSync({ userId, remote = null, idb = defaultIdb(), online = () => globalThis.navigator?.onLine !== false, now = () => new Date().toISOString() }) {
  let tableMissing = false;
  const keyOf = (campaignKey) => { const u = userId(); return u && campaignKey ? `${PREFIX}:${u}:${campaignKey}` : ''; };

  /** The device copy for this user and campaign (an empty state when there is none or nobody is signed in). Never throws. */
  async function load(campaignKey) {
    const k = keyOf(campaignKey); if (!k) return emptyState();
    try { const v = await idb.get(k); return v && typeof v === 'object' ? { ...emptyState(), ...v } : emptyState(); } catch { return emptyState(); }
  }
  /** Write the device copy. Resolves false (never throws) when storage is unavailable. Nothing is written without a signed-in user. */
  async function save(campaignKey, state) {
    const k = keyOf(campaignKey); if (!k) return false;
    try { await idb.set(k, { ...state, savedAt: now() }); return true; } catch { return false; }
  }

  /**
   * Bring this device and the account store in step. Always returns a state (the merged one, or the input unchanged when the store is unreachable).
   * @returns {Promise<{ state:object, status:string, conflicts:Record<string,string[]>, message:string }>}
   */
  async function sync(campaignKey, state) {
    const fin = (st, status, conflicts = {}) => ({ state: st, status, conflicts, message: statusText(status) });
    if (!userId()) return fin(state, STATUS.signedOut);
    if (!remote) return fin(state, STATUS.local);
    if (tableMissing) return fin(state, STATUS.missing);
    if (!online()) return fin(state, STATUS.offline);
    try {
      let st = state; let conflicts = {};
      for (let attempt = 0; attempt < 2; attempt += 1) {
        const rrecs = await remote.pullReviews(campaignKey);
        const m = mergeAll(st.records, rrecs, st.synced);
        const keys = Object.keys(st.businesses || {});
        const rbiz = keys.length ? await remote.pullBusinesses(keys) : {};
        const bpush = []; const bmerged = {};
        for (const k of new Set([...keys, ...Object.keys(rbiz)])) {
          const r = mergeBusiness(st.businesses[k], rbiz[k], { syncedRev: st.bsynced[k] || 0 });
          bmerged[k] = r.record; if (r.action === 'keep-local' || r.action === 'merged') bpush.push(k);
        }
        try {
          if (m.push.length) await remote.pushReviews(campaignKey, m.push.map((k) => m.merged[k]));
          if (bpush.length) await remote.pushBusinesses(bpush.map((k) => bmerged[k]));
        } catch (e) {
          // Someone else saved between our read and our write: read again and merge once more instead of overwriting.
          if (e instanceof SyncError && e.kind === 'stale' && attempt === 0) { st = { ...st, records: m.merged, businesses: bmerged }; continue; }
          throw e;
        }
        conflicts = { ...conflicts, ...m.conflicts };
        const synced = Object.fromEntries(Object.entries(m.merged).map(([k, r]) => [k, r.rev]));
        const bsynced = Object.fromEntries(Object.entries(bmerged).map(([k, r]) => [k, r.rev]));
        const next = { records: m.merged, synced, businesses: bmerged, bsynced };
        await save(campaignKey, next);
        return fin(next, Object.keys(conflicts).length ? STATUS.conflict : STATUS.synced, conflicts);
      }
      return fin(st, STATUS.error);
    } catch (e) {
      const kind = e instanceof SyncError ? e.kind : classifyError(e);
      if (kind === 'missing-table') { tableMissing = true; return fin(state, STATUS.missing); }
      if (kind === 'offline') return fin(state, STATUS.offline);
      if (kind === 'auth') return fin(state, STATUS.signedOut);
      return fin(state, STATUS.error);
    }
  }
  return { load, save, sync, retry: () => { tableMissing = false; }, get tableMissing() { return tableMissing; } };
}
