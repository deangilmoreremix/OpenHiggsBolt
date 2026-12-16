-- ===========================================================================
-- motion_publish_accounts.sql  -  Motion Director: each account's own Upload-Post key (publishing to social platforms)
--
-- One row per Clerk user: the Upload-Post API key, encrypted with the same server key as the MuAPI/OpenAI keys
-- (src/lib/muapiKeyCrypto.ts), and the Upload-Post profile name the posts go to. Read and written only by the server
-- (service role) in app/api/motion-studio/publish/*; no client role can read or write it.
--
-- ROLLBACK: drop table if exists public.motion_publish_accounts;
-- Idempotent: safe to run twice.
-- ===========================================================================
create table if not exists public.motion_publish_accounts (
  clerk_user_id text primary key,
  upload_post_key text not null,
  upload_post_user text not null check (char_length(upload_post_user) between 1 and 100),
  updated_at timestamptz not null default now()
);

alter table public.motion_publish_accounts enable row level security;
drop policy if exists motion_publish_accounts_deny_all on public.motion_publish_accounts;
create policy motion_publish_accounts_deny_all on public.motion_publish_accounts for all using (false) with check (false);
