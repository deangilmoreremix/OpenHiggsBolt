-- Video Outreach: personalized video campaigns (a video + an email template + a list of recipients).
-- Same access model as landing_pages / user_assets: RLS is ON with NO policies, so the browser never
-- touches these tables; every read and write goes through /api/outreach/* using the service role,
-- scoped by clerk_user_id. Idempotent: safe to re-run.

create table if not exists public.outreach_campaigns (
  id uuid primary key default gen_random_uuid(),
  clerk_user_id text not null,
  name text not null default 'Untitled campaign' check (char_length(name) <= 200),
  video_url text check (video_url is null or (video_url ~ '^https://' and char_length(video_url) <= 2048)),
  subject text not null default '' check (char_length(subject) <= 300),
  body text not null default '' check (char_length(body) <= 8000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists outreach_campaigns_owner_idx
  on public.outreach_campaigns (clerk_user_id, updated_at desc);

create table if not exists public.outreach_recipients (
  id uuid primary key default gen_random_uuid(),
  campaign_id uuid not null references public.outreach_campaigns(id) on delete cascade,
  clerk_user_id text not null,
  fields jsonb not null default '{}'::jsonb,
  video_url text check (video_url is null or (video_url ~ '^https://' and char_length(video_url) <= 2048)),
  status text not null default 'draft' check (status in ('draft', 'ready', 'sent', 'replied')),
  created_at timestamptz not null default now(),
  constraint outreach_recipients_fields_is_object check (jsonb_typeof(fields) = 'object'),
  constraint outreach_recipients_fields_size check (pg_column_size(fields) < 8192)
);
create index if not exists outreach_recipients_campaign_idx
  on public.outreach_recipients (campaign_id, created_at);

alter table public.outreach_campaigns enable row level security;
alter table public.outreach_recipients enable row level security;
