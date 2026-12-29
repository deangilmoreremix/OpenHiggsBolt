// apps/video-outreach/src/lib/outreach/review/unifiedRemote.js
//
// The account store for review records, on the ONE shared approval store (see approvalContract.js): outreach_research_approvals, reached with
// the signed-in user's own client so row-level security (clerk_user_id = JWT sub) decides what is visible. No service key, no server route.
//
// Same interface as remote.js (pullReviews, pushReviews, pullBusinesses, pushBusinesses), so sync.js and the panel do not change.
//   WRITES  only outreach_research_approvals. Never the old tables.
//   READS   outreach_research_approvals first; rows that exist ONLY in the old tables (outreach_prospect_reviews, outreach_business_profiles)
//           are added as a fallback until the owner retires those tables. A new row always wins over an old one.
//   Every update names the revision it read (the database advances it by exactly one), and keeps the keys the other app stored in the record.
import { SyncError, classifyError } from './remote.js';
import {
  TABLES, LEGACY_TABLES, BUSINESS_CAMPAIGN, REVIEW_KEY, BUSINESS_KEY, campaignRowId, contactRowId, businessRowId,
  readReview, readBusiness, reviewPayload, businessPayload,
} from './approvalContract.js';
import { stable } from '../research/cloudSync.js';

const fail = (err) => { throw err instanceof SyncError ? err : new SyncError(classifyError(err), String(err?.message || err).slice(0, 200)); };
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };
const A = TABLES.approvals;

/** @param {()=>Promise<object>} getDb the signed-in Supabase client (throws when signed out)  @param {()=>string|null} userId */
export function createUnifiedRemote(getDb, userId, { legacy = true, now = () => new Date().toISOString() } = {}) {
  const uid = () => { const id = userId(); if (!id) throw new SyncError('auth', 'Sign in to sync.'); return id; };

  /**
   * Old-table rows are a read-only fallback. A table that is gone or not readable by this account (retired / no policy) just means "nothing extra".
   * A failed read (network, server) is NOT the same: it must stop the sync, or a newer record that lives only in the old table would be hidden
   * and an older device record could be written over it.
   */
  async function legacyRows(run) {
    if (!legacy) return [];
    let res;
    try { res = await run(); } catch (e) { return legacyFailure(e); }
    return res?.error ? legacyFailure(res.error) : res?.data || [];
  }
  const legacyFailure = (err) => { const kind = classifyError(err); if (kind === 'missing-table' || kind === 'auth') return []; return fail(err); };

  /** Write one payload into the row (campaign, id): insert when new, else a revision-checked update that keeps the other app's keys. */
  async function put(db, owner, campaign, id, key, payload, existing) {
    if (!existing) {
      const { error } = await db.from(A).insert({ clerk_user_id: owner, campaign_id: campaign, contact_id: id, record: { [key]: payload }, revision: 1 });
      if (error) { if (error.code === '23505') throw new SyncError('stale', 'row created on another device'); throw error; }
      return;
    }
    const before = existing.record?.[key];
    const { migratedFrom, ...beforeStable } = before || {};   // the copy marker is not part of what a device edits
    if (before && stable(beforeStable) === stable(payload)) return;                       // nothing changed: no new revision
    if (before && Number(before.rev) >= Number(payload.rev)) throw new SyncError('stale', `stored ${before.rev} is not older than ${payload.rev}`);
    const res = await db.from(A).update({ record: { ...(existing.record || {}), [key]: payload }, revision: existing.revision + 1 })
      .eq('clerk_user_id', owner).eq('campaign_id', campaign).eq('contact_id', id).eq('revision', existing.revision).select('revision');
    if (res.error) { if (res.error.code === 'P0001') throw new SyncError('stale', 'row changed on another device'); throw res.error; }
    if (!(res.data || []).length) throw new SyncError('stale', 'row changed on another device');
  }

  async function existingRows(db, owner, campaign, ids) {
    const out = {};
    for (const part of chunk([...new Set(ids)], 100)) {
      const { data, error } = await db.from(A).select('contact_id,record,revision').eq('clerk_user_id', owner).eq('campaign_id', campaign).in('contact_id', part);
      if (error) throw error;
      for (const r of data || []) out[r.contact_id] = r;
    }
    return out;
  }

  return {
    async pullReviews(campaignKey) {
      try {
        const db = await getDb(); const owner = uid(); const campaign = await campaignRowId(campaignKey);
        const { data, error } = await db.from(A).select('contact_id,record,revision').eq('clerk_user_id', owner).eq('campaign_id', campaign).limit(2000);
        if (error) throw error;
        const out = {};
        for (const row of data || []) { const r = readReview(row.record); if (r) out[r.contactKey] = r; }
        const old = await legacyRows(() => db.from(LEGACY_TABLES.reviews).select('contact_key,business_key,rev,items,updated_at').eq('clerk_user_id', owner).eq('campaign_key', campaignKey).limit(2000));
        for (const r of old) if (!out[r.contact_key]) out[r.contact_key] = { contactKey: r.contact_key, businessKey: r.business_key || '', rev: Number(r.rev) || 0, updatedAt: r.updated_at || '', items: r.items && typeof r.items === 'object' ? r.items : {} };
        return out;
      } catch (e) { return fail(e); }
    },
    async pushReviews(campaignKey, records) {
      try {
        const db = await getDb(); const owner = uid(); const campaign = await campaignRowId(campaignKey);
        const ids = await Promise.all(records.map((r) => contactRowId(r.contactKey)));
        const have = await existingRows(db, owner, campaign, ids);
        for (let i = 0; i < records.length; i += 1) await put(db, owner, campaign, ids[i], REVIEW_KEY, reviewPayload(records[i], now()), have[ids[i]]);
      } catch (e) { return fail(e); }
    },
    async pullBusinesses(keys) {
      try {
        const db = await getDb(); const owner = uid(); const wanted = [...new Set(keys)]; const out = {};
        const ids = await Promise.all(wanted.map(businessRowId));
        for (const part of chunk(ids, 100)) {
          const { data, error } = await db.from(A).select('contact_id,record,revision').eq('clerk_user_id', owner).eq('campaign_id', BUSINESS_CAMPAIGN).in('contact_id', part);
          if (error) throw error;
          for (const row of data || []) { const b = readBusiness(row.record); if (b) out[b.businessKey] = b; }
        }
        const missing = wanted.filter((k) => !out[k]);
        for (const part of chunk(missing, 100)) {
          const old = await legacyRows(() => db.from(LEGACY_TABLES.businesses).select('business_key,domain,name,address_key,rev,profile_revision,facts,seen_in,updated_at').eq('clerk_user_id', owner).in('business_key', part));
          for (const r of old) out[r.business_key] = { businessKey: r.business_key, domain: r.domain || '', name: r.name || '', addressKey: r.address_key || '', rev: Number(r.rev) || 0, profileRevision: r.profile_revision || '', facts: r.facts && typeof r.facts === 'object' ? r.facts : {}, seenIn: Array.isArray(r.seen_in) ? r.seen_in : [], updatedAt: r.updated_at || '' };
        }
        return out;
      } catch (e) { return fail(e); }
    },
    async pushBusinesses(records) {
      try {
        const db = await getDb(); const owner = uid();
        const ids = await Promise.all(records.map((b) => businessRowId(b.businessKey)));
        const have = await existingRows(db, owner, BUSINESS_CAMPAIGN, ids);
        for (let i = 0; i < records.length; i += 1) await put(db, owner, BUSINESS_CAMPAIGN, ids[i], BUSINESS_KEY, businessPayload(records[i], now()), have[ids[i]]);
      } catch (e) { return fail(e); }
    },
  };
}
