---
name: Video Outreach - Pages, Personalized images and Personalized thumbnails windows
area: studio
status: live
added: 2026-12-15
pr: deangilmoreremix/OpenHiggsBolt#0
route: Studio > Video Outreach > Record step toolbar (Pages, Personalized images, Personalized thumbnails)
code:
  - src/apps/video-outreach/VideoOutreachHostModals.tsx
  - src/lib/outreach/hostModalHooks.ts
  - apps/video-outreach/src/components/outreach/HostWindows.js
  - apps/video-outreach/src/lib/outreach/hostBridge.js
  - scripts/sync-video-outreach.mjs
---

## What it does
The Video Outreach toolbar opens the app's finished windows, not copies: the Video Pages window (all page designs, search and categories, the Puck editor, My pages), the Personalization window (business profile, logos, brand colours, website pictures) and the Thumbnail Designer (30 templates, play-button styles, quality checks, PNG / JPEG / WebP / animated GIF). The campaign video and the prospects go in; the saved page, a personalization result or a designed thumbnail comes back and is stored on the campaign.

## Where in the app
Studio > Video Outreach > open a video (Record step) > Pages / Personalized images / Personalized thumbnails. The Page step also has an "Open Video Pages" row. "Text overlays" keeps the studio's older quick panel.

## Depends on
Host window hooks `__ovOpenVideoPages`, `__ovOpenMyPages`, `__ovOpenPersonalization`, `__ovOpenThumbnailDesigner` (same-origin iframe). Existing Video Pages and personalization APIs; Supabase Storage `uploads` for finished pictures. `npm run check:video-outreach-sync` keeps the copied studio sources in step with remix-new-editor.

## How to test
`npx vitest run tests/outreach/bulk/hostModalHooks.vitest.test.ts`, then see `VIDEO_OUTREACH_INTEGRATION_REPAIR.md` for the browser run.
