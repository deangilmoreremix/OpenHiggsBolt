---
name: Video Outreach video upload limit and progress
area: studio
status: live
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Outreach > Record step (record, upload, or edit a video)
code:
  - apps/video-outreach/src/lib/outreach/uploadGuard.js
  - apps/video-outreach/src/lib/outreach/uploadStorage.js
  - apps/video-outreach/src/components/OutreachStudio.js
  - apps/video-outreach/src/lib/editor/uploadLimits.js
  - supabase/migrations/20261009120000_restore_uploads_bucket_mime_allowlist.sql
---

## What it does
A recorded, chosen or edited video is checked before it is uploaded. Over 50 MB, the studio says how big the video is in MB, what the limit is, and what to do (record shorter, compress, or lower the quality) instead of uploading and timing out. The same limit is used by the other upload paths (`UPLOAD_LIMITS.video`). The `uploads` storage bucket itself allows 100 MB per file, so the smaller 50 MB limit applies.

The upload shows progress ("42% (21.0 of 50.0 MB)"), can be cancelled ("Cancel upload" in the footer, or Stop in the full-screen editor), retries a dropped connection up to three times on its own, and after a failure or cancel shows a "Try again" button with the reason. The time allowed grows with the file (30 s plus the time at about 150 KB/s, from 60 s up to 15 min) instead of a fixed 60 s.

## Where in the app
Video Outreach > Record step: Record, Upload, and Apply edits.

## Depends on
The `uploads` bucket (file_size_limit 104857600 and its MIME allowlist, set by `20261009120000_restore_uploads_bucket_mime_allowlist.sql`), the Supabase storage REST endpoint (POST with XMLHttpRequest for progress), the Clerk session token for the `smartvideo/<owner>/` path.

## How to test
`npx vitest run tests/outreach/uploadGuard.vitest.test.ts`. No Chromium spec in `scripts/e2e-outreach` exercises file upload, so none was extended. Not verified against a live bucket.
