// apps/video-outreach/src/lib/outreach/review/approvals.js
//
// Review and approval of what a prospect will receive, as a pure state machine (no storage, no network, no clock unless passed in).
//
// Six things are reviewed per prospect: the business facts, the assets (logo / background), the script, the thumbnail, the message and the page.
// Each is in exactly one of four states:
//   needs_review  something is there and nobody has approved it (or an approval went stale)
//   approved      someone approved exactly what is there now, against the current profile revision
//   exception     the thing is missing (a missing-asset exception) and nobody has overridden it
//   overridden    someone knowingly chose to go ahead without it (a reason is required)
//
// Approvals are REVISION-AWARE: a decision remembers the profile revision (and, where given, a fingerprint of the exact text/URL) it was made
// against. When the profile is refreshed (new revision) or the item changes, the stored decision is kept but no longer counts: the item shows as
// needs_review again, so nothing is lost and nothing stale is trusted. Decisions are individual: an override of one prospect's thumbnail never
// touches another prospect or another item.
//
// Records are { contactKey, businessKey, rev, updatedAt, items: { [kind]: { decision, profileRevision, fingerprint, at, note } } } and `rev`
// grows by one on every change, which is what the sync merge compares (see merge.js).

export const KINDS = Object.freeze(['facts', 'assets', 'script', 'thumbnail', 'message', 'page']);
export const KIND_LABELS = Object.freeze({ facts: 'Business facts', assets: 'Assets', script: 'Script', thumbnail: 'Thumbnail', message: 'Message', page: 'Page' });
export const STATUSES = Object.freeze(['needs_review', 'approved', 'exception', 'overridden']);
export const STATUS_LABELS = Object.freeze({ needs_review: 'Needs review', approved: 'Approved', exception: 'Exception', overridden: 'Overridden' });
export const MIN_REASON = 3;

/** Small stable text hash for fingerprints (not security). */
export function fingerprint(value) {
  const s = String(value ?? ''); let h = 5381;
  for (let i = 0; i < s.length; i += 1) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return s ? h.toString(36) : '';
}

/** What a profile revision is: where the profile came from and when it was read. A refresh reads again and so changes it; a cache hit does not. */
export const profileRevisionOf = (researchRec) => (researchRec?.snapshot?.at ? `${researchRec.snapshot.ref || researchRec.identity || ''}@${researchRec.snapshot.at}` : '');

/**
 * What is there for one prospect, from plain inputs. Each kind gets { present, revision, fingerprint }.
 * @param {{ researchRec?:object, profile?:object|null, hasLogo?:boolean, hasBackground?:boolean, assetUrls?:string[], scriptText?:string, messageText?:string, thumbnailUrl?:string, pageUrl?:string }} i
 */
export function contextFor(i = {}) {
  const revision = profileRevisionOf(i.researchRec);
  const facts = { ...(i.researchRec?.approved || {}), ...(i.researchRec?.overrides || {}) }; delete facts.approvedAt;
  const hasProfile = !!(i.profile && (i.profile.businessName || (i.profile.services || []).length || (i.profile.products || []).length || (i.profile.offers || []).length || (i.profile.contacts || []).length));
  const text = (v) => String(v || '').trim();
  return {
    facts: { present: hasProfile || Object.keys(facts).some((k) => text(facts[k])), revision, fingerprint: fingerprint(JSON.stringify(facts)) },
    assets: { present: !!(i.hasLogo || i.hasBackground), revision, fingerprint: fingerprint((i.assetUrls || []).join('|')) },
    script: { present: !!text(i.scriptText), revision, fingerprint: fingerprint(text(i.scriptText)) },
    thumbnail: { present: !!text(i.thumbnailUrl), revision, fingerprint: fingerprint(text(i.thumbnailUrl)) },
    message: { present: !!text(i.messageText), revision, fingerprint: fingerprint(text(i.messageText)) },
    page: { present: !!text(i.pageUrl), revision, fingerprint: fingerprint(text(i.pageUrl)) },
  };
}

const none = { present: true, revision: '', fingerprint: '' };
const decided = (it) => it && (it.decision === 'approved' || it.decision === 'overridden');
const stale = (it, ctx) => it.profileRevision !== (ctx.revision || '') || (!!it.fingerprint && it.fingerprint !== (ctx.fingerprint || ''));

/** The state of one item. `ctx` is { present, revision, fingerprint } for it (see contextFor). */
export function statusOf(item, ctx = none) {
  const live = decided(item) && !stale(item, ctx);
  if (!ctx.present) return live && item.decision === 'overridden' ? 'overridden' : 'exception';
  if (live) return item.decision === 'approved' ? 'approved' : 'overridden';
  return 'needs_review';
}

/** True when a decision exists but no longer counts (profile refreshed or the item changed). */
export const isStale = (item, ctx = none) => decided(item) && stale(item, ctx);

export const emptyRecord = (contactKey, businessKey = '') => ({ contactKey, businessKey, rev: 0, updatedAt: '', items: {} });

const touch = (rec, items, now) => ({ ...rec, rev: (rec.rev || 0) + 1, updatedAt: now, items });
const get = (reviews, ck) => reviews?.[ck] || null;
/** How many earlier decisions an item remembers (the visible approval trail). Older ones are dropped. */
export const TRAIL_MAX = 10;
/** The decisions an item went through before `prev`'s replacement, newest first, including `prev` itself: { decision, at, profileRevision, note }. */
const historyOf = (prev) => {
  if (!prev || typeof prev !== 'object') return [];
  const own = prev.decision || prev.conflict || prev.at ? [{ decision: prev.decision || (prev.conflict ? 'conflict' : 'revoked'), at: prev.at || '', profileRevision: prev.profileRevision || '', ...(prev.note ? { note: prev.note } : {}) }] : [];
  return [...own, ...(Array.isArray(prev.history) ? prev.history : [])].slice(0, TRAIL_MAX - 1);
};
const stamp = (decision, ctx, now, note, prev) => {
  const history = historyOf(prev);
  return { decision, profileRevision: ctx?.revision || '', fingerprint: ctx?.fingerprint || '', at: now, ...(note ? { note: String(note).slice(0, 300) } : {}), ...(history.length ? { history } : {}) };
};

/**
 * The visible approval trail of one item, newest first, from the stored stamp and its short history (at most TRAIL_MAX):
 * { decision: 'approved'|'overridden'|'revoked'|'conflict', at, profileRevision, note? }. A revoke marker shows as 'revoked'.
 */
export function trailOf(item) {
  if (!item) return [];
  const cur = item.decision || item.conflict || item.at ? [{ decision: item.decision || (item.conflict ? 'conflict' : 'revoked'), at: item.at || '', profileRevision: item.profileRevision || '', ...(item.note ? { note: item.note } : {}) }] : [];
  return [...cur, ...(Array.isArray(item.history) ? item.history : [])].slice(0, TRAIL_MAX);
};
const checkKind = (kind) => KINDS.includes(kind);

/** Approve one item. Refused when the item is missing (override it instead, with a reason). */
export function approve(reviews, ck, kind, ctx, { now = new Date().toISOString(), businessKey = '', note = '' } = {}) {
  if (!checkKind(kind)) return { reviews, ok: false, reason: 'unknown item' };
  if (!ctx?.present) return { reviews, ok: false, reason: 'it is missing; override it with a reason instead' };
  const rec = get(reviews, ck) || emptyRecord(ck, businessKey);
  return { reviews: { ...reviews, [ck]: touch(rec, { ...rec.items, [kind]: stamp('approved', ctx, now, note, rec.items?.[kind]) }, now) }, ok: true, reason: '' };
}

/** Knowingly go ahead without (or despite) this item. A reason is required and kept with the decision. */
export function override(reviews, ck, kind, ctx, { reason = '', now = new Date().toISOString(), businessKey = '' } = {}) {
  if (!checkKind(kind)) return { reviews, ok: false, reason: 'unknown item' };
  if (String(reason).trim().length < MIN_REASON) return { reviews, ok: false, reason: 'say why you are going ahead' };
  const rec = get(reviews, ck) || emptyRecord(ck, businessKey);
  return { reviews: { ...reviews, [ck]: touch(rec, { ...rec.items, [kind]: stamp('overridden', ctx, now, String(reason).trim(), rec.items?.[kind]) }, now) }, ok: true, reason: '' };
}

/** Take a decision back. The record keeps a marker (not a deletion) so a sync cannot bring the old approval back. */
export function revoke(reviews, ck, kind, { now = new Date().toISOString() } = {}) {
  const rec = get(reviews, ck);
  if (!rec || !decided(rec.items[kind])) return reviews;
  return { ...reviews, [ck]: touch(rec, { ...rec.items, [kind]: { decision: null, profileRevision: '', fingerprint: '', at: now, ...(historyOf(rec.items[kind]).length ? { history: historyOf(rec.items[kind]) } : {}) } }, now) };
}

/**
 * Approve many at once (campaign-wide, or one kind for everyone). Only items that are present and not already valid are approved;
 * missing items are NEVER approved here (they stay exceptions) and are reported in `skipped`.
 * @param {{ ck:string, businessKey?:string, ctx:Record<string,{present:boolean,revision:string,fingerprint:string}> }[]} targets
 */
export function approveMany(reviews, targets, kinds = KINDS, { now = new Date().toISOString() } = {}) {
  let out = reviews; let approved = 0; const skipped = [];
  for (const t of targets) {
    let rec = get(out, t.ck); let items = rec?.items || {}; let changed = false;
    for (const kind of kinds) {
      const ctx = t.ctx?.[kind]; if (!ctx || !checkKind(kind)) continue;
      const st = statusOf(items[kind], ctx);
      if (st === 'approved' || st === 'overridden') continue;
      if (st === 'exception') { skipped.push({ ck: t.ck, kind, reason: 'missing' }); continue; }
      items = { ...items, [kind]: stamp('approved', ctx, now, '', items[kind]) }; changed = true; approved += 1;
    }
    if (changed) { rec = rec || emptyRecord(t.ck, t.businessKey || ''); out = { ...out, [t.ck]: touch(rec, items, now) }; }
  }
  return { reviews: out, approved, skipped };
}

/** The four states for every item of one prospect. */
export function statuses(reviews, ck, ctx) {
  const rec = get(reviews, ck);
  return Object.fromEntries(KINDS.map((k) => [k, statusOf(rec?.items?.[k], ctx?.[k] || none)]));
}

/** Items with a decision that stopped counting (the profile was refreshed, or the item changed): "Approve again" lists these. */
export function staleKinds(reviews, ck, ctx) {
  const rec = get(reviews, ck);
  return KINDS.filter((k) => ctx?.[k]?.present !== false && isStale(rec?.items?.[k], ctx?.[k] || none));
}

/** A prospect is ready when every item is approved or knowingly overridden. */
export const isReady = (st) => KINDS.every((k) => st[k] === 'approved' || st[k] === 'overridden');

/**
 * Campaign-wide counts for the review board, from the real records.
 * @param {{ ck:string, ctx:object }[]} entries
 */
export function summarize(reviews, entries) {
  const byKind = Object.fromEntries(KINDS.map((k) => [k, Object.fromEntries(STATUSES.map((s) => [s, 0]))]));
  const total = Object.fromEntries(STATUSES.map((s) => [s, 0]));
  let ready = 0;
  for (const e of entries) {
    const st = statuses(reviews, e.ck, e.ctx);
    for (const k of KINDS) { byKind[k][st[k]] += 1; total[st[k]] += 1; }
    if (isReady(st)) ready += 1;
  }
  return { prospects: entries.length, ready, byKind, total };
}

/** Drop the review records of prospects that were removed or merged away. */
export function dropRecords(reviews, keys) {
  const out = { ...reviews }; for (const k of keys) delete out[k]; return out;
}
