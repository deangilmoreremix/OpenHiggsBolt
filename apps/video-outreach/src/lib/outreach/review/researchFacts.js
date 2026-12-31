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
//   - it does not skip a second look: when the research was refreshed (a new profile revision) the old approval stays "needs review", and an owner value decided against an
//     earlier profile does not approve the new one (also for the first approval); the owner confirms in Research or in the Review card;
//   - it says what it did: the approval is stamped with AUTO_NOTE, which shows in the approval history, and clicking the item takes it back.
import { approve, statusOf } from './approvals.js';
import { FACT_FIELDS } from '../research/state.js';

/** The note kept with an approval that came from Research. It is also how a later change in Research tells this approval apart from a manual one. */
export const AUTO_NOTE = 'Approved in Research';

const hasValue = (v) => {
  if (v == null) return false;
  if (typeof v === 'string') return v.trim() !== '';
  if (Array.isArray(v)) return v.some(hasValue);
  if (typeof v === 'object') return Object.values(v).some(hasValue);
  return v !== false;
};

/**
 * True when the owner approved or typed at least one business fact for this prospect in Research. Counted: the page maker's own facts (business name, product, service,
 * offer, typed or approved) and approved business variables whose CURRENT decision is "approved" (a rejected or revoked one keeps its value on the trail but is not a decision to use it).
 * Never counted: what research only found, and presentation settings kept beside the facts (font, colour, thumbnail picture, tone...).
 * When `revision` is given, only facts the owner decided against that profile revision count, each fact on its own stamp (a refreshed profile needs the owner again); a fact with no stamp is not trusted then.
 */
export function ownerFactsOf(researchRec, revision) {
  const check = revision !== undefined;
  // Per fact: a fact counts only when it carries the current revision itself (an old single-value stamp is not trusted).
  const stamps = researchRec?.factsRevision && typeof researchRec.factsRevision === 'object' ? researchRec.factsRevision : {};
  if (FACT_FIELDS.some((k) => (hasValue(researchRec?.overrides?.[k]) || hasValue(researchRec?.approved?.[k])) && (!check || stamps[k] === revision))) return true;
  const vars = researchRec?.approved?.vars;
  if (vars && typeof vars === 'object') return Object.values(vars).some((e) => e?.decision === 'approved' && hasValue(e.value) && (!check || e.revision === revision));
  return false;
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
  if (!factsCtx?.present || !ownerFactsOf(researchRec, factsCtx.revision || '')) return same;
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
