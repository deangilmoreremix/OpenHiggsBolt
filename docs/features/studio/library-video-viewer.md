---
name: Library video viewer and Edit video
area: studio
status: beta
added: 2026-12-27
pr: deangilmoreremix/OpenHiggsBolt#495
route: Library > click a video
code:
  - src/apps/library/LibraryViewer.jsx
  - src/apps/library/Library.jsx
  - packages/studio/src/editHandoff.js
---

## What it does
Click a video in the Library to watch it in the full player, with its prompt, actions and your other videos. **Edit video** opens it in an editor with the video already loaded.

## Where in the app
Library > click a video. Edit video lists AI Clipping, Video Studio, Lip Sync, Body Swap and Motion Control. SmartChat is left out until it saves work per signed-in user.

## Depends on
The saved generations list (`/api/generations`). The hand-off uses `sessionStorage` key `sv_edit_video`.

## How to test
`npx vitest run src/apps/library packages/studio/src/components/VideoStudioEditHandoff.test.jsx`. By hand: open a Library video, choose each editor, and check the video is loaded.
