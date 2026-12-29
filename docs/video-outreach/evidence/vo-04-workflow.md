# VO-04 evidence: the connected workflow on the merged build

Branch `feat/vo-04-local-ai` (Kokoro voiceover half + SmolLM2 script-writer half + `origin/main`). Date of the runs: 2026-12-27.
Companion files: `vo-04-kokoro.md` (voiceover) and `vo-04-writer.md` (script writer).

Evidence levels: **implemented** (code exists), **integrated** (wired into the studio UI), **build-verified** (build and unit tests pass),
**browser-verified** (exercised in Chromium through the built studio), **runtime-verified** (real model inference ran in Chromium and the output was inspected).
Nothing below was mocked except the Supabase storage/REST backend (a local stand-in at `https://mock.sb.test`, Playwright route handlers) so that "Generate"
can publish and upload audio in the sandbox. Inference, audio, export and caches are all real.

## How it was run

- Studio built with the repo's config plus `VITE_SUPABASE_URL=https://mock.sb.test VITE_SUPABASE_ANON_KEY=anon`
  (`vite build -c apps/video-outreach/vite.config.mjs --outDir <scratch>/app`), served by a static file server on `127.0.0.1`
  (CORS header set so the sandboxed export-runner iframe can load its modules).
- Chromium `/opt/pw-browsers/chromium`, headless, `--no-sandbox`, fake camera and microphone, **one persistent profile** (fresh at the start of the run),
  viewport 1400x1100, all traffic through the sandbox proxy. 4 cores, `crossOriginIsolated=false`, `navigator.gpu` exists but `requestAdapter()` returns
  null: **WASM/processor path only**.
- Seed: a draft with three prospects (Dana Reyes / Harbor Dental, Marcus Lee / Lee Plumbing, Priya Nair / Bloom Bakery) whose approved research holds a business
  name, a service or product, an industry and a city, and no price, offer or quote. Voice mode "Free local voice" (`af_heart`).
- One script, one browser context, from a fresh profile: opening, writer download, script, voiceover, cancels, batch, export, save, reload, reopen (all
  `A1`..`C4`), then a **full browser restart on the same profile** (`D1`..`D3`). Every request outside `127.0.0.1` and `mock.sb.test` was logged.
- The run was made on the build immediately before one display-only line (see defect 5); that line was verified separately (below).

## Workflow, step by step

| # | Step | Level | Evidence |
|---|---|---|---|
| 1 | Open the studio, open the Script tool and the writer panel: no model download | runtime-verified | 0 requests outside localhost after open and after opening the panel (A1, A2). Opening the AI intro step and the voice panel also made none. |
| 2 | Approved business research -> personalised script (SmolLM2 360M, real inference) | runtime-verified | Script task for Dana, tone "warm, plain-spoken, no jargon": 153.8 s on WASM, 70 words, written from the approved facts only (A4). |
| 3 | Script review: facts-check box gates "Use this draft" | runtime-verified | The draft invented content (`provide`, `services`, `answer`, `questions`); the panel listed 4 items, **Use was disabled**, ticking "I checked the items above and they are true" enabled it (A6). A clean draft (intros) has no box and Use enabled. |
| 4 | Send to the teleprompter | runtime-verified | Use put the script into the Script box and `outreach-draft-v1`.script; Camera recorder (fake camera) showed the identical text in `[data-teleprompter]` (A9, screenshot kept). |
| 5 | Send the same script to Kokoro (separately) | runtime-verified | "Hear it with the free local voice" on the script draft: the app's own confirm ("about 93 MB") appeared, 93 MB model downloaded, then a **23.79 s** clip (RMS 0.0716, peak 0.663, 71.9% active 20 ms frames, decoded in the page, `<audio>` `currentTime` advanced to 0.74 s) (A5, 123 s including the download). |
| 6 | Audio preview of the greeting in the AI intro step | runtime-verified | "Hi Dana, I made this short video for Harbor Dental." 3.82 s, RMS 0.066, peak 0.579, 64% active frames; 14.2 s including loading the model from the saved copy; **0 model requests** (B1). |
| 7 | Insert the voiceover into the existing editor project | runtime-verified | Published project (what the studio sent to publish): track `Voiceover`, item `role:voiceover`, `provider:local-kokoro`, voice `af_heart`, 0 to 3.82 s, `variants` for c1, c2, c3 each with its own uploaded WAV url, duration and text (B5). |
| 8 | Save the project, reload, reopen | runtime-verified | "Back to my videos" -> library entry saved; `outreach-draft-v1` deleted; reload; library card -> Open: script identical, greeting identical, 3 voiceover entries, same campaign id, 3 links (C2). The uploaded voiceover WAV fetched and decoded after the reload (3.82 s, RMS 0.066) (C3). |
| 9 | Teleprompter text after reopening | runtime-verified | Camera recorder after reopen showed the same script text (C3). |
| 10 | Per-prospect MP4 export contains the voiceover | runtime-verified | Three exports, 1920x1080 H.264 + AAC, 12.01 s, 4.86-4.87 MB, 10.5-11.9 s each (C1). Source video is silent for its first 2 s; export RMS in that window 0.110-0.118; normalised cross-correlation of the export's first 8 s with each prospect's greeting WAV: matching prospect **0.731 / 0.738 / 0.739** at lag 0 s, the other two prospects -0.07 to 0.18 (C4). Each export holds that prospect's own greeting. |

## Three personalised greetings (three prospects, real inference each)

Writer (SmolLM2, one inference per prospect, facts check clean for all three):
- Dana: `Hi {{firstname}}, I made this short video for Harbor Dental. I want to ask for a 15 minute call.`
- Marcus: `Hi {{firstname}}, I made this short video for Lee Plumbing. I want to ask for a 15 minute call.` (this is the retry after the cancel)
- Priya: `Hi {{firstname}}, I made this short video for Bloom Bakery. I want to ask for a 15 minute call.`

Kokoro (one inference per prospect, from the one greeting template that "Use this draft" stored: `Hi {{firstname}}, I made this short video for {{company}}.`, see defect 1):

| prospect | spoken text | duration | RMS | peak |
|---|---|---|---|---|
| Dana | Hi Dana, I made this short video for Harbor Dental. | 3.82 s | 0.0663 | 0.579 |
| Marcus | Hi Marcus, I made this short video for Lee Plumbing. | 3.795 s | 0.0690 | 0.617 |
| Priya | Hi Priya, I made this short video for Bloom Bakery. | 3.745 s | 0.0684 | 0.494 |

## Models, sizes, caching, zero-download proof

| | |
|---|---|
| Writer | `HuggingFaceTB/SmolLM2-360M-Instruct`, `onnx/model_q4.onnx` 387,943,246 B + small files = 390,074,230 B (372 MiB), 10 requests, 387,944,224 B of response bodies counted. Panel said "about 372 MB". Download 31.4 s (including clicking). |
| Voice | `onnx-community/Kokoro-82M-v1.0-ONNX`, `model_quantized.onnx` 92,361,116 B + `voices/af_heart.bin` 522,240 B + about 0.2 KB of config (the confirm said "about 93 MB"). |
| Libraries | `@huggingface/transformers` 3.8.1, `kokoro-js` 1.2.1; no dependency added or upgraded. |
| Total over the network for models | 20 requests, 480,827,737 B, all in the first A3 and A5 steps. |
| Writer ORT runtime | `cdn.jsdelivr.net/npm/@huggingface/transformers@3.8.1/dist/ort-wasm-simd-threaded.jsep.*`, 4 requests (one per writer worker start; HTTP cache only). Kokoro uses the bundled copy (0 jsdelivr requests from it). |
| Storage after the run | 486,776,305 B (`navigator.storage.estimate`): Cache Storage `transformers-cache` (4 entries) and `kokoro-voices` (1); IndexedDB `cinegen-local-ai` holds the writer. |

Zero downloads after the first use, all in the same session or after a full restart (HF requests counted per step, `newHfRequests`):
- B1 preview (model cached): 0. B3 batch, cancel and retry: 0 and 0. B6 writer again after Kokoro had loaded and released: 0. A7 writer cancel and retry: 0 and 0.
- **Full browser restart on the same persistent profile** (D1-D3): opening the studio 0 external requests; writer (D2) "is on this device (372 MB)", no "Try the model anyway" button, a real CTA draft, **0 model requests**; Kokoro (D3) preview 3.82 s, RMS 0.0663, no confirm dialog, **0 model requests** (the `af_heart` voice file was cached). Total HF requests after the restart: 0.
- Dialogs seen in the whole run: the 93 MB confirm once, and the app's own "voices the greeting for 3 contacts" confirm twice (cancel, then retry). No other prompts.

## Cancel and retry, both engines

| Engine | Cancel | Retry |
|---|---|---|
| Writer | Stop 8 s into an intro: "Stopped." after **101 ms**, no draft, Write button enabled, main thread gap 63 ms; 0 model requests | worker restarted, model reloaded from IndexedDB, clean draft for Marcus in 61.5 s, 0 model requests |
| Kokoro batch | Stop after "Voicing greetings: 1 of 3 (Dana Reyes)": "Stopped. Nothing was published." after **153 ms**, 1 greeting kept, nothing published, no uploads after Stop, gap 44 ms | second Generate voiced only Marcus and Priya (progress "1 of 3", "2 of 3"), published 3 videos and 3 links, 33.8 s, max gap 182 ms, 0 model requests |

## Both engines in one session

Order in the run: writer installed and used (A3-A4), Kokoro installed and used (A5, B1-B3), writer used again (B6, 61.6 s, correct CTA, 0 requests), "Free memory" on the
writer (B7: "Memory released. The model stays downloaded..."), exports, reload; after a restart the writer (D2) and then Kokoro (D3) in one page. No worker conflict, no failed
generation, no page crash. The only page errors logged were the browser's "too many WebMediaPlayers" warning from the library thumbnails and the pre-existing sandboxed
export-runner `sessionStorage` error; neither affects the workflow.

Browser process-tree RSS (`ps`, all Chromium processes; MB): studio open 935; writer install (peak) 4,591; after the script 2,964; after Kokoro first use 3,495; after the preview 3,695;
after the batch 4,189; writer again 4,288; restart open 955; restart writer 3,187; restart Kokoro 3,750. Process RSS is not released promptly by the browser, so
these are upper-bound figures; the engines are unloaded in the app (Kokoro after a batch and after 120 s idle, the writer with "Free memory").

## Timings (WASM, single thread, 4 cores)

| Task | Time |
|---|---|
| Writer model download 372 MiB | 31.4 s (A3, includes the clicks) |
| Script, 70 words | 153.8 s (first draft after load; includes creating the ONNX session) |
| Intro (greeting line), 3 prospects | 61.5 s each (incl. the retry that restarts the worker) |
| CTA | 30.8 s (quick rehearsal runs) / 61.6 s (B6) |
| Kokoro: model download 93 MB + first 23.79 s clip | 123 s (A5) |
| Kokoro: 3.82 s greeting, model saved | 14.2 s (B1, includes loading the model from cache), 2.6 s (D3 after the restart) |
| Kokoro: fallback greeting | 11.5 s |
| Kokoro: 3-prospect batch with a Stop and a retry | 42.5 s + 33.8 s |
| MP4 export per prospect | 10.5-11.9 s |

## Defects found on the merged build, and fixes

1. **The accepted greeting named only one prospect's company.** The writer writes `Hi {{firstname}}, I made this short video for Harbor Dental.` for Dana. "Use this draft" stored that literally in the one greeting template that
   Kokoro speaks to every prospect, so Marcus and Priya would have heard "Harbor Dental". Fix (`localWriter.js` `tokenizeCompany`, `LocalWriterPanel.js` accept): for the intro task the prospect's own business name (contact company and approved business name) becomes `{{company}}`.
   Verified in the browser: stored greeting `Hi {{firstname}}, I made this short video for {{company}}.`, three different spoken greetings. Tests: `localWriter.vo04.test.js` (3), `LocalWriterPanel.test.js` (1).
2. **The Generate step showed the wrong voice.** With the free local voice it read "Wise Woman" (the unused stock voice). Fix: `draft.js` `voiceSummary`, used by `OutreachStudio.js`; now "Free local voice (Heart — US female)". Test: `tests/outreach/localVoiceover.vitest.test.js` (2).
3. **"Try the model anyway" was asked again on every visit** on a processor-only device, although the model was already on the device (writing then silently used templates until the person clicked it again). Fix: the choice is remembered (`localStorage`, `ov-local-writer-force-v1`) while the model is installed and forgotten when it is deleted. Existing behaviour for a device with no model is unchanged. Tests: `LocalWriterPanel.test.js` (2). Verified: after restart no button, real model draft.
4. **The installed size could be recorded as "1 MB"** for a 372 MB model (`manager.ts` read the stored size right after the last file landed and missed the big file). Fix: `max(stored size, bytes downloaded)`. Test: `localManager.vo04.test.js` (2).
5. **The size flashed "(1 MB)" for an instant when a download finished** (`LocalWriterPanel.js` subscribe handler did not copy `installedBytes`). Fix: copied. Test: `LocalWriterPanel.test.js` (1). Verified in the browser on a fresh profile (`mini` run): right after install "(372 MB)", 1.5 s later "(372 MB)", after a reload "(372 MB)", no "Try anyway" button, 0 model requests.

Not defects of the build but of the harness: my first static server lacked CORS headers for the sandboxed export-runner iframe (exports hung until it was added); two runs were lost to a sibling process using 7 GB in the same memory limit (Chromium "Target crashed"); one rehearsal hit a Hugging Face `429` (shown to the user as "The model host is busy right now (too many requests). Wait a minute and try again.", then fine on retry).

## Tests, lint, build

- `npx vitest run apps/video-outreach`: 7 files passed, 1 skipped (the opt-in live-model test); **109 passed, 1 skipped**.
- `npx vitest run tests/outreach src/shared/personalization/__tests__/localVoiceEngine.test.ts`: **84 files passed, 1 skipped; 917 tests passed, 1 skipped**.
- ESLint (`.eslintrc.json`, `next/core-web-vitals` + `next/typescript`, `ESLINT_USE_FLAT_CONFIG=false`) on every changed file: **0 errors, 6 warnings**, all pre-existing (`OutreachStudio.js` unused variables).
- `npx vite build` in `apps/video-outreach` (the documented command): built in 1 m 43 s, `public/video-outreach-app` refreshed; the Kokoro worker chunk and the ORT `.mjs`/`.wasm` are emitted.

## Not verified / limits

- **WebGPU** (both engines): no adapter in this sandbox; the WebGPU paths remain unit-tested only. All inference above ran on WASM.
- Firefox and Safari: not run (Chromium only). Windows/macOS Chromium: not run.
- Real Supabase storage, sign-in and the published public page: replaced by the stand-in; uploads, the project row and the audio URLs are the stand-in's.
- `www.remotion.pro` (Remotion licence/usage ping from the export) is refused by the sandbox proxy (403 `net::ERR_TUNNEL_CONNECTION_FAILED`); the export completes regardless. Not bypassed.
- Full-script voiceover inside the editor: the app hears a script with Kokoro (preview, A5) but the editor project carries the per-prospect **greeting** voiceover (the Voiceover track); a whole script is not inserted as a track by this change. The script goes to the teleprompter and the greeting goes to Kokoro and the editor.
- Writer speed: about 60 s per one-line draft and 150 s for a script on single-thread WASM; main-thread gaps during the first script were 0.4 to 0.8 s five times (first generation, model session creation), later generations stayed under 190 ms.
- Browser RSS figures are process-tree totals and over-state the live footprint (see above). The run was made while other work shared the machine, so timings can be pessimistic.
- The quality limit of a 360M model remains: the script draft had to be flagged (4 items) and ticked; that is the designed behaviour.
