---
name: Motion Director stock B-roll
area: studio
status: live
added: 2026-12-13
pr: deangilmoreremix/OpenHiggsBolt#379
route: go.smartvid.app > Motion Director > storyboard (Stock B-roll panel, B-roll rows)
code:
  - src/apps/motion-director/lib/broll.ts
  - app/api/motion-studio/broll/route.ts
  - src/apps/motion-director/lib/filmPipeline.ts
  - src/apps/motion-director/lib/buildFilm.ts
  - src/apps/motion-director/cards/clip-card.tsx
  - src/apps/motion-director/lib/footage.ts
  - src/apps/motion-director/components/FilmDirectorChat.tsx
  - src/apps/motion-director/components/useFilmDirector.ts
---

## What it does
A film gets short stock video cutaways (2–3 s, from Pexels) between the site's own shots, picked from words that describe the business (for an IT support company: "it support office", "team meeting office"). The site's pages still lead the film: at most one cutaway per 15 seconds, never the first or last scene, never two in a row, and never in place of a scene that shows the site. The film keeps its length: a cutaway's seconds come from slack in the title cards and the brand scenes (a recipe always plays its whole tuned motion), and a film with no slack stays without. On the storyboard each cutaway shows its poster (it plays on hover), its search words and its author, with Swap (the next clip for the same words) and Remove buttons; "B-roll on / off" adds or removes them all. Each clip plays as upstream video-shotcraft's ClipCard: the footage in a rounded card inside a camera move made for cards, the spotlight push-in for the first piece of footage and the neon-frame orbit for the next (they take turns, so one move is not used twice in a row). Videos the user attaches play the same way. A clip shorter than its shot loops with a crossfade instead of freezing. The clips are muted under the film's music, carry the scene's caption (at least 32 px), and cut in and out without a seam overlay. The film notes and the downloaded Remotion project's README credit each clip.

"No stock footage" (or "no B-roll") in the prompt turns it off. If Pexels finds nothing or does not answer, that scene shows the site's own page instead, and the chat says so.

## Where in the app
go.smartvid.app > Motion Director > send a prompt > the storyboard: the "Stock B-roll" panel above the styleframes, and "Stock B-roll" rows in the scene list.

## Depends on
- `POST /api/motion-studio/broll` (signed in, SmartVideo GO entitlement, 60 requests per 10 minutes): searches Pexels with the server key `PEXELS_API_KEY`, keeps clips 4–20 s long, picks the mp4 nearest 1280 wide (720 for portrait or square films), at most 25 MB, and copies it to the public `uploads` bucket under `smartvideo/<user>/motion-broll/pexels-<id>-<width>.mp4` (a copy made earlier is reused).
- The AI director may choose `brand/broll` itself, with its search words in the scene's `asset`; the same placement rules then apply.

## How to test
- `npx vitest run src/apps/motion-director/__tests__/broll.test.ts src/apps/motion-director/__tests__/clipCard.test.tsx src/apps/motion-director/__tests__/brollPipeline.test.ts tests/motion-studio-broll.vitest.test.ts`
- On production with the QA account: "create a 30 second video for https://www.connections.com/ for a promo video", press "Create without AI". The storyboard shows up to two Stock B-roll rows with posters; Swap changes the clip; the built film plays each clip as a card (spotlight push-in) between the site's shots.
