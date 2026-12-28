# VO-08 evidence: eye-contact coaching and report (OpenHiggsBolt port)

Levels: **unit** (vitest), **build** (studio `vite build`), **browser (synthetic)** (headless Chromium, fake camera, no GPU), **real face (none)**, **production (none)**. The feature measures and coaches; it does not change the video.

Read this first: **real-face thresholds, calibration quality and blink handling are NOT verified.** The only faces in any browser run are one AI-generated portrait (a still, not a person) and a copy of it warped so the nose sits further sideways (a faked head turn, not a person turning). A still never blinks, never reads and never moves, so blink filtering, reading detection, the 0.14 / 0.12 / 0.22 limits on real people, glasses, glare and a real calibration were only exercised with synthetic landmarks in unit tests. The "calibrated" message in the browser run proves the flow on a still, not a calibration.

## What was run

| Item | Value |
|---|---|
| Browser | headless Chromium, `--no-sandbox`, `--use-fake-device-for-media-stream`, `--use-file-for-fake-video-capture=<y4m>`, no GPU (CPU delegate) |
| Engine and model | `@mediapipe/tasks-vision` 1.2.0, `face_landmarker.task` float16 v1, 3,758,596 bytes, sha256 `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff` (the file the app already uses, served from disk to the same URL) |
| Fixtures | `p640.y4m` (straight-on still), `turn35.y4m` (same still, nose area warped sideways), `mix640.y4m` (3 s straight then 3 s warped, looped) |

## Unit: 63 new tests (all pass)

| File | Tests | What it proves |
|---|---|---|
| `tests/video-outreach/recorder/gazeCoach.vitest.test.js` | 34 | the remix-new-editor test, ported unchanged: blink filter (400 ms), hysteresis and dwell, reading detection, calibration maths and refusal, timeline, report, "Not sure" below 40% coverage, score formula, teleprompter advice, throttled warnings (none during a blink, cool-down) |
| `gazeLive.vitest.test.js` | 10 | face shape handed to the coach (no irises means no guess), loop starts only when asked and releases the shared model on stop, reuses a reading the eye adjustment just made, never retries a failing model, scan at 6 fps capped at 400 frames, frames in the report's shape, cleanup on abort, consent key, the shared landmarker hands the newest reading to a second user and closes with the last |
| `tests/video-outreach/components/RecorderEyeCoach.vitest.test.js` | 9 | in the real modal markup: off by default and camera modes only, an old "on" without consent stays off, consent then one loop (a redraw never starts a second), switching off or closing stops it, chip is "(estimated)" and DOM only, one-click advice applies to the saved teleprompter settings, calibration only before recording, resets |
| `EyeContactReport.vitest.test.js` | 9 | consent before download, percentages / score / timeline / ranges, ranges seek half a second early and say so when they cannot, sensitivity re-reads saved frames, calibration used, "Not sure", a result belongs to its recording |
| `teleprompterWidth.vitest.test.js` | 1 | width default and old saved settings |

Scoped run `npx vitest run apps/video-outreach tests/video-outreach tests/outreach netlify/functions`: 179 files passed, 1 skipped; 1996 tests passed, 1 skipped (was 174 / 1933).

## Browser (synthetic): `scripts/e2e-outreach/recorder-vo08-gaze.cjs`, 36 of 36 checks

Result file: `vo-08-eye-coaching.json`; screenshots in `vo-08-eye-coaching/`.

- **Live (straight-on still)**: switch is in recorder Settings, off by default, no model request while off or after "Not now"; consent asks first; after "yes" the model is fetched once and the chip reads "Looking at the camera (estimated)" with the lens marker; the strip is inside the preview viewport, `pointer-events:none`, holds no video or canvas.
- **Teleprompter**: with the script at the bottom the strip offers "Move the script to the top"; one click moves it (overlay and saved setting); the Width select narrows the overlay to `left:28%;right:28%` and is saved.
- **Not recorded**: take with the coach on against take with it off, frames 2 s to 5 s averaged: mean difference 0.20 grey levels overall and 0.11 in the corner where the chip sits (encoder noise).
- **Report on the recorded take**: asks before downloading the model (here after clearing the stored consent); "100% toward the camera (estimated)", consistency 100/100, coverage 96%, 34 frames, scan 2.6 s; sensitivity menu re-reads saved frames (no second scan).
- **Report on straight-then-faked-turn take (14 s)**: 44% toward the camera, 56% away, consistency 22/100, three clickable "Looking away" ranges, 82 frames, scan 6.0 s; clicking the last range moved the preview to 10.7 s for a range starting at 11.1 s (half a second early, then playing on).
- **No face (Chromium's test pattern)**: chip "No face"; calibration refused ("Your eyes were not clear enough for long enough...") and nothing saved; switching off removes the chip and remembers off.
- No page errors in any run; nothing left the machine except the stand-in model URL.

## Not covered (stated, not claimed)
Real faces, real blinking, real reading, real calibration, glasses, glare, movement, a phone, a GPU, performance on slower machines, other browsers, production. Frame-processing cost: reading is 8 a second on the main thread with the CPU delegate; the earlier eye-adjustment measurements in `vo-08-eye-correction.md` (27 to 52 ms a look on a software-rendered 4 core machine) apply, and when the eye adjustment is also on its reading of the same camera is reused instead of running the model twice.
