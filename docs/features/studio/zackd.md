---
name: Zack D Studio
area: studio
status: live
added: 2026-11-05
pr: TBD
route: /studio/zackd
code:
  - src/apps/zackd/ZackD.jsx
  - src/apps/zackd/finalCut.js
  - src/apps/zackd/finalCutPlan.js
---

## What it does
One question becomes a curiosity-loop script, then 3D character sheets, keyframes and Veo clips, then a final cut with optional voice, music and burned-in captions. You approve the script and can redo keyframes. Adapted from zack-d-films-ai-video-generator (MIT).

## Where in the app
Studio tab "Zack D Studio" at `/studio/zackd`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
Veo video generation; see `src/apps/zackd/NOTICE.md`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
