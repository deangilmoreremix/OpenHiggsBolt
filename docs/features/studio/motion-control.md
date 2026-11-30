---
name: Motion Control
area: studio
status: live
added: 2026-10-19
pr: TBD
route: /studio/motion-control
code:
  - packages/studio/src/components/MotionControlStudio.jsx
---

## What it does
Motion-control video generation: drive a subject with the movement from a reference clip. TBD: confirm models and inputs from the component.

## Where in the app
Studio tab "Motion Control" at `/studio/motion-control`. It stays mounted after the first visit, so a running generation keeps going and reports back while you use another studio.

## Depends on
MuAPI via `lib/muapi.js` with the user's own key (`ApiKeyModal`).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
