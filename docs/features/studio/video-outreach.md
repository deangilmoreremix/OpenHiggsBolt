---
name: Video Outreach
area: studio
status: live
added: 2026-12-02
pr: deangilmoreremix/OpenHiggsBolt
route: Studio tab bar > Video Outreach (/studio/video-outreach)
code:
  - src/apps/video-outreach/VideoOutreachStudio.tsx
  - src/lib/outreach/merge.ts
  - src/lib/outreach/server.ts
  - src/lib/outreach/api.ts
  - app/api/outreach/campaigns/route.ts
  - supabase/migrations/20261202000000_video_outreach.sql
---

## What it does
A studio for sending one video to a list of people, each with a message that uses their name and company. A campaign holds a video, a subject and message with merge tags ({{firstname}}, {{company}}, {{video_link}} ...) and recipients imported from a CSV. Each recipient row previews the finished message and opens it in the user's own mail app, copies it, or goes out through a mail-merge CSV export. Nothing is sent from the app itself. Status (draft, ready, sent, replied) is tracked per recipient.

## Where in the app
Studio tab bar > Video Outreach, after Smartvid Downloader. It is a studio inside this app (it used to be a link to smartvid.app).

## Depends on
`/api/outreach/campaigns` routes (Clerk sign-in), Supabase tables `outreach_campaigns` and `outreach_recipients` (service role only, RLS on with no policies), the shared media chooser from Video Pages for the video.

## How to test
Unit: `npx vitest run tests/outreach`. Manual: open /studio/video-outreach, New campaign, pick a video, import a CSV with an email column, check the preview and the Email button.
