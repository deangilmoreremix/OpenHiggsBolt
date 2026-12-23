-- ===========================================================================
-- page_responses_bucket.sql — private storage for video replies recorded by visitors of a published page
--
-- Additive and idempotent. The bucket is PRIVATE with no storage policies: files are written and signed only by the server
-- with the service role (app/api/landing-pages/[id]/response), one folder per page. 25 MB per file, WebM or MP4 only.
-- Rollback:  delete from storage.objects where bucket_id = 'page-responses';  delete from storage.buckets where id = 'page-responses';
-- ===========================================================================
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values ('page-responses', 'page-responses', false, 26214400, array['video/webm', 'video/mp4'])
on conflict (id) do update
  set public = false, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;
