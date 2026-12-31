// apps/video-outreach/src/lib/outreach/review/researchFacts.js
//
// One decision, taken once: what the owner approved or typed in Research is also their approval of the prospect's "Business facts" in the Review card.
//
// Why: the personal page maker only accepts a prospect whose Business facts are approved (or knowingly overridden) in the Review card, and it also needs an approved or typed
// business name / product / service / offer from Research. Those are the same decision made in two places, and a customer who had done the Research step was told
// "Facts not approved yet" with no way to know where. Here the Research decision counts for both.
//
// What this never does (the Review card's promises stay true):
//   - it does not approve what the owner did not decide: only values they approved or typed count, never a profile the research merely found;
//   - it does not undo a decision: an item the owner approved, overrode or took back is left alone;
//   - it does not skip a second look: when the research was refreshed (a new profile revision) the old approval stays "needs review";
//   - it says what it did: the approval is stamped with AUTO_NOTE, which shows in the approval history, and clicking the item takes it back.
import { approve, statusOf } from './approvals.js';

/** The note kept with an approval that came from Research. It is also how a later change in Research tells this approval apart from a manual one. */
export const AUTO_NOTE = 'Approved in Research';

const hasValue = (v) => {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.some(hasValue);
  if (typeof v === 'object') return Object.values(v).some(hasValue);
  return v !== false;
};

/** True when the owner approved or typed at least one business fact for this prospect in Research (never counts what research only found). */
export function ownerFactsOf(researchRec) {
  const facts = { ...(researchRec?.approved || {}), ...(researchRec?.overrides || {}) };
  return Object.entries(facts).some(([k, v]) => k !== 'approvedAt' && hasValue(v));
}

/**
 * Approve the prospect's Business facts from their Research decisions when that is due; otherwise return the reviews unchanged.
 * @param {object} reviews all review records
 * @param {string} ck the prospect's contact key
 * @param {{present:boolean,revision:string,fingerprint:string}} factsCtx the Business facts context (see contextFor)
 * @param {object|undefined} researchRec the prospect's research record
 * @returns {{ reviews:object, changed:boolean }}
 */
export function approveFactsFromResearch(reviews, ck, factsCtx, researchRec, { now = new Date().toISOString(), businessKey = '' } = {}) {
  const same = { reviews, changed: false };
  if (!factsCtx?.present || !ownerFactsOf(researchRec)) return same;
  const item = reviews?.[ck]?.items?.facts;
  if (item) {
    const st = statusOf(item, factsCtx);
    if (st === 'approved' || st === 'overridden') return same;
    // Only an earlier automatic approval is kept up to date, and only while the profile revision is the same one the owner approved against
    // (so what changed is just what they approved or typed in Research). Anything else, including a taken-back item, waits for the owner.
    const keepsUp = item.decision === 'approved' && item.note === AUTO_NOTE && item.profileRevision === (factsCtx.revision || '');
    if (!keepsUp) return same;
  }
  const r = approve(reviews, ck, 'facts', factsCtx, { now, businessKey, note: AUTO_NOTE });
  return r.ok ? { reviews: r.reviews, changed: true } : same;
}
