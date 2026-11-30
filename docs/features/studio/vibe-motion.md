---
name: Vibe Motion
area: studio
status: live
added: 2026-06-08
pr: TBD
route: /studio/vibe-motion
code:
  - packages/studio/src/components/VibeMotionStudio.jsx
---

## What it does
Create or generate motion graphics, and edit or remix them. TBD: confirm the supported motion styles.

## Where in the app
Studio tab "Vibe Motion" at `/studio/vibe-motion`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
