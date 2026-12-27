# VO-06 evidence: overlays, export, performance, persistence (agent C)

Labels used throughout: **SYNTHETIC** = generated test clips (flat colour / testsrc2 with a white flash and a 1 kHz tone burst at 2.000 s as a clap marker). **Headless Chromium 158, Linux, software encoders** = not real hardware, not a customer machine. **STAND-IN** = the host page, signed-in user, Supabase storage and CDN are answered by a local test server (`scripts/e2e-outreach-vo06/serve.cjs`, `studio-lib.cjs`); nothing here ran against production (go.smartvid.app / smartvid.app) or real Supabase. The renderer, FFmpeg.wasm and RNNoise ran for real.

## What already existed (reused, not rebuilt)
Remotion web renderer in the sandboxed export runner (WebCodecs via mediabunny), shared preview/export model (`timelineToComposition`), FFmpeg.wasm finishing pass (`mediaTools.finishVideo`), RNNoise, approved-info machinery (`researchValues`, `sceneValues`, `registerTokenSource`), draft save (localStorage + IndexedDB copy + Videos library), media upload to Supabase storage, campaign publish.

## What was missing and is now done
| Item | Change |
|---|---|
| Output choices | `lib/outreach/exportPlan.js` (pure): format MP4 H.264 / WebM VP9, 720p / 1080p, 24 / 30 / 60 fps, probed with `VideoEncoder.isConfigSupported`; a format the browser cannot make is replaced and the user told. 4K, MOV, MKV are deliberately **not offered** (not verified). Stored as `edit.output`, part of the recipe key only when non-default (existing applied edits stay up to date). |
| Estimated size | `estimateOutput` (upper bound, calibrated on this matrix); shown on the Export tab. |
| Warnings | device memory, long Full HD, JS heap, storage low; storage-full is a blocker that stops Apply before rendering. |
| Download | "Download edited video" button, File System Access picker where present, anchor download fallback. |
| Duplicate jobs | `createJobGuard` around Apply edits; Apply disabled while running; second start refused. |
| Cancel / retry | Stop gives a clean "Stopped" state; failed starts and failures offer the studio's existing Try again. |
| Intro/outro clips | were session-only blob: URLs, lost on reload. Now uploaded with the existing uploader and saved (https only); a failed upload falls back to this-session-only with a visible notice. |
| Finishing pass bug | an edit needing only sound clean-up (RNNoise, noise, voice, fades, speed...) took the quick segment path and skipped FFmpeg entirely. `onlyCuts` now also requires no finishing steps. (found by the studio RNNoise test: the model was never requested). |
| Defects in `mediaTools` | cancel during FFmpeg surfaced as the raw "called FFmpeg.terminate()"; Stop during the core download did not stop; a failed core load leaked the worker and 30 MB of blob URLs and gave "Failed to fetch". All fixed (AbortError, terminate, revoke, friendly message). |
| Runner reuse | `exportClient` keeps the export iframe for back-to-back jobs and removes it after 60 s idle (never while running). |

No new dependencies. No migrations, tables or buckets. No pricing or entitlement change. No Remotion change.

## Tests (vitest, `tests/outreach/`)
`exportPlan` 22, `previewExportAgreement` 23, `overlayApproved` 5, `projectPersistence` 7 = **57 new, all pass**. Regression run `npx vitest run tests/outreach tests/video-outreach`: 1009 passed, 4 failed, 6 files failed to load, 1 skipped. Every failure is caused by this sparse checkout lacking `supabase/`, `scripts/*.mjs`, `app/` or `public/mediapipe` (ENOENT / cannot-find-module); none touches code changed here. A full checkout was not available (disk).

Preview vs export agreement (task 7): one project JSON (trim, cut, intro/outro, transition, burned captions, text / lower-third / logo / image / sticker overlays, a per-prospect overlay, B-roll pip/full/website, music) is converted by the same function for preview (720p30) and export (720p30, 1080p30, 720p24, 1080p60); aspect, duration, layer order, geometry (% of frame), style, source, start/end (within one frame), transitions and audio are equal. Per-prospect overlays are not burned into a shared export. Approved-only (task 7): unscanned/unapproved facts, offers, quotes, pictures and logos never reach overlay text or image; approved facts, the chosen product picture and the approved logo do; an expired offer is not drawn.

## Real exports (SYNTHETIC input, headless Chromium, software encoders, product `exportModel` + runner)
`scripts/e2e-outreach-vo06/ex_matrix.cjs`, results `vo-06-export-matrix.json`. 24 exports: MP4 and WebM x 720p and 1080p x 24/30/60 fps x flat and motion source. ffprobe facts for every file: exact resolution (1280x720 / 1920x1080), exact fps (24/30/60), h264+aac (mp4) or vp9+opus (webm), duration 6.016 s (mp4) / 6.02 s (webm) for a 6.0 s source, clap in audio at 2.0000 s and flash in video at 2.000 s (A/V delta 0), logo overlay bounding box left 83.1 / top 5 / right 90.6 / bottom 18.9 % in every file (geometry 80/5/14x14 contain). Render time for 6 s: 720p30 about 3.2 s, 1080p30 about 4.8 s, 1080p60 8.5-10.7 s. Sizes (6 s motion clip): MP4 720p 2.16 MB, 1080p 4.6 MB; WebM 720p 1.0 MB (60 fps 1.7), 1080p 1.9 MB (60 fps 3.1). The estimate formula was recalibrated against these (the first version under-estimated).

Full composite (`ex_full.cjs`): intro 3 s + main (trim, cut) + outro 2.5 s, fade transitions, burned captions, logo/image/text overlays, B-roll pip, music, and a voice WAV clip (**stand-in for a Kokoro voiceover; Kokoro itself was not run**). Duration 10.005 s (expected 10); clap at 4.0000 s; intro 300 Hz and outro 500 Hz tones present; music 220 Hz present; voice 800 Hz at 5.8-6.6 s only; logo 83.1/5/90.6/18.9, product image 59.4/40/85.6/75, pip 3.1/3.3/36.9/36.7 %.
Campaign contact video (`ex_campaign.cjs`, through `buildCampaignProject` + `buildViewerModel`): background image full frame, circular presenter bubble bottom-left, greeting voice present, bubble flash and clap in sync, 6.016 s 720p30 MP4.

FFmpeg finishing (`ex_finish.cjs`, 6 s 720p, 2.16 MB in): Small file 0.62 MB, High quality 2.39 MB, louder 2.13 MB (stream copy); A/V sync preserved; loudness change not meaningful on the synthetic source (not claimed).

## Cancel and retry
exportModel: pre-aborted signal rejects in 130 ms without rendering; cancel at about 20 % of a 12 s 1080p60 job rejects within 45 ms; retry of the same job succeeded (17.3 s, 9.03 MB, 1920x1080 60 fps h264, 12.01 s, clap 2.0 s). Three further cancels left one runner iframe and flat heap. FFmpeg: cancel mid-run gives AbortError, cancel during core load gives AbortError with 0 workers, retry after cancel OK, core blocked gives the friendly error with 0 workers; the FFmpeg worker target is gone about 2 s after a cancel (not a leak).
In the studio (`st_export.cjs`, STAND-IN host/storage, 22 checks pass): Stop at 2.5 s of a 1080p60 apply shows "Stopped", nothing uploaded; the next Apply edits succeeds with exactly one upload. Double click is refused (button disabled while running). Downloaded WebM 720p 24 fps: vp9/opus, 1280x720, 24 fps, 6.02 s, 207 KB, logo at 83.1 %/5 %, clap 2.0 s = flash 2.0 s, file name `<campaign>-720p-24fps.webm`. Small-file apply through the studio: h264/aac 1280x720 30 fps 6.016 s, 32.7 KB.

## Performance (task 10)
- Lazy loading (`st_perf.cjs`, `st_lazy.cjs`, STAND-IN): studio open: 29 requests, none of ffmpeg-core, rnnoise.wasm, MediaPipe, segmenter models, Kokoro, ONNX, Whisper. After opening the editor and visiting all 9 tabs: 44 requests, still none. With RNNoise switched on in the draft, nothing is requested until Apply; after Apply the RNNoise model (local /media/rnnoise/rnnoise.wasm) and FFmpeg core are requested once. A standard-size render requests no FFmpeg.
- Memory (`ex_mem.cjs`, browser process tree RSS, SYNTHETIC): page open 784 MB; after two 1080p30 12 s exports with the runner kept (old behaviour) 1504 MB; after the new idle release 810 MB (about 694 MB freed). Core blob URLs revoked after load (about 30 MB).
- Warnings (stubbed device values, STAND-IN): a device reporting 2 GB memory is warned for Full HD and nothing is blocked; 720p clears it; a storage estimate with 100 KB free stops Apply before any render or upload, with a Try again button.
- RNNoise path in the studio (overlaps agent B's area, used only to verify lazy load and the finishing-path fix): enhanced 8 s clip exports as h264/aac mono 8.00 s. Mean volume of the synthetic noisy clip is unchanged (-15.6 to -15.9 dB), so noise reduction quality is **not** demonstrated here.

## Persistence (task 11)
Honest finding: the working draft is stored on the device (localStorage `outreach-draft-v1`, an IndexedDB copy, and the Videos library) and recordings, edited clips, voices and intro/outro clips are uploaded to the existing Supabase storage and referenced by https address; a generated campaign is published to the existing `published_videos`. There is **no** Supabase copy of an unpublished draft and none was added (it needs a new table, which was out of scope). `projectPersistence.vitest.test.ts` proves save, reload and library reopen preserve original recording, edited clip, timeline (trim/cuts/transition), look, overlays, B-roll, captions (burn-in settings and lines), music, finish/RNNoise settings, background, voice, chapters and `edit.output`, and that the reopened edit builds an identical project. Studio level: `edit.output` persisted after Apply (draft check). Not run in the browser: IDB-restore after clearing localStorage, library reopen in the UI (covered by vitest only).

## Free API and library status
| Technology | Feature | Status | Browsers | Keys / licence / limits |
|---|---|---|---|---|
| WebCodecs (VideoEncoder/AudioEncoder) | render and encode in Remotion web renderer; support probing in `exportPlan` | in use (existing + probe added) | Chrome/Edge 94+, Safari 16.4+, Firefox 130+ (partial); AAC audio falls back to mediabunny wasm | no key; browser API |
| MediaRecorder / getUserMedia | recorder | existing, not touched here | all modern | no key |
| FFmpeg.wasm 0.12.6 | optional finishing pass (small/high, loudness, RNNoise, speed, fades) | existing, lazy, defects fixed | needs WASM + Worker; single-thread core (no SharedArrayBuffer needed) | no key; core fetched from unpkg at runtime (`VITE_FFMPEG_CORE_BASE` override); LGPL/GPL parts depend on the core build, not re-verified here; always outputs MP4 |
| RNNoise | background noise removal | existing, lazy | WASM | BSD-3; verified on request only |
| Remotion web renderer | preview/export model | existing, unchanged | Chromium-class | free-license as before; telemetry call to remotion.pro fails offline, harmless, pre-existing |
| StorageManager.estimate | storage warning/blocker | added | Chrome, Edge, Firefox, Safari 17 | no key |
| navigator.deviceMemory, performance.memory | memory warnings | added | Chromium only; absent elsewhere, then no warning | no key |
| File System Access (showSaveFilePicker) | Download edited video | added with download fallback | Chrome/Edge desktop; others use download | no key |
| Web Locks, IndexedDB | recovery (agent A), draft copy | existing | modern browsers | no key |
| OffscreenCanvas | background composition | evaluated, not added | Chrome, Edge, Firefox, Safari 16.4 | Remotion already renders off the main thread inside the sandbox iframe; no measured benefit |
| WebGPU | AI acceleration | not added | Chrome/Edge, partial elsewhere | no export benefit |
| Picture-in-Picture | floating preview | not added | Chromium, Safari | no export benefit |
| WASM SIMD | audio/video speed-up | not added | all current browsers | FFmpeg core is not SIMD built; no benefit shown |

## Remaining limits
Estimates are upper bounds from one 720p complex clip. 4K, MOV, MKV not verified so not offered. Kokoro not run (WAV stand-in). All runs synthetic, software encoders, headless; no real GPU/hardware encoder, no Safari/Firefox, no production. Export on low-memory devices only warns; there is no automatic tiling fallback beyond the existing mp4 to webm retry. The two FFmpeg-core hosts (unpkg) need network at first use.
