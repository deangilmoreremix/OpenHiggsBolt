---
name: Motion Director storyboard styleframes
area: studio
status: live
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt#PRNUM
route: Studio > Motion Director > storyboard (before "Make the film")
code:
  - src/apps/motion-director/lib/styleframes.ts
  - src/apps/motion-director/components/useFilmDirector.ts
  - src/apps/motion-director/components/FilmDirectorChat.tsx
---

## What it does
When the storyboard is shown, Motion Director renders still frames of the film itself: the middle of each of the storyboard's first three recipe shots, drawn with the site's own pictures for that scene, in the storyboard's colours and the film's motion voice (upstream video-shotcraft stages 1.4–1.6). The person judges the look from real frames before any video is made. A storyboard without recipe shots (for example Ink Press) still shows the chosen direction's brand-scene stills.

## Where in the app
Studio > Motion Director: send a prompt with a site URL and get to the storyboard. The stills appear under "Styleframes of your storyboard's first shots".

## Depends on
- `storyboardStyleframeProject` builds the stills' project with `planToProject`, `buildCatalogue` and `assignPictures`; `renderStoryboardStyleframes` renders them with the web renderer at 0.35 scale within 25 s.
- If rendering fails, the direction stills (`renderStyleframes`) are used.

## How to test
`npx vitest run src/apps/motion-director/__tests__/styleframes.test.ts`
