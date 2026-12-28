---
name: Video Outreach - free music, sound effects and ducking (audio library)
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#505
route: Video Outreach > Record step > Edit video > Audio (Find free music, Find a sound effect, Level under speech, Audio credits)
code:
  - apps/video-outreach/src/components/outreach/AudioControls.js
  - apps/video-outreach/src/components/outreach/AudioLibraryPane.js
  - apps/video-outreach/src/lib/outreach/audio/audioSearch.js
  - apps/video-outreach/src/lib/outreach/audio/audioImport.js
  - apps/video-outreach/src/lib/outreach/audio/audioLicense.js
  - apps/video-outreach/src/lib/outreach/audio/audioMix.js
  - apps/video-outreach/src/lib/outreach/audio/soundGen.js
  - apps/video-outreach/src/lib/outreach/editTools.js
  - apps/video-outreach/src/lib/outreach/mediaTools.js
  - netlify/functions/openverse.mjs
  - netlify/functions/wikimedia.mjs
  - tests/video-outreach/audio/audioMix.vitest.test.js
  - tests/video-outreach/audio/reviewFixes.vitest.test.js
  - tests/video-outreach/components/AudioLibrary.vitest.test.js
  - netlify/functions/__tests__/audio-proxy-policy.test.js
  - scripts/e2e-outreach-vo07/audio.cjs
  - scripts/e2e-outreach-vo07/ducking-trim.cjs
  - docs/video-outreach/IMPLEMENTATION.md
  - docs/video-outreach/evidence/vo-07-audio.md
---

## What it does
In the video editor's Audio tool you can add background music and sound effects without any key or account of your own. Search free libraries (Openverse and Wikimedia Commons), make an original sound in the browser, or add your own file. Only sounds licensed for commercial use and for changes (CC0, public domain, CC BY; CC BY-SA only if you tick it) are shown, each with its creator, licence and source link, and a copyable "Audio credits" text is kept for the video. The music can be trimmed, faded, repeated until the video ends and lowered under speech (ducking, 35 % by default). What you hear in the preview is what is exported.

## Where in the app
Video Outreach > Record step > Edit video > Audio. "Find free music" and "Find a sound effect" open the browser (tabs: Background music, Sound effects, Ambient, Generated, My files). Sound effects are placed at the playhead.

## Depends on
`/api/openverse/audio/search` and `/api/wikimedia/audio/search` (Netlify functions; no customer key; `OPENVERSE_API_TOKEN` is an optional server token). The Openverse route enforces the licence policy itself: only `cc0`, `pdm`, `by` (and `by-sa` with the explicit `allow_share_alike=true` flag), `license_type` always includes `commercial`, and Freesound is always excluded. Freesound is switched off because its API terms need an agreement for commercial use. The browser's Web Audio for decoding and the FFmpeg.wasm finishing pass (existing). No new service, table, migration or paid API.

## How to test
`npx vitest run tests/video-outreach/audio tests/video-outreach/components netlify/functions/__tests__/audio-proxy-policy.test.js`. Browser (synthetic) run: `scripts/e2e-outreach-vo07/audio.cjs` and `ducking-trim.cjs` (see `docs/video-outreach/evidence/vo-07-audio.md`). Neither live provider was reached from the build sandbox and nothing is production-verified.
