---
name: Video Outreach - experimental small gaze adjustment (recorder)
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt (VO-08, number pending)
route: Video Outreach > Record step > Camera > Effects > Eye contact correction (experimental)
code:
  - apps/video-outreach/src/lib/recorder/gaze.js
  - apps/video-outreach/src/lib/recorder/eyeCorrect.js
  - apps/video-outreach/src/lib/recorder/eyeCorrectRender.js
  - apps/video-outreach/src/lib/recorder/eyeLandmarker.js
  - apps/video-outreach/src/lib/recorder/effects.js
  - apps/video-outreach/src/components/modals/RecorderModal.jsx
  - apps/video-outreach/src/features/recorder/app/CameraEffects.tsx
  - apps/video-outreach/src/features/recorder/app/Stream.tsx
  - tests/video-outreach/recorder/gaze.vitest.test.js
  - tests/video-outreach/recorder/eyeCorrect.vitest.test.js
  - tests/video-outreach/recorder/eyeCorrectRender.vitest.test.js
  - tests/video-outreach/recorder/eyeCorrectPipeline.vitest.test.js
  - scripts/e2e-outreach/recorder-vo08.cjs
  - scripts/e2e-outreach/vo08/perf.cjs
  - docs/video-outreach/IMPLEMENTATION.md
  - docs/video-outreach/vo-08-port-note.md
  - docs/video-outreach/evidence/vo-08-eye-correction.md
---

## What it does
An experiment in the recorder's Effects panel. When you turn it on (after reading a warning), it nudges your eyes a few pixels toward the middle of the eyelid when you are looking slightly off the lens, for example at notes just below the camera. It is small by design: it does nothing when you already look at the camera, fades out when you blink, turn your head, look far away or the face is hard to see, and says why. It runs on your device and the change is recorded into the video.

## Where in the app
Video Outreach > Record step > Camera (or Screen + Camera) > Effects > "Eye contact correction (experimental, small adjustments only)". Off every time you open the recorder. A strength slider (low by default), "Hold to see original" (preview only), a live status line and a small badge while it is on.

## Depends on
The Face Landmarker already in the studio (`@mediapipe/tasks-vision`, the same `face_landmarker.task` as the talking photo, about 4 MB, fetched once after you turn it on; Apache-2.0 per its model cards). No server, key, credit, new dependency, model or table. The change is baked into the recorded track, so the preview, the recording and the export match.

## How to test
`npx vitest run tests/video-outreach/recorder`. Browser (synthetic, a still and a fake camera): `scripts/e2e-outreach/recorder-vo08.cjs` and `scripts/e2e-outreach/vo08/perf.cjs` (see `docs/video-outreach/evidence/vo-08-eye-correction.md`). Real-face quality, glasses, GPU speed and production are **not verified**; keep it experimental.
