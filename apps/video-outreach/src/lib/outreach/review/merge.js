// apps/video-outreach/src/lib/outreach/review/merge.js
//
// Revision-aware merge of two copies of the same review record (this device's and the account store's). Pure.
//
//   `syncedRev` is the revision this device last saw in agreement with the store.
//   - same content                         -> nothing to do
//   - only the store moved past syncedRev  -> take the store's copy (fast-forward)
//   - only this device moved               -> keep this device's copy and push it
//   - BOTH moved (concurrent edits)        -> never overwrite either: merge item by item; an item both sides decided DIFFERENTLY goes back to
//                                             "needs review" with a conflict note; items only one side has are kept; rev becomes max + 1
//
// So the higher revision wins only when the other side made no change of its own, and a decision is never silently lost.
import { fingerprint } from './approvals.js';
import { AUTO_NOTE } from './researchFacts.js';

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const when = (i) => Date.parse(i?.at) || 0;
const isAutoApproval = (i) => i?.decision === 'approved' && i.note === AUTO_NOTE;
const isRevocation = (i) => !!i && i.decision == null && !i.conflict;
const sig = (r) => fingerprint(JSON.stringify([r.items, r.businessKey]));

/** @returns {{ record:object, action:'same'|'take-remote'|'keep-local'|'merged', conflicts:string[] }} */
export function mergeRecord(local, remote, { syncedRev = 0 } = {}) {
  if (!remote) return { record: local, action: 'keep-local', conflicts: [] };
  if (!local) return { record: remote, action: 'take-remote', conflicts: [] };
  if (local.rev === remote.rev && sig(local) === sig(remote)) return { record: local, action: 'same', conflicts: [] };
  const localMoved = local.rev > syncedRev; const remoteMoved = remote.rev > syncedRev;
  if (!localMoved && remoteMoved) return { record: remote, action: 'take-remote', conflicts: [] };
  if (localMoved && !remoteMoved) return { record: local, action: 'keep-local', conflicts: [] };
  if (!localMoved && !remoteMoved) return { record: local, action: 'same', conflicts: [] };
  // Both moved: item by item.
  const items = {}; const conflicts = [];
  for (const kind of new Set([...Object.keys(local.items || {}), ...Object.keys(remote.items || {})])) {
    const a = local.items?.[kind]; const b = remote.items?.[kind];
    if (a && !b) items[kind] = a;
    else if (b && !a) items[kind] = b;
    else if (same(a, b)) items[kind] = a;
    else { items[kind] = { decision: null, profileRevision: '', fingerprint: '', at: new Date(Math.max(Date.parse(a.at) || 0, Date.parse(b.at) || 0)).toISOString(), conflict: { local: a.decision || 'revoked', remote: b.decision || 'revoked' } }; conflicts.push(kind); }
  }
  const at = [local.updatedAt, remote.updatedAt].sort().pop() || '';
  return { record: { contactKey: local.contactKey, businessKey: local.businessKey || remote.businessKey || '', rev: Math.max(local.rev, remote.rev) + 1, updatedAt: at, items }, action: 'merged', conflicts };
}

/**
 * Merge whole maps of records.
 * @returns {{ merged:object, push:string[], conflicts:Record<string,string[]>, pulled:string[] }}  `push`: keys the store must receive.
 */
export function mergeAll(localMap = {}, remoteMap = {}, syncedMap = {}) {
  const merged = {}; const push = []; const pulled = []; const conflicts = {};
  for (const key of new Set([...Object.keys(localMap), ...Object.keys(remoteMap)])) {
    const r = mergeRecord(localMap[key], remoteMap[key], { syncedRev: syncedMap[key] || 0 });
    merged[key] = r.record;
    if (r.action === 'take-remote') pulled.push(key);
    if (r.action === 'merged') { push.push(key); pulled.push(key); conflicts[key] = r.conflicts; }
    if (r.action === 'keep-local' && (!remoteMap[key] || remoteMap[key].rev < r.record.rev)) push.push(key);
  }
  return { merged, push, conflicts, pulled };
}

/**
 * The owner changed records WHILE a sync was running. `sent` is what the sync was given, `result` what it came back with (this device merged with the store, so it may hold
 * another device's changes), `current` what the owner has now (`sent` plus their newer edits). Three-way, item by item: an item the owner did not touch since `sent` takes the
 * result's version (nothing from the store is lost); an item they did touch keeps their version (a newer click is never overwritten). A record they changed gets a revision above
 * the store's, so the next sync pushes it. The baseline (`synced`) for a prospect is only ever what the sync result's own `synced` map reports (the store really holds that revision); it is never worked out
 * from a returned record's revision, because an offline or failed sync returns the records with an unchanged map. With no entry in the result, the baseline from before the sync (`prevSynced`) stays.
 * @returns {{ records:object, synced:object }}
 */
export function rebaseAfterSync(sent = {}, current = {}, result = {}, resultSynced = {}, prevSynced = {}) {
  const records = {}; const synced = { ...prevSynced, ...resultSynced };
  for (const key of new Set([...Object.keys(current), ...Object.keys(result)])) {
    const cur = current[key]; const was = sent[key]; const res = result[key];
    if (!cur) { if (was) delete synced[key]; else if (res) records[key] = res; continue; } // in `sent` but gone now: removed here meanwhile, stays dropped; never in `sent`: first received from the account, kept
    if (!res) { records[key] = cur; delete synced[key]; continue; }
    if (same(cur, was)) { records[key] = res; continue; } // untouched meanwhile: the sync's copy
    const items = {};
    for (const kind of new Set([...Object.keys(cur.items || {}), ...Object.keys(was?.items || {}), ...Object.keys(res.items || {})])) {
      let mine = same(cur.items?.[kind], was?.items?.[kind]) ? res.items?.[kind] : cur.items?.[kind];
      // An automatic approval ("Approved in Research") is never the owner's own edit: a newer revocation of Business facts from the account wins over it.
      if (kind === 'facts' && isAutoApproval(cur.items?.[kind]) && isRevocation(res.items?.[kind]) && when(res.items[kind]) > when(cur.items[kind])) mine = res.items[kind];
      if (mine) items[kind] = mine;
    }
    const at = [cur.updatedAt, res.updatedAt].sort().pop() || '';
    records[key] = { contactKey: cur.contactKey || res.contactKey, businessKey: cur.businessKey || res.businessKey || '', rev: Math.max(cur.rev, res.rev) + 1, updatedAt: at, items };
  }
  return { records, synced };
}

/**
 * The business registry (one reusable approved profile per business). Same rule, but the loser's facts are kept in `previous` (newest 3)
 * instead of per-item conflicts, and the places a business was seen are unioned.
 */
export function mergeBusiness(local, remote, { syncedRev = 0 } = {}) {
  if (!remote) return { record: local, action: 'keep-local' };
  if (!local) return { record: remote, action: 'take-remote' };
  if (local.rev === remote.rev && fingerprint(JSON.stringify(local.facts)) === fingerprint(JSON.stringify(remote.facts))) return { record: { ...local, seenIn: unionSeen(local.seenIn, remote.seenIn) }, action: 'same' };
  const lm = local.rev > syncedRev; const rm = remote.rev > syncedRev;
  if (!lm && rm) return { record: remote, action: 'take-remote' };
  if (lm && !rm) return { record: local, action: 'keep-local' };
  const [win, lose] = (local.rev > remote.rev || (local.rev === remote.rev && String(local.updatedAt) >= String(remote.updatedAt))) ? [local, remote] : [remote, local];
  return { record: { ...win, rev: Math.max(local.rev, remote.rev) + 1, seenIn: unionSeen(local.seenIn, remote.seenIn), previous: [{ facts: lose.facts, profileRevision: lose.profileRevision, rev: lose.rev, updatedAt: lose.updatedAt }, ...(win.previous || [])].slice(0, 3) }, action: 'merged' };
}
const unionSeen = (a = [], b = []) => { const m = new Map(); for (const s of [...a, ...b]) if (s?.campaignKey) m.set(s.campaignKey, { ...(m.get(s.campaignKey) || {}), ...s }); return [...m.values()].slice(-20); };
