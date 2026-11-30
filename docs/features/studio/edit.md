---
name: Edit Studio
area: studio
status: live
added: 2026-11-03
pr: TBD
route: /studio/edit
code:
  - packages/studio/src/components/edit/EditStudio.jsx
  - packages/studio/src/components/edit/EditToolPlayground.jsx
  - packages/studio/src/editTools.js
  - packages/studio/src/editToolRunner.js
---

## What it does
A grid of edit tool cards, each opening its own playground. Tools defined in `editTools.js` include AI Image Generator, Image Upscale, Background Remover, Watermark Remover, Face Swap, Product Shot, AI Image Editor, AI Video Editor, Motion Controls, AI Audio & Music and Anime Generator. TBD: confirm the full list of 19 entries and which are shown.

## Where in the app
Studio tab "Edit" at `/studio/edit`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`). `editToolRunner.js` runs the selected tool.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
