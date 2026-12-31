// apps/video-outreach/src/lib/outreach/research/state.js
//
// Per-prospect research state (kept in draft.research, keyed by contact id), as pure functions. Research is its OWN state: it never touches
// generated / sent / watched, and a result never touches what the user decided (overrides, rejected assets, the chosen background, approved values).
//
// Safety rules (each has a test):
//   - A late answer is applied only if its job and the contact's website still match; otherwise it is dropped (switching prospect, editing the site).
//   - A finished record (complete / failed / cancelled / blocked) is never overwritten by a late update.
//   - Starting twice is idempotent: the same business at the same depth reuses the running job instead of queueing a second one.
//   - Only SELECTED, eligible contacts are queued; a plan says how many are cached vs new, and what was skipped and why.
import { siteIdentity, eligibility, groupContacts } from './identity.js';
import { DEPTHS, cacheSatisfies } from './profile.js';
import { profileRevisionOf } from '../review/approvals.js';

export const STATUSES = Object.freeze(['idle', 'queued', 'running', 'partial', 'complete', 'blocked', 'failed', 'cancelled', 'resumable']);
export const TERMINAL = Object.freeze(new Set(['complete', 'failed', 'cancelled', 'blocked']));
const ACTIVE = new Set(['queued', 'running']);
/** Batch sizes the product targets; each is gated on a measured benchmark before it is switched on (see docs/video-outreach/BENCHMARK.md). */
export const BATCH_TARGETS = Object.freeze([30, 100, 250, 500]);
/** Largest number of NEW site crawls in one run. Bigger batches are switched on only after they have been measured. */
export const ENABLED_BATCH = 30;
/** Quick scans are free and run a few at a time (up to 50 new websites per run); the browser keeps up to MAX_ENTRIES (500) profiles within a byte budget (research/store.js). */
export const QUICK_BATCH = 50;

const blank = (contactId, identity, depth, jobId, now) => ({
  contactId: String(contactId), identity, depth, jobId, status: 'queued', startedAt: now, updatedAt: now, attempts: 1, progress: null, error: '',
  snapshot: null, approved: {}, overrides: {}, rejectedAssets: [], selectedBackground: null,
});

const put = (research, id, rec) => ({ ...(research || {}), [String(id)]: rec });

/** Start (or reuse) research for one contact. A manual choice already on the record (overrides, rejected assets, background) is kept. */
export function begin(research, contact, { jobId, depth = 'quick', now = new Date().toISOString(), scope = [], refresh = false } = {}) {
  const el = eligibility(contact);
  if (!el.ok) return { research: research || {}, started: false, reason: el.reason };
  const id = String(contact.id);
  const prev = research?.[id];
  if (prev && ACTIVE.has(prev.status) && prev.identity === el.identity && DEPTHS[prev.depth] >= DEPTHS[depth]) return { research, started: false, reason: 'already running', jobId: prev.jobId };
  // The user's choices (and the campaign review decision) belong to THAT business: they carry over a refresh of the same site, never onto a different one (the website was changed).
  const same = prev && prev.identity === el.identity;
  // The chosen content kinds and the refresh intent travel with the record, so a resume after a reload or a lost connection reads the result the same way.
  const rec = { ...blank(id, el.identity, depth, jobId, now), ...(scope?.length ? { scope: scope.map(String).slice(0, 20) } : {}), ...(refresh ? { refresh: true } : {}), ...(prev ? { attempts: (prev.attempts || 0) + 1 } : {}),
    ...(same ? { approved: prev.approved, overrides: prev.overrides, rejectedAssets: prev.rejectedAssets, selectedBackground: prev.selectedBackground, snapshot: prev.snapshot, ...(prev.review ? { review: prev.review } : {}), ...(prev.factsRevision && typeof prev.factsRevision === 'object' ? { factsRevision: prev.factsRevision } : {}) } : {}) };
  return { research: put(research, id, rec), started: true, reason: '', jobId };
}

/**
 * Apply an answer from the service. `currentWebsite` is the contact's website RIGHT NOW: if the user switched or edited it since the job began,
 * the answer is for a different business and is dropped. The user's own choices on the record are never touched.
 * @returns {{ research:object, applied:boolean, reason:string }}
 */
export function applyUpdate(research, { contactId, jobId, serviceJobId, currentWebsite, status, progress, snapshot, error }, { now = new Date().toISOString() } = {}) {
  const rec = research?.[String(contactId)];
  if (!rec) return { research, applied: false, reason: 'no such research' };
  if (rec.jobId !== jobId) return { research, applied: false, reason: 'a newer job replaced this one' };
  if (siteIdentity(currentWebsite) !== rec.identity) return { research, applied: false, reason: 'the prospect’s website changed' };
  if (TERMINAL.has(rec.status)) return { research, applied: false, reason: 'already finished' };
  if (!STATUSES.includes(status) || status === 'idle') return { research, applied: false, reason: 'unknown status' };
  if (rec.status === 'running' && status === 'queued') return { research, applied: false, reason: 'cannot go back to queued' };
  const next = { ...rec, status, updatedAt: now, ...(progress ? { progress: { pagesDiscovered: Number(progress.pagesDiscovered) || 0, pagesCompleted: Number(progress.pagesCompleted) || 0 } } : {}),
    ...(snapshot ? { snapshot } : {}), ...(error ? { error: String(error).slice(0, 300) } : {}),
    // The id the service issued for the crawl (the local jobId only guards against late answers). Stop and Resume use this one.
    ...(serviceJobId ? { serviceJobId: String(serviceJobId).slice(0, 120) } : {}) };
  return { research: put(research, contactId, next), applied: true, reason: '' };
}

/** Stop pending work for these contacts. What was already found (a partial snapshot) is kept; finished records are left alone. */
export function cancel(research, contactIds, { now = new Date().toISOString() } = {}) {
  let out = research || {};
  const stopped = [];
  for (const id of contactIds || []) {
    const rec = out[String(id)];
    if (rec && (ACTIVE.has(rec.status) || rec.status === 'partial' || rec.status === 'resumable')) { out = put(out, id, { ...rec, status: 'cancelled', updatedAt: now }); stopped.push(String(id)); }
  }
  return { research: out, stopped };
}

/** After a reload there is no live job behind a queued/running record: mark it resumable (its job id and any snapshot are kept). */
export function markResumable(research, { now = new Date().toISOString() } = {}) {
  const out = { ...(research || {}) };
  for (const [id, rec] of Object.entries(out)) if (ACTIVE.has(rec.status)) out[id] = { ...rec, status: 'resumable', updatedAt: now };
  return out;
}

/** Contacts to retry: only the failed ones. Finished-successfully contacts are never rescanned. */
export const retryTargets = (research, contactIds = null) =>
  Object.values(research || {}).filter((r) => r.status === 'failed' && (!contactIds || contactIds.map(String).includes(r.contactId))).map((r) => r.contactId);

// --- what the user decides is stored beside the result and survives every refresh -------------------------------------------------

/**
 * The business facts the personal page maker reads from Research (business name, product, service, offer). Only a decision on one of these can count as the
 * owner's approval of the prospect's Business facts (review/researchFacts.js); fonts, colours, thumbnails and the like are presentation, not facts.
 */
export const FACT_FIELDS = Object.freeze(['businessName', 'product', 'service', 'offer']);
const hasFactValue = (v) => (typeof v === 'string' ? v.trim() !== '' : v != null && v !== false);
/**
 * `factsRevision`: per fact field, the profile revision that was current when the owner TYPED or APPROVED that fact here (e.g. `{ businessName: 'acme.com@r2' }`).
 * A later refresh makes it differ, so an old value never approves a new profile, and re-confirming one fact never vouches for the others. Clearing or resetting a fact
 * only removes its own stamp; it never refreshes anyone else's. An older single-value stamp (a string) cannot say which facts it covered, so it is not trusted.
 */
const stampFacts = (rec, changes) => {
  const keys = Object.keys(changes || {}).filter((k) => FACT_FIELDS.includes(k)); if (!keys.length) return {};
  const prev = rec.factsRevision && typeof rec.factsRevision === 'object' ? rec.factsRevision : {}; const next = { ...prev }; const rev = profileRevisionOf(rec);
  for (const k of keys) { if (hasFactValue(changes[k])) next[k] = rev; else delete next[k]; }
  return { factsRevision: next };
};

export const approve = (research, contactId, fields, { now = new Date().toISOString() } = {}) => {
  const rec = research?.[String(contactId)]; if (!rec) return research;
  // A typed value (override) wins over an approved one, so approving a value an override hides must not refresh that fact's stamp (the stamp follows the effective value).
  const visible = Object.fromEntries(Object.entries(fields || {}).filter(([k]) => !hasFactValue(rec.overrides?.[k])));
  return put(research, contactId, { ...rec, approved: { ...rec.approved, ...fields, approvedAt: now }, ...stampFacts(rec, visible) });
};
export const setOverride = (research, contactId, key, value) => {
  const rec = research?.[String(contactId)]; if (!rec) return research;
  const overrides = { ...rec.overrides }; if (value === '' || value == null) delete overrides[key]; else overrides[key] = value;
  return put(research, contactId, { ...rec, overrides, ...stampFacts(rec, { [key]: value }) });
};
export const rejectAsset = (research, contactId, url) => {
  const rec = research?.[String(contactId)]; if (!rec || rec.rejectedAssets.includes(url)) return research;
  return put(research, contactId, { ...rec, rejectedAssets: [...rec.rejectedAssets, url] });
};
export const selectBackground = (research, contactId, selection) => {
  const rec = research?.[String(contactId)]; if (!rec) return research;
  return put(research, contactId, { ...rec, selectedBackground: selection || null });
};

/**
 * What a bulk run WILL do, before anything starts. Only selected contacts are considered; ineligible ones are skipped with a reason; contacts
 * at one business share one crawl; a valid stored result of the same scope means no new crawl. No cost figure is shown (none is reliable yet).
 * @param {{ contacts:object[], selectedIds?:string[]|null, research?:object, depth?:string, cache?:(identity:string)=>object|null, now?:number, maxBatch?:number }} o
 *   selectedIds null = every contact ("research all"); an array = only those.
 */
export function planBatch({ contacts, selectedIds = null, research = {}, depth = 'quick', cache = () => null, now = Date.now(), maxBatch = Infinity, refresh = false }) {
  const pick = selectedIds ? new Set(selectedIds.map(String)) : null;
  const considered = (contacts || []).filter((c) => !pick || pick.has(String(c.id)));
  const skipped = []; const eligible = [];
  for (const c of considered) {
    const el = eligibility(c);
    const rec = research?.[String(c.id)];
    if (!el.ok) skipped.push({ contactId: String(c.id), reason: el.reason });
    else if (rec && ACTIVE.has(rec.status) && rec.identity === el.identity && DEPTHS[rec.depth] >= DEPTHS[depth]) skipped.push({ contactId: String(c.id), reason: 'already being researched' });
    // A finished prospect whose stored result is still valid at this depth is left exactly as it is (no new job id, no rewritten record): running a batch twice does nothing the second time.
    else if (!refresh && rec?.status === 'complete' && rec.identity === el.identity && DEPTHS[rec.depth] >= DEPTHS[depth] && cacheSatisfies(cache(el.identity), { website: c.website, depth }, { now }).ok) skipped.push({ contactId: String(c.id), reason: 'already researched' });
    else eligible.push({ contact: c, identity: el.identity });
  }
  const groups = new Map();
  for (const e of eligible) { const g = groups.get(e.identity) || { identity: e.identity, contactIds: [], website: e.contact.website }; g.contactIds.push(String(e.contact.id)); groups.set(e.identity, g); }
  const list = [...groups.values()].map((g) => ({ ...g, cached: !refresh && cacheSatisfies(cache(g.identity), { website: g.website, depth }, { now }).ok }));
  const overLimit = list.filter((g) => !g.cached).length > maxBatch;
  return {
    groups: list, skipped, overLimit,
    counts: { considered: considered.length, eligible: eligible.length, skipped: skipped.length, sites: list.length, cached: list.filter((g) => g.cached).length, newCrawls: list.filter((g) => !g.cached).length },
    estimate: null, sharedWith: groupContacts(eligible.map((e) => e.contact)).shared,
  };
}

/**
 * A finished record (complete / partial) whose stored profile is gone from this browser (dropped when the store was full, cleared, or storage blocked)
 * is not "Done": the facts cannot be shown or approved until the business is read again. `hasProfile` is whether the store still has it.
 */
export const needsResearchAgain = (rec, hasProfile) => !!rec && (rec.status === 'complete' || rec.status === 'partial') && !hasProfile;

/** Counts by research status for the campaign UI, taken from the real records (never invented). */
export function statusCounts(research, contactIds) {
  const out = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  for (const id of contactIds || Object.keys(research || {})) out[research?.[String(id)]?.status || 'idle'] += 1;
  return out;
}

/** Remember what a refresh changed (for the user to review). Never touches approvals, typed values, rejected assets or the chosen background. */
export const recordChanges = (research, contactIds, changes, { now = new Date().toISOString() } = {}) => {
  let out = research || {};
  for (const id of contactIds || []) { const rec = out[String(id)]; if (rec) out = put(out, id, { ...rec, changes: { ...changes, at: now } }); }
  return out;
};
export const dismissChanges = (research, contactId) => {
  const rec = research?.[String(contactId)]; if (!rec || !rec.changes) return research;
  const { changes, ...rest } = rec; void changes; return put(research, contactId, rest);
};
