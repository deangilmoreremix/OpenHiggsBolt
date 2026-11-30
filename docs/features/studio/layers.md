---
name: Layers Studio
area: studio
status: live
added: 2026-09-02
pr: TBD
route: /studio/layers
code:
  - packages/studio/src/components/LayersStudio.jsx
---

## What it does
Canvas editing for images: decompose an image into layers, remove the background, upscale, expand, edit regions and colour grade.

## Where in the app
Studio tab "Layers Studio" at `/studio/layers`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
