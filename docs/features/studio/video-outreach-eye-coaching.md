---
name: Video Outreach - eye-contact coaching and report (recorder and Checks)
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt (VO-08, number pending)
route: Video Outreach > Record step > Camera > Settings > Coach my eye contact (estimated); Record step > Checks > Eye contact in your recording
code:
  - apps/video-outreach/src/lib/recorder/gazeCoach.js
  - apps/video-outreach/src/lib/recorder/gazeLive.js
  - apps/video-outreach/src/lib/recorder/gaze.js
  - apps/video-outreach/src/lib/recorder/eyeLandmarker.js
  - apps/video-outreach/src/lib/recorder/teleprompter.js
  - apps/video-outreach/src/components/modals/RecorderModal.jsx
  - apps/video-outreach/src/components/outreach/EyeContactReport.js
  - apps/video-outreach/src/components/OutreachStudio.js
  - apps/video-outreach/src/features/recorder/app/Teleprompter.tsx
  - tests/video-outreach/recorder/gazeCoach.vitest.test.js
  - tests/video-outreach/recorder/gazeLive.vitest.test.js
  - tests/video-outreach/recorder/teleprompterWidth.vitest.test.js
  - tests/video-outreach/components/RecorderEyeCoach.vitest.test.js
  - tests/video-outreach/components/EyeContactReport.vitest.test.js
  - scripts/e2e-outreach/recorder-vo08-gaze.cjs
  - docs/video-outreach/IMPLEMENTATION.md
  - docs/video-outreach/vo-08-port-note.md
  - docs/video-outreach/evidence/vo-08-eye-coaching.md
---

## What it does
It measures and coaches. It does not correct eye contact (the pixel correction is a separate experimental option, see the eye-correction page). While you set up and record with your camera, a small chip on the preview says whether you look at the camera, away, down or at a script, with a marker showing where your eyes point against the lens. After a few seconds of looking away, down or reading it warns you once, then waits before it warns again, and never during a blink. When you are reading, it offers one-click changes to the teleprompter: move it to the top, make it narrower, use a smaller font. After a take (or for any video you add), the Checks card "Eye contact in your recording" gives the share of time toward the camera, away, down and reading, a consistency score out of 100, a timeline bar, clickable time ranges that jump the preview, and what to change. Every figure is labelled estimated.

## Where in the app
- Live coach: Video Outreach > Record step > Camera (or Screen + Camera) > Settings > "Coach my eye contact (estimated)". Off until you switch it on, and it asks before the first model download. Then Sensitivity (relaxed, standard, strict) and "Calibrate: look at the lens for 3 s" with "Reset calibration". The chip and the advice buttons are a layer over the preview, never recorded.
- Teleprompter: a new Width setting (full, medium, narrow) in the recorder's teleprompter panel and in the full Recorder studio's teleprompter menu.
- Report: Video Outreach > Record step > Checks > "Eye contact in your recording" (the same Checks tab as the sound check). A sensitivity menu re-reads the saved frames without scanning again.

## Depends on
The one Face Landmarker engine already in the studio (`@mediapipe/tasks-vision`, model `face_landmarker.task`, about 4 MB, fetched once after you agree and kept by your browser; Apache-2.0 per its model card), shared with the experimental eye adjustment (one model, one count of users, closed with the last). No server, key, credit, new dependency, model or table. Nothing is uploaded.

## What it cannot tell
It is a guide from a flat face model on a webcam picture. The limits (looking 0.14, turn 0.12, down 0.22, sensitivity scaling) are starting points, not fitted to a study of real faces. Glasses, glare, hair over an eye and a camera far from the screen can fool it. With the face clear in under 40% of the video it says "Not sure" and gives no score. A personal calibration moves the limits to how you look at the lens.

## How to test
`npx vitest run tests/video-outreach`. Browser (synthetic: an AI-generated still portrait and a warped copy with a faked head turn, through a fake camera): `scripts/e2e-outreach/recorder-vo08-gaze.cjs`, see `docs/video-outreach/evidence/vo-08-eye-coaching.md`. Real-face thresholds, calibration quality and blink handling are **not verified**.
