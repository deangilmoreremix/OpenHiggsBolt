# VO-04 evidence: Kokoro local voiceover

Branch `feat/vo-04-kokoro`. Evidence levels: implemented / integrated / build-verified / browser-verified / runtime-verified.
"runtime-verified" means real Kokoro inference ran in Chromium against the production build of `apps/video-outreach`.
No audio was mocked or prerecorded. Only the Supabase storage/REST backend was replaced by a local stand-in (`https://mock.sb.test`) so campaigns could publish in the sandbox.

## Environment
- Chromium (`/opt/pw-browsers/chromium`, `--no-sandbox`) driven by playwright. 4 cores, `crossOriginIsolated=false`.
- WebGPU: `navigator.gpu` exists but `requestAdapter()` returns null, so only the WASM path (processor) ran. WebGPU inference is NOT verified.
- Model: `onnx-community/Kokoro-82M-v1.0-ONNX`, Apache-2.0, `model_quantized.onnx` (q8) 92,361,116 bytes (confirm dialog says "about 93 MB"); each voice `.bin` 522,240 bytes; tokenizer/config about 3.6 KB.
- Library: `kokoro-js` 1.2.1 on `@huggingface/transformers` 3.8.1 (unchanged; no dependency added).
- Blocker: `www.remotion.pro:443` is refused by the sandbox proxy (HTTP 403). The export still completed (the call is a telemetry/licence ping); not bypassed.

## Build
`NODE_OPTIONS=--max-old-space-size=8192 node_modules/.bin/vite build -c apps/video-outreach/vite.config.mjs` succeeds (about 68 s) and emits `kokoro.worker-*.js`, `ort-wasm-simd-threaded.jsep-*.mjs` and `.wasm` (21.6 MB). The vite alias for the nested `kokoro-js/node_modules/@huggingface/transformers/dist/ort-wasm-simd-threaded.jsep.*` path resolves to the host copy; the real defect was that the main-thread path never used those bundled files (see defects). Level: build-verified.

## Defects found and fixed
1. Page froze during generation (max main-thread gap about 9.8 s) and ONNX runtime came from jsdelivr: `audio-runtime.ts` now sets `wasmPaths` to the bundled files and `wasm.proxy=true` (`configureOnnxRuntime`). Max gap now 136-324 ms. 0 jsdelivr requests.
2. Stop during the first model download did nothing: `LocalVoiceEngine.cancelAll` now also calls `manager.cancelInstall`. Stop took effect in 171-176 ms and removed the partial cache.
3. Stop during a sentence waited for the whole sentence (10.3 s): `audio-manager.ts` `generate` now rejects at once on abort and ignores the abandoned result. Stop latency 128 ms. Unit-tested.
4. Device probe treated an existing `navigator.gpu` as a GPU: `localVoiceover.probeDeviceAsync` uses the real adapter check.
5. No live progress/cancel in the voice panel: added status store (`onLocalVoiceStatus`, `cancelLocalVoice`), progress bar and Stop button in `LocalVoicePanel.js`.
6. Cached model showed "Downloading ..." text: now "Loading saved copy of ...".
7. Raw network errors ("Failed to fetch", 429) shown to users: `friendlyVoiceError`.
8. A greeting that failed to upload was silently kept as a `blob:` URL and published: `OutreachStudio.js` now fails that prospect so retry re-voices it.
9. Model stayed in memory after a batch: `AudioModelManager.unload`, `LocalVoiceEngine.release`, idle release after 120 s and release after a batch (cache kept).
10. `kokoro.worker.js` truncated text over about 510 tokens: it now chunks by sentence, reports progress and joins. 115-word script produced 40.11 s of audio.

## Runtime results (all on WASM)
| Item | Result | Level |
|---|---|---|
| Nothing downloads at studio open or voice step | 0 external requests; declining the confirm = 0 HF requests | runtime-verified |
| First download | confirm "about 93 MB"; progress "Downloading ... 44% (41 of 93 MB) (processor)"; download about 2.6 s, time to first audio about 15.4 s cold | runtime-verified |
| Greeting | "Hi Priya! I made this video for Brightside Dental." 3.72 s, 24 kHz mono, RMS 0.067, peak 0.47, 63% active 20 ms frames | runtime-verified |
| Voice selection | `bm_george` 4.195 s, RMS 0.081, different bytes from `af_heart`; `af_nicole` replayed after release with only the 522 KB voice file fetched | runtime-verified |
| Batch of 3 distinct prospects | e.g. Rosalind 4.595 s, Kwame 4.12 s, Lucia 4.295 s (RMS 0.067-0.068); three different texts, each inferred | runtime-verified |
| Progress | "Voicing greetings: N of 3 (Name)..." | runtime-verified |
| Individual retry | upload failed for one prospect: campaign notice names her; second Generate re-voiced only her | runtime-verified |
| Cancel mid-batch and restart | Stop 128 ms, "Stopped. Nothing was published.", 1 greeting kept; restart voiced the remaining two, 0 HF requests | runtime-verified |
| Cancel during first download | stopped in 176 ms at 32% (30 of 93 MB), cache emptied; restart re-downloaded and gave 3.995 s, RMS 0.0668 | runtime-verified |
| Failed download recovery | first model request aborted: "could not be downloaded. Check your connection and try again: what was already downloaded is kept."; retry succeeded, cache complete | runtime-verified |
| Insufficient storage | "Not enough browser storage ... needs about 117 MB free, 50 MB available", 0 model requests | browser-verified (quota faked) |
| No WebAssembly | panel says local voice unavailable, Play gives a clear message, 0 HF requests | browser-verified (WebAssembly removed) |
| Responsiveness | heartbeat max 136-324 ms during batches (was 9.8 s) | runtime-verified |
| Memory | browser RSS after open about 4.0 GB, with model 4.57 GB, after batch release 4.53 GB (process RSS is not released promptly; the engine is unloaded) | runtime-verified, limited |

## Caching
After first download Cache Storage held `transformers-cache` (`model_quantized.onnx` 92,361,116 bytes, config, tokenizer files) and `kokoro-voices` (522,240 bytes per voice used). A reload, a new page in the same context and a full browser restart on the same persistent profile each made 0 Hugging Face requests and showed no download prompt (about 2.5 s to load). Only a new, never-used voice fetches its 522 KB file. runtime-verified.

## Playback, save, editor, export
- Playback in the panel: `currentTime` advanced after Play (runtime-verified).
- Save: greetings uploaded and stored in the published project (runtime-verified against the stand-in backend).
- Editor: the published project has a `Voiceover` audio track item `provider: local-kokoro` with `variants[contactId]` (url, duration, text), runtime-verified. Draft reload keeps 3 greetings, fallback, campaign and 3 links.
- Export: the existing "Download MP4" per prospect ran in Chromium; 1920x1080 H.264 + AAC, 12.01 s. The test source video is silent for its first 2 s; the exports have RMS 0.107-0.117 in that window and normalised cross-correlation of 0.70-0.73 with the correct prospect's greeting (0.06-0.19 against the other prospects' greetings), so each export holds that prospect's own greeting. runtime-verified.
- Worker path (`kokoro.worker.js` via `localAI.speakFree`, used only by the unwired template-generator voiceover): real inference of a 115-word script in the built chunk gave 40.11 s, RMS 0.072, 0 jsdelivr requests; a second call only fetched the new voice file; abort returned `AbortError` in 1.5 s. runtime-verified, but no UI reaches it.

## Not verified
- WebGPU inference (no adapter in sandbox).
- Browsers other than Chromium.
- Real Supabase storage/auth (stand-in used).
- The script-to-Kokoro hand-off from the local script writer (owned by the sibling task).

## Tests
`vitest run tests/outreach/localVoiceoverRuntime.vitest.test.js tests/outreach/localVoiceover.vitest.test.js tests/outreach/LocalVoicePanel.vitest.test.js src/shared/personalization/__tests__/localVoiceEngine.test.ts`: 55 passed. Lint on changed files: 0 errors (warnings pre-existing); `LocalVoiceEngine.ts` has one pre-existing `@ts-ignore` error. `tests/outreach` in a sparse worktree: 6 files fail because the sparse checkout lacks repo files (e.g. `public/`), unrelated to this change.
