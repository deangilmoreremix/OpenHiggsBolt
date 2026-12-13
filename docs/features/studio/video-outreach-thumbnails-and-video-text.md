---
name: Video Outreach - thumbnails, website backgrounds, per-prospect video text and face framing
area: studio
status: beta
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt
route: Video Outreach > Thumbnail designer > Layouts; Video step > Personalize; Recorder setup panel
code:
  - apps/video-outreach/src/components/outreach/ThumbnailDesigner.js
  - apps/video-outreach/src/components/outreach/ThumbnailLayoutsPane.js
  - apps/video-outreach/src/lib/outreach/thumb/layouts.js
  - apps/video-outreach/src/lib/outreach/thumb/fonts.js
  - apps/video-outreach/src/lib/outreach/thumb/fitText.js
  - apps/video-outreach/src/lib/outreach/thumb/quality.js
  - apps/video-outreach/src/lib/outreach/thumb/bulk.js
  - apps/video-outreach/src/lib/outreach/thumb/variants.js
  - apps/video-outreach/src/lib/outreach/siteLayouts.js
  - apps/video-outreach/src/lib/outreach/overlayPresets.js
  - apps/video-outreach/src/components/outreach/ScenesPanel.js
  - apps/video-outreach/src/lib/outreach/research/scenes.js
  - apps/video-outreach/src/components/personalize/tokenSchema.js
  - apps/video-outreach/src/features/recorder/mount.tsx
  - scripts/e2e-outreach/thumbnails.cjs
  - scripts/e2e-outreach/recorder.cjs
  - docs/video-outreach/FEATURE_MATRIX.md
---

## What it does
Thumbnails: the designer's Layouts tab draws a thumbnail per prospect from the prospect's own logo, brand colours and pictures, in several picture layouts (VO-T10), with brand fonts mapped to open fonts that every computer can draw (VO-T11), text and pictures fitted to the frame (VO-T12), a quality check (VO-T13) and a bulk check, variations preview and zip download (VO-T14). Website backgrounds: the presenter can be placed over the prospect's homepage, product, service, offer or location page, with a choice of which page to show and brand overlays (VO-V01..V16). Per-prospect video text: name, logo, headline, call to action and pictures are filled per recipient from `{{tokens}}` (VO-V17). Face framing: a checkbox in the recorder setup panel keeps the speaker's face in frame (VO-S15).

## Where in the app
Video Outreach > Thumbnail designer > Layouts tab; Video step > Personalize and the scenes panel; the recorder modal's setup panel.

## Depends on
Canvas drawing in the browser, bundled open fonts, the shared research profile for pictures and colours, and MediaPipe model files (`public/mediapipe`) for face framing. Custom brand fonts are shown by name but not drawn (needs the font file and licence).

## Verification status (from docs/video-outreach/FEATURE_MATRIX.md)
- VO-T10..T14 and VO-V17: `runtime-verified-standin`. `scripts/e2e-outreach/thumbnails.cjs` draws them in real Chromium with a stand-in profile and one small test picture; results in `docs/outreach/browser-results/thumbnails.json`. Not a real business, not production.
- VO-S15 face framing: implemented, not runtime-verified. `recorder.cjs` only checks the setup checkbox with Chromium's fake camera (a test pattern, not a person); a real face and a finished uploaded recording are not covered.
- Website backgrounds VO-V01..V16 and earlier thumbnail items VO-T01..T09 (logo overlay, colours, headlines, GIFs, bulk, approval): implemented, not runtime-verified (unit and component tests only).
- Production-verified: none.

## How to test
`npx vitest run tests/outreach`. Browser: `bash scripts/e2e-outreach/run.sh`. Stand-in demo video: `docs/marketing/demos/README.md`.
