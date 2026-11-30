---
name: Image Studio
area: studio
status: live
added: 2026-06-08
pr: TBD
route: /studio/image
code:
  - packages/studio/src/components/ImageStudio.jsx
  - packages/studio/src/imageSizing.js
  - packages/studio/src/imageInputContracts.js
---

## What it does
AI image generation with multiple models, reference images, aspect ratio and resolution controls, plus generation history and upload history.

## Where in the app
Studio tab "Image Studio" at `/studio/image`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
