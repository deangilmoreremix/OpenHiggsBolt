---
name: Cinema Studio
area: studio
status: live
added: 2026-06-08
pr: TBD
route: /studio/cinema
code:
  - packages/studio/src/components/CinemaStudio.jsx
  - src/apps/cinema/Cinema.tsx
  - src/components/CameraControls.js
---

## What it does
Camera-production controls for cinematic shots, including camera, lens, focal length and aperture settings.

## Where in the app
Studio tab "Cinema Studio" at `/studio/cinema`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
