---
name: Video Pages video replies and schedule window
area: studio
status: beta
added: 2026-12-16
pr: deangilmoreremix/openhiggsbolt#pending
route: Video Pages > page editor > "Video response request" section; Video Pages > page > Leads
code:
  - src/lib/landingPages/puck/videoResponse.jsx
  - src/lib/landingPages/videoResponse.js
  - src/lib/landingPages/server/videoReplies.js
  - src/lib/landingPages/server/scheduleColumns.js
  - src/apps/video-pages/VideoRepliesPanel.tsx
  - app/api/landing-pages/[id]/video-replies/route.ts
  - supabase/functions/video-response/index.ts
  - supabase/migrations/20261216120000_page_video_responses.sql
---

## What it does
A page owner can add a "Video response request" section. A visitor presses a button, records (or chooses) a short WebM or MP4 reply of 30 to 120 seconds, ticks a consent box and sends it. Nothing is recorded or sent before they press Start and tick the box. The owner sees the replies in the page's Leads tab under "Video replies" (play, download, mark seen, archive, delete), and a lead that sent a reply can earn points through the owner's own "Points for a video reply" scoring rule. The go-live and end times set in the Publish panel are also copied into the database (go_live_at, expires_at) so the database, the lead form and the reply upload all agree with the page.

## Where in the app
Video Pages > open a page > add "Video response request" (category "Visitor replies"). Replies: Video Pages > the page > Leads > Video replies.

## Depends on
- Edge function `video-response` (visitor upload; the only way a file reaches the private bucket) and `lead-capture` (now also refuses a page outside its window).
- Private storage bucket `page-video-responses` (50 MiB, video/webm and video/mp4, no storage policies).
- Table `landing_page_video_responses`; columns `landing_pages.go_live_at`, `expires_at`, `expired_message`, `expired_redirect_url` (migrations 20261216090000 and 20261216120000).
- Env: NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY (the page posts the upload to the edge function).

## How to test
Unit tests: `npx vitest run src/lib/landingPages/__tests__/videoResponse src/lib/landingPages/__tests__/serverVideoReplies.test.js src/lib/landingPages/__tests__/scheduleColumns.test.js src/apps/video-pages/__tests__/VideoRepliesPanel.test.tsx src/apps/video-pages/__tests__/LeadsVideoReply.test.tsx`. Manual: publish a page with the section, open it in a browser with a camera, record, send; then see it in Leads. Needs the bucket, the migrations and the deployed function first.
