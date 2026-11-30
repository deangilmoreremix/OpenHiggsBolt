---
name: Motion Director
area: studio
status: live
added: 2026-10-25
pr: TBD
route: /studio/motion-director (aliases motion-studio, motion-director)
code:
  - src/apps/motion-director/MotionStudio.tsx
  - src/apps/motion-studio/MotionStudio.tsx
---

## What it does
The ported Remotion motion workbench: describe a motion graphic, direct it with chat, edit it on a timeline and export. Both the `motion-studio` and `motion-director` links open this tab.

## Where in the app
Studio tab "Motion Director" at `/studio/motion-director`.

## Depends on
`/api/motion-studio/*` (capture, director, upload); see `src/apps/motion-director/NOTICE.md`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
