---
name: Audio Studio
area: studio
status: live
added: 2026-06-08
pr: TBD
route: /studio/audio (alias slug music-studio)
code:
  - packages/studio/src/components/AudioStudio.jsx
---

## What it does
Audio generation with model selection, reference audio support, an audio player and history. The old `music-studio` link opens this tab.

## Where in the app
Studio tab "Audio Studio" at `/studio/audio`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
