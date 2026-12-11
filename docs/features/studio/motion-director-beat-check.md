---
name: Motion Director beat check on the rendered film
area: studio
status: live
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt#PRNUM
route: Studio > Motion Director > finished film > Render MP4
code:
  - src/apps/motion-director/lib/renderedAudio.ts
  - src/apps/motion-director/components/FilmDirectorChat.tsx
---

## What it does
After an MP4 with music is rendered, Motion Director decodes the file's own audio, finds the beat it really carries and counts how many scene cuts sit within 3 frames of it (upstream video-shotcraft final review A9). The encoder's fixed audio delay (1.4 frames) is taken off first. The line appears with the sound check under the download, for example "In the rendered file, 6 of 7 cuts sit within 3 frames of the music's beat (120 BPM; worst miss 4.2 frames)". The version without music gets no beat line.

## Where in the app
Studio > Motion Director: build a film with music, press Render MP4, and read the lines under the download.

## Depends on
- `beatCheck` / `measureRenderedFilm` in lib/renderedAudio.ts, using `analyzeDrums` and `syncReport` from lib/beatSync.ts.
- The measurement is on the final mix, so the sound effects are part of what is analysed.

## How to test
`npx vitest run src/apps/motion-director/__tests__/renderedAudio.test.ts`
