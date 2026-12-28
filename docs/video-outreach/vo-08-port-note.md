# VO-08 port note: experimental small gaze adjustment, OpenHiggsBolt to remix-new-editor

For the agent that ports the recorder work. Source branch: `feat/vo-08-eye-contact` in OpenHiggsBolt (all paths below are relative to `apps/video-outreach/` unless they start with `tests/`, `docs/` or `scripts/`). The logic is in plain modules with no framework imports; only the wiring touches UI code.

## 1. Files to copy as they are (pure, no app imports)

| File | Exports | Notes |
|---|---|---|
| `src/lib/recorder/gaze.js` | `gazeVector(p)`, `gazeOf(p)`, `eyeContactSummary(frames)`, `MIN_FACES`, `MIN_FACE_SHARE` | A copy of remix-new-editor `src/lib/outreach/faceFrame.js` functions. In remix-new-editor do **not** copy it: those functions already exist there; import them from `src/lib/outreach/faceFrame.js` or re-export. The test `gaze.vitest.test.js` compares the two sources, so keep them identical |
| `src/lib/recorder/eyeCorrect.js` | `EYES`, `EYE_CORRECT_DEFAULTS`, `clampSettings`, `signedDistance`, `eyeGeometry(lm,w,h,side)`, `irisShift(g,settings,shared)`, `headTurn(lm)`, `planCorrection(lm,{width,height,blendshapes,settings})`, `createCorrector(options)` (`step({landmarks,blendshapes,fresh,width,height,now})`, `reset()`, `setSettings()`), `statusLine(st)`, `REASON_TEXT`, `UNDETECTABLE` | Pure geometry and state. No imports |
| `src/lib/recorder/eyeCorrectRender.js` | `buildEyeMask(polygon,feather,{width,height,pad})`, `warpPatch({src,out,w,h,alpha,dx,dy})`, `createEyeRenderer({document})` with `apply(ctx, eyes)` and `dispose()` | Canvas 2D only. No imports |
| `src/lib/recorder/eyeLandmarker.js` | `acquireFaceLandmarker(deps)` (returns `{detect(video,nowMs), stats, release()}`), `faceLandmarkerUsers()` | **Adapt `create()`** (see 3). It imports `./mediapipeAssets.js` and two TS files that remix-new-editor may place elsewhere |

Tests to copy with them (rename to the repo's test layout, `src/lib/recorder/__tests__/`): `tests/video-outreach/recorder/gazeFixtures.js` (synthetic 478-point landmarks), `gaze.vitest.test.js`, `eyeCorrect.vitest.test.js`, `eyeCorrectRender.vitest.test.js`, `eyeCorrectPipeline.vitest.test.js`. The `@vo/` alias in their imports becomes a relative import. `eyeCorrectPipeline` mocks `mediapipeAssets.js`; drop that mock if the module is not used.

## 2. Touchpoints in remix-new-editor

remix-new-editor **has an equivalent frame pipeline**: `src/lib/recorder/effects.js` (the same file, older: no face framing, no `crop` argument to `compositeFrame`, wasm imported directly with `?url` instead of `mediapipeAssets.js`, model at `/recorder/models/selfie_segmenter.tflite`). Used by `src/components/modals/RecorderModal.jsx` (lines about 1298 and 1516) and `src/features/recorder/app/Stream.tsx`; the panel is `src/features/recorder/app/CameraEffects.tsx`. So the port is the same wiring, not a new pipeline.

### `src/lib/recorder/effects.js`

1. Imports: `createCorrector`, `statusLine` from `./eyeCorrect.js`; `createEyeRenderer` from `./eyeCorrectRender.js`. The landmarker is imported lazily inside `prepare()`.
2. `effectsSettings`: add `eyeCorrect: e.eyeCorrect === true` and `eyeStrength: clamp(e.eyeStrength, 0, 1, 0.3)`.
3. `effectsActive`: add `|| !!s.eyeCorrect`. (`needsSegmentation` is unchanged.)
4. `saveEffects`: after removing `compare`, set `rest.eyeCorrect = false` (never remembered as on).
5. Add `let eyeSession`, `getEyeSession()`, `setEyeSession(on)` (used by `Stream.tsx`). `mountRecorderStudio` in `mount.tsx` must call `setEyeSession(false)` before it renders and again when it unmounts, and `Stream.tsx` must stop a camera that arrives after the effect was cleaned up (review fix: consent must not survive closing the recorder).
6. `compositeFrame(ctx, { frame, original = frame, ... })`: add the `original` argument and draw `original` (not `frame`) in the compare branch.
7. `applyCameraEffects`: copy the `eye` state object, `releaseEye`, `reportEye` (after `maskCanvas`/`mctx` are created); the eye block in `prepare()`; the eye block at the top of `draw()` (it sets `source`); use `source` instead of `video` in `pctx.drawImage(...)` and as `frame` in `compositeFrame`, and pass `original: video`; call `releaseEye()` in `stop`; add `eyeStatus()` and `eyeStats()` to the returned object. Everything is inert unless `s.eyeCorrect` is true.
8. `deps`: `onEyeStatus(status)` (called with `{state,reason,confidence,fade,maxShift,text}` or `null`), `acquireLandmarker` (test hook).

### UI

- `RecorderModal.jsx`: CSS `.eye-badge`; the badge in `renderViewport()`; `renderEyePanel()` inside `renderEffectsPanel()`; `onEyeStatus`, `paintEyeStatus`, `holdEyeCompare`; the handlers next to `[data-fx-frame]`; `onEyeStatus` passed in both `applyCameraEffects` calls; `paintEyeStatus()` at the end of `rerender()`; constructor fields `eyeOptIn`, `eyeStatusText`, `eyeHolding`.
- `Stream.tsx`: read `eyeCorrect: getEyeSession()` (it never comes from storage), pass `onEyeStatus` dispatching `recorder:eye-status`; keep the raw camera stream in `rawCamera`; a second `<video ref={rawRef}>` shown while `recorder:eye-compare` is held (a separate element: the recorded track is untouched).
- `CameraEffects.tsx`: exports `EYE_STATUS_EVENT`, `EYE_COMPARE_EVENT`; opt-in dialog, checkbox, strength slider (`eyeStrength` goes through the existing `change()`), hold-to-compare, status line, badge. The checkbox and slider are disabled while recording.

### Model, engine and caching

`eyeLandmarker.js` `create()` builds a `FaceLandmarker` in `runningMode: 'VIDEO'`, `numFaces: 1`, `outputFaceBlendshapes: true`, CPU delegate, from `FACE_MODEL.url` (`FaceTrackingEngine.ts`) with the bundled wasm. remix-new-editor already has `src/lib/freeImageEdit/ai/faceLandmarker.js` with `fetchModelBytes` (`modelCache.js`, the shared model cache) and `loadMediaPipe` (`mediapipeRuntime.js`). **Prefer those**: pass `acquireFaceLandmarker({ create })` a function that does what `getLandmarker` there does but with `runningMode: 'VIDEO'` and blendshapes on. Do not add a second face engine or a second copy of the model. `FaceTrackingEngine.ts` and `mediapipeTelemetry.ts` exist in remix-new-editor under `src/features/personalization/shared/personalization/localAI/`.

## 3. Behaviour that must stay identical in both apps

- Off by default; `saveEffects` never stores it as on; the opt-in dialog on every enable with the exact words: "This alters how your eyes look in the recording. Experimental. Not available as automatic correction for large look-aways. Viewers may not be told unless you tell them."
- Wording: "Eye contact correction (experimental, small adjustments only)". Never "AI eye contact fix". The detection in the coaching reports is a measure, not a correction.
- The model and engine are fetched only after the opt-in; released with the last user.
- Defaults in `EYE_CORRECT_DEFAULTS`: clamp 15 % of half the eye width (ceiling 25 %), dead band 4 %, look-away ramp 16 % to 30 %, head turn 0.10 to 0.18, UI strength 0.3. Change them in both apps together, and re-run the tests.
- The badge, status line and hold-to-compare are page elements and are never drawn on the recorded canvas.

## 4. Check after porting

`npx vitest run src/lib/recorder` with the copied tests; a studio build; then the browser specs `scripts/e2e-outreach/recorder-vo08.cjs` and `scripts/e2e-outreach/vo08/perf.cjs` need adapting to remix-new-editor's harness (they depend on the Video Outreach studio harness in `scripts/e2e-outreach/lib.cjs`). Their method is portable: a Chromium fake camera looping a still (`--use-file-for-fake-video-capture`), the model file served from disk to the app's model URL, two takes (strength 1 and strength 0) compared on the eye boxes and elsewhere.

## 5. What not to do

No lip-sync, no learned gaze-redirection model, no calibration in this slice, no server work. Real-face quality is **unverified**: keep the control experimental.

## 6. Parity with the coaching work (remix-new-editor `claude/vo-08-eye-contact`), added by the OpenHiggsBolt coaching port

Same behaviour and exports: `gazeCoach.js` (a copy, imports `gaze.js`), the 34 unit tests, the report definition (percentages over rated time, score formula, "Not sure" below 40% coverage), storage keys, `data-*` hooks (`data-assist="gaze"`, `data-gaze-*`, `data-tp-width`, `data-outreach-eye-check`, `data-eye-*`), the teleprompter `width`, the advice ids (`position-top`, `width-narrow`, `font-smaller`) and the wording ("(estimated)", "measures and coaches").

Differences to keep in mind (neither side needs to change for the other to work):
- OpenHiggsBolt has no `presenterAssist`, `liveCoach` or vision loader. Its live loop is `src/lib/recorder/gazeLive.js` over the shared `eyeLandmarker.js` (8 a second, CPU delegate), reading the raw camera through a hidden video, and reusing the eye adjustment's reading when both are on. The countdown still shows the chip (no warnings); remix-new-editor skips the countdown.
- Consent: an inline panel in the recorder and a browser confirm in the Checks card (remix-new-editor: its dialog). Same storage key, so one agreement covers both. The coach stays off if the key is missing.
- The scan is `scanFaces` (a hidden video seeked per frame, detecting on the video element, no canvas copy), still 6 frames a second capped at 400.
- Two recorders: the quick recorder (`RecorderModal.jsx`, opened by the Record step) has the full live coach; the Remotion Recorder studio (`features/recorder/app`) has only the teleprompter Width setting.
- The coach settings sit at the end of the recorder Settings panel; the strip sits under the experimental-adjustment badge.
- Remaining checks for both: real-face thresholds, calibration on people, blink handling, glasses. See `evidence/vo-08-eye-coaching.md`.

