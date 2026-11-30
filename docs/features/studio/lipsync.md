---
name: Lip Sync
area: studio
status: live
added: 2026-06-08
pr: TBD
route: /studio/lipsync
code:
  - packages/studio/src/components/LipSyncStudio.jsx
---

## What it does
Lip sync from a portrait image or an existing video plus audio, with model selection, resolution settings and a generation history.

## Where in the app
Studio tab "Lip Sync" at `/studio/lipsync`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
