# VO-06 (agent A): recorder, recovery, teleprompter, presenter: evidence

Branch `feat/vo-06-recorder` (from `origin/main` 30164c526). Scope: the existing Video Outreach recorder (`apps/video-outreach`), completed rather than rebuilt. Another two branches cover audio/editor/export and overlays/FFmpeg/persistence; this one touches `OutreachStudio.js` in one place only (`openRecorder` passes the prospects and fallbacks).

Evidence levels used: **implemented** (code in place), **build-verified** (studio `vite build` passes), **browser-verified (synthetic)** (real Chromium, fake camera/microphone, canvas stand-in for the screen, stand-in host page), **production-verified** (none: nothing here was run on go.smartvid.app or smartvid.app).

## What already existed (reused, not rebuilt)

Recorder modal with all four modes, camera / microphone / screen choice, quality and frame rate, countdown, pause / resume, level meter, mic toggle, review with trim, retake, "Use this take" (`RecorderModal.jsx`); per-source MediaRecorder + OPFS files (`startRecorder.js`, `session.js`, `fileStorage.js`); the IndexedDB journal with Web Lock per take (`recoveryJournal.js`) and Recover / Delete rows; teleprompter overlay (DOM, scrolling, follow-my-voice, floating Document PiP window) and the Script card with the local script writer feeding `draft.script`; presenter shapes, presets, drag / resize (`presenterLayout.js`), MediaPipe selfie segmentation with blur, built-in / image / video backgrounds, shadow, edge softness, compare (`effects.js`); RNNoise live engine; Screen + Camera composition (`composeBoth.jsx`).

## Completed or fixed in this branch

| Area | Change | File |
|---|---|---|
| Recovery defect | "Recover" deleted the journal copy at once, so a reload before "Use" lost the take. The copy now stays until the take is used, downloaded, retaken or deleted; closing the window keeps a recovered take for next time | `RecorderModal.jsx` |
| Recovery defect | A finished take's journal copy was deleted at Stop, so a crash during review or during Screen + Camera combining lost it. It now stays until the take is used, retaken or the window is closed | `RecorderModal.jsx` |
| Recovery defect | A cut-off take's half-written file stayed in private file storage after Recover / Delete | `recoveryJournal.js` (`discardTake`) |
| Checkpoints | A piece is saved every 5 s (was 10 s); also flushed when the page is hidden, frozen, closed, or throws (`pagehide`, `freeze`, `visibilitychange`, `error`, `unhandledrejection`); close-tab warning while recording | `startRecorder.js`, `session.js`, `recoveryJournal.js` |
| Quota | `StorageManager.estimate` warns before recording when under 500 MB is free; a journal write that fails (quota) is reported once and later pieces are not stored (no gap that would make the file unplayable) while the take goes on | `recoveryJournal.js`, `RecorderModal.jsx` |
| Simultaneous sessions | Web Lock `ov-recording-session` (all tabs): a second tab cannot start a take. Per-take recovery claim lock so two tabs / a double click cannot recover or delete the same take | `recoveryJournal.js`, `RecorderModal.jsx` |
| Teleprompter | `{{firstname}}`, `{{company}}` ... filled in from a chosen prospect while reading (the stored script keeps the tokens); position top / middle / bottom; Pause script / Restart script during a take | `teleprompter.js`, `RecorderModal.jsx`, `OutreachStudio.js` |
| Presenter | Zoom and brightness of the presenter (recorded); the shape, place and size are remembered; the preview window now uses the final video's border and shadow proportions (`cqw` units) and `border-box` in both places | `effects.js`, `presenterLayout.js`, `composeBoth.jsx`, `RecorderModal.jsx` |
| Saving | File System Access API `showSaveFilePicker` (stream to a chosen file) with the old download as the fallback | `saveFile.js` |
| Storage leak | Screen + Camera combining left `__remotion_render:*` scratch files in private storage; the ones created by a render are removed (after the bytes are copied to memory) | `composeBoth.jsx` |

No new dependency, no network call, no key, no pricing / entitlement change.

## Tests

- New vitest files (47 tests): `tests/video-outreach/recorder/recoveryHardening` (12), `teleprompterPresenter` (8), `effectsPresenter` (5), `composeScratch` (2), `tests/video-outreach/components/RecorderCompletion` (20).
- Run: `npx vitest run tests/video-outreach tests/outreach/recorder-denoise*.test.ts tests/outreach/faceFrame.vitest.test.ts`: 16 files, 169 tests pass. `rnnoiseEngine.vitest.test.js` cannot load in this sparse worktree (needs `public/media/rnnoise/rnnoise.wasm`, not checked out); it fails the same way without my changes.
- Studio build: `cd apps/video-outreach && npx vite build` passes (built twice more after later edits; last build includes all code in the commit).
- Not run: repo lint (ESLint 9 in the shared `node_modules` does not read the repo's `.eslintrc.json`, so it could not run), the other e2e specs in `scripts/e2e-outreach` (`recorder-recovery.cjs` predates this change and was not re-run).

## Real Chromium run (synthetic): `scripts/e2e-outreach/recorder-vo06.cjs`

63 checks, 63 passed, 0 failed (`docs/video-outreach/evidence/vo-06-recorder.json`). Playwright Chromium build 1243 (headless) with `--use-fake-device-for-media-stream --use-fake-ui-for-media-stream`; the studio is the built bundle served by `scripts/e2e-outreach/serve.cjs` inside the stand-in host page. **Synthetic**: the camera is Chromium's test pattern (dark green, moving pie, no person), the microphone is its beep, the screen share is a canvas stream (blue with a moving square) standing in for `getDisplayMedia`, the second "tab" is a second page of the same browser context. A real camera, microphone, screen picker, real browser crash and a real face were not tested.

Every take was saved from the review player and decoded with ffprobe and `ffmpeg -f null` (exit 0 and frames counted):

| Take | Result |
|---|---|
| Camera (with Pause / Resume) | webm 640x480, 6.7 s, 113 frames, audio + video, decodes |
| Screen | webm 1280x720, 6.2 s, 35 frames, decodes |
| Screen + Camera | mp4 1920x1080, 30 fps, 6.3 s, 188 frames, audio, decodes (the combined video) |
| Voice only | webm, audio only, 6.1 s, decodes |
| Camera, mic off, 480p, 15 fps | no audio track; video 640x480 (within the 854x480 limit; the fake camera offers no larger size under that cap, so this shows the cap is not exceeded, not that 480p is hit exactly); average frame rate about 14.7 fps |
| Recovered after reload mid-take | about 10 s of a ~14 s take (last piece before the cut); video + audio, 200 frames; ffmpeg prints "File ended prematurely" for the cut-off end, exit 0 |

Other checks passed: level meter moves in all four modes; brightness 150% gives a mean luma of 154 vs 29 at 100%; the teleprompter shows the script with Ann / Acme filled in, switches to Cara, moves to the bottom, shows Pause / Restart script mid-take, and the recorded frames have no white script pixels in the top band (4 frames; the overlay screenshot has them, as a positive control); circle vs square presenter: the corner of the presenter box shows the screen for a circle and the camera / border for a square in the finished 1920x1080 file; the shape is remembered after reload; a second tab is refused while the first records and allowed after; a low-space warning appears; interruption + reload offers Recover and Delete; a double click on Recover recovers once; reload before Use still offers it; Use imports it into the editor draft; once used it is not offered again; Delete removes it; no recorder files or renderer scratch files remain in private storage; a normally finished take leaves nothing; no page errors; nothing left the machine.

Observation: in one earlier run ffmpeg printed "non monotonically increasing dts" (value 63 >= 63) for the Pause / Resume camera take while still decoding to the end; later runs of the same take were clean. Not investigated further.

## Free APIs and libraries

| Technology | Feature it powers | Status | Browser support | Key / licence | Limits |
|---|---|---|---|---|---|
| MediaRecorder, getUserMedia, getDisplayMedia, MediaDevices | All four modes, device lists | existing, browser-verified (synthetic) | Chromium, Firefox, Safari (codec differs: mp4 vs webm) | none | Real devices untested |
| Web Audio API | Level meters, voice leveler, RNNoise worklet, computer-sound mix | existing | all current | none | |
| Canvas API (`captureStream`) | Effects, drawing, presenter zoom / brightness | existing + extended, browser-verified (synthetic) | all current | none | Main thread |
| IndexedDB | Recovery journal | existing, completed, browser-verified (synthetic) | all current | none | Private windows may refuse |
| Web Locks API | One recording at a time; take-in-progress vs cut off; recovery claim | existing + extended, browser-verified (synthetic) | Chromium, Firefox, Safari 15.4+ | none | Without it the 30 s quiet period decides and tabs are not stopped from recording together |
| StorageManager.estimate | Low-space warning | new, browser-verified (synthetic estimate) | Chromium, Firefox, Safari 17+ | none | Estimate only |
| File System Access API (`showSaveFilePicker`) | Save a take to a chosen file | new, unit-tested only (headless cannot open the picker) | Chromium / Edge; others use download | none | Not exercised in a real browser |
| MediaPipe Selfie Segmenter (`@mediapipe/tasks-vision`) | Blur, background replacement, face framing | existing | WebGL/WASM browsers; GPU delegate with CPU fallback | Apache-2.0, no key | Not run on a real face |
| Document Picture-in-Picture | Floating script and floating controls | existing | Chromium 116+ only | none | Not tested here |
| Screen Wake Lock | Screen stays on while recording | existing | Chromium, Safari 16.4+, Firefox 126+ | none | |
| @remotion/web-renderer (WebCodecs) | Screen + Camera combining | existing, browser-verified (synthetic) | Chromium best | Remotion free licence as already configured | In this sandbox its licence ping to www.remotion.pro is blocked (403); rendering still worked |
| OffscreenCanvas | Move effects to a worker | evaluated, not built | Chromium, Firefox, Safari 16.4+ | none | The segmenter and `captureStream` work on the main thread today; a worker port is large and the benefit is unmeasured |
| WebGPU | Faster segmentation | evaluated, not built separately | Chromium, partial elsewhere | none | MediaPipe already picks its GPU delegate and falls back to CPU |
| ONNX Runtime Web, WebAssembly SIMD | Local AI (Kokoro, Whisper) and RNNoise | existing, not part of this change | modern browsers | Apache-2.0 / MIT / model licences as in earlier VO tasks | Recorder background removal uses MediaPipe, not ONNX |

## Remaining limits

- Everything above is synthetic. Real camera, microphone, screen picker and a person in front of the camera were not verified; nothing was verified on production.
- A recovered take is cut at the last saved piece (about 5 s before the crash), and for a Screen + Camera take the camera and screen come back as two separate takes, not the combined video.
- With no Web Locks (old Safari) two tabs can still record at once.
- If the person shares the Video Outreach tab itself, the teleprompter overlay is part of what is shared; the floating script window avoids this for other windows.
- `OutreachStudio.js` still passes the whole contact list to the recorder (up to 500 prospects) for the prospect picker.
- Per-prospect variables only change what is read; the recorded video is the same for every prospect.
