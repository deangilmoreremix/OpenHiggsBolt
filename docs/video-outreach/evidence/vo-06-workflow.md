# VO-06 evidence: the whole workflow on the merged build (task 12/13)

Branch `feat/vo-06-complete` (recorder + audio/editor + export merged). One real headless Chromium session (Playwright, Chromium 158, Linux, software encoders) drives the BUILT studio (`apps/video-outreach`, Vite build) through its real UI, from a business profile to a downloaded MP4, then saves, reopens and hands the video to Video Pages, with the interruption / recovery, export cancel / retry and MediaInfo checks in the same session.

Labels: **REAL** = ran for real in the browser (the local writer model, RNNoise, MediaPipe segmentation, Kokoro, the Remotion web renderer with WebCodecs, FFmpeg.wasm). **SYNTHETIC** = test input (Chromium's fake camera test pattern, a synthetic noisy-voice WAV as the fake microphone, a canvas stream in place of `getDisplayMedia`, a 1 kHz tone + white flash fixture for sync). **STAND-IN** = answered by a local test server, not a production service: the host page (`scripts/e2e-outreach/harness.html`), the signed-in user, the saved business profile, the research service, Supabase storage (kept in memory), the Video Pages window, and the CDN / Hugging Face / unpkg files, which are served from disk (the files are the real ones: FFmpeg core 0.12.6, SmolLM2-360M-Instruct q4, Kokoro-82M q8, MediaPipe selfie segmenter). Nothing ran against go.smartvid.app, smartvid.app or a real Supabase. Nothing here is production-verified.

How to run: `OV_BUILD=<studio build> PORT=3222 node scripts/e2e-outreach/serve.cjs &` then `node scripts/e2e-outreach-vo06/workflow.cjs` (all stages; `FAST=1` and `STOP=<stage>` are developer shortcuts and were NOT used for the results below). Final run: **66 checks, 66 passed, 0 failed** (`vo-06-workflow/workflow-results.json`). Other specs: `sync.cjs` (A/V sync and voiceover placement per export path), `mediainfo.cjs` (the details panel on a real export).

## Workflow, step by step

| # | Step | Result |
|---|---|---|
| 0 | Studio open | No page errors. 29 requests; none for FFmpeg, RNNoise, segmentation, Kokoro or any model file (request log of the page, frames and workers). |
| 1 | Approved business profile (STAND-IN host profile "Cara", Saved Bakery) | Offered as a saved profile. Typed approved values (business name, product "sourdough loaves", city Tampa, industry Bakery) are stored as overrides for Cara only. Review card approvals saved. |
| 2 | Personalised script, local writer | The writer is offered only the approved facts and says "Not used: service, testimonial, location, offer". **REAL SmolLM2-360M-Instruct** (q4, 388 MB, wasm backend because headless Chromium has no WebGPU): download 8 s from the local disk cache, write 35 s on CPU. Source = model, not the template fallback. Grounding note: "Every number, name and claim in this draft matches the facts you supplied." Caveat (honest): the draft is close to the worked example in the prompt, and the grounding check did not flag "It explains how sourdough loaves work", which the facts do not state. "Use this draft" fills the recording script. |
| 3 | Teleprompter | Shows the personalised script. |
| 4 | Recording (REAL MediaRecorder on SYNTHETIC devices) | Plain camera take: 640x480 VP8/Opus, decodes. Screen take (canvas stand-in): 1280x720, 5.14 s, decodes. Screen + camera: 1920x1080 H.264/AAC MP4, 5.2 s, decodes. Pause shows PAUSED and resume continues; the 3 s countdown ran (4.7 s from Start to recording state); the mic level meter moves. |
| 5 | Presenter / background | Blur chosen: `vision_wasm_internal-*.js/.wasm` and `selfie_segmenter.tflite` are fetched only then. Remembered look: blur, zoom 1.15, brightness 1.1. |
| 6 | RNNoise-enhanced microphone | RNNoise worklet requested only after the switch was turned on. Enhanced take 10.40 s, pause floor -84 dBFS vs -31 dBFS for the plain take (more than 10 dB lower), voice level within 6 dB of the plain take. |
| 7 | Use recording | Uploaded to the (stand-in) storage, set as the campaign video. The uploaded file is the recorded take (344,774 bytes, decodes, VP8/Opus). |
| 8 | Edit: trim, split, reorder, freeze | Trim 0.4 to 8.6 s. Splits at 5.2 s and 6.8 s give three parts. Reorder moves the last part before the middle one: segments `[[0,5.2],[6.83,8.2],[5.2,6.83]]`. Freeze at 6.83 s for 1 s. Undo then redo restores the freeze. |
| 9 | Overlays (approved only) | Approved text "Saved Bakery · Tampa" (box left 15 / top 11 / 70 x 12 %), a logo (83 / 64 / 14 x 14 %), and a text carrying the unapproved `{{service}}` value. |
| 10 | Kokoro voiceover | **REAL Kokoro-82M q8** (`kokoro-*.js` chunk, `model_quantized.onnx`, `voices/af_heart.bin`) via the Audio tab: 13 s from the disk cache, 4.12 s of 24 kHz speech, uploaded and decodes. Placed at 1.0 s. |
| 11 | Preview | The playhead advances while playing (3.1 s to 5.4 s in 2.5 s). |
| 12 | Export a REAL file (Remotion web renderer + WebCodecs, then FFmpeg.wasm for reorder / freeze) | 720p / 30 fps MP4 in 14 s. Progress shown: "Rendering your edits", "Finishing with FFmpeg". FFmpeg core requested only at this point. No page errors during the export (the sandboxed export runner). Downloaded file is byte-identical to the file uploaded for the campaign. |
| 13 | Save, reopen | "Save & Close", full page reload: the exported video, parts, freeze, three overlays and the voiceover are all still in the saved draft. |
| 14 | Video Pages hand-off (STAND-IN host window) | The studio calls the host's Video Pages window with the exported video URL (`..._edited.mp4`, title, studio "outreach") and the contacts. Note: exporting clears the AI intro fallback greeting by design ("Check the voice step"), so the step was redone with the free local voice before the Page step would open. |
| 15 | Export cancel and retry | Stop mid-render: "Stopped. Nothing was changed; press Apply edits to start again." Nothing uploaded. Apply again: finished, one upload, 24 fps H.264/AAC MP4 960x720, 9.213 s, decodes. |
| 16 | Interrupted recording, reload, recover, import | A take was recording for 14 s, the page was reloaded without stopping (what a closed tab does). The recorder offered Recover / Delete. Recover opened a take that plays in the browser player (9.74 s, 640x480) and decodes with ffmpeg up to the cut-off (exit 0; ffmpeg warns "File ended prematurely" because an interrupted WebM never got its final header: expected). "Use recording" uploaded it and set it as the video. Reopening the recorder offered nothing again. |
| 17 | MediaInfo panel on the built page | See below. |

## The exported file (`export-final.mp4`, ffprobe and ffmpeg)

- Container mov/mp4, 314,428 bytes, duration 9.200 s (hand-computed: 8.2 s of picture after the trim + 1.0 s freeze hold = 9.2 s; the studio reported 9).
- Video H.264, yuv420p, 960x720 (the 720p choice on a 4:3 take; the estimate line says 960×720), 30 fps, stream duration 9.200 s. Audio AAC 48 kHz stereo, stream duration 9.200 s. `ffmpeg -f null` decodes it with exit status 0 and no warnings.
- Overlays, measured on decoded frames: the approved text box has 14.4 % bright pixels at 1.0 s and 0 % at 7.0 s (its end time is 5 s); the `{{service}}` box has 0 % (the unapproved value is NOT drawn); the logo (solid red-orange square) is found at left 84.8 % / top 64.2 % / right 95.2 % / bottom 78.1 % inside the placed box 83-97 % / 64-78 % (the picture is fitted and centred in its box).
- Enhanced audio carried into the export: pause floor -140 dBFS (digital silence between phrases) vs the recorded enhanced take -84 dBFS and the plain take -31 dBFS; voice -17.4 dB. The RNNoise result survives the Remotion render and the FFmpeg finishing pass.
- Voiceover: the first 0.7 s of the stored Kokoro file correlates (0.63) in the export exactly at the placed time, 1.000 s (offset 0 ms).
- A/V sync: see the sync table below; the workflow take itself has no clap marker, so sync is measured on the clap fixture through the same Export tab.

## A/V sync and voiceover placement per export path (`sync.cjs`, SYNTHETIC clap fixture)

Source: 6 s clip, 1280x720 30 fps, white flash and 1 kHz tone burst together at 2.000 s (H.264/AAC `src_clap.mp4`, and VP8/Opus `src_clap.webm` like a recorded take). Each variant was applied and downloaded through the real Export tab. `clap` is the tone onset found in the audio, `flash` the first bright frame; delta = clap - flash.

| Path | Duration (expected) | Size, fps | clap (audio) | flash (video) | delta | Same result for the WebM source |
|---|---|---|---|---|---|---|
| Trim only (quick segment render) | 5.013 s (5) | 1920x1080 30 | 1.5001 | 1.500 | 0.06 ms | yes (-0.44 ms audio side) |
| Render only (720p, 24 fps) | 6.016 s (6) | 1280x720 24 | 2.0001 | 2.000 | 0.06 ms | yes |
| Freeze (hold 1 s at 3 s) | 7.000 s (7) | 1280x720 30 | 2.0001 | 2.000 | 0.06 ms | n/a |
| Reorder | 6.000 s (6) | 1280x720 30 | 5.0001 | 5.000 | 0.06 ms | n/a |
| Reorder + freeze | 7.000 s (7) | 1280x720 30 | 6.0001 | 6.000 | 0.06 ms | yes |
| Voiceover, render path | 6.016 s | 1280x720 24 | n/a (voice mixed over the tone) | | | voiceover head found at 1.000 s, placed 1.000 s (0 ms) |
| Voiceover, reorder + freeze path | 7.000 s | 1280x720 30 | n/a | | | voiceover head found at 1.000 s, placed 1.000 s (0 ms) |

The **23.7 ms audio offset** reported by the audio agent was NOT reproduced on the merged build: on every path above, for MP4 and WebM sources, the audio and the picture marker agree within 0.5 ms (about 1/100 of a video frame). It was not "explained" or fixed because it did not occur here; the cause the audio agent saw may have been specific to its earlier measurement set-up or an earlier merge state. If it appears again, `sync.cjs` is the way to catch it.

Voiceover limit (found while measuring, not fixed): the voiceover is mixed into the render pass (`voiceoverTracks` in `editTools.js`, "at = seconds on the finished timeline" before the finishing pass), and reorder / freeze run afterwards in FFmpeg. A voiceover that crosses a part boundary is therefore cut up and moved with the picture (a 4.12 s voiceover at 1.0 s was found starting at 1.0 s but chopped after the first part). Fix would be to mix voiceovers after the finishing pass (an `amix` in `finishArgs`); out of scope for this task.

## MediaInfo panel on the BUILT page vs ffprobe

The panel describes the recording the edit starts from. In the workflow it is the recorded take (10.401 s WebM): panel Duration 0:10.40, Resolution 640 x 480, VP8, Opus, WebM, 48000 Hz stereo, 344.8 KB, 265 kb/s overall; ffprobe: 10.401 s, 640x480, vp8, opus, matroska/webm, 48000 Hz 2 ch, 344,774 bytes, 265,185 bit/s. Frame rate shows "not available" because a recorded WebM stores no frame rate (ffprobe reports 0/0 too). `mediainfo.cjs` repeats this on the real exported MP4: Duration 0:09.20, 960 x 720, AVC, AAC, 30 fps, MPEG-4, 48000 Hz stereo, 316.9 KB, 275 kb/s overall (ffprobe 9.203 s, h264, aac, 30 fps, 316,869 bytes, 275,448 bit/s). All eight comparisons equal.

## Lazy loading

Studio open: 29 requests, none for FFmpeg core, RNNoise, MediaPipe, Kokoro, ONNX or Hugging Face files. Each heavy file appears in the request log only when its feature is used: model files at "Write", segmentation at "Blur", RNNoise at the noise switch, Kokoro at "Speak it", FFmpeg core at the first Apply that needs it.

## Defects found and fixed at the seams

1. **Recorder: the final piece of a take could be dropped** (`apps/video-outreach/src/lib/recorder/startRecorder.js`, `stopAndWaitUntilDone`). It resolved on the first `dataavailable` after `stop()`. With 5 s timed pieces a piece already in flight could be taken for the final one, the real last piece was then never written, and the take ended inside a WebM cluster ("File ended prematurely"). Seen in 2 of 4 takes of the first workflow run (stops near a 5 s boundary); intermittent. It now keeps writing every piece and resolves on the recorder's `stop` event after the last write. Cause read from the code and reproduced as a unit test (the fake recorder now behaves like a real one: final `dataavailable`, then `stop`); the race itself was not captured in a browser event log. New test: `tests/video-outreach/recorder/stopTail.vitest.test.js` (3 tests; fails on the old code). In the final browser run all four takes (plain, screen, screen + camera, enhanced) decode cleanly.
2. **Test server (stand-in) lacked the CORS header production sends**: `netlify.toml` sets `Access-Control-Allow-Origin: *` for `/video-outreach-app/*`; the local `serve.cjs` did not, so the sandboxed export runner (origin `null`) could not load its modules and every export hung. Fixed in the stand-in only (`scripts/e2e-outreach/serve.cjs`); not a product defect.
3. Reported by the coordinator and checked, not reproducible on the merged build: the sandboxed-iframe `localStorage` page error in export render (the page errors list during the export is empty; `export-runner/sandboxShims.js` is in place); `onlyCuts()` / output reconciliation (`OutreachStudio.js` line 644 requires both cuts-only AND the default output: trim only took the quick path at the default 1080p/30, and a 720p/24 choice went through the Remotion render, both measured above); the enhanced-audio hand-off to export (measured above, floor preserved).

## Limits and what is not claimed

- Headless Chromium on Linux with software encoders and a fake camera / microphone: not real hardware, not a customer machine, no real face (the segmentation ran on a test pattern), no real speech into the recorder (the noisy WAV is synthetic).
- The studio was opened with a stand-in earlier video for the profile stage (the Prospects step needs a video); the recorded take then replaced it.
- The voiceover is cut up by reorder / freeze (above). A voiceover crossing a part boundary needs re-placing after a reorder.
- Exporting clears the AI intro fallback greeting by design; the workflow remade it with the free local voice before the Video Pages step.
- The recovery test is a reload mid-take, not a real browser crash; the recovered file has no final WebM header, so ffmpeg prints a warning at the cut-off.
- The local writer's output is only lightly grounded (see step 2), and the model needs about 388 MB of download on first use.
- Nothing was run against production (go.smartvid.app / smartvid.app) or real Supabase / Video Pages.

Files: `vo-06-workflow/workflow-results.json` (all 66 checks and every measured fact), `vo-06-workflow/sync-results-src_clap_mp4.json`, `vo-06-workflow/sync-results-src_clap_webm.json`, `vo-06-workflow/shot-*.png`. Specs: `scripts/e2e-outreach-vo06/{workflow,workflow-lib,sync,mediainfo}.cjs`.
