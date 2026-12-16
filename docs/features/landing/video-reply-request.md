---
name: Video reply block - visitors record a video answer on a published page
area: landing
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#401
route: Video Pages > editor > Add section > Sections > "Video reply"; answers appear in Video Pages > Leads
code:
  - src/lib/landingPages/videoReply.js
  - src/lib/landingPages/puck/videoReply.jsx
  - src/lib/landingPages/puck/config.jsx
  - src/lib/landingPages/server/videoReply.js
  - app/api/landing-pages/[id]/response/route.ts
  - src/lib/landingPages/api.js
  - app/p/[slug]/PublicPage.tsx
  - src/apps/video-pages/LeadsTab.tsx
  - supabase/migrations/20261216000000_page_responses_bucket.sql
  - scripts/find-disconnected.mjs
  - scripts/e2e-video-pages/features-video-reply.cjs
  - scripts/e2e-video-pages/fake-supabase.cjs
  - src/styles/landing-pages/puck-pages.css
---

## What it does
A "Video reply" section for the Puck page editor. On the published page a visitor presses Record, answers with their own camera and microphone (up to the length you set, 10 seconds to 2 minutes), watches the recording back, and presses Send. The video is stored privately and the reply shows up as a lead in the Leads tab, with a Play button, the visitor's name and email (if you asked for them), and the personal link it came from. The existing lead alerts, CSV export and webhooks run as for any other lead.

Nothing is uploaded before Send. Where the browser cannot record (no camera API, or a page that is not https), the visitor can choose or take a video with their device instead. Only WebM and MP4 are accepted, up to 25 MB.

## Where in the app
Editor: Add section > Sections > Video reply (heading, instructions, button text, ask for name / email, longest reply). Leads tab: the reply column has "Play video reply"; the link it loads lasts ten minutes and is only given to the page's owner.

## Depends on
Native browser APIs only (getUserMedia, MediaRecorder, Blob, XMLHttpRequest for upload progress). Server: `POST /api/landing-pages/<id>/response` (public, published pages only, 4 per client per 10 minutes, type sniffed, size limited) and `GET` (owner only, signed link). Storage: private bucket `page-responses`, created by migration `20261216000000_page_responses_bucket.sql` (not applied by this change; apply it before publishing the block). No AI credits are used. Storage and bandwidth are your usual Supabase costs.

## How to test
`npx vitest run src/lib/landingPages/__tests__/videoReply.test.js src/lib/landingPages/__tests__/videoReplyBlock.test.jsx` and `bash scripts/e2e-video-pages/run.sh` (the `video-reply` spec uses Chromium's fake camera against the real route and a stand-in Supabase). Not yet run against real Supabase Storage or on a deployed page.
