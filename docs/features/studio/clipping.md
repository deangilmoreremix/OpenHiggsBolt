---
name: AI Clipping
area: studio
status: live
added: 2026-06-08
pr: TBD
route: /studio/clipping
code:
  - packages/studio/src/components/ClippingStudio.jsx
---

## What it does
Import or paste long-form media, set clip controls (aspect ratio, highlights) and generate clipped results, for example podcast or webinar highlights.

## Where in the app
Studio tab "AI Clipping" at `/studio/clipping`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
