-- ===========================================================================
-- 20261228010000_landing_page_hardening.sql
--
-- NOT APPLIED — requires owner approval; apply to the shared project once.
--
-- The production database (project bzxohkrxcwodllketcpz) is SHARED by OpenHiggsBolt (OHB) and remix-new-editor (remix).
-- Apply this file ONCE, to that project, after review. It is idempotent (safe to run twice). It is canonical for both
-- repositories: copy it unchanged into remix's supabase/migrations/ when it is applied, so a fresh database gets the same result.
-- The OHB code does not depend on it (everything below is defence in depth), and it is NOT in supabase/migrations/ on purpose.
--
-- WHAT IT CHANGES (each section is separate, so one can be commented out without touching the others)
--   1  record_page_event: the anon (browser) function no longer accepts 'lead'. Lead counts must come from the server path.
--      A replacement trigger on video_leads writes the 'lead' event from the service-role insert that remix's lead-capture does,
--      so remix's lead counters keep counting (see "remix lead flow" below).
--   2  record_page_event, landing_page_record_event, record_page_interaction, record_page_heat: honour private visibility
--      (config.publish.visibility = 'private'), like the app layer (pageAcceptsVisitors) and the read policy do.
--      landing_page_is_live() alone does not look at it.
--   3  revoke anon EXECUTE on page_stats(text) and page_events_by_contact(text) (counts for ANY page id).
--   4  landing_pages / landing_page_contacts: drop the anon grants nothing needs.
--   5  retention: prune_landing_page_interactions(400) must be scheduled (comment only, no cron created here).
--
-- VERIFIED CODE PATHS (grep in BOTH repositories on 2026-12-28; the full list is in README.md next to this file)
--   anon record_page_event      remix src/lib/landingPages/client.js recordPageEvent, called by src/pages/VideoPage.jsx track(kind);
--                               kinds sent: view play progress_* complete cta_click like form_start form_submit ab_view_a/b ab_cta_a/b
--                               AND 'lead' (VideoPage.jsx line ~148: track('lead') after a successful submit).  OHB: only the unused
--                               apps/video-outreach/src/lib/landingPages/client.js helper (its kind list no longer has 'lead').
--   anon record_page_interaction / record_page_heat   remix client.js (recordPageInteraction, recordPageHeat) and the OHB studio
--                               sub-app client (heat); the OHB Next.js app writes them through the service role instead.
--   page_stats / page_events_by_contact   remix client.js fetchPageStats / fetchContactStats, called only by the owner panels
--                               (LandingPagesStudio, leadsPanel, heatPanel, contactsPanel) with the Clerk-authenticated client.
--                               OHB: no caller (its server uses landing_page_stats / landing_page_events_by_contact, service role).
--   anon landing_pages SELECT   remix fetchPublicPage + netlify/edge-functions/page-meta.js; OHB apps/video-outreach client.js fetchPublicPage.
--   landing_page_contacts       owner panels (authenticated client) and security definer RPC landing_page_contact_tokens; no anon table read.
--
-- remix lead flow (read this before applying section 1)
--   remix src/pages/VideoPage.jsx calls track('lead') in the browser after lead-capture answers ok, which reaches the anon
--   record_page_event. Dropping 'lead' for anon would make remix's page_stats().leads and page_events_by_contact().leads stay at 0
--   for NEW leads. Section 1b therefore adds an AFTER INSERT trigger on public.video_leads (the table lead-capture writes with the
--   service role, only for landing-page rows: source.landingPage = 'true', preview = false) that inserts the same 'lead' row into
--   landing_page_events. Repeat sign-ups that lead-capture drops as duplicates insert no video_leads row, so they are not counted
--   twice. The browser's own track('lead') then becomes a harmless no-op; remix may delete it at its leisure.
--   If you do NOT want the trigger, comment out 1b: the forged-lead hole is closed either way, remix just loses its lead counter.
--
-- WHAT BREAKS IF A CODE PATH WAS MISSED (and the one-line undo is in ROLLBACK at the bottom)
--   1  Something that sends kind 'lead' to the anon record_page_event now records nothing and gets no error (the function returns).
--      Only the lead counters read from landing_page_events are affected, never the lead rows themselves (video_leads,
--      landing_page_leads), delivery, e-mail alerts or webhooks.
--   2  Events, interactions and heat samples for a page whose config.publish.visibility is 'private' are no longer stored when sent
--      by anon. The page is not readable by anon anyway (policy "Anyone reads published landing pages"), so only a deliberate
--      direct RPC call is affected. If someone previews a private page as the owner and expects their own views to count: they
--      never did (the app ignores the owner's own events).
--   3  A caller holding only the anon key that reads page_stats / page_events_by_contact now gets 'permission denied for function'.
--      The owner panels use the signed-in client and keep working. If a panel is opened while the Clerk session has expired it
--      falls back to the anon role and shows zero counts (its fetch is wrapped in .catch) until sign-in is renewed.
--   4  An owner whose Supabase requests arrive with the anon role (a Clerk token without role = authenticated) would lose
--      the ability to write pages/contacts. Evidence that this is not the case: page_funnel_stats and landing_page_form_settings
--      are already authenticated-only in production and the owner panels use them. Still the riskiest section: run the
--      verification query 6, then open My pages and a contacts list once as an owner before closing the change window.
--      Section 4 is separate; comment it out first if an owner panel stops loading.
--
-- DEPENDS ON: 20261216090000 (landing_page_is_live, go_live_at, expires_at), 20261216100000 (form funnel / ab kinds),
--   20261227010000 (landing_page_is_private; also re-created below so this file stands alone), 20260730 (rate limiter, untouched).
--   record_page_interaction and record_page_heat are re-created from the repository copy in 20261216090000: run query 7 first and
--   diff against production (pg_get_functiondef) if either was changed by hand.
-- ===========================================================================

begin;

-- ---------------------------------------------------------------- 0. helpers (additive)
create or replace function public.landing_page_is_private(p_config jsonb)
returns boolean
language sql
immutable
set search_path to ''
as $function$
  select coalesce(case when jsonb_typeof(p_config) = 'object' then p_config #>> '{publish,visibility}' end, 'public') = 'private';
$function$;

-- One definition of "this page takes visitor writes": published, inside its schedule, and not private.
create or replace function public.landing_page_accepts_visitors(p_page_id text)
returns boolean
language sql
stable
security definer
set search_path to ''
as $function$
  select exists (
    select 1 from public.landing_pages p
     where p.id = p_page_id
       and public.landing_page_is_live(p.published, p.go_live_at, p.expires_at)
       and not public.landing_page_is_private(p.config)
  );
$function$;
revoke all on function public.landing_page_accepts_visitors(text) from public, anon, authenticated;
grant execute on function public.landing_page_accepts_visitors(text) to service_role;

-- ---------------------------------------------------------------- 1. record_page_event: no 'lead' for anon; 2. private pages
-- Kinds kept: every kind the remix browser sends (20261216100000) except 'lead'. Same signature, same grants as production.
create or replace function public.record_page_event(page_id text, kind text, contact_id text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if kind not in ('view', 'play', 'progress_25', 'progress_50', 'progress_75', 'complete', 'cta_click', 'like',
                  'form_start', 'form_submit', 'ab_view_a', 'ab_view_b', 'ab_cta_a', 'ab_cta_b') then return; end if;
  if contact_id is not null and contact_id !~ '^[A-Za-z0-9_-]{1,80}$' then contact_id := null; end if;
  if not public.landing_page_accepts_visitors(record_page_event.page_id) then return; end if;
  insert into public.landing_page_events (page_id, contact_id, kind)
  values (record_page_event.page_id, record_page_event.contact_id, record_page_event.kind);
  if kind = 'view' then
    update public.landing_pages set view_count = view_count + 1 where id = record_page_event.page_id;
  end if;
end;
$function$;
revoke all on function public.record_page_event(text, text, text) from public;
grant execute on function public.record_page_event(text, text, text) to anon, authenticated;

-- 1b. the server-side replacement for remix's browser 'lead' event (see header). Only where video_leads exists.
do $do$
begin
  if to_regclass('public.video_leads') is null or to_regclass('public.landing_page_events') is null then return; end if;
  execute $f$
    create or replace function public._on_video_lead_event()
    returns trigger
    language plpgsql
    security definer
    set search_path to ''
    as $body$
    declare v_contact text;
    begin
      begin
        if coalesce(new.preview, false) or coalesce(new.source ->> 'landingPage', 'false') <> 'true' or new.project_id is null then return new; end if;
        v_contact := new.source ->> 'contactId';
        if v_contact is not null and not exists (
          select 1 from public.landing_page_contacts c where c.id = v_contact and c.page_id = new.project_id
        ) then v_contact := null; end if;
        insert into public.landing_page_events (page_id, contact_id, kind)
        select p.id, v_contact, 'lead' from public.landing_pages p where p.id = new.project_id;
      exception when others then
        null; -- a counter problem must never block saving the lead
      end;
      return new;
    end;
    $body$
  $f$;
  execute 'revoke all on function public._on_video_lead_event() from public, anon, authenticated';
  execute 'drop trigger if exists video_leads_landing_event on public.video_leads';
  execute 'create trigger video_leads_landing_event after insert on public.video_leads for each row execute function public._on_video_lead_event()';
end
$do$;

-- ---------------------------------------------------------------- 2. the other record functions: private pages
-- OHB server path (service role only). Still accepts 'lead': this is the legitimate lead counter.
create or replace function public.landing_page_record_event(p_page_id text, p_kind text, p_contact_id text default null)
returns void
language plpgsql
security definer
set search_path to 'public', 'pg_temp'
as $function$
begin
  if p_kind not in ('view', 'play', 'progress_25', 'progress_50', 'progress_75', 'complete', 'cta_click', 'lead', 'like') then return; end if;
  if p_contact_id is not null and p_contact_id !~ '^[A-Za-z0-9_-]{1,80}$' then p_contact_id := null; end if;
  if not public.landing_page_accepts_visitors(p_page_id) then return; end if;
  insert into public.landing_page_events (page_id, contact_id, kind) values (p_page_id, p_contact_id, p_kind);
  if p_kind = 'view' then
    update public.landing_pages set view_count = view_count + 1 where id = p_page_id;
  end if;
end;
$function$;

create or replace function public.record_page_interaction(p_page_id text, p_session text, p_events jsonb, p_contact_id text default null)
returns text[]
language plpgsql
security definer
set search_path to ''
as $function$
declare
  v_ids text[];
begin
  if p_session is null or p_session !~ '^[A-Za-z0-9_-]{6,40}$' then return '{}'; end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) = 0 or jsonb_array_length(p_events) > 20 then return '{}'; end if;
  if p_contact_id is not null and p_contact_id !~ '^[A-Za-z0-9_-]{1,80}$' then p_contact_id := null; end if;
  if not public.landing_page_accepts_visitors(p_page_id) then return '{}'; end if;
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
$function$;
revoke all on function public.record_page_interaction(text, text, jsonb, text) from public;
grant execute on function public.record_page_interaction(text, text, jsonb, text) to anon, authenticated, service_role;

create or replace function public.record_page_heat(p_page_id text, p_session text, p_events jsonb, p_contact_id text default null)
returns void
language plpgsql
security definer
set search_path to ''
as $function$
begin
  if p_session is null or p_session !~ '^[A-Za-z0-9_-]{8,40}$' then return; end if;
  if p_events is null or jsonb_typeof(p_events) <> 'array' or jsonb_array_length(p_events) = 0 or jsonb_array_length(p_events) > 40 then return; end if;
  if p_contact_id is not null and p_contact_id !~ '^[A-Za-z0-9_-]{1,80}$' then p_contact_id := null; end if;
  if not public.landing_page_accepts_visitors(p_page_id) then return; end if;
  if (select count(*) from public.landing_page_heat h where h.page_id = p_page_id and h.session = p_session) >= 3000 then return; end if;

  insert into public.landing_page_heat (page_id, contact_id, session, type, viewport, x, y, depth, sec, cta)
  select p_page_id, p_contact_id, p_session, e ->> 't',
         case when e ->> 'vp' in ('mobile', 'tablet', 'desktop') then e ->> 'vp' else 'desktop' end,
         case when e ->> 't' = 'click' and e ->> 'x' ~ '^\d{1,4}$' then least(1000, (e ->> 'x')::int) end,
         case when e ->> 't' = 'click' and e ->> 'y' ~ '^\d{1,4}$' then least(1000, (e ->> 'y')::int) end,
         case when e ->> 't' = 'scroll' and e ->> 'd' ~ '^\d{1,3}$' then least(100, (e ->> 'd')::int) end,
         case when e ->> 't' = 'watch' and e ->> 's' ~ '^\d{1,5}$' then least(86400, (e ->> 's')::int) end,
         case when e ->> 't' = 'click' and e ->> 'c' ~ '^[A-Za-z0-9 _.-]{1,80}$' then e ->> 'c' end
    from jsonb_array_elements(p_events) as e
   where jsonb_typeof(e) = 'object'
     and e ->> 't' in ('click', 'scroll', 'watch')
     and (
       (e ->> 't' = 'click' and e ->> 'x' ~ '^\d{1,4}$' and e ->> 'y' ~ '^\d{1,4}$')
       or (e ->> 't' = 'scroll' and e ->> 'd' ~ '^\d{1,3}$')
       or (e ->> 't' = 'watch' and e ->> 's' ~ '^\d{1,5}$')
     );
end;
$function$;
revoke all on function public.record_page_heat(text, text, jsonb, text) from public;
grant execute on function public.record_page_heat(text, text, jsonb, text) to anon, authenticated, service_role;

-- ---------------------------------------------------------------- 3. aggregate functions: not for anonymous callers
do $do$
begin
  if to_regprocedure('public.page_stats(text)') is not null then
    execute 'revoke execute on function public.page_stats(text) from public, anon';
    execute 'grant execute on function public.page_stats(text) to authenticated, service_role';
  end if;
  if to_regprocedure('public.page_events_by_contact(text)') is not null then
    execute 'revoke execute on function public.page_events_by_contact(text) from public, anon';
    execute 'grant execute on function public.page_events_by_contact(text) to authenticated, service_role';
  end if;
end
$do$;
-- Not changed here (note): an authenticated user can still call these two with ANY page id (counts only, no personal data).
-- The proper fix is the page_funnel_stats pattern (security invoker, so the owner-read policy decides); it needs the production
-- body of both functions, so it is left as a follow-up.

-- ---------------------------------------------------------------- 4. table grants: only what RLS policies and public pages use
do $do$
begin
  if to_regclass('public.landing_pages') is not null then
    -- anon keeps SELECT: the public page read (RLS policy "Anyone reads published landing pages") and the edge page-meta function.
    execute 'revoke insert, update, delete, truncate, references, trigger on public.landing_pages from anon';
    execute 'revoke truncate, references, trigger on public.landing_pages from authenticated';
  end if;
  if to_regclass('public.landing_page_contacts') is not null then
    -- public personal-link values come only through the security definer function landing_page_contact_tokens(page_id, contact_id).
    execute 'revoke all on public.landing_page_contacts from anon';
    execute 'revoke truncate, references, trigger on public.landing_page_contacts from authenticated';
  end if;
end
$do$;

-- ---------------------------------------------------------------- 5. retention (comment only; no job is created here)
-- prune_landing_page_interactions(p_days) exists (service role only) and nothing calls it. Schedule it once a day, for example
-- with pg_cron (Dashboard > Database > Extensions > pg_cron), or from a Supabase scheduled function using the service role:
--   select cron.schedule('prune-landing-page-interactions', '17 3 * * *', $$select public.prune_landing_page_interactions(400)$$);
-- (the function keeps at least 30 days whatever number is passed). Also schedule the rate limiter's own cleanup if not yet:
--   select cron.schedule('rate-limit-cleanup', '47 3 * * *', $$select public.rate_limit_cleanup(24)$$);

commit;

-- ===========================================================================
-- ROLLBACK (exact SQL; run as one transaction. Each block undoes one section.)
-- ===========================================================================
-- begin;
-- -- 4 table grants
-- grant select, insert, update, delete on public.landing_pages to anon, authenticated;
-- grant select, insert, update, delete on public.landing_page_contacts to anon, authenticated;
-- -- 3 aggregate functions
-- grant execute on function public.page_stats(text) to anon, authenticated;
-- grant execute on function public.page_events_by_contact(text) to anon, authenticated;
-- -- 1b lead trigger
-- drop trigger if exists video_leads_landing_event on public.video_leads;
-- drop function if exists public._on_video_lead_event();
-- -- 1 / 2: put the repository versions back (20261216100000 for record_page_event, 20261216090000 for the others), i.e. re-run:
-- --   create or replace function public.record_page_event(...)           from remix 20261216100000_page_form_funnel_ab_events.sql
-- --   create or replace function public.landing_page_record_event(...)   from 20261216090000_landing_page_schedule_expiry.sql
-- --   create or replace function public.record_page_interaction(...)     from 20261216090000_landing_page_schedule_expiry.sql
-- --   create or replace function public.record_page_heat(...)            from 20261216090000_landing_page_schedule_expiry.sql
-- -- (or restore the definitions saved by verification query 7 before applying).
-- drop function if exists public.landing_page_accepts_visitors(text);   -- only after the four functions above are restored
-- -- landing_page_is_private(jsonb) is left in place: the read policy of 20261227010000 uses it.
-- commit;

-- ===========================================================================
-- VERIFICATION QUERIES (read-only; run in the SQL editor; "expected" is after applying)
-- ===========================================================================
-- 1. anon cannot record 'lead' (expect 0 new rows; replace <live public page id>):
--      set local role anon; select public.record_page_event('<id>', 'lead', null); reset role;
--      select count(*) from public.landing_page_events where page_id = '<id>' and kind = 'lead' and created_at > now() - interval '1 minute';
-- 2. anon still records the kinds remix uses (expect 1 row):
--      set local role anon; select public.record_page_event('<id>', 'form_submit', null); reset role;
--      select count(*) from public.landing_page_events where page_id = '<id>' and kind = 'form_submit' and created_at > now() - interval '1 minute';
-- 3. a private page records nothing from anon (set config.publish.visibility = 'private' on a TEST page first; expect 0):
--      set local role anon; select public.record_page_event('<private id>', 'view', null); reset role;
--      select public.landing_page_accepts_visitors('<private id>');   -- false
-- 4. lead trigger present and the function is not callable by anon:
--      select tgname from pg_trigger where tgrelid = 'public.video_leads'::regclass and tgname = 'video_leads_landing_event';
--      select has_function_privilege('anon', 'public._on_video_lead_event()', 'execute');          -- false
-- 5. aggregates closed to anon, open to authenticated:
--      select has_function_privilege('anon', 'public.page_stats(text)', 'execute'),                -- false
--             has_function_privilege('authenticated', 'public.page_stats(text)', 'execute'),       -- true
--             has_function_privilege('anon', 'public.page_events_by_contact(text)', 'execute'),    -- false
--             has_function_privilege('authenticated', 'public.page_events_by_contact(text)', 'execute');  -- true
-- 6. table grants (anon: landing_pages SELECT only; landing_page_contacts none):
--      select grantee, table_name, string_agg(privilege_type, ', ' order by privilege_type)
--        from information_schema.role_table_grants
--       where table_schema = 'public' and table_name in ('landing_pages', 'landing_page_contacts') and grantee in ('anon', 'authenticated')
--       group by 1, 2 order by 2, 1;
--    Then, signed in as an owner: open My pages, a contacts list and Analytics once (they must still load).
-- 7. BEFORE applying, save the current definitions to diff against this file:
--      select p.proname, pg_get_functiondef(p.oid) from pg_proc p join pg_namespace n on n.oid = p.pronamespace
--       where n.nspname = 'public' and p.proname in ('record_page_event', 'landing_page_record_event', 'record_page_interaction', 'record_page_heat');
-- 8. the live read policy and the other grants are unchanged:
--      select policyname, roles from pg_policies where schemaname = 'public' and tablename in ('landing_pages', 'landing_page_contacts') order by 1;
-- 9. retention job exists once scheduled:   select jobname, schedule from cron.job where jobname like 'prune-landing%';
