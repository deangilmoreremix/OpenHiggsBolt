# VO-08 evidence: experimental small gaze adjustment in the recorder

Levels used: **unit** (vitest), **build** (studio `vite build`), **browser (synthetic)** (real headless Chromium, software rendering, fake camera playing a still), **real face (none)**, **production (none)**.

Read this first: **nothing here shows that the result looks natural on a real face.** The only face in any browser run is one AI-generated portrait (a still, taken from an existing asset in the remix-new-editor repo, not a recording of a person) and a synthetic copy of it with the irises slid sideways. No camera, no GPU, no real recording, no glasses, no glare, no real look-away was available. The feature therefore stays **experimental and off by default**; it should be shipped enabled only after people have watched real recordings of it.

## What was run

| Item | Value |
|---|---|
| Browser | Chrome for Testing 159.0.8154.112 (Playwright 1.66.1 driver), headless, `--no-sandbox`, `--use-fake-device-for-media-stream`, `--use-file-for-fake-video-capture=<y4m>` |
| Machine | 4 CPU cores, **no GPU** (software rendering; the MediaPipe graph reported a WebGL 2 context from the software renderer; the Face Landmarker ran with the CPU delegate) |
| Engine | `@mediapipe/tasks-vision` 1.2.0 in the studio (`apps/video-outreach/package.json` `^1.2.0`; the host app pins 0.10.17), Face Landmarker, VIDEO mode, 1 face, blendshapes on |
| Model | `face_landmarker.task` float16 v1, 3,758,596 bytes, sha256 `64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff`, last modified 2023-05-03 (fetched once from `storage.googleapis.com/mediapipe-models/...`, then served from disk to the same URL the app uses). The bundle holds `face_detector.tflite`, `face_landmarks_detector.tflite`, `face_blendshapes.tflite` and a geometry file |
| Camera stand-in | a 2 s looped y4m still: crop of an AI-generated portrait (`public/thumbnails/templates/counsel_on_camera_portrait.webp.png` in remix-new-editor) at 640x480 and 1280x720. Face about 50 px per eye at 640x480 |
| Look-away stand-in | the same 640x480 still with both irises slid right by 10 % of the eye width using the correction's own warp (a synthetic gaze change, not a person looking away) |

## Unit: 47 new tests (all pass)

| File | Tests | What it proves |
|---|---|---|
| `tests/video-outreach/recorder/gaze.vitest.test.js` | 7 | `gazeVector`, `gazeOf`, `eyeContactSummary` match remix-new-editor: thresholds (`|gaze|<=0.14`, `|turn|<=0.12`, `|down|<=0.22`), null without irises, summary states; the function bodies are compared with remix-new-editor `faceFrame.js` when that checkout is present (identical) |
| `eyeCorrect.vitest.test.js` | 25 | the shift is zero at the lens and inside the dead band, proportional, never above the clamp (swept over deviations, strengths, clamps, vertical offsets), the clamp has a hard ceiling of 25 %, large look-aways fade to zero, the iris edge keeps clear of the eyelid, both eyes follow the shared gaze, blink gate (eyelid opening and blendshape), fade in, gradual bypass on face loss, named bypass reasons (turn, tilt, small, edge, large look-away, stale tracking), blink fades out and back without a jump, smoothing, dead band, status wording |
| `eyeCorrectRender.vitest.test.js` | 7 | the mask is exactly 0 outside the eyelid opening and feathered inside; on a **rendered synthetic eye** (skin, white, dark iris disc) the iris moves toward the middle by no more than the clamp, **every pixel outside the mask is bit-identical**, the change at any pixel is bounded by mask x shift, the mask has no step at its edge, a zero shift changes nothing; the renderer skips invisible shifts and frees its canvas on dispose |
| `eyeCorrectPipeline.vitest.test.js` | 8 | off by default, never remembered as on, no model or engine request while off, the landmarker is acquired once and looked at about 12 times a second (not every frame), status and bypass reasons reach the UI callback, switching off or stopping releases the landmarker and canvases, a model that cannot load leaves the take recorded as the camera shows it, one shared landmarker for preview and take, closed with its last user, timestamps always grow |

Scoped run `npx vitest run apps/video-outreach tests/video-outreach tests/outreach netlify/functions`: **174 files passed, 1 skipped; 1933 tests passed, 1 skipped** (was 170 files, 1886 tests).

## Browser (synthetic): `scripts/e2e-outreach/recorder-vo08.cjs`, 28 of 28 checks

Built studio, real Chromium, fake camera playing the look-away still, stand-in host page and storage (the same harness as the other recorder specs). Result file: `vo-08-recorder.json`; screenshots in `vo-08-eye-correction/`.

- Control is in the existing Effects panel, worded "Eye contact correction (experimental, small adjustments only)"; OFF by default; **the face model is not requested while it is off, while the dialog is open, or after Cancel**.
- The opt-in dialog shows the exact text ("This alters how your eyes look in the recording. Experimental. Not available as automatic correction for large look-aways. Viewers may not be told unless you tell them.") and is asked **again on every enable**.
- After the opt-in: the strength slider defaults to 0.3, the model is fetched once, the live status line shows "Small adjustment active (tracking 100%)", a persistent badge is on the preview, and storage holds `eyeCorrect:false` while it is on (not remembered). Reopening the recorder shows it off.
- **Hold to see original** swaps only the preview element to the untouched camera while held and back on release.
- Takes (frames 2 s to 5 s averaged): the take with strength 1 against the take with strength 0 (same canvas path) differs by a mean of **4.6 and 3.8 grey levels inside the two eye boxes and 0.00 / 0.01 / 0.00 elsewhere** (top, bottom, badge corner). So the corrected track is what is recorded and only the eyes change. The corner under the badge is no darker than a corner without one: the badge lives in the page, not in the recording. Both takes decode with ffmpeg.
- With Chromium's default test pattern (no face) the status reads "Bypassed: No face found (tracking 0%)" and the badge says bypassed.

What this does not cover: a real camera, a real face, glasses, a real look-away, a GPU, a phone.

## Performance (`scripts/e2e-outreach/vo08/perf.cjs`, `vo-08-perf.json`)

Conditions: headless Chromium, software rendering, no GPU, 4 shared CPU cores, fake camera looping a still, Face Landmarker on CPU/WebAssembly, `performance.now()` timings inside the page. This sandbox was noisy: the same baseline pipeline measured 18 to 29 fps between runs, so use the on-versus-off difference **within one run**, not absolute numbers. Three runs; ranges shown.

| Measure | 640x480 | 1280x720 |
|---|---|---|
| Face Landmarker, one inference (warm, main thread) | mean 27 to 32 ms, p95 30 to 41 ms | mean 35 to 52 ms, p95 39 to 68 ms |
| Engine and model load (from disk, then compiled) | about 1.7 to 1.9 s, first inference about 0.8 to 0.98 s | same |
| Geometry step (`createCorrector.step`) per frame | mean 0.02 ms, p95 0.1 ms | same |
| Render step (copy the frame, read the eye patches, warp, write back) | mean 0.8 to 1.0 ms, p95 1.9 to 2.5 ms | mean 1.5 to 1.9 ms, p95 3.4 to 4.3 ms, max 8.6 ms |
| Looks per second the pipeline settled on (adaptive, 80 to 300 ms) | about 5.5 to 9 Hz | about 4.5 to 7 Hz |
| Output frame rate, baseline (touch-up only) then with the adjustment on | 27.3 to 24.5, 24.2 to 21.5, 29.3 to 25.4 fps | 28.2 to 21.4, 28.8 to 18.4, 18.5 to 17.4 fps |

Reading: the geometry and the warp are cheap (about 1 to 2 ms a frame). **The model is the cost**: one inference blocks the main thread for 30 to 50 ms, which is more than a 30 fps frame, so each look drops a frame or two. In these runs the adjustment cost 1 to 10 fps and made the 95th percentile frame gap 50 to 117 ms. The pipeline lowers the look rate on a slow machine (up to 300 ms between looks) to limit this, but inference stays on the main thread. Moving it to a worker, or to the GPU delegate, is the next step if real-device numbers show dropped frames; neither was tried or measured here (no GPU).

Pixel checks on a real canvas in Chromium (`canvasIdentity`): of 1,018 (640x480) and 2,322 (1280x720) pixels that changed, **0 were outside an eye mask**; the largest change at a hard dark-to-light edge was 147 and 195 levels (a sharp edge sliding sub-pixel, not a seam: the displacement field itself is continuous, see the unit test).

Gaze before and after on the look-away still, measured by the same model on the raw frames and on the pipeline's output frames (one input at a time, tracking settled; gaze is a share of the eye width, positive toward the right of the picture): raw 0.0674; output 0.0625 at strength 1 (shift about 1.3 px per eye) and 0.0690 at strength 0.4 (inside the model's noise of about 0.002). Aligning the eye patches of the raw and output frames gave a content shift of 1.2 px toward the middle for each eye, matching the planned shift. The model's gaze number moves by only about 0.2 to 0.5 of the pixel shift of the iris (4.5 px of slide moved it by 0.04 of the eye width; the 1.3 px correction moved it back by 0.005), so a correction of a few pixels shows as a small number; do not read it as "gaze fixed".

## Findings that changed the design

1. Landmark noise differs eye to eye. On the portrait the model put one eye 0.006 and the other 0.14 of an eye width off the middle in the same frame. Correcting each eye on its own would have moved one eye and left the other (a cross-eyed look). Both eyes now follow the **average** deviation, as `gaze.js` does; a regression test covers it.
2. The model's iris height is the noisier reading (about 5 px low on the portrait). Vertical correction is weighted 0.5 and shares the dead band.
3. A static dead band of 4 % of the eye width keeps an eye that is already at the lens untouched.

## Licence record

- `@mediapipe/tasks-vision`: Apache-2.0 (already a dependency of the studio; version 1.2.0).
- `face_landmarker.task` bundles three models. Their model cards each state **"LICENSED UNDER Apache License, Version 2.0"**: MediaPipe BlazeFace (Short Range) card (read for this task, 6 pages, from `storage.googleapis.com/mediapipe-assets/`); the Face Mesh V2 card (model date September 15, 2022) and the Face Blendshapes V2 card (copies read in the VO-08 evaluation). The cards give the intended use as AR entertainment and say the models are not for life-critical decisions; they do not discuss editing eye contact. **No training-data provenance was examined**, and this is not a legal review. **Owner confirmation (2026-12-29):** the owner stated that they hold the licence for the face model. That is the owner's statement, not something checked here: no licence text is stored in the repository and nobody reviewed its terms against Video Outreach use (eye-contact coaching, framing, greeting mouth check). Keep the licence document with the business records.
- Nothing new is added: same engine, same model file and URL the talking photo already uses, no new dependency, no learned gaze-redirection model (none with a verified licence was found in the earlier evaluation), no server, no key, no credits.
- `modelCapabilityRegistry.ts` (both copies) still says "licence unknown, not read"; it was not changed here (outside this task's files). This record supersedes that note for the three cards above.

## Limits that cannot be detected from landmarks

Glasses, glare and reflections over the eyes; a hand, hair or microphone over an eye; heavy eye make-up; how natural the result looks. The status line cannot warn about these.

## Not verified

Real-face quality (naturalness, the uncanny valley, glasses), real recordings, a GPU, a phone, other browsers, the exported file after the video editor, production.
