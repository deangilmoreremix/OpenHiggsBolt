---
name: Video Pages button on the Video Outreach hub
area: studio
status: live
added: 2026-12-29
pr: deangilmoreremix/OpenHiggsBolt#pending
route: /studio/video-outreach > Videos
code:
  - apps/video-outreach/src/components/OutreachStudio.js
  - src/lib/outreach/hostModals.ts
---

## What it does
The Videos hub of Video Outreach now has a "Video Pages" button next to "Create Dynamic Video". It opens the same Video Pages window (all templates, the Puck editor, saved pages) without a prospect video, so a customer does not have to record or generate anything first. The video is chosen inside the window (media library, uploaded video or a link). A page needs a video or picture before it can be created.

## Where in the app
Studios > Video Outreach > Videos (the hub header).

## Depends on
The host bridge `window.__ovOpenVideoPages` (src/lib/outreach/hostModals.ts). The button only shows when the host offers it.

## How to test
Sign in, open Video Outreach, click Video Pages: the template chooser opens with "No video yet" and no credit is used.
