---
name: Motion Director Freesound sounds
area: studio
status: live
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#411
route: go.smartvid.app > Motion Director > storyboard or finished film (Sound effects panel)
code:
  - src/server/freesound.ts
  - app/api/motion-studio/sfx/route.ts
  - src/apps/motion-director/lib/freesound.ts
  - src/apps/motion-director/components/useFilmDirector.ts
  - src/apps/motion-director/components/FilmDirectorChat.tsx
---

## What it does
Upstream video-shotcraft's per-film sound sourcing (references/sfx-sourcing.md). By default, as upstream does for every new film, each sound need of the film (whoosh, impact, riser, sparkle, stamp, key click) is searched on freesound.org, kept to CC0, its licence confirmed on the sound's own page, and its HQ preview copied into the account's media folder. The browser measures each sound's energy peak and pins it to the frame of its action, with the same output-offset correction as the bundled library, so the sound check stays on the frame. One sound per action keeps the film's palette consistent; Swap takes the next result for that action. Quiet files are lifted toward −8 dB and capped at a −1 dB peak. Every sound is credited in the film notes and in the downloaded Remotion project's README. "Bundled sounds" switches back to the bundled library for that film. If Freesound has nothing usable, that action keeps the bundled sound and the chat says so.

## Where in the app
go.smartvid.app > Motion Director > the "Sound effects" panel: on the storyboard (applies when the film is built) and on the finished film (re-sounds it, with a Swap button per action).

## Gate (no commercial agreement)
Off by default: unless `FREESOUND_COMMERCIAL_ENABLED=1` is set, the route answers 403 `FREESOUND_DISABLED` ("Freesound is disabled: no commercial agreement.") without contacting Freesound, and the film keeps the bundled sounds and says so. See `docs/freesound-terms-finding.md`.

## Depends on
- `POST /api/motion-studio/sfx` (signed in, 60 requests per 10 minutes): no API key, reads freesound.org pages only (hosts freesound.org and cdn.freesound.org), copies to the public `uploads` bucket under `smartvideo/<user>/motion-sfx/fs-<id>.mp3` (reused when it exists).

## How to test
- `npx vitest run tests/motion-studio-sfx.vitest.test.ts src/apps/motion-director/__tests__/freesound.test.ts`
- On production with the QA account: make the connections.com film with "Create without AI", the finished film's Sound effects panel lists one sound per action with its author and CC0, Swap changes one, and the chat lists the credits.
