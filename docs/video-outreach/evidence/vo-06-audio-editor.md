# VO-06 evidence: audio enhancement, editor and metadata

Branch `feat/vo-06-audio-editor`. Scope: live and post-recording noise removal, the audio chain, the editor, MediaInfo. Recorder, recovery, teleprompter and presenter are agent A's; overlays, FFmpeg export and persistence are agent C's.

Everything below ran in headless Chromium (`/opt/pw-browsers/chromium`, `--no-sandbox`) on **synthetic** material. No real microphone, camera or person was used. Where the harness stands in for something real it says so.

## Method and labels

| Label | Meaning |
|---|---|
| SYNTHETIC | A generated speech-like clip (`tests/video-outreach/outreach/rnnoiseFixture.js`: pitch-glide pulse train through formant resonators, 14 syllables, 8 s) plus fan-like noise, hum and hiss at 0.02 RMS (-34 dBFS). It is not a person talking. Numbers show the processing works, not how it sounds on a voice. |
| FAKE MIC | Chromium's `--use-file-for-fake-audio-capture` plays that clip as the "microphone", so the real `getUserMedia`, AudioWorklet, MediaStream and MediaRecorder paths run. It is not real hardware: no device latency, no room, no echo path. |
| BUILT | The production studio build (`cd apps/video-outreach && npx vite build`) served as static files. The browser loaded the built chunks, built worklets and the emitted MediaInfo `.wasm`, not the dev server. |
| STAND-IN | The harness plays roles the host app plays. A local server serves the build, `/media/rnnoise/rnnoise.wasm` and a fake storage upload endpoint (the build was made with `VITE_SUPABASE_URL=https://sb.test`, mapped to the local server). The access gate was satisfied with the host's own `window.__ovHostAccess` hook and the cached-entitlement global that `clerkEntitlements.js` documents. **No pricing or entitlement code was changed.** The FFmpeg core was fetched from unpkg once and replayed from disk. |

Scripts are in `docs/video-outreach/evidence/vo-06-audio-editor/scripts/` (they use absolute `/tmp/claude-0/...` paths from the session; they are the record of what ran, not CI).

## What already existed (reused, not rebuilt)

Inspected first. All of this is from PR #468 and was kept:

- Live RNNoise in the recorder: `denoiseStream.js` + `rnnoiseDenoise.worklet.js` (@jitsi/rnnoise-wasm, AudioWorklet), strength slider, pass-through fallback when AudioWorklet or WebAssembly is missing (`denoiseSupport()`).
- Voice leveler (gate, normalizer, limiter) as a worklet; level meter with clip hint; mic test; browser noise-suppression/echo/AGC switches.
- Post-recording engine: `rnnoise.js` + `rnnoiseEngine.js` (xiph build, `public/media/rnnoise/rnnoise.wasm`), before/after listen in Edit > Audio, `finishVideo` in `mediaTools.js` (FFmpeg: denoise first, then bass/treble/speed/split/reorder/freeze/loudness).
- Editor: trim, cuts, split, reorder, delete part, join, freeze frame, speed, frame step, volume, mute sections, fades, background music, before/after clips, non-destructive "Apply edits" (always renders from `draft.sourceVideo`).
- MediaInfo wasm emission fix (`?url` + `locateFile`).

No second noise-removal implementation was added.

## Defects found and fixed

| # | Defect | Evidence | Fix |
|---|---|---|---|
| 1 | **MediaInfo read the wrong bytes.** `readChunk` was written `(offset, length)`; mediainfo.js calls `readChunk(size, offset)`. PR #468 fixed the wasm loading, but with the arguments swapped MediaInfo got garbage. Also: duration was divided by 1000 although MediaInfo reports seconds, the audio track's bitrate overwrote the file's overall bitrate, the audio codec was returned as the video codec, and sample rate, channels, file size and audio codec were never read. | Real mediainfo.js on generated mp4/webm: with `(offset, length)` the result is `FileSize 0` and no tracks; with `(size, offset)` all tracks. | `metadataExtractor.js`: correct argument order; new pure `summarizeMediaInfo()`. |
| 2 | **Live noise removal's strength blend was misaligned by 20 ms.** The worklet delayed the original by the engine queue (480 samples) but the @jitsi build answers 959 samples later than the xiph build, so the cleaned sound is 1439 samples (29.98 ms) late, not 480. Any strength below 100% mixed the voice with a copy of itself 20 ms apart (comb filtering) and lost about 3 dB of speech; the "ready" message reported 480. | Real worklet, `OfflineAudioContext`, SYNTHETIC: wet path lag 1440 samples by envelope and waveform cross-correlation, dry path 480. At strength 50% speech level -28.15 dBFS, lower than both the dry (-24.39) and the cleaned (-25.55) sound. Node: @jitsi build direct frames lag 959, xiph build 479, identity through the framing engine 480. | `rnnoiseDenoise.worklet.js`: `WASM_LAG_SAMPLES_48K = 959`, `stageLatency()`; the dry ring and the reported latency use the whole delay. After: lag 1439 at every strength, speech at 50% -25.06 dBFS. The new test fails if the constant is 0. |
| 3 | **Finishing-only edits skipped FFmpeg** (noise removal with the model, bass/treble, speed, split/reorder, freeze, mute, fades never ran when nothing else was changed): `onlyCuts()` ignored `edit.finish`, so Apply took the quick segment path. Agent C found and fixed the same defect on `feat/vo-06-export`; this branch fixes it with a shared predicate (`editPath.js`) and a regression test. Merge: take either version; they are equivalent. | Test per finishing option. BUILT + FAKE: only "model noise removal 100%" now applies, pause floor in the exported file -34.2 -> -65.0 dBFS. | `lib/outreach/editPath.js` `isCutsOnly()`, used by `OutreachStudio.js`. |

## Added (missing before)

| Feature | Where | Notes |
|---|---|---|
| Original vs enhanced A/B in the recorder | `micChain.js`, `RecorderModal.testMic()` | "Test my microphone" now records the same microphone twice at once, plain and through the take's chain, and shows both players. When no stage is on, only the plain clip. Skipped stages are listed with the reason. |
| Microphone input gain (-12..+12 dB) with a clip guard | `gainStream.js`, setting `micGain`, slider in the recorder's audio panel | GainNode then a brick-wall DynamicsCompressor at -3 dB. Plain Web Audio, no worklet. Runs first in the chain. Pass-through if Web Audio is missing. |
| Undo / redo of the edit recipe | `editHistory.js`, buttons in the editor tab bar | Covers every recipe change including trim, cuts and silences. The recording is never changed. A slider drag is one step. |
| Voiceover insertion | `audioInserts.js`, Edit > Audio > Voiceovers | A recorded or uploaded audio file, or text spoken by the free local voice (Kokoro, existing `speakLocal`), placed at the playhead, mixed over the recording through the same timeline project the preview uses. Up to 8, volume 0..100%. |
| Video details (MediaInfo) | `mediaDetails.js`, Edit > Cut > Video details | Duration, resolution, video codec, audio codec, frame rate, bitrate, file size, container, audio sample rate, for the imported or recorded video the edit starts from. |

## RNNoise measurements

All SYNTHETIC. "Before" is `main` at the start of this work; "after" is this branch. Source clip: 8 s, noise floor -33.9 dBFS in the pauses, speech -24.4 dBFS.

### The built worklet in an OfflineAudioContext (deterministic)

| Strength | Pause floor | Speech level | SI-SDR vs the clean speech (speech spans) | Delay | Render time for 8 s of sound |
|---|---|---|---|---|---|
| input | -33.9 dBFS | -24.39 dBFS | 9.1 dB | | |
| 100% | -96.9 dBFS (63 dB lower) | -25.55 dBFS (-1.16 dB) | 10.6 dB (+1.5) | 1439 samples = 29.98 ms | 518 ms (0.065 x real time) |
| 50%, before the fix | -40.0 dBFS | **-28.15 dBFS** | not measured | dry 480, wet 1439 | 508 ms |
| 50%, after the fix | -40.0 dBFS (6.1 dB lower) | -25.06 dBFS | 11.0 dB (+1.9) | 1439 samples | 503 ms |
| 0% (pure delay) | -33.9 dBFS | -24.39 dBFS | 9.1 dB | 1439 samples | 478 ms |

SI-SDR (scale-invariant) goes up, so the cleaned speech is closer to the clean reference than the noisy input was: there is no distortion beyond the noise removed. Speech level drops 1.2 dB at 100%, which is RNNoise's usual behaviour.

Voice leveler on a clipped input (peak 1.6): output peak 0.89 (the -1 dBFS ceiling).

### Live, through `getUserMedia` (FAKE MIC, BUILT `micChain` chunk, 14 s each, one shared AudioContext clock to compare)

| Chain | Pause floor raw -> enhanced | Speech | Peak | Delay of the enhanced track vs the plain track | Chain start-up |
|---|---|---|---|---|---|
| noise removal 100% | -34.2 -> -92.1 dBFS | -24.4 -> -25.6 | 0.325 -> 0.295 | 37.1 ms with strength 0 (exact, a pure delay); about 80 ms measured at 100% (ambiguous: speech repeats at the pitch period) | 130 ms |
| noise removal 50% | -34.2 -> -40.2 | -24.4 -> -25.1 | 0.325 -> 0.310 | | 135 ms |
| gain x2 + noise removal 100% + leveler | -34.2 -> -93.9 | -24.4 -> -16.5 (+7.9) | 0.325 -> 0.815 (below the 0.89 ceiling) | 96.7 ms (exact, measured with strength 0) | 154 ms |
| gain x2 only | | | | 16.3 ms | 3 ms |
| leveler only | | | | 19.7 ms | 21 ms |

Latency and sync, honestly:

- The noise-removal stage itself delays the sound 30 ms. The recorder takes the picture straight from the camera, so the sound runs about 30 ms late against the picture with noise removal alone and about 97 ms late with gain, noise removal and the leveler on together. Every stage runs in its own AudioContext and each hop adds about 16 to 20 ms in this Chromium (FAKE MIC; real devices will differ). Audio that is 97 ms late is inside the ITU-R BT.1359 tolerance (audio up to 125 ms late) but would be noticed by a careful viewer.
- **Not fixed:** putting gain, noise removal and the leveler in one AudioContext would take out most of the hops. It means restructuring the three start-up blocks in `RecorderModal.startRecording`, which is agent A's file, so it is left as a follow-up.
- A/V sync of a real recording on real hardware was not measured.

Resource use: the noise worklet renders 8 s of sound in about 0.5 s offline (6.5% of real time on this machine, one core); the leveler 8 s in 27 to 35 ms. The @jitsi build is inlined in the worklet and loaded only when the setting is on.

## Recorder original-vs-enhanced test (BUILT, FAKE MIC, the real RecorderModal)

Settings: noise removal on, leveler on, gain +6 dB. Result: two players, "Original (the microphone as it is)" and "Enhanced (with your switches: input gain, noise removal, voice leveler)", both 3.96 s. Original -25.6 dBFS RMS, peak 0.417; enhanced -16.5 dBFS RMS, peak 0.889. Screenshot: `vo-06-audio-editor/recorder-original-vs-enhanced.png`.

## Editor, exported through the real pipeline (BUILT, STAND-IN, 640x360 25 fps mp4, 8 s, with the noisy clip as its sound)

Each row is a measured property of the exported file (ffprobe/ffmpeg on the uploaded result), not just a UI state.

| Feature | Result |
|---|---|
| Frame stepping | 75 next-frame clicks: "frame 75 . 3.00 s"; one previous-frame: "frame 74 . 2.96 s" |
| Split, delete, join | Split at 3.00 s gives parts 0-3 and 3-8; parts have Delete and "Join all parts" (covered by the existing and new unit tests; join and delete not re-run in Chromium) |
| Undo / redo | after split: undo available; after undo: 1 part, redo available; after redo: 2 parts again |
| Reorder | Later on part 1: order 3-8 then 0-3. Exported audio: output 1-6 s correlates 0.93 with source 3-8 s and 0.06 with source 0-5 s |
| Freeze frame | 1.0 s hold at 3.00 s; exported length 9.03 s (8 + 1); the held second is silent (-180 dBFS) |
| Model noise removal + bass | strength 90%, bass +0.5: pause floor in the exported file -34.1 -> -54.3 dBFS (the 10% dry share bounds it near -54), speech -24.4 -> -27.2 dBFS |
| Only model noise removal (the fixed quick-path case) | exported pause floor -34.2 -> -65.0 dBFS, length 8.00 s, offset 0.4 ms |
| Speed 1.25 | exported length 6.42 s (8 / 1.25); pitch preserved (`atempo`) |
| Mute a section | 6.0-7.0 s on the finished timeline: -52.6 dBFS at 6.0-6.4 s |
| Voiceover insertion | a 2 s 330 Hz clip (m4a) inserted at the 2.00 s playhead: 330 Hz energy at -24 dB exactly over 2.0-4.0 s of the export, -45 to -79 dB elsewhere |
| Background music + volume | 880 Hz music at volume 0.15 present through the whole export (-41 dB) |
| Original preserved | `draft.sourceVideo.url` still the original after every Apply; Apply always renders from it |
| Export carries the processed sound | the exported file's sound is the FFmpeg/RNNoise output, not the recording's |

Observed and not fixed: with a freeze and reorder the exported sound sat 23.7 ms late against the source content (the quick-path case above shows 0.4 ms); the container start times are both 0, so this is inside the render/encode and it is in agent C's export code.

A voiceover is placed on the timeline before the finishing pass (like music), so a time set while a speed other than 1 is chosen moves with the picture and sound. The slider range is 0..100% because the composition renderer clamps volume to 1.

MediaInfo in the BUILT page (the studio's own panel, the imported clip `ffprobe` also describes): Duration 0:08.00 (8.00 s), Resolution 640 x 360, Video codec AVC, Audio codec AAC, Frame rate 25 fps, Bitrate 907 kb/s overall, 128 kb/s audio, File size 906.5 KB, Container MPEG-4, Audio sample rate 48000 Hz, mono. ffprobe: h264 640x360 25 fps; aac 48000 Hz mono; 8.000000 s; 906519 bytes; the same. Screenshot: `vo-06-audio-editor/editor-video-details.png`. A webm made like a MediaRecorder recording (VP8 + Opus) and a sound-only file were checked in Node against ffprobe (`mediaInfo.vitest.test.js`); the recorder's own saved recording was not run through the panel.

Production build: the studio build emits `assets/MediaInfoModule-*.wasm` (`?url`) and `chunks/MediaInfoModule-*.js`; the page above loaded and ran it. The post-recording RNNoise model is served from the host's `public/media/rnnoise/` (not part of the studio build) and was served from there in the harness.

## Tests

`npx vitest run tests/video-outreach`: 14 files, 130 tests, all passing (9 files and 92 tests existed before; this branch adds 38). New:

| File | Tests | Covers |
|---|---|---|
| `outreach/editHistory.vitest.test.js` | 4 | undo, redo, branch drop, bound, clear |
| `outreach/editPath.vitest.test.js` | 13 | quick path vs full path per finishing option (regression), voiceover on the timeline project |
| `outreach/mediaInfo.vitest.test.js` | 4 | real MediaInfo wasm vs ffprobe on generated mp4, webm, wav; skipped if ffmpeg is missing |
| `recorder/denoiseLatency.vitest.test.js` | 4 | the real worklet and wasm: stage delay 1439, aligned dry/wet blend, level at 50% |
| `recorder/gainChain.vitest.test.js` | 9 | gain graph and limiter, fallbacks, settings range, chain order, skipped-stage reasons |
| `components/EditorTools.vitest.test.js` | +4 | undo/redo buttons, voiceover add/volume/remove, local-voice voiceover, video details |

Build: `cd apps/video-outreach && npx vite build` succeeds (the existing "use client" and sourcemap warnings only).

## Free APIs and libraries

| Technology | Feature it powers | Status | Browser support | Key / licence | Remaining limits |
|---|---|---|---|---|---|
| Web Audio API (AudioContext, GainNode, DynamicsCompressor, MediaStream nodes) | gain + limiter, level meter, chain | used (gain is new) | all current browsers | none | one AudioContext per stage adds 16-20 ms each |
| AudioWorklet | live RNNoise, leveler | used | Chrome, Edge, Firefox, Safari 14.1+ | none | missing -> the take is recorded on the plain mic and the panel says so |
| WebAssembly | RNNoise (both builds), MediaInfo | used | all current browsers | RNNoise BSD-3-Clause; @jitsi/rnnoise-wasm Apache-2.0; mediainfo.js / MediaInfoLib BSD-2-Clause | none |
| RNNoise (Xiph.Org) | live and post-recording noise removal | used, unchanged model | as WebAssembly | BSD-3-Clause, no key | two builds ship (jitsi live, xiph post), not merged; trained on speech, music may be damaged |
| MediaInfo.js | video details | used, bug fixed, panel added | as WebAssembly | BSD-2-Clause, no key | the file is read in chunks via a Blob slice; not tested on very large files |
| MediaRecorder / getUserMedia | recorder and the A/B test | used | all current | none | |
| FFmpeg.wasm (existing) | finishing pass | used, unchanged | WebAssembly | the core is loaded from unpkg; its licence was not re-reviewed on this branch | agent C's area; not re-reviewed here |
| Kokoro local voice (existing) | spoken voiceovers | reused | WebGPU/WASM per its engine | model licence not re-reviewed on this branch | first use downloads the model after consent |
| WebAssembly SIMD | faster audio DSP | evaluated, not added | Chrome, Edge, Firefox, Safari 16.4+ | | The noise worklet runs at 6.5% of real time, the leveler and gain are trivial; there is no problem for SIMD to solve. Whether the shipped wasm files already use SIMD was not checked. |
| WebCodecs | decode/encode helpers | evaluated, not added by this branch | Chromium, Safari 16.4+, Firefox 130+ | | The editor's render and export already go through the timeline renderer (agent C's area); no extra helper was needed here |
| AudioWorklet fallback (ScriptProcessorNode) | when AudioWorklet is missing | not added | | | Deprecated API; the existing pass-through with a reason is kept |
| OffscreenCanvas, WebGPU, PiP, StorageManager, File System Access | not audio/editor | not touched | | | agent A/C |

## Remaining limits

- Audio is 30 ms (noise removal alone) to about 97 ms (all three stages) later than the picture in the live chain, measured with a fake device. A single-AudioContext chain is the fix.
- No real microphone, speaker or camera was used; real-device latency, room noise and speech were not measured. SYNTHETIC speech-like numbers are not a claim about voices.
- The live "enhanced" path is not recorded separately: the take contains only the processed sound. The original-vs-enhanced listen is in the microphone test and, after recording, in Edit > Audio (cleans the first 12 s of the recording).
- Chrome only. Firefox and Safari were not run.
- Undo/redo keeps the recipe, not clips added as local before/after files.
- Join and delete part are covered by tests but were not re-driven in Chromium; the 23.7 ms offset noted above is unexplained.
