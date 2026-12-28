---
name: Motion Director ClipCard (real footage as a card)
area: studio
status: live
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#405
route: go.smartvid.app > Motion Director > film (B-roll and attached videos); workbench > Library > ui-entrance > clipcard-looping
code:
  - src/apps/motion-director/cards/clip-card.tsx
  - src/apps/motion-director/lib/footage.ts
  - src/apps/motion-director/lib/buildFilm.ts
  - src/apps/motion-director/demosrc/ui-entrance/clipcard-looping/ClipCardLooping.tsx
  - src/apps/motion-director/lib/libraryExtras.ts
---

## What it does
Upstream video-shotcraft's ClipCard: real footage (stock B-roll, a video the user attaches) plays in a rounded card inside a camera move made for cards, the spotlight push-in or the neon-frame orbit, taken in turn so two pieces of footage never share a move. A clip shorter than its shot loops with a crossfade instead of freezing (the layers' opacity and sound add up to 1; the layer count follows the shot). Captions stay at least 32 px.

The workbench Library also has upstream's ClipCard demo (clipcard-looping), with its own small sample clip: a loop with sound, a loop after a trim, and a short shot inside a longer film. It is a footage card, so like upstream's workbench the director does not choose it as a shot.

## Where in the app
- Films: every B-roll scene and attached video.
- Workbench > Library > "UI entrance" > clipcard-looping (click adds it to the timeline).

## Depends on
- `@remotion/media` `Video` (the fit goes in its `objectFit` prop).
- `public/motion-studio/clips/clipcard-demo.mp4` (made for the demo, 2 s test pattern).

## How to test
- `npx vitest run src/apps/motion-director/__tests__/clipCard.test.tsx src/apps/motion-director/__tests__/clipCardRender.test.tsx src/apps/motion-director/__tests__/clipCardDemo.test.tsx`
- On production with the QA account: make the connections.com film with "Create without AI"; the B-roll scene plays as a card with the spotlight push-in. In the workbench Library, find clipcard-looping and hover it.
