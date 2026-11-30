---
name: VFX Studio
area: studio
status: live
added: 2026-06-08
pr: TBD
route: /studio/vfx-studio (/vfx redirects here)
code:
  - src/apps/vfx-studio/VFXStudio.tsx
  - src/apps/vfx-studio/effectCatalog.ts
---

## What it does
Pick a VFX effect, add your media and generate. The catalog covers AI Effects, Motion Controls and VFX categories.

## Where in the app
Studio tab "VFX" at `/studio/vfx-studio`.

## Depends on
`/api/vfx/*` (generate, status, cancel, upload).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
