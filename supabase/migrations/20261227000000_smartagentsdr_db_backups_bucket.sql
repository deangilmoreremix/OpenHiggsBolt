-- smartagentsdr_db_backups_bucket.sql — private storage for encrypted SmartAgentSDR PostgreSQL database backups
--
-- Stores encrypted PostgreSQL dumps only, server-side access only. Backups are written as signed URLs
-- minted by the service role; no public or user-facing read path exists for this bucket.
-- Bucket is PRIVATE: public = false, 100 MB per file, application/gzip or application/octet-stream only.
-- Additive and idempotent: on conflict (id) do update keeps public, file_size_limit and allowed_mime_types in sync.
-- Rollback: delete from storage.objects where bucket_id = 'smartagentsdr-go-db-backups'; delete from storage.buckets where id = 'smartagentsdr-go-db-backups';
-- ===========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('smartagentsdr-go-db-backups', 'smartagentsdr-go-db-backups', false, 104857600, array['application/gzip', 'application/octet-stream'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

-- Defense in depth: deny anon/authenticated reads on storage.objects for this bucket even if `public`
-- is ever flipped in the dashboard. The service role (used server-side only) bypasses these policies
-- and is the only path that can create signed URLs.
drop policy if exists "deny public read smartagentsdr db backups" on storage.objects;
create policy "deny public read smartagentsdr db backups"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id <> 'smartagentsdr-go-db-backups');
