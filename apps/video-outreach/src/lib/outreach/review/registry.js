// apps/video-outreach/src/lib/outreach/review/registry.js
//
// The business registry: ONE reusable record per business (keyed by normalized domain, see business.js) holding what the owner approved and
// typed for it, so a later campaign starts from that instead of researching and approving again. It never holds crawled page content, only the
// owner's own decisions (approved values, typed overrides) and where the business was seen. Pure functions over plain maps.
import { businessKey, normalizeDomain } from './business.js';
import { profileRevisionOf, fingerprint } from './approvals.js';
import { cleanText } from '../research/profile.js';

/** What the owner decided for this prospect's business, without timestamps or per-prospect branch picks. */
export function factsOf(researchRec) {
  const approved = { ...(researchRec?.approved || {}) }; delete approved.approvedAt;
  const overrides = { ...(researchRec?.overrides || {}) };
  for (const k of Object.keys(overrides)) if (k === 'branch' || k.startsWith('slot:') || k.startsWith('scene')) delete overrides[k];
  return { approved, overrides };
}

const empty = (f) => !Object.keys(f.approved).length && !Object.keys(f.overrides).length;

/**
 * Record this prospect's business in the registry. A new revision is made only when its decisions changed; seenIn gains this campaign.
 * Returns the same map (unchanged) when there is nothing to record (no business identity, or nothing decided and not yet known).
 */
export function recordBusiness(registry, contact, researchRec, { campaignKey = '', campaignName = '', now = new Date().toISOString() } = {}) {
  const key = businessKey(contact); if (!key) return registry;
  const facts = factsOf(researchRec); const prev = registry[key];
  if (!prev && empty(facts)) return registry;
  const changed = !prev || fingerprint(JSON.stringify(prev.facts)) !== fingerprint(JSON.stringify(facts));
  // A campaign already listed keeps its entry as it is (no timestamp churn, so nothing is rewritten when nothing changed).
  const seen = [...(prev?.seenIn || [])];
  if (campaignKey && !seen.some((s) => s.campaignKey === campaignKey)) seen.push({ campaignKey, name: cleanText(campaignName, 80), at: now });
  const next = {
    businessKey: key, domain: normalizeDomain(contact.website), name: cleanText(contact.company, 200), addressKey: key.startsWith('n:') ? key.slice(2).split('|')[1] || '' : '',
    rev: (prev?.rev || 0) + (changed ? 1 : 0) || 1, profileRevision: profileRevisionOf(researchRec) || prev?.profileRevision || '', facts: changed ? facts : prev.facts,
    seenIn: seen.slice(-20), updatedAt: changed ? now : prev?.updatedAt || now,
  };
  if (prev && !changed && JSON.stringify(prev.seenIn) === JSON.stringify(next.seenIn)) return registry;
  return { ...registry, [key]: next };
}

/**
 * Start a prospect's research record from the registry: values the business already has approved fill only what is EMPTY on this prospect.
 * Returns { rec, applied:string[] }; nothing is replaced, and the profile revision is not claimed (the owner approves against the new profile).
 */
export function seedFromBusiness(researchRec, biz) {
  if (!researchRec || !biz?.facts) return { rec: researchRec, applied: [] };
  const applied = []; const approved = { ...(researchRec.approved || {}) }; const overrides = { ...(researchRec.overrides || {}) };
  for (const [k, v] of Object.entries(biz.facts.overrides || {})) if (!String(overrides[k] ?? '').trim() && String(v ?? '').trim()) { overrides[k] = v; applied.push(k); }
  for (const [k, v] of Object.entries(biz.facts.approved || {})) if (approved[k] === undefined && String(v ?? '').trim()) { approved[k] = v; if (!applied.includes(k)) applied.push(k); }
  return applied.length ? { rec: { ...researchRec, approved, overrides }, applied } : { rec: researchRec, applied };
}

/**
 * Registry -> the `known` list findDuplicates expects. A business that was only ever seen in THIS campaign is not "already saved": it is
 * listed only when it was seen in some other campaign.
 */
export const knownFromRegistry = (registry, { exceptCampaignKey = '' } = {}) => [{ source: 'account', sourceId: 'registry', sourceName: 'your saved businesses',
  businesses: Object.values(registry || {}).filter((b) => (b.seenIn || []).some((s) => s.campaignKey !== exceptCampaignKey)).map((b) => ({ key: b.businessKey, label: b.name || b.domain })) }];

/** Other campaigns' prospects (the Videos library, saved on this device) -> `known` lists. */
export function knownFromLibrary(entries, { exceptCampaignId = '' } = {}) {
  return (entries || []).filter((e) => e && String(e.id) !== String(exceptCampaignId)).map((e) => ({ source: 'campaign', sourceId: String(e.id), sourceName: e.name || 'an earlier campaign', contacts: e.contacts || [] }));
}
