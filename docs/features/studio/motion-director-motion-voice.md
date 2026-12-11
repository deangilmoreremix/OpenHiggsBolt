---
name: Motion Director motion voice
area: studio
status: live
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt#PRNUM
route: Studio > Motion Director (every film made from a site)
code:
  - src/apps/motion-director/cards/motionTokens.ts
  - src/apps/motion-director/lib/motionPreset.ts
  - src/apps/motion-director/cards/brand-scenes.tsx
  - src/apps/motion-director/cards/inkpress/title-card.tsx
  - src/apps/motion-director/lib/seams.ts
  - src/apps/motion-director/lib/buildFilm.ts
---

## What it does
Each film has one motion voice (steady, refined, bold, playful, calm or friendly), picked from the site's words and accent colour (upstream video-shotcraft stage 1.3). The voice now sets how the scenes the product draws itself move: the entrance easing and length, and how far things pop past their size, in the brand scenes (URL scan, hub, feature zoom, gallery, logo reveal), the title cards and the generic seams (wipe, push, iris, line, dip, leak, barn, portal). Recipe shots keep their own tuned timing, as upstream requires, and so do the seams whose curves come from their cards (flash, whip, window, ink, glitch).

## Where in the app
Studio > Motion Director: make a film from a site URL. The brand scenes, title cards and seams move with the voice; the voice also shows in the brand-scene card settings in the Motion Workbench ("Motion voice").

## Depends on
- `pickMotionPreset` (lib/motionPreset.ts) picks the voice; `buildFilmProject` passes it to `planToProject` as `motion`, which puts `motion` on those clips' props.
- A project without a voice renders exactly as before.

## How to test
`npx vitest run src/apps/motion-director/__tests__/motionTokens.test.ts`
