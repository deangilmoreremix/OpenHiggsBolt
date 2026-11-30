---
name: Video Studio
area: studio
status: live
added: 2026-06-08
pr: TBD
route: /studio/video
code:
  - packages/studio/src/components/VideoStudio.jsx
  - packages/studio/src/components/VideoModelControls.jsx
  - packages/studio/src/groupedVideoRegistry.js
---

## What it does
Text-to-video and image-to-video with first/last frame control, multiple references, motion controls, extend and edit workflows, and model/provider browsing.

## Where in the app
Studio tab "Video Studio" at `/studio/video`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`). Model registries in `packages/studio/src` (kling, ltx, alibaba, happyHorse, grouped video).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
