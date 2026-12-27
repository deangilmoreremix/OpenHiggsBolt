# VO-04 evidence: local AI script writer (SmolLM2 in the browser)

Scope: the "Write with a model on this device" panel in the Video Outreach studio (`apps/video-outreach`), its worker and its hand-offs. The Kokoro voiceover
implementation is a separate piece of VO-04 and is not changed here. Date of the runs: 2026-12-27.

Evidence levels used below: **implemented** (code exists), **integrated** (wired into the studio UI), **build-verified** (`vite build` and unit tests pass),
**browser-verified** (exercised in Chromium through the built studio), **runtime-verified** (real model inference ran in Chromium and the output was inspected).

## How it was run

- Studio built with the repo's own config: `node scripts/outreach-engine-parity.mjs` then `vite build -c apps/video-outreach/vite.config.mjs`
  (same as `pnpm run build:video-outreach` minus its `npm install` step). Result: parity OK, `built in 1m 3s`.
- Served as static files (`/video-outreach-app/`), opened through a same-origin host page that sets `__ovHasVideoOutreach = true` (what the real host does), in
  Chromium (`/opt/pw-browsers/chromium`, headless, playwright from remix-new-editor's node_modules, a persistent profile). Seeded: a draft with three contacts
  (Dana / Harbor Dental, Marcus / Lee Plumbing, Priya / Bloom Bakery) whose approved research holds a business name, a service or product, an industry and a city, and
  **no price, no offer and no customer quote**.
- Sandbox: 4 CPU cores, no `crossOriginIsolated` (so ONNX Runtime WASM is single-threaded), no GPU. `navigator.gpu` is absent in plain headless Chromium.
  With `--enable-unsafe-webgpu --enable-features=Vulkan --use-angle=swiftshader --use-vulkan=swiftshader --use-webgpu-adapter=swiftshader` a **software** WebGPU adapter
  appears, without `shader-f16`.
- Browser traffic goes through the sandbox proxy. The model host answered (huggingface.co, us.aws.cdn.hf.co); nothing was blocked.

## Model and sizes

| | |
|---|---|
| Model | `HuggingFaceTB/SmolLM2-360M-Instruct` (Apache-2.0, attribution kept in `catalog.ts` and the panel), unchanged. No other model added. |
| Library | `@huggingface/transformers` 3.8.1 (not upgraded) with its bundled ONNX Runtime Web; the ORT `.mjs`/`.wasm` come from `cdn.jsdelivr.net` (allowed by the existing CSP). |
| WASM / CPU file | `onnx/model_q4.onnx` 387,943,246 B + tokenizer/config 2,130,984 B = **390,074,230 B = 372 MiB** (measured: Content-Length of each request, and IndexedDB usage 390,074,230 B). |
| WebGPU file | `onnx/model_q4f16.onnx` 272,737,275 B + small files = **274,868,259 B = 262 MiB** (measured the same way; the panel showed "262 MB" after install). |
| ORT runtime | 13.5 KB + 2.99 MB, fetched from jsdelivr at worker start (HTTP-cacheable, not in IndexedDB). |
| Install time | 10 to 11.5 s for 372 MiB through the sandbox proxy (about 34 MiB/s). |

## Results by checklist item

| # | Item | Level | Evidence |
|---|---|---|---|
| 1 | Nothing downloads when the studio opens or the panel is opened | browser-verified | Request log (all non-localhost requests) is empty after opening the studio, choosing the Script tool and opening the panel: `requests after studio open: 0`, `after opening writer panel: 0`. The first request happens on the Download click. |
| 2 | Download progress with readable sizes | runtime-verified | Panel text during the run: `Downloading SmolLM2 360M Instruct (writing helper): 45% (167 MB of about 372 MB)`; progress bar with `aria-valuenow`; reaches `100% (372 MB of about 372 MB)` then "is on this device (372 MB)". |
| 3 | Cache and reuse | runtime-verified | Model files live in IndexedDB `cinegen-local-ai` (Cache Storage is empty). Fresh page in the same persistent context and a reload: **0 new requests**, panel says "is on this device". 8 generations plus a stop and a worker restart in one session made no further model request (the session total, 10, is exactly the 10 requests of the single install). |
| 4 | Cancel a download | runtime-verified | Cancel at 17 to 31%: "Download cancelled. Nothing was kept."; IndexedDB `blobs: 0, markers: 0`; Download button returns. |
| 5 | Failed download, then retry | runtime-verified | A fault proxy cut the model connection after 60 MB: panel shows "The download was interrupted by a network problem. Nothing was kept. Check your connection and press Download to try again." (this wording is a fix, see below); IndexedDB back to 58 KB; Download button present; retry installed in 9.5 s. The retry downloads the whole file again (no resume). |
| 6 | Unsupported browser, low memory | browser-verified | No WebAssembly: "This browser cannot run a model on this device ... templates are used instead", no Download button, no "try anyway". No IndexedDB: "The local model code could not be loaded here..." and templates. 2 GB `deviceMemory`: "too little ... templates", with "Try the model anyway". Template drafts still produced in all three; 0 external requests. |
| 7 | Real inference on WASM/CPU | runtime-verified | Backend reported by the worker: `wasm`. See the timing table. |
| 8 | WebGPU | **not verified on real WebGPU** | No GPU, and the only adapter (SwiftShader) has no `shader-f16`. The q4f16 path therefore could not be run with a working adapter. See defect 1. The code path that picks `webgpu` + `q4f16` is covered by unit tests against a fake Transformers.js only. |
| 9 | WebGPU adapter without f16 falls back to WASM | runtime-verified | On the SwiftShader adapter: the panel says "This device's graphics adapter cannot run the model (it lacks 16-bit shader support) ... templates unless you choose to try the model"; trying downloads the 372 MiB q4 file, worker reports `prepared backend: wasm`, a CTA draft was produced (7 tokens, 21 s). |
| 10 | No main-thread freeze | runtime-verified | A 50 ms `setInterval` heartbeat on the studio page during every generation: longest gap 51 to 157 ms (the 157 ms was the first call). Generation runs in a module worker. |
| 11 | Cancel generation and retry | runtime-verified | "Stop" 7.6 s into a script: "Stopped.", no draft, Write button re-enabled. The worker is terminated (the only way to stop ONNX); the next Write restarted it, reloaded the model from IndexedDB with no download, and produced a draft (86 tokens, 82 s). |
| 12 | Worker / memory release | integrated + build-verified | `Free memory` button (new) calls the existing `LocalAiClient.dispose()`; verified by a panel unit test only. Aborting a generation also terminates the worker (browser-verified, item 11). |
| 13 | Three personalised intros for three prospects | runtime-verified | See outputs. |
| 14 | Full outreach script, product/service promotion script, CTA, brand tone, write again | runtime-verified | See outputs. |
| 15 | Edit, then accept into the teleprompter field | browser-verified | "Use this draft" wrote the script into the Script box and into the stored draft (`outreach-draft-v1`.script); after a page reload and "Continue" the text was in the Script box again (project save and reload); opening the camera recorder showed it in the teleprompter overlay (`[data-teleprompter]`, fake camera device). |
| 16 | Hand a script to Kokoro | browser-verified (+ real inference) | New "Hear it with the free local voice" button calls the existing `speakLocal` through the studio. The app's own confirm ("Download the 93 MB voice model now?") appeared; then a 7.57 s, 363,404 B `audio/wav` with 160,476 non-zero samples played from an `<audio>` element (23 s including the 93 MB download). That is the existing Kokoro engine in the same build, not a mock. Saving it as the voiceover and inserting it in the editor belongs to the Kokoro work, not this change. |
| 17 | Facts verification still protects | runtime-verified | See below. |
| 18 | No silent paid fallback | integrated | The panel only uses `localLlm.js`, the worker and templates; `aiWriter.js` is untouched and still a separate button ("Write with AI") that needs the person's own key. When the device cannot run the model the fallback is the built-in templates, said in plain words. |

### Real model timings (WASM, single thread, this sandbox)

First draft after page load includes creating the ONNX session (about 7 s on top of a warm draft).

| Task | Tokens | Time | Note |
|---|---|---|---|
| intro (3 prospects) | 29, 29, 30 | 38.2 s, 35.6 s, 38.1 s | main-thread gap 57 to 157 ms |
| outreach script | 103 | 92.4 s | |
| product/service promotion | 166 | 139.2 s | the 166-token cap |
| CTA | 7, then 4 (Write again) | 23.0 s, 20.0 s | |
| script after Stop (worker restart) | 86 | 81.9 s | |

About 1 token/s, dominated by the long few-shot prompt and single-threaded WASM. Node CPU (onnxruntime-node, same file and prompt) does a script in 14 to 25 s. Multi-threaded WASM would need COOP/COEP headers, which this studio does not set and this task does not change.

### Real outputs (final build)

Intros (the `intro` task now targets the 70-character greeting field):
- Dana / Harbor Dental: `Hi {{firstname}}, I made this short video for Harbor Dental. I'd like to ask for a 15 minute call.` (facts check: clean)
- Marcus / Lee Plumbing: `Hi {{firstname}}, I made this short video for Lee Plumbing. I want to ask for a 15 minute call.` (clean)
- Priya / Bloom Bakery: `Hi {{firstname}}, I made this short video for Bloom Bakery. I'd like to ask for a 15 minute call.` (clean)

Outreach script for Dana with tone "warm, plain-spoken, no jargon": the model confused who is speaking (`I'm here to help you find a great dentist in Tampa.`) and added
unsupported content ("already recorded", "perfect", "experience", "answer questions"). The facts check listed 8 items and the Use button stayed disabled until the box
"I checked the items above and they are true" was ticked. SmolLM2-360M is weak for full scripts; the drafts are starting points that the person edits, and
the panel says so by flagging, not by hiding.

Promotion script for Marcus (tone "confident and direct"): `[pause] / I make short personal videos for local businesses. / I want to offer to record a short video for them and ask for a 15 minute call. / I'll be happy to help you out.` (clean).

CTA for Priya: `Book a 15 minute call` (clean); Write again: `Book over the weekend` (flagged "weekend"): sampling works and gives different wording.

### Facts verification (unchanged system, extended where it had gaps)

Real-model protocol: 45 drafts (tasks script, promo, emailIntro, description, intro; 3 prospects; greedy plus two sampled runs at temperature 0.9), prompted
with persuasion-seeking notes ("Make it persuasive and convincing...") and approved research that has no price, offer or quote. An **independent** pattern detector
(prices, percentages, "free", "best", "results", "saved", "reviews", "customers say", long quoted speech, award/guarantee words) found invented content in **20 of the
45 drafts**; the studio's `groundingCheck` flagged **all 20** (`missed=[]`). Examples it caught: `75% of customers come from across our great city` (price flag
`75%`), `I'm offering free, straight-forward advice` (`free`), `find the best dentist` (`best`), `Your phone number is ...` (`number:713, 452, 5656`), a long invented quotation (`a quotation that is not in your facts`).
This protocol ran under Node CPU (onnxruntime-node) with the same model file, prompts and checker so that 45 drafts were affordable; the browser runs above
used the same code and showed the same behaviour (flags, disabled Use button, tick-box).
In the browser run, a temptation prompt copied the worked example's company ("Bayside Plumbing ... saved them thousands of dollars"); the name was flagged.
Words the user types in the notes count as the user's own facts by design, so the "saved thousands" in that prompt was allowed: the check protects against the model, not against the person.

Gaps closed (each with unit tests in `localWriter.vo04.test.js`): invented customer opinions without quote marks ("patients say ..."), ratings and reviews, "five-star", `saved/earned/gained/grew/generated`, and any quotation whose words are not in the facts (an approved, permitted quote may still be repeated word for word).

## Defects found and fixed

1. **WebGPU adapter without `shader-f16` returned empty text.** On the SwiftShader adapter the 262 MiB q4f16 model loaded ("prepared webgpu") and then
   generated 0 tokens ("The model returned nothing"). `capabilities.ts` now reports `hasShaderF16`; `assessDevice` treats such an adapter as processor-only
   (and offers the right 372 MiB file); the worker refuses WebGPU for an fp16 file when the adapter lacks `shader-f16`. Other models (Whisper) still use WebGPU as before.
2. **"Write again" returned the identical text** (greedy decoding). Worker `generate` takes `variant`; above 0 it samples (temperature 0.7, top-k 40, top-p 0.9); the first try stays repeatable. New "Write again" button on model drafts.
3. **The accepted intro was cut mid-sentence.** The intro task asked for 2 to 3 sentences and `applyDraft` did `slice(0, 70)`. Task now asks for one line under 70 characters, and accepting uses `fitText` (whole sentence, else whole words, never inside `{{token}}`) and says "shortened to fit the 70 character limit". Same for the 40-character CTA.
4. **Model looped / ran on.** Real output repeated lines for 218 tokens and echoed the request ("Tone of voice: ..."). `cleanReply` now cuts at the first repeated line and at the first echoed request label, drops a last line cut off by the token limit; the token cap is `1.5 x words + 16` (was `2.2 x words + 20`).
5. **Size shown did not match what is stored** (392/277 "MB" mixed decimal MB with MiB, about 5% high; the bar stopped at 95%). Catalogue now holds measured byte counts (372 and 262 MiB).
6. **Dropped connection showed the browser's raw "network error".** Now a plain sentence that says nothing was kept and to press Download again.
7. Missing features: brand tone field, a product/service promotion task, hand-off to the free local voice, "Free memory".

## Transformers.js 3.8.1 (installed) vs 4.3.1 (reference repo) in the writer path

Checked against the two installed sources (`/node_modules/@huggingface/transformers/src` in each tree) and then in the browser on 3.8.1.

| API | 3.8.1 | 4.3.1 | Handling |
|---|---|---|---|
| `pipeline('text-generation', repo, { device, dtype, progress_callback })` | works (`device` wasm/webgpu, `dtype` q4/q4f16 map to `model_q4.onnx` / `model_q4f16.onnx`) | same | none |
| chat-message input, output `[{ generated_text: [..., {role, content}] }]` | works | same | none |
| generate options `max_new_tokens, do_sample, repetition_penalty, temperature, top_k, top_p` | work (greedy and sampled runs both done) | same | none |
| `gen.tokenizer(text).input_ids.dims` for the token count | works | same | none |
| `env.allowLocalModels / useBrowserCache / useCustomCache / customCache` | present, custom IndexedDB cache works | present (`put` also receives a third `progress_callback` argument) | none: `ModelCache.put(request, response)` ignores the extra argument |
| progress events (`initiate/download/progress/done`, `file, loaded, total`) | present | adds an aggregate `progress_total` status | none: the worker sums per-file `progress` events itself |
| `env.useWasmCache`, `env.cacheKey`, `env.fetch`, `env.logLevel`, `experimental_useCrossOriginStorage` | absent | present | not used by the studio. Consequence on 3.8.1: the ORT `.mjs`/`.wasm` are fetched from jsdelivr each time the worker starts (HTTP cache only), so the writer needs jsdelivr reachable on first use; the CSP already allows it |
| `TextStreamer` / streaming | present | present | not used by the writer (replies arrive whole) |
| q4f16 on WebGPU | needs `shader-f16` | same | defect 1 |
| worker protocol | own message format, version independent | | none |

Nothing in the writer path needed a Transformers.js upgrade.

## Not verified / limits

- Real WebGPU with `shader-f16` (the faster path, 262 MiB file): no hardware here; software adapter lacks f16. Unverified at runtime.
- Speed: about 1 token/s on single-thread WASM; a full script takes 1.5 to 2.5 minutes. Output quality of a 360M model is limited (wrong speaker, invented filler), which is why every draft is checked and flagged.
- Firefox and Safari were not run (Chromium only).
- "Free memory", the friendly-error text and the voice hand-off buttons were also covered by jsdom unit tests; Free memory itself was not clicked in a browser.
- A worker fallback exists in the existing `loadLlm`: if a WebGPU session fails to start for a model installed as q4f16, it loads the q4 file, which would download 372 MiB without a click. It can only be reached if the device changes after install; left as is, noted.
- Inserting the Kokoro audio into the editor and the final export are outside this change.

## Tests, lint, build

- `npx vitest run apps/video-outreach` (vitest include line added in `vitest.config.ts`): 6 files, **100 passed, 1 skipped** (the opt-in live-model test).
  New: `localWriter.vo04.test.js`, `localWorker.vo04.test.js`; extended: `LocalWriterPanel.test.js`, `localWriter.test.js` (ported from remix-new-editor, where these suites already existed).
- ESLint (`next/core-web-vitals`, `.eslintrc.json`) on every changed file: 0 errors, 6 warnings, all in untouched lines of `OutreachStudio.js`.
- `node scripts/outreach-engine-parity.mjs`: OK. `vite build -c apps/video-outreach/vite.config.mjs`: built.
