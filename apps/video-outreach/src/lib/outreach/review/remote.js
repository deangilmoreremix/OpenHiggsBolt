// apps/video-outreach/src/lib/outreach/review/remote.js
//
// The account store for review records: two Supabase tables (supabase/migrations/20261211090000_outreach_reviews.sql), reached with the
// signed-in user's own client so row-level security (clerk_user_id = JWT sub) decides what is visible. No service key, no server route.
//
// Every failure is turned into a SyncError with a `kind` the caller can act on. The important one is 'missing-table': the migration may not
// be applied yet, and that is a normal state (the studio keeps working on this device and says "not synced yet"), never a crash.
export const TABLES = Object.freeze({ reviews: 'outreach_prospect_reviews', businesses: 'outreach_business_profiles' });

export class SyncError extends Error {
  constructor(kind, message) { super(message || kind); this.name = 'SyncError'; this.kind = kind; }
}

/** missing-table | stale | auth | offline | other */
export function classifyError(err) {
  const code = String(err?.code || ''); const msg = String(err?.message || err || '');
  if (code === '42P01' || code === 'PGRST205' || code === 'PGRST204' || /could not find the table|relation .* does not exist|schema cache/i.test(msg)) return 'missing-table';
  if (code === '40001' || /stale revision/i.test(msg)) return 'stale';
  if (code === '42501' || code === 'PGRST301' || /row-level security|jwt|permission denied|not authorized|unauthorized/i.test(msg)) return 'auth';
  if (err instanceof TypeError || /failed to fetch|network|load failed|fetch failed|offline/i.test(msg)) return 'offline';
  return 'other';
}
const fail = (err) => { throw err instanceof SyncError ? err : new SyncError(classifyError(err), String(err?.message || err).slice(0, 200)); };

const toRecord = (r) => ({ contactKey: r.contact_key, businessKey: r.business_key || '', rev: Number(r.rev) || 0, updatedAt: r.updated_at || '', items: r.items && typeof r.items === 'object' ? r.items : {} });
const toBusiness = (r) => ({ businessKey: r.business_key, domain: r.domain || '', name: r.name || '', addressKey: r.address_key || '', rev: Number(r.rev) || 0, profileRevision: r.profile_revision || '', facts: r.facts && typeof r.facts === 'object' ? r.facts : {}, seenIn: Array.isArray(r.seen_in) ? r.seen_in : [], updatedAt: r.updated_at || '' });
const chunk = (a, n) => { const o = []; for (let i = 0; i < a.length; i += n) o.push(a.slice(i, i + n)); return o; };

/** @param {()=>Promise<object>} getDb returns the signed-in Supabase client (throws when signed out) */
export function createSupabaseRemote(getDb, userId) {
  const uid = () => { const id = userId(); if (!id) throw new SyncError('auth', 'Sign in to sync.'); return id; };
  return {
    async pullReviews(campaignKey) {
      try {
        const db = await getDb(); const owner = uid();
        const { data, error } = await db.from(TABLES.reviews).select('contact_key,business_key,rev,items,updated_at').eq('clerk_user_id', owner).eq('campaign_key', campaignKey).limit(2000);
        if (error) throw error;
        return Object.fromEntries((data || []).map((r) => [r.contact_key, toRecord(r)]));
      } catch (e) { return fail(e); }
    },
    async pushReviews(campaignKey, records) {
      try {
        const db = await getDb(); const owner = uid();
        const rows = records.map((r) => ({ clerk_user_id: owner, campaign_key: campaignKey, contact_key: r.contactKey, business_key: r.businessKey || '', rev: r.rev, items: r.items, profile_revision: '' }));
        for (const part of chunk(rows, 200)) { const { error } = await db.from(TABLES.reviews).upsert(part, { onConflict: 'clerk_user_id,campaign_key,contact_key' }); if (error) throw error; }
      } catch (e) { return fail(e); }
    },
    async pullBusinesses(keys) {
      try {
        const db = await getDb(); const owner = uid();
        const out = {};
        for (const part of chunk([...new Set(keys)], 100)) {
          const { data, error } = await db.from(TABLES.businesses).select('business_key,domain,name,address_key,rev,profile_revision,facts,seen_in,updated_at').eq('clerk_user_id', owner).in('business_key', part);
          if (error) throw error;
          for (const r of data || []) out[r.business_key] = toBusiness(r);
        }
        return out;
      } catch (e) { return fail(e); }
    },
    async pushBusinesses(records) {
      try {
        const db = await getDb(); const owner = uid();
        const rows = records.map((b) => ({ clerk_user_id: owner, business_key: b.businessKey, domain: b.domain || null, name: String(b.name || '').slice(0, 200) || null, address_key: b.addressKey || null, rev: b.rev, profile_revision: b.profileRevision || '', facts: b.facts || {}, seen_in: (b.seenIn || []).slice(-20) }));
        for (const part of chunk(rows, 100)) { const { error } = await db.from(TABLES.businesses).upsert(part, { onConflict: 'clerk_user_id,business_key' }); if (error) throw error; }
      } catch (e) { return fail(e); }
    },
  };
}
