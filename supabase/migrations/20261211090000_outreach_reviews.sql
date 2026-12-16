-- ===========================================================================
-- outreach_reviews.sql  -  Video Outreach: reusable business profile approvals and per-prospect review state
--
-- NOT APPLIED. Written for review; apply it only when you intend to. The studio works without it: every read and write
-- falls back to this device (IndexedDB) and the screen says "Not synced yet" (apps/video-outreach/src/lib/outreach/review/sync.js).
--
-- Adds, without touching any existing table or function:
--   1. outreach_business_profiles   ONE row per business per account, keyed by normalized website domain ("d:acme.com"), or by
--                                   name + address ("n:acme plumbing|1 main st") when the business has no site of its own. Holds what the
--                                   owner approved and typed for that business (facts), which profile revision it was approved against,
--                                   and where the business was seen (campaigns), so the next campaign reuses it instead of researching again.
--   2. outreach_prospect_reviews    ONE row per prospect per campaign: the approval state of facts / assets / script / thumbnail / message /
--                                   page (items), with its own revision counter.
--
-- Auth convention (same as 20261118130000_outreach_watch_alerts.sql, outreach_prospects): owner = clerk_user_id = JWT `sub`, and the
-- policies are for anon + authenticated because the studio reaches Supabase with the Clerk token on either role. A request without a
-- token has no `sub`, so it matches no row. No row is ever readable by another account or by the public.
--
-- Revision-aware writes: a trigger refuses an update whose `rev` is not greater than the stored one (error 40001, "stale revision").
-- The client then reads again, merges (merge.js) and retries, so a second device can never silently overwrite the first.
--
-- ROLLBACK (drops every stored review and business approval; nothing else is affected; the studio keeps its device copy):
--   drop trigger if exists outreach_business_profiles_rev on public.outreach_business_profiles;
--   drop trigger if exists outreach_prospect_reviews_rev on public.outreach_prospect_reviews;
--   drop function if exists public.outreach_rev_guard();
--   drop table if exists public.outreach_prospect_reviews;
--   drop table if exists public.outreach_business_profiles;
-- Idempotent: safe to run twice.
-- ===========================================================================

-- ------------------------------------------------------------------ revision guard
create or replace function public.outreach_rev_guard() returns trigger
language plpgsql set search_path = public as $$
begin
  if new.rev <= old.rev then
    raise exception 'stale revision: stored % is not older than %', old.rev, new.rev using errcode = '40001';
  end if;
  new.updated_at := now();
  return new;
end;
$$;

-- ------------------------------------------------------------------ business profiles
create table if not exists public.outreach_business_profiles (
  business_key text not null check (char_length(business_key) between 3 and 300),
  clerk_user_id text not null default (auth.jwt() ->> 'sub'),
  domain text check (domain is null or char_length(domain) <= 253),
  name text check (name is null or char_length(name) <= 200),
  address_key text check (address_key is null or char_length(address_key) <= 300),
  rev integer not null default 1 check (rev >= 0),
  profile_revision text not null default '' check (char_length(profile_revision) <= 300),
  facts jsonb not null default '{}'::jsonb
    check (jsonb_typeof(facts) = 'object' and pg_column_size(facts) <= 65536),
  seen_in jsonb not null default '[]'::jsonb
    check (jsonb_typeof(seen_in) = 'array' and pg_column_size(seen_in) <= 16384),
  updated_at timestamptz not null default now(),
  primary key (clerk_user_id, business_key)
);

alter table public.outreach_business_profiles enable row level security;
drop policy if exists "Owners manage their business profiles" on public.outreach_business_profiles;
create policy "Owners manage their business profiles"
  on public.outreach_business_profiles for all to anon, authenticated
  using ((select auth.jwt() ->> 'sub') = clerk_user_id)
  with check ((select auth.jwt() ->> 'sub') = clerk_user_id);
revoke all on public.outreach_business_profiles from public;
grant select, insert, update, delete on public.outreach_business_profiles to anon, authenticated;

drop trigger if exists outreach_business_profiles_rev on public.outreach_business_profiles;
create trigger outreach_business_profiles_rev before update on public.outreach_business_profiles
  for each row execute function public.outreach_rev_guard();

-- ------------------------------------------------------------------ prospect reviews
create table if not exists public.outreach_prospect_reviews (
  campaign_key text not null check (char_length(campaign_key) between 1 and 120),
  contact_key text not null check (char_length(contact_key) between 1 and 300),
  clerk_user_id text not null default (auth.jwt() ->> 'sub'),
  business_key text not null default '' check (char_length(business_key) <= 300),
  rev integer not null default 1 check (rev >= 0),
  profile_revision text not null default '' check (char_length(profile_revision) <= 300),
  items jsonb not null default '{}'::jsonb
    check (jsonb_typeof(items) = 'object' and pg_column_size(items) <= 32768),
  updated_at timestamptz not null default now(),
  primary key (clerk_user_id, campaign_key, contact_key)
);
create index if not exists outreach_prospect_reviews_campaign_idx
  on public.outreach_prospect_reviews (clerk_user_id, campaign_key);
create index if not exists outreach_prospect_reviews_business_idx
  on public.outreach_prospect_reviews (clerk_user_id, business_key) where business_key <> '';

alter table public.outreach_prospect_reviews enable row level security;
drop policy if exists "Owners manage their prospect reviews" on public.outreach_prospect_reviews;
create policy "Owners manage their prospect reviews"
  on public.outreach_prospect_reviews for all to anon, authenticated
  using ((select auth.jwt() ->> 'sub') = clerk_user_id)
  with check ((select auth.jwt() ->> 'sub') = clerk_user_id);
revoke all on public.outreach_prospect_reviews from public;
grant select, insert, update, delete on public.outreach_prospect_reviews to anon, authenticated;

drop trigger if exists outreach_prospect_reviews_rev on public.outreach_prospect_reviews;
create trigger outreach_prospect_reviews_rev before update on public.outreach_prospect_reviews
  for each row execute function public.outreach_rev_guard();
