-- webhook_deliveries: log of lead-form webhook sends (Video Pages / landing pages), written by
-- src/lib/landingPages/server/leadsHeat.js. This table already exists in production (created outside
-- this repo); this file records it so a fresh database matches. Idempotent: a no-op where it exists.

create table if not exists public.webhook_deliveries (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text not null default (auth.jwt() ->> 'sub'),
  delivery_id uuid not null,
  project_id text,
  clip_id text,
  kind text not null default 'lead-form',
  url_host text not null,
  ok boolean not null,
  http_status integer,
  attempts smallint not null default 1,
  error text,
  created_at timestamptz not null default now(),
  constraint webhook_deliveries_error_len check (error is null or char_length(error) <= 300),
  constraint webhook_deliveries_host_len check (char_length(url_host) <= 255)
);

create index if not exists webhook_deliveries_owner_idx
  on public.webhook_deliveries (clerk_user_id, created_at desc);

alter table public.webhook_deliveries enable row level security;

do $$
begin
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'webhook_deliveries' and policyname = 'Clerk-verified users select own webhook deliveries') then
    create policy "Clerk-verified users select own webhook deliveries" on public.webhook_deliveries
      for select to anon, authenticated using ((select auth.jwt() ->> 'sub') = clerk_user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'webhook_deliveries' and policyname = 'Clerk-verified users insert own webhook deliveries') then
    create policy "Clerk-verified users insert own webhook deliveries" on public.webhook_deliveries
      for insert to anon, authenticated with check ((select auth.jwt() ->> 'sub') = clerk_user_id);
  end if;
  if not exists (select 1 from pg_policies where schemaname = 'public' and tablename = 'webhook_deliveries' and policyname = 'Clerk-verified users delete own webhook deliveries') then
    create policy "Clerk-verified users delete own webhook deliveries" on public.webhook_deliveries
      for delete to anon, authenticated using ((select auth.jwt() ->> 'sub') = clerk_user_id);
  end if;
end $$;
