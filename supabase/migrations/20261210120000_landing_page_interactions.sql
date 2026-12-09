-- ===========================================================================
-- landing_page_interactions.sql — detailed, anonymous visit events for landing pages (/p/<slug>), lead
-- de-duplication (VP-078) and lead attribution (VP-079).
--
-- Adds, without touching any existing function or policy (idempotent; safe to run twice):
--   1. landing_page_interactions  one row per detail event (view, play, watch interval, scroll milestone, button click,
--      form start, question answer, chapter/hotspot use ...). `session_id` is a random id the browser makes for ONE visit
--      (sessionStorage, not a cookie, never joined to a person). `contact_id` exists only for a personal link the owner
--      created. NOT STORED: IP addresses, user agents, form values, keystrokes, free text, query strings.
--      RLS is on and there is NO client policy (like landing_page_heat): rows are written only by
--      record_page_interaction() (anon may call it) and by the service role (the lead route stores the server-only
--      'lead' row), and read only through the owner RPCs below.
--   2. record_page_interaction(page, session, events, contact)  validating batch insert (max 20 events, published pages
--      only, allow-listed kinds, clamped values). Browsers can never write 'lead', 'booking_confirmed' or
--      'purchase_confirmed'. A repeated event_id is ignored, so a retry or a keepalive resend counts once.
--   3. landing_page_interactions_for_owner_for(owner, page, since, limit)  service role only (the Next.js app checks the
--      Clerk user and passes it in) and landing_page_interactions_for_owner(page, since, limit)  for authenticated callers,
--      which takes the owner from the caller's own JWT `sub`. Both return rows only for pages that owner owns.
--   4. landing_page_leads.submission_id (+ unique (page_id, submission_id)): the same form submitted twice (double click,
--      retry after a timeout) is stored once.  landing_page_leads.attribution jsonb: campaign tags, referring host,
--      landing path and variant (strings only, no https:// and no query string).  landing_page_leads.repeat_count: how many
--      times the same e-mail address re-submitted the same form on the same page within 10 minutes. Those repeats are
--      merged into the first lead by the app (answers are merged, no second row, no second alert).
--   5. prune_landing_page_interactions(days)  optional retention helper (service role only).
--
-- ROLLBACK (reverse order; data in the new table/columns is lost, nothing else changes):
--   drop function if exists public.prune_landing_page_interactions(integer);
--   drop function if exists public.landing_page_interactions_for_owner(text, timestamptz, integer);
--   drop function if exists public.landing_page_interactions_for_owner_for(text, text, timestamptz, integer);
--   drop function if exists public.record_page_interaction(text, text, jsonb, text);
--   drop table if exists public.landing_page_interactions;
--   drop index if exists public.landing_page_leads_page_submission_uq;
--   alter table public.landing_page_leads drop column if exists submission_id, drop column if exists attribution,
--     drop column if exists repeat_count;
--
-- RETENTION: keep detail events 400 days. Run prune_landing_page_interactions() from a scheduled job (service role), e.g.
--   select public.prune_landing_page_interactions(400);   -- daily
-- The app code works without this migration: the lead and event routes retry without the new columns and the Insights
-- panel shows totals only until the table exists.
-- ===========================================================================

-- ------------------------------------------------------------------ interactions
create table if not exists public.landing_page_interactions (
  id bigint generated always as identity primary key,
  page_id text not null references public.landing_pages (id) on delete cascade,
  session_id text not null check (session_id ~ '^[A-Za-z0-9_-]{6,40}$'),
  event_id text check (event_id is null or event_id ~ '^[A-Za-z0-9_-]{6,40}$'),
  contact_id text check (contact_id is null or contact_id ~ '^[A-Za-z0-9_-]{1,80}$'),
  kind text not null check (kind in (
    'view', 'play', 'progress_25', 'progress_50', 'progress_75', 'complete', 'cta_click', 'lead', 'like',
    'watch', 'seek', 'cue_shown', 'cue_click', 'form_start', 'scroll_25', 'scroll_50', 'scroll_75', 'scroll_100',
    'booking_click', 'ab_exposure', 'booking_confirmed', 'purchase_confirmed')),
  detail jsonb not null default '{}'::jsonb
    check (jsonb_typeof(detail) = 'object' and pg_column_size(detail) <= 512),
  device text check (device is null or device in ('mobile', 'tablet', 'desktop')),
  source text check (source is null or char_length(source) <= 80),
  variant text check (variant is null or variant ~ '^[A-Za-z0-9_-]{1,40}$'),
  ts timestamptz not null default now()
);

create index if not exists landing_page_interactions_page_ts_idx on public.landing_page_interactions (page_id, ts desc);
create index if not exists landing_page_interactions_page_session_idx on public.landing_page_interactions (page_id, session_id);
create unique index if not exists landing_page_interactions_page_event_uq on public.landing_page_interactions (page_id, event_id);

alter table public.landing_page_interactions enable row level security;
revoke all on public.landing_page_interactions from public, anon, authenticated;

-- Public writer. Input: [{ kind, eventId, ago (ms before now), device, source, variant, componentId, clipId, experimentId,
-- revision, value, from, to }]. Returns the event ids that were NEWLY stored.
create or replace function public.record_page_interaction(
  p_page_id text,
  p_session text,
  p_events jsonb,
  p_contact_id text default null
)
returns text[]
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_ids text[];
begin
  if p_session is null or p_session !~ '^[A-Za-z0-9_-]{6,40}$' then return '{}'; end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) = 0 or jsonb_array_length(p_events) > 20 then return '{}'; end if;
  if p_contact_id is not null and p_contact_id !~ '^[A-Za-z0-9_-]{1,80}$' then p_contact_id := null; end if;
  if not exists (select 1 from public.landing_pages p where p.id = p_page_id and p.published = true) then return '{}'; end if;
  -- one visit can't flood a page
  if (select count(*) from public.landing_page_interactions i where i.page_id = p_page_id and i.session_id = p_session) >= 2000 then return '{}'; end if;

  with ins as (
    insert into public.landing_page_interactions (page_id, session_id, event_id, contact_id, kind, detail, device, source, variant, ts)
    select p_page_id, p_session,
           case when e ->> 'eventId' ~ '^[A-Za-z0-9_-]{6,40}$' then e ->> 'eventId' end,
           p_contact_id, e ->> 'kind',
           jsonb_strip_nulls(jsonb_build_object(
             'componentId', case when e ->> 'componentId' ~ '^[A-Za-z0-9_-]{1,60}$' then e ->> 'componentId' end,
             'clipId', case when e ->> 'clipId' ~ '^[A-Za-z0-9_-]{1,40}$' then e ->> 'clipId' end,
             'experimentId', case when e ->> 'experimentId' ~ '^[A-Za-z0-9_-]{1,60}$' then e ->> 'experimentId' end,
             'revision', case when e ->> 'revision' ~ '^\d{1,6}$' then (e ->> 'revision')::int end,
             'value', case when e ->> 'value' ~ '^\d{1,5}(\.\d)?$' then least(86400, (e ->> 'value')::numeric) end,
             'from', case when e ->> 'from' ~ '^\d{1,5}(\.\d)?$' then least(86400, (e ->> 'from')::numeric) end,
             'to', case when e ->> 'to' ~ '^\d{1,5}(\.\d)?$' then least(86400, (e ->> 'to')::numeric) end)),
           case when e ->> 'device' in ('mobile', 'tablet', 'desktop') then e ->> 'device' end,
           case when e ->> 'source' ~ '^[A-Za-z0-9 _.:/@+-]{1,80}$' then e ->> 'source' end,
           case when e ->> 'variant' ~ '^[A-Za-z0-9_-]{1,40}$' then e ->> 'variant' end,
           now() - make_interval(secs => case when e ->> 'ago' ~ '^\d{1,7}$' then least(3600, (e ->> 'ago')::numeric / 1000.0) else 0 end)
      from jsonb_array_elements(p_events) as e
     where jsonb_typeof(e) = 'object'
       and e ->> 'kind' in (
         'view', 'play', 'progress_25', 'progress_50', 'progress_75', 'complete', 'cta_click', 'like',
         'watch', 'seek', 'cue_shown', 'cue_click', 'form_start', 'scroll_25', 'scroll_50', 'scroll_75', 'scroll_100',
         'booking_click', 'ab_exposure')
    on conflict (page_id, event_id) do nothing
    returning event_id
  )
  select coalesce(array_agg(event_id) filter (where event_id is not null), '{}') into v_ids from ins;
  return v_ids;
end;
$$;

revoke all on function public.record_page_interaction(text, text, jsonb, text) from public;
grant execute on function public.record_page_interaction(text, text, jsonb, text) to anon, authenticated, service_role;

-- ------------------------------------------------------------------ owner reads
create or replace function public.landing_page_interactions_for_owner_for(
  p_owner text, p_page_id text,
  p_since timestamptz default (now() - interval '30 days'), p_limit integer default 5000
)
returns table (event_id text, session_id text, contact_id text, kind text, detail jsonb, device text, source text, variant text, ts timestamptz)
language sql stable security definer set search_path = ''
as $$
  select i.event_id, i.session_id, i.contact_id, i.kind, i.detail, i.device, i.source, i.variant, i.ts
    from public.landing_page_interactions i
    join public.landing_pages p on p.id = i.page_id
   where i.page_id = p_page_id and p.clerk_user_id = p_owner and p_owner is not null
     and i.ts >= coalesce(p_since, now() - interval '30 days')
   order by i.ts asc, i.id asc
   limit greatest(1, least(coalesce(p_limit, 5000), 20000));
$$;

create or replace function public.landing_page_interactions_for_owner(
  p_page_id text,
  p_since timestamptz default (now() - interval '30 days'), p_limit integer default 5000
)
returns table (event_id text, session_id text, contact_id text, kind text, detail jsonb, device text, source text, variant text, ts timestamptz)
language sql stable security definer set search_path = ''
as $$
  select * from public.landing_page_interactions_for_owner_for((select auth.jwt() ->> 'sub'), p_page_id, p_since, p_limit);
$$;

revoke all on function public.landing_page_interactions_for_owner_for(text, text, timestamptz, integer) from public, anon, authenticated;
grant execute on function public.landing_page_interactions_for_owner_for(text, text, timestamptz, integer) to service_role;
revoke all on function public.landing_page_interactions_for_owner(text, timestamptz, integer) from public, anon;
grant execute on function public.landing_page_interactions_for_owner(text, timestamptz, integer) to authenticated;

-- ------------------------------------------------------------------ retention (optional, service role)
create or replace function public.prune_landing_page_interactions(p_days integer default 400)
returns bigint
language plpgsql
security definer
set search_path = ''
as $$
declare n bigint;
begin
  delete from public.landing_page_interactions where ts < now() - make_interval(days => greatest(30, coalesce(p_days, 400)));
  get diagnostics n = row_count;
  return n;
end;
$$;
revoke all on function public.prune_landing_page_interactions(integer) from public, anon, authenticated;
grant execute on function public.prune_landing_page_interactions(integer) to service_role;

-- ------------------------------------------------------------------ leads: de-duplication and attribution
alter table public.landing_page_leads add column if not exists submission_id text;
alter table public.landing_page_leads add column if not exists attribution jsonb;
alter table public.landing_page_leads add column if not exists repeat_count integer not null default 0;

alter table public.landing_page_leads drop constraint if exists landing_page_leads_submission_id_check;
alter table public.landing_page_leads add constraint landing_page_leads_submission_id_check
  check (submission_id is null or submission_id ~ '^[A-Za-z0-9_-]{8,40}$');
alter table public.landing_page_leads drop constraint if exists landing_page_leads_attribution_check;
alter table public.landing_page_leads add constraint landing_page_leads_attribution_check
  check (attribution is null or (jsonb_typeof(attribution) = 'object' and pg_column_size(attribution) <= 1024));

-- Not partial on purpose: NULL submission ids never collide, and ON CONFLICT (page_id, submission_id) can use it.
create unique index if not exists landing_page_leads_page_submission_uq on public.landing_page_leads (page_id, submission_id);
