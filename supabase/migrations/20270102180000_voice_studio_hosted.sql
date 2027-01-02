-- Voice Studio, hosted (docs/features/studio/voice-studio.md). Additive: builds on 20260929000000_voice_studio_schema and
-- 20261010000000_voice_schema_reconcile. Both SmartVideo apps use these tables; `app` keeps their customers apart (each app has its own
-- Clerk instance). Only the apps' server functions (service role) read or write them.

alter table public.voice_profiles
  add column if not exists app text not null default 'go',
  add column if not exists reference_path text,
  add column if not exists reference_name text,
  add column if not exists personality text,
  add column if not exists design_recipe jsonb,
  add column if not exists consent_at timestamptz;

alter table public.voice_jobs
  add column if not exists app text not null default 'go',
  add column if not exists engine text,
  add column if not exists characters integer not null default 0,
  add column if not exists audio_seconds numeric,
  add column if not exists gpu_seconds numeric,
  add column if not exists started_at timestamptz,
  add column if not exists heartbeat_at timestamptz;

alter table public.voice_generations
  add column if not exists app text not null default 'go',
  add column if not exists mode text,
  add column if not exists instruct text,
  add column if not exists design_recipe jsonb;

create index if not exists voice_profiles_owner_idx on public.voice_profiles (app, clerk_user_id, created_at desc);
create index if not exists voice_generations_owner_idx on public.voice_generations (app, clerk_user_id, created_at desc);
create index if not exists voice_jobs_owner_idx on public.voice_jobs (app, clerk_user_id, created_at desc);

-- One transaction per customer at a time, so two quick clicks cannot both pass the limits.
-- Returns the new job id, or why it was refused: 'busy' (this customer's limit), 'daily', or 'full' (everyone's queue).
create or replace function public.voice_enqueue_job(
  p_app text, p_user text, p_type text, p_engine text, p_input jsonb, p_characters integer,
  p_max_active integer, p_max_daily_characters integer, p_max_queue integer
) returns table (job_id text, refused text)
language plpgsql security definer set search_path = '' as $$
declare v_id text;
begin
  perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('voice:' || p_app || ':' || p_user, 0));

  -- Abandoned work must not block the customer: the worker reports every 10 seconds while it runs.
  update public.voice_jobs set status = 'failed', error = 'This took too long to start or stopped responding. Try again.',
         finished_at = now(), updated_at = now()
   where app = p_app and clerk_user_id = p_user
     and ((status = 'running' and heartbeat_at < now() - interval '5 minutes')
       or (status = 'pending' and created_at < now() - interval '45 minutes'));

  if (select count(*) from public.voice_jobs j where j.app = p_app and j.clerk_user_id = p_user
        and j.status in ('pending', 'running')) >= p_max_active then
    return query select null::text, 'busy'; return;
  end if;
  -- Anything that reached the GPU counts, so cancelling part-way does not give the allowance back.
  if (select coalesce(sum(j.characters), 0) from public.voice_jobs j where j.app = p_app and j.clerk_user_id = p_user
        and j.created_at > now() - interval '1 day' and (j.status in ('pending', 'running', 'done') or j.started_at is not null)) + p_characters > p_max_daily_characters then
    return query select null::text, 'daily'; return;
  end if;
  if (select count(*) from public.voice_jobs j where j.status in ('pending', 'running')
        and j.created_at > now() - interval '45 minutes') >= p_max_queue then
    return query select null::text, 'full'; return;
  end if;

  insert into public.voice_jobs (app, clerk_user_id, type, engine, input, characters, status)
  values (p_app, p_user, p_type, p_engine, p_input, p_characters, 'pending') returning id into v_id;
  return query select v_id, null::text;
end $$;

revoke all on function public.voice_enqueue_job(text, text, text, text, jsonb, integer, integer, integer, integer) from public, anon, authenticated;
grant execute on function public.voice_enqueue_job(text, text, text, text, jsonb, integer, integer, integer, integer) to service_role;

-- The private buckets already exist and are empty; give them the limits the studio promises.
update storage.buckets set file_size_limit = 31457280,
  allowed_mime_types = array['audio/wav','audio/mpeg','audio/mp4','audio/aac','audio/ogg','audio/flac','audio/webm','video/mp4','video/webm']
 where id = 'voice-reference-audio' and public = false;
update storage.buckets set file_size_limit = 262144000, allowed_mime_types = array['audio/wav']
 where id = 'voice-generated-speech' and public = false;
