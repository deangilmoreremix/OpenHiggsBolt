-- ===========================================================================
-- landing_page_drafts.sql — private autosave drafts and version history for landing pages (/p/<slug>)
--
-- Adds, without touching any existing table or function:
--   1. landing_page_drafts    ONE private autosave draft per page (the editor's unsaved work). The LIVE page
--      (landing_pages.config) is never changed by a draft; only an explicit Save or Publish does that.
--      base_updated_at is the landing_pages.updated_at the draft was started from, so the API can tell when the
--      page changed somewhere else (409 DRAFT_CONFLICT).
--   2. landing_page_versions  the last 20 saved versions per page (Puck data only: no contacts, leads or secrets).
--      Kept at 20 by the API and, as a backstop, by the trigger below.
--
-- Auth convention (same as 20261118100000_landing_page_leads_heat.sql): owner = clerk_user_id = JWT `sub`.
-- RLS enabled with owner-only policies; nothing is readable by anon or the public. The Next.js routes use the
-- service role and scope every query to the signed-in owner themselves. Idempotent: safe to run twice.
--
-- ROLLBACK (drops every draft and every saved version; the live pages are not affected):
--   drop trigger if exists landing_page_versions_prune on public.landing_page_versions;
--   drop function if exists public.landing_page_versions_prune();
--   drop table if exists public.landing_page_versions;
--   drop table if exists public.landing_page_drafts;
-- The editor keeps working without these tables: it falls back to this-device storage.
-- ===========================================================================

-- ------------------------------------------------------------------ drafts
create table if not exists public.landing_page_drafts (
  page_id text primary key references public.landing_pages (id) on delete cascade,
  clerk_user_id text not null default (auth.jwt() ->> 'sub'),
  puck jsonb not null
    check (jsonb_typeof(puck) = 'object' and pg_column_size(puck) <= 262144),
  title text not null default '' check (char_length(title) <= 200),
  base_updated_at timestamptz,
  updated_at timestamptz not null default now()
);

alter table public.landing_page_drafts enable row level security;

drop policy if exists "page drafts: owner select" on public.landing_page_drafts;
create policy "page drafts: owner select" on public.landing_page_drafts
  for select to authenticated using (clerk_user_id = (select auth.jwt() ->> 'sub'));

drop policy if exists "page drafts: owner insert" on public.landing_page_drafts;
create policy "page drafts: owner insert" on public.landing_page_drafts
  for insert to authenticated
  with check (
    clerk_user_id = (select auth.jwt() ->> 'sub')
    and exists (select 1 from public.landing_pages p where p.id = page_id and p.clerk_user_id = (select auth.jwt() ->> 'sub'))
  );

drop policy if exists "page drafts: owner update" on public.landing_page_drafts;
create policy "page drafts: owner update" on public.landing_page_drafts
  for update to authenticated
  using (clerk_user_id = (select auth.jwt() ->> 'sub'))
  with check (
    clerk_user_id = (select auth.jwt() ->> 'sub')
    and exists (select 1 from public.landing_pages p where p.id = page_id and p.clerk_user_id = (select auth.jwt() ->> 'sub'))
  );

drop policy if exists "page drafts: owner delete" on public.landing_page_drafts;
create policy "page drafts: owner delete" on public.landing_page_drafts
  for delete to authenticated using (clerk_user_id = (select auth.jwt() ->> 'sub'));

revoke all on public.landing_page_drafts from public, anon;
grant select, insert, update, delete on public.landing_page_drafts to authenticated;

-- ------------------------------------------------------------------ versions
create table if not exists public.landing_page_versions (
  id uuid primary key default gen_random_uuid(),
  page_id text not null references public.landing_pages (id) on delete cascade,
  clerk_user_id text not null default (auth.jwt() ->> 'sub'),
  label text not null default '' check (char_length(label) <= 60),
  title text not null default '' check (char_length(title) <= 200),
  puck jsonb not null
    check (jsonb_typeof(puck) = 'object' and pg_column_size(puck) <= 262144),
  created_at timestamptz not null default now()
);
create index if not exists landing_page_versions_page_time_idx on public.landing_page_versions (page_id, created_at desc);

alter table public.landing_page_versions enable row level security;

drop policy if exists "page versions: owner select" on public.landing_page_versions;
create policy "page versions: owner select" on public.landing_page_versions
  for select to authenticated using (clerk_user_id = (select auth.jwt() ->> 'sub'));

drop policy if exists "page versions: owner insert" on public.landing_page_versions;
create policy "page versions: owner insert" on public.landing_page_versions
  for insert to authenticated
  with check (
    clerk_user_id = (select auth.jwt() ->> 'sub')
    and exists (select 1 from public.landing_pages p where p.id = page_id and p.clerk_user_id = (select auth.jwt() ->> 'sub'))
  );

-- Versions are immutable: no update policy. Owners may delete their own.
drop policy if exists "page versions: owner delete" on public.landing_page_versions;
create policy "page versions: owner delete" on public.landing_page_versions
  for delete to authenticated using (clerk_user_id = (select auth.jwt() ->> 'sub'));

revoke all on public.landing_page_versions from public, anon;
grant select, insert, delete on public.landing_page_versions to authenticated;

-- Backstop: keep only the newest 20 versions of a page, whichever client wrote them.
create or replace function public.landing_page_versions_prune() returns trigger
language plpgsql set search_path = public as $$
begin
  delete from public.landing_page_versions v
  where v.page_id = new.page_id
    and v.id in (
      select id from public.landing_page_versions
      where page_id = new.page_id
      order by created_at desc, id desc
      offset 20
    );
  return null;
end;
$$;
revoke all on function public.landing_page_versions_prune() from public, anon, authenticated;

drop trigger if exists landing_page_versions_prune on public.landing_page_versions;
create trigger landing_page_versions_prune
  after insert on public.landing_page_versions
  for each row execute function public.landing_page_versions_prune();
