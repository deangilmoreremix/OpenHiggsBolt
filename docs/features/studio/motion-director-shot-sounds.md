---
name: Motion Director sound inside the shots
area: studio
status: live
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt#PRNUM
route: Studio > Motion Director (every film with recipe shots)
code:
  - src/apps/motion-director/demosrc/_generated/shotHits.ts
  - src/apps/motion-director/lib/buildFilm.ts
---

## What it does
Sound now follows the action inside each recipe shot, not only the cuts and brand scenes (upstream video-shotcraft sound design 6.4). Each recipe's main actions (a landing, a slam, a fast fly-in, a shine, typing) are listed with their frame, read from its shot card and source: 140 of the 150 recipes have 1–3, 338 in all; slow ambient recipes have none. Each action gets a matching sound pinned by its peak to the frame where it plays on the timeline (after seams and the card's own speed). At most two per shot, none within 6 frames of another cue, and each kind alternates two samples that the seams never use. Every cue's level is also held so the file's peak stays at or under −1 dB, while quiet files are still lifted.

## Where in the app
Studio > Motion Director: build any film with recipe shots. The cues sit on the SFX track, labelled "Shot impact", "Shot whoosh", "Shot sparkle" or "Shot type", and can be moved or deleted in the Motion Workbench.

## Depends on
- `SHOT_HITS` (demosrc/_generated/shotHits.ts, hand-made, checked by tests) and `shotActionCues` / `cueVolume` in lib/buildFilm.ts.

## How to test
`npx vitest run src/apps/motion-director/__tests__/shotSounds.test.ts`
