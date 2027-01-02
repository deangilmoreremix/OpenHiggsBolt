---
name: Studio demo videos
area: studio
status: beta
added: 2026-11-29
pr: deangilmoreremix/OpenHiggsBolt#268
route: Internal tooling (no in-app route). Output lands in video/studio-demos/out/
code:
  - playwright.studio-demos.config.ts
  - e2e/marketing-demos/studios/studios.ts
  - e2e/marketing-demos/studios/run.ts
  - e2e/marketing-demos/studios/all.demo.spec.ts
  - e2e/marketing-demos/studios/agentsdr-capture.cjs
  - e2e/marketing-demos/fixtures/mock-muapi.ts
  - e2e/marketing-demos/helpers/human.ts
  - video/studio-demos/src/StudioPromo.tsx
  - video/studio-demos/scripts/collect-captures.mjs
  - video/studio-demos/scripts/render-all.mjs
  - lib/e2eAuthBypass.js
  - src/access/demoAccess.ts
  - e2e/marketing-demos/scripts/prepare-demo-media.mjs
  - e2e/marketing-demos/helpers/displayOrigin.ts
  - packages/studio/src/utils/agentRoute.js
  - video/studio-demos/src/Tour.tsx
---

## What it does
Records a short promo for each studio (and a few surfaces like Personalization, Video Pages and the landing page) that shows someone really using it: typing a prompt, uploading media, pressing Generate and getting a result. Playwright drives the real app with every paid call mocked, then a Remotion composition turns each recording into a 30-40 second video: spotlight open, camera that follows the user's actions with dead time sped up, a crash-zoom onto the result, and a brand outro.

## Where in the app
Not user-facing. Run it locally; the videos are marketing assets.

## Depends on
- A local dev server started with `E2E_TEST_AUTH_BYPASS=true E2E_DEMO_STUDIO_BYPASS=true NEXT_PUBLIC_E2E_DEMO_ACCESS=true` and dummy Clerk keys (see `docs/e2e-auth-bypass.md`). All three flags only work in development, on localhost, with the `__e2e_auth_bypass` cookie.
- Mocked `/api/api/v1/**`, uploads, asset library and per-studio routes. Nothing reaches MuAPI or any paid provider; the runner fails on unmocked provider hosts and on any failing same-origin `/api` call.
- All data the studios would load from servers (agent and workflow templates, the GO-Viral prompt library, brands, business research, publish accounts) is mock data written for the recordings; it is sample content, not the product's real templates.
- Result media comes from repo samples chosen so each result matches the prompt typed on screen (perfume bottle, astronaut, dashboard, serum film and so on). The few derived files (720p kaiju clip, a degraded copy for Image Upscale, extracted speech, clips cut from the long source video) are built by `node e2e/marketing-demos/scripts/prepare-demo-media.mjs` into the gitignored `playwright/demo-media/`. Studios set `files` per studio in `studios.ts` / `defs/`.
- Recording-only touches, none of which change product code: Social Publishing's mocked media host is `https://cdn.smartvid.app` and plain `<img>` requests for the video get its poster frame (the review card has no thumbnail for videos); Video Pages' displayed origin is rewritten from the dev server to `https://go.smartvid.app` (`helpers/displayOrigin.ts`).
- One product fix: `AgentStudio.jsx` now reads its route from `params.slug` (this app's `/studio/[[...slug]]` route) as well as `params.tab` (upstream), via `utils/agentRoute.js` with a unit test, so the in-studio chat view works. Card clicks still `router.push('/agents/...')`, which leaves the studio shell. An upstream sync can overwrite this fix; re-apply it if so.
- Narration: one short English voiceover per studio plus six tour lines, generated with ElevenLabs (voice "Nader Dabit", model eleven_v4) from `video/studio-demos/src/narration.json`. The loudness-normalised MP3s live in `video/studio-demos/public/vo/`; `scripts/render-all.mjs` passes `voice`/`voiceSec` to `StudioPromo` when `vo/<id>.mp3` exists, the voice starts at `VOICE_FROM` and sound effects duck while it speaks. Tour lines are cued in `Tour.tsx`. To change a line, edit `narration.json`, regenerate that clip and re-render. Spoken spellings ("A I", "three D") are for pronunciation only.
- Remotion (licence terms apply to commercial use) and the pre-installed Chromium headless shell.

## How to test
1. Start the dev server with the flags above on port 3111.
2. `npx playwright test -c playwright.studio-demos.config.ts --workers=1 --output=/tmp/demos` (add `--grep "demo: image$"` for one studio). Use a single run per output folder: Playwright clears it at the start of each run.
3. `cd video/studio-demos && node scripts/collect-captures.mjs /tmp/demos && node scripts/render-all.mjs` (when re-collecting only some studios, add `--merge` so the others stay in `src/studios.json`).
4. Check `video/studio-demos/out/<id>.mp4`.
5. The combined tour: `node scripts/build-tour.mjs`, render the `tour` composition, `node scripts/publish-demos.mjs --tour`; web versions of the walkthroughs: `node scripts/publish-demos.mjs [id ...]`.

## AI Micro Drama, SmartChat and SmartReports demos (their own capture)
`e2e/marketing-demos/studios/smart-captures.cjs` records these three into `video/studio-demos/public/studios/<id>/`; `render-all.mjs <id> --force` (without it an existing render is skipped) and `publish-demos.mjs <id>` then work as usual. AI Micro Drama is the real studio with `/api/microdrama` mocked and a sample video. SmartChat is `apps/openchatcut` run locally, its model replaced by the scripted `smart-fake-model.cjs` (the tab itself still says it is not available until the editor is hosted). SmartReports is `apps/smartreports` with the branding patch and theme, holding one made-up audit (`smart-seed-report.cjs`). Narration is Kokoro `am_michael`. If a render fails with "disk space is low" near the end, render in `--frames` chunks and join them.

## SmartAgentSDR demo (its own capture)
SmartAgentSDR is a separate app (`apps/agentsdr`), so `e2e/marketing-demos/studios/agentsdr-capture.cjs` records it from a local copy in demo mode with seeded sample data, writing the same capture files the other studios use. The render (`render-all.mjs agentsdr`) and `publish-demos.mjs agentsdr` are unchanged. Its narration clip was generated with the Kokoro voice `am_michael`, not the ElevenLabs voice the others use.

## SmartAgentSDR Ink Press video
`video/agentsdr-shotcraft` is video-shotcraft's Ink Press template reskinned dark for SmartAgentSDR (36 s, sound effects only). `capture.cjs` takes 2x screens from a local demo-mode copy; render with `npx remotion render src/index.ts AiflPromo out/smartagentsdr-inkpress.mp4`. It is published as `public/demos/agentsdr-promo.mp4` in the Product video section of `/demos/agentsdr/`.

## SmartAgentSDR feature videos
`video/agentsdr-features` renders one 17 s video (sound effects only) for each of the 42 SmartAgentSDR features a customer can open, in lime (`remix`) and cyan (`ohb`). `features.mjs` builds the list from the tooltip text, `capture.cjs` takes the screens from a local demo-mode copy, and `render.mjs` renders `out/<brand>/` (it skips finished files, so rerun it to resume). The `ohb` files are published in `public/demos/agentsdr-features/` and shown in the "Every feature, on video" section of `/demos/agentsdr/`.

## SmartDownloader demo (recorded differently)
`public/demos/smartdownloader.mp4` (+ `.jpg`, 58 s) is not made by the pipeline above. SmartDownloader is the vendored downloader app, so its walkthrough is a plain screen recording of the real app, with no seeded data: the app downloads a 24 s sample clip of English speech, the real speech model (Whisper tiny) transcribes it and tells the two speakers apart, and every screen shown is live (live progress, transcript search, Adjust speakers, Subscribe, Settings -> Providers). A caption pill and a cursor are drawn into the page, and a short English voice-over (ElevenLabs, voice "Nader Dabit") reads each caption.

It does not show an AI summary: that needs the user's own provider, so the video ends on Settings -> Providers instead. Server folder paths are drawn as `/downloads`.

Re-record: start the host without the fake transcription backend (`SMARTVID_TRANSCRIPTION_BACKEND` unset; the speech models download on first use or are copied into the data dir), serve a sample clip over http, then run `apps/smartvid/apps/desktop/host/demo/record-demo.cjs <app url> <media url> <out dir> --providers` and encode the webm with `ffmpeg -c:v libx264 -crf 27 -preset slow -pix_fmt yuv420p -r 30 -movflags +faststart -an`, then add the voice-over with `apps/smartvid/apps/desktop/host/demo/narrate-mux.py` (lines and timings in `narration.md` next to it; voice "Nader Dabit", as in the other demos). Update `src/data/studioDemoDurations.json`.
