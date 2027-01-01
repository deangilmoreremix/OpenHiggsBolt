# Smart Speech parity audit (OpenHiggsBolt)

Source of truth: the Smart Speech Global and AutoSync work in `remix-new-editor` at commit `46ff5deb3` (Timeline hold/loop parity is out of scope).
Target: this repo, branch `claude/adoring-hopper-4w4d8y`. The host surface here is the React `Spoken personalization` panel
(`src/shared/personalization/guided/SpokenPersonalizationPanel.tsx`, reached from the Personalization modal: step 3, "What to personalize", Voice
Personalization). There is no vanilla DOM Smart Speech window, no Timeline Editor and no editor agent here, so each piece was ported, adapted to the
panel, or skipped with the reason below. Nothing is left as dead code: every ported file is reached from that panel.

Free-first: the only engines registered are Kokoro, Piper, Supertonic and HeadTTS, all free and in the browser. There is no paid provider in the registry, so a failure
cannot fall back to one. The model weights come from huggingface.co and the phonemiser / ONNX Runtime loader from cdn.jsdelivr.net, only after the person agrees.

| Feature | Exists in OHB before? | Files in OHB | Action |
|---|---|---|---|
| Unified provider registry (`speechRegistry.js`) | No (only `modelCapabilityRegistry.ts`, which describes capabilities, not providers) | `localAI/speech/speechRegistry.ts` | Adapted: a trimmed registry for the four free engines (Kokoro, Piper, Supertonic, HeadTTS) (languages, voices per language, model size and download state, `checkChoice`, free-only `selectProvider`, `providerCard`, `dispatchSpeech`). The paid MiniMax/OpenAI/worker definitions are not carried over. |
| Voice library window (`speechVoiceLibrary.js`, `smartSpeechModal.js`, `speechModeUi.js`, `speechModes.js`, `speechScript.js`, `smartSpeech.js`) | No | Provider, language and voice selects plus an engine card in `SpokenPersonalizationPanel.tsx` | Adapted. The vanilla DOM window (about 3,000 lines, built on the editor agent, clips and the timeline) has no host here. The panel offers the registry's provider, language and voice lists and the engine card. The searchable library (accent, gender, style filters, samples) and the script modes are skipped: they need the editor's window and sample audio. |
| Kokoro engine | Yes | `localAI/voice/LocalVoiceEngine.ts`, `localAI/runtime/audio-runtime.ts`, `audio-manager.ts`, `models-audio.ts` | Kept. Registered in the registry as the `kokoro` provider; not rebuilt. Kokoro Japanese/Chinese/phonemizer variants skipped (separate front ends, not in OHB). |
| Piper engine (124 voices, 34 languages) | No | `localAI/speech/piper.worker.js`, `piperWorkerClient.ts`, `piperSpeech.ts`, `piperVoices.js`, `vendor/piper/*` | Ported. Worker is plain `.js`. Adapted for Next.js: the ONNX runtime files come from the app's own `onnxruntime-web`, absolute URLs are built from the page origin, and `window` is read through `globalThis` so the bundler does not fold `typeof window` in the worker. `next.config.mjs` gets `fs`/`path`/`crypto` browser fallbacks for the Emscripten runtime's Node-only branch. |
| Supertonic (31 languages, 10 voices, about 398 MB) | No | `localAI/speech/supertonic.worker.js`, `supertonicWorkerClient.ts`, `supertonicSpeech.ts`, `supertonicCore.js` | Ported and run in a real browser. Plain `.js` worker, same Next.js adaptations as Piper (the app's own `onnxruntime-web` files, absolute URLs from the page origin, `globalThis` instead of `window`). Four ONNX files from the pinned Hugging Face revision, each checked for size and SHA-256, kept in Cache Storage. The 398 MB download is asked first; a language or voice it does not offer is an error (the remix worker's quiet fall back to English / F1 was removed). All 31 languages and all 10 voices are enabled: every one of the 310 language x voice lines passed in remix-new-editor's evidence (`docs/evidence/smart-speech/supertonic-multilingual/README.md`, Whisper agreement 0.7 or more, none disabled). |
| HeadTTS (20 American English voices, 92 MB, native word times) | No | `localAI/speech/headRuntime.ts`, `headSpeech.ts`, `public/vendor/headtts/*` | Ported and run in a real browser. The HeadTTS runtime files are vendored under `public/vendor/headtts` and loaded from the app's own origin; only the model and voices (huggingface.co) and the pinned transformers module (cdn.jsdelivr.net) are fetched, after consent. One local change in the vendored worker: `env.useWasmCache = false`, so the ONNX Runtime loader is imported straight from the pinned CDN address instead of a `blob:` URL (the app's script policy has no `blob:` script source, and `middleware.js` is a protected path). English only; the 20 af_/am_ voices all passed in the remix evidence (`voice-matrix/results.json`). The British Kokoro voices are not offered here, as in remix. |
| Word times from the voice | Partly: Whisper word times (`whisper-words.ts`) are measured from audio, and no part of the spoken line consumed them | `speakLine.ts` (`SpokenLine.words`), `speechSentences.js`, panel result line | HeadTTS word times flow: each sentence keeps the engine's own times, `speakLine` lays them out on the joined line (after each sentence start and pause) and the panel shows how many it received. Kokoro, Piper and Supertonic report none (`words` is null). Nothing downstream reads the times yet (no caption or timeline step here), so they are available, not used. |
| Sherpa-ONNX, Kokoro ja/zh workers | No | none | Skipped, not attempted: separate runtimes, each needing its own worker, download consent and a real browser run. Not part of this pass. |
| Model manager and download consent | Yes for Kokoro | `audio-manager.ts`, `audio-runtime.ts` | Kept. Piper adds the same pattern per voice: the size is shown on the engine card and confirmed before the first download, and the yes is remembered. `modelManagerPanel.js` (editor model list) skipped: no host. |
| Translation (`speechTranslate.js`, OPUS-MT, M2M100) | Partly: OPUS-MT | `localAI/translation/LocalTranslationEngine.ts`, `guided/TranslatePanel.tsx` | Kept as is. `speechTranslate.js` (protected tokens, translation memory, M2M100 fallback) skipped: it is wired into the Smart Speech window, which OHB does not have. |
| Speech timing and alignment (`speechTiming.js`, `ctcAlignCore.js`) | Partly: Whisper word times | `localAI/runtime/whisper-words.ts` | Kept. CTC alignment, native timing registry skipped (no consumer here: no caption or timeline sync step uses them). |
| Duration fitting (`speechFit.js`, `speechTarget.js`, `localAI/fitting/*`) | Partly: `fitSpeech` gave the speed step only | `speechScripts.ts` (`fitSpeech`), the "speed up to fit" button, `localAI/fitting/shortenLine.ts`, "Use shorter wording" in the panel | Compared and ported the missing first step: shorter wording that never touches names, numbers, web addresses, {{variables}} or the business name (tests carried over). The speed step already existed (`fitSpeech` rounds up to the 0.05 step and refuses beyond the voice's 1.5x limit). Not ported: `durationFit.ts` (trim silence, stretch, extend the scene, freeze or loop the picture) and `chooseWording.ts` (speaks each candidate to measure it): they need a scene or timeline and measured word timing, which the panel does not have. The panel applies the shorter wording to the script and the person previews again. |
| Sentence-by-sentence voicing, pauses, volume (`speechSentences.js`) | No | `localAI/speech/speechSentences.js`, `localAI/speech/speakLine.ts`, panel pause, volume and "Voice again" per sentence | Ported and connected. A line is split into sentences, each voiced once (cached), joined with real silence, scaled by volume; one sentence can be voiced again alone. |
| Pronunciation dictionary (`pronunciationDictionary.js`, `pronunciationPanel.js`) | Partly: a "word = respelling" textarea (`voice/pronunciation.ts`) | `localAI/speech/pronunciationDictionary.js`, panel "Save to my dictionary", "Hear it as written", applied-entries line | Ported. Layers (built-in, global, language, provider, project, business, recipient), saved entries in this browser, import/export helpers. The vanilla panel (`pronunciationPanel.js`) is replaced by the existing textarea plus a save button. Business and recipient layers are used by the code path; there is no separate editor for them yet. |
| Personalization variables | Yes | `registry/variableRegistry.ts`, `localAI/transcriptVariables.ts` | Kept. `speakLine` fills variables first, then applies the dictionary to what the voice says; the written line is never changed. |
| Project QA (`useSpokenLine.ts`, `useProjectQa.ts`, `qaActions.ts`, `ProjectQaPanel.tsx`, `localAI/qa/*`) | No | `localAI/qa/spokenLineQa.ts`, `localAI/qa/paidHosts.ts`, `localAI/qa/paidWatch.ts`, `guided/SpokenLineQaList.tsx` | Adapted, only the checks whose inputs exist here: variables filled in (sample data flagged), silence and clipping from the samples, speech against the video length, pronunciation entries applied (review, never a pass; a warning when an entry matches the line but was not applied), and the paid-request detector over the page's resource timing (own file names are not counted; only addresses are kept). Shown as a compact "Quality check" list under the voiced line. Not ported: the checks that read captions, layers, audio tracks, scene timing or an exported file, `qaActions.ts` (fixes that change project layers/tracks), `useProjectQa.ts`, `ProjectQaPanel.tsx`, the Whisper "listen and check" and the model-download verify buttons: this panel has none of those inputs or targets. |
| Batch personalized video rendering (`localAI/batch/**`) | Partly | `localAI/batch/speechBatch.ts`, `videoBatch.ts`, `BatchPersonalizationQueue.ts`, `guided/BatchSpeechPanel.tsx` | Kept, and the batch speech panel now uses the registry (engine, language and voice selects, engine card; Piper download asked once before the batch starts; free only; each job goes through `speakLine`, so the dictionary and sentence voicing apply). `personalizedVideoBatch.ts`, `videoBatchRun.ts`, `zipStore.ts`, recipient CSV import skipped: they depend on the editor's renderer. |
| Audio processing (`src/lib/audio/**`) | No | none | Skipped. Noise reduction, time stretch and track FX are used by the Timeline Editor and the Smart Speech window's "clean up" and "stretch to fit" steps. No panel here calls them. |
| Website facts: headline, colors, description, video (`FoundContentTabs.tsx`, `beamProfileContent.ts`, `websiteVideo.ts`) | Partly: the Beam profile and the Found content tabs existed without these actions | `guided/FoundContentTabs.tsx`, `beamProfileContent.ts`, `websiteVideo.ts`, `guided/StepFindBusiness.tsx` | Ported. "Use" on the website headline (call-to-action headline), "Use these colors" (primary then accent), and "Use as my video" (the browser fetches the website video only when the button is pressed; it says so plainly when the site does not allow it). Only offered to signed-in sessions. |
| Beam optional worker panel (`smartSpeechWorkerPanel.js`, `backend/beam/speech_worker/`) | No | none | Skipped on purpose. It is a paid GPU worker; the free-first rule forbids adding it silently, and OHB has no settings surface for it. |
| Timeline Editor host (`smart-speech.ts`, `timeline-host-actions.ts`) | No Timeline Editor (`packages/timeline-studio` is an unrelated submodule) | none | Skipped: no host. Timeline hold/loop is out of scope for this task. |

## Final parity table (finalization pass)

Compared with `remix-new-editor` branch `claude/adoring-hopper-4w4d8y` (`5f2290e8d`). "Done" = in place and covered by a test; "Browser" = also run in a real Chromium.

| Capability | remix | OHB | Status |
|---|---|---|---|
| Piper (124 voices, 34 languages) | yes | yes | Done, Browser (batch panel, two recipients) |
| Kokoro English (12 voices here) | yes | yes | Done, Browser (batch panel, two recipients) |
| Supertonic (10 voices, 31 languages, 398 MB) | yes | yes | Done, Browser (English and French in the batch panel) |
| HeadTTS (20 US voices, 92 MB, native word times) | yes | yes | Done, Browser (batch panel, two recipients) |
| Kokoro Japanese and Mandarin | yes (own front-end worker, 12 of 13 voices passed) | no | Not ported, reason below |
| Sherpa-ONNX voices | yes | no | Out of scope (separate runtime), recorded earlier |
| Speech registry (languages, voices, model size, download state, free-only choice) | yes | yes (trimmed to the four free engines) | Done |
| Voice and language selection limited to what each engine offers | yes | yes (`checkChoice`; an unknown engine now names the engines that exist) | Done, tests |
| Model download confirmation, asked only when the model is not cached, once per batch | yes | yes (Piper, Supertonic, HeadTTS: one native confirm; Kokoro: the "Download the voice model" button) | Done, Browser. Repaired: Kokoro's button came back on every page load even with the model cached |
| Model caching and reuse | yes | yes | Done, Browser (second batch in the same profile: no model file requested again) |
| Cancel and retry | yes | yes | Done, Browser. Repaired: Retry pressed right after Cancel left the running line cancelled |
| Memory cleanup when switching engines | yes (`heavyGate`: one heavy engine, idle ones released) | yes (`releaseEnginesExcept`: the previous engine's worker or model is released, files stay cached) | Repaired in this pass, tests |
| Clear error for an unsupported engine, language or voice, nothing swapped | yes | yes | Done, tests |
| No silent paid fallback | yes | yes (no paid engine is registered; a failing free engine calls no other engine and no network) | Done, tests, Browser (hosts list) |
| Personalization modal / Spoken panel | yes | yes | Done |
| Batch generation (two recipients, own variables, no leakage) | yes | yes | Done, Browser, all four engines |
| Quality checks | yes | yes (adapted subset) | Done |
| Timeline duration fitting | yes (planner, trim, stretch, extend, hold) | speed step and shorter wording only (no timeline here) | Matches the host. Length used is the measured audio: `durationSec` is `samples / sampleRate`, speech is generated once per line (test). remix: `smartSpeechModal.js` adds the probed file length (`probeDuration`), or the length of the stretched file when it was stretched |
| Preview estimate notice | yes | n/a (no scene-growth preview here) | remix text unchanged |

### Kokoro Japanese and Mandarin: audited, not ported

The remix version (`src/lib/editor/ml/kokoroJaZh.worker.js`, `kokoroJaFrontend.js`, `kokoroZhFrontend.js`, `kokoroJaTable.js`, `kokoroJaWords.txt`, `agent/kokoroJaZh.js`) passed Whisper there (12 of 13 voices; `docs/evidence/smart-speech/kokoro-ja-zh/`). It is left out here because it is not compatible as it stands:
- it needs three packages OHB does not have (`@sglkc/kuromoji`, `jieba-wasm`, `pinyin-pro`) and about 24 MB of dictionaries and wasm (19 MB Japanese, 5 MB Mandarin);
- the worker gets its dictionaries through Vite's `import.meta.glob` from `node_modules`, which Next.js does not offer, so the files would have to be copied under `public/` and the loading rewritten;
- OHB's Kokoro runs through `kokoro-js` `generate(text)` (English front end only); remix feeds the phoneme string straight to its own Kokoro worker. OHB has no such entry, so the audio runtime would have to change;
- the result would be unverified here: no OHB browser run with Whisper, and a port without that run would be a claim without evidence.
Nothing paid or GPL is involved, so this is an effort and verification gap, not a policy one. It stays listed as unsupported.

### Repaired in the finalization pass
- `speechRegistry.ts`: `releaseEnginesExcept` (one heavy engine resident; Piper and Supertonic workers terminated, HeadTTS instance disposed, Kokoro model unloaded with its files kept) and a clear error for an engine that is not registered.
- `audio-manager.ts` (`unload`), `LocalVoiceEngine.ts` (`release`), `speechBatch.ts` and `SpokenPersonalizationPanel.tsx`: Kokoro is released on a switch and a batch Cancel stops the Kokoro synthesis.
- `BatchPersonalizationQueue.ts`: Retry right after Cancel now re-runs the line that was still stopping.
- `BatchSpeechPanel.tsx`, `SpokenPersonalizationPanel.tsx`: the stored Kokoro consent is used before the engine object exists, so a model already downloaded is not asked for again after a reload.
- Tests: `localAI/speech/__tests__/batch-engines.test.ts` (Supertonic, HeadTTS and Kokoro batches with two recipients, voice and language reach the engine, no leakage, no network, failure then Retry, cancel then Retry, engine switching, unsupported choices, measured duration) and a Retry-after-Cancel case in `__tests__/batchQueue.test.ts`.

### Browser verification of personalized batches (`/personalization-demo`, batch panel)
Spec: `e2e/smart-speech-batch-live.spec.ts` (opt-in: `SMART_SPEECH_LIVE=1`), one persistent Chromium profile, files and numbers in `docs/evidence/smart-speech/batch-live/` (`results.json`, WAVs, `*-whisper.json`, `whisper-leakage-summary.json`, one screenshot per engine, `README.md`).
Recipients: Ada Lovelace / Analytical Engines / "lantern discount" and Grace Hopper / Compiler Works / "walnut discount". Line: "Hi {{first_name}}, {{business_name}} gets the {{offer}}."

| Engine, voice, language | Download question | WAVs (ffprobe, volumedetect mean / max) | Whisper agreement (Ada / Grace) |
|---|---|---|---|
| Kokoro am_michael, en | "Download the voice model" button (first run only) | 24 kHz mono, 4.77 s and 4.54 s, -24.9 / -3.4 and -24.7 / -4.1 dB | 0.94 / 0.95 |
| Supertonic F1, en | one native confirm naming 398 MB | 44.1 kHz mono, 3.85 s and 3.62 s | 0.98 / 0.90 |
| Supertonic F2, fr (same cached model) | none | 4.08 s and 3.83 s | 0.88 / 0.83 |
| HeadTTS am_adam, en | one native confirm naming 92 MB (cancelled during it, then Retry) | 44.1 kHz mono, 4.1 s and 3.7 s, -19.5 / 0 and -19.2 / -1.5 dB | 0.94 / 0.95 |
| Piper en_US-ryan-medium, en | one native confirm naming 63 MB | 44.1 kHz mono, 3.13 s and 2.98 s | 0.90 / 0.95 |

Checked in the same runs: each job text and each text sent to a worker held only its own recipient's words, and the other recipient's business, offer and name were not heard in any transcript (`whisper-leakage-summary.json`); the worker calls carried the selected voice and language (Supertonic `F1`/`en`, `F2`/`fr`; HeadTTS `am_adam`; Kokoro's voice shows as the `am_michael.bin` file requested); the second batch in the same profile asked nothing and requested no model file again (Kokoro none, Piper none, HeadTTS only its small voice file, Supertonic French only the small `F2.json` voice style); the cancel during the HeadTTS download left no "downloaded" flag and no Save buttons, and Retry then downloaded again and finished (2 of 2); hosts contacted were the app, huggingface.co and its CDN, cdn.jsdelivr.net, the page fonts and the intercepted dummy sign-in address; the only `/api/` calls were `/api/personalization/business-profiles` and `/api/personalization/project`, none a voice route.
Whisper: `remix-new-editor/scripts/speech-live/whisper-verify.mjs`, read only, threshold 0.7, unchanged. Agreement shows intelligibility, not correct pronunciation.

## Tests carried over or added

- `localAI/speech/__tests__/`: `supertonic-speech` (registry entry, 398 MB consent, switching, failure message, speed clamp), `head-speech` (registry entry, 92 MB consent, native word times through `speakLine`, failure message), `piper-phoneme-ids`, `piper-speech` (adapted to the registry), `pronunciationDictionary`, `speech-sentences` (plus volume), `speech-registry` (new, free-only and fallback policy), `speakLine` (new).
- `guided/__tests__/spokenSpeechEngines.test.tsx` (new): provider switch, download consent, sentence by sentence, "Voice again", saved pronunciation, plus Supertonic (31 languages, 398 MB prompt, decline, worker failure) and HeadTTS (English only, 20 voices, 92 MB). `guided/__tests__/batchSpeechPiper.test.tsx` adds the Supertonic batch (consent once, refusal starts nothing, French line per contact).
- `guided/__tests__/spokenPersonalization.test.tsx`: updated for the new contract (variables are filled before the voice is called).
- `__tests__/websiteVideo.test.ts` (ported) and two new cases in `__tests__/foundContent.test.tsx`.

## Second pass: what was run

- Lint fixes: `SpokenPersonalizationPanel.tsx` (the `useLine` callback was renamed, it is not a hook) and the unused `noDictionary` in `pronunciationDictionary.js`. `ESLINT_USE_FLAT_CONFIG=false npx eslint <changed files>`: 0 errors, 0 warnings on every file changed in this pass. The repository as a whole still has its own pre-existing errors; they were not touched.
- Batch with Piper in a real Chromium (`/personalization-demo`, Personalize step): two saved contacts (Ada Lovelace / Analytical Engines, Grace Hopper / Compiler Works), voice en_US-ryan-medium, the download dialog accepted once. Both WAVs saved from the "Save audio" buttons (`docs/evidence/smart-speech/batch-piper-*.wav`): 44.1 kHz mono, 2.94 s and 2.71 s, mean -19.1 / -20.0 dB, max -4.9 / -5.0 dB (not silent). Whisper (the remix-new-editor `whisper-verify.mjs`, read only): similarity 1.00 for Grace ("Hi Grace, I made this video for Compiler Works.") and 0.97 for Ada (heard "Hi Aida, ..."). Agreement shows intelligibility, not correct pronunciation.
- The Quality check list in the same browser for the line "Hi {{first_name}}, I made this video for {{business_name}}." with the entry "Ada = Ayda": 5 passed (variables, not silent: RMS 0.110, not clipped: peak 0.57, speech 2.9 s against a 15.1 s video, no paid AI: 45 requests inspected) and 1 to listen to (pronunciation: Ada -> Ayda). Screenshot: `docs/evidence/smart-speech/spoken-quality-check.png`.
- Hosts contacted by the page during that run (`batch-hosts-contacted.txt`): huggingface.co, us.aws.cdn.hf.co (the voice), cdn.jsdelivr.net (the phonemiser), and the placeholder Clerk address `clerk.example.com` that the test intercepted (it is a dummy key, no real server). No paid host was contacted.
- Setup used: `next dev` on port 3261 with dummy Supabase and Clerk variables and a dummy Clerk dev-browser cookie so the middleware does not redirect; the "What to personalize" selection (Spoken variables and Batch spoken lines) was seeded in local storage, the rest was clicked through (Use a saved profile, Continue, Continue).

## Not verified

- WebGPU paths were not run (headless Chromium here has no adapter).
- (Earlier pass) the Kokoro path and the batch panel were unit tested only; the finalization pass above ran all four engines through the batch panel in a browser.
- `next build` finished successfully (dummy Supabase and Clerk variables). `npx tsc --noEmit` is clean. The wider `vitest run src/shared/personalization` has 49 failures in 10 files that this work did not touch (business profiles API, plan panel, find-business tests and others); three of them were re-run on the previous commit and fail there too.
- The quality list's paid-request row counts the requests of the whole page since it opened, not only the voice's.

## Third pass: Supertonic and HeadTTS in a real browser

Same setup as the second pass (`next dev` on 3261, dummy Supabase and Clerk variables, Spoken personalization panel, recipient Ada Lovelace / Analytical Engines, headless Chromium with WASM only). Files and numbers are in `docs/evidence/smart-speech/supertonic-headtts-run.txt`; screenshots `spoken-panel-supertonic.png`, `spoken-panel-headtts.png`.

| Run | Download asked | Result | ffprobe | volumedetect (mean / max) | Whisper agreement | Time |
|---|---|---|---|---|---|---|
| Supertonic, voice F1, English | 398 MB, once | "Hi Ada, I made this video for Analytical Engines." | 44.1 kHz mono, 3.56 s | -25.4 / -6.5 dB | 1.00 | 13.1 s including download and model load |
| Supertonic, voice F1, Spanish (same model, no second download) | none | "Hola Ada, hice este video para Analytical Engines." | 44.1 kHz mono, 3.81 s | -26.0 / -9.1 dB | 0.93 | 3.7 s |
| HeadTTS, voice af_heart, English | 92 MB, once | same line, 9 word times from the voice | 44.1 kHz mono, 3.92 s | -23.7 / -5.6 dB | 0.97 | 13.0 s including download and model load |

Whisper: the remix-new-editor `scripts/speech-live/whisper-verify.mjs` (run read only), threshold 0.7, not changed. Agreement shows intelligibility, not correct pronunciation. Hosts contacted: huggingface.co, us.aws.cdn.hf.co, cdn.jsdelivr.net (HeadTTS only), plus the dummy Clerk address and page fonts; no paid host. The first HeadTTS attempt failed with "Failed to start Module Web Worker" because the page's script policy blocked a `blob:` import inside the HeadTTS worker; the one-line change above fixed it and the run was repeated (the failure is the only retry).

Not verified in this pass: other Supertonic languages and voices in OHB's browser (remix-new-editor's 310-line grid is the evidence for them), (batch panel with these engines: done in the finalization pass above) WebGPU, a deployed (Netlify) build.

## Synchronization audit (Finalization Task 02)

This repository has no Timeline Editor, caption layer or project clip model, so the remix synchronization work (caption and overlay ripple, hold/loop, transitions, per-clip timing, scene fitting) is **not applicable here** and was not built. The full table is in remix `SMART_SPEECH_SYNC_AUDIT.md`. What exists here and what changed:

| Capability | Class | Evidence |
|---|---|---|
| Native HeadTTS word times in the spoken line (`SpokenLine.words`, laid out after each sentence start and pause) | Implemented and verified | `__tests__/head-speech.test.ts`; the real browser run above (9 word times shown in the panel) |
| Word times belong to the current audio: edited script gets its own words, "voice again" for one sentence replaces the cached times | Implemented and verified (new tests) | `head-speech.test.ts` "regenerated or edited speech gets its own fresh word times" |
| Word times are inside the audio, in order, start before end | Implemented and verified (new `clampWords` in `speakLine.ts`, new test) | `head-speech.test.ts` |
| Engines without native times (Kokoro, Piper, Supertonic) | `words` is null; Whisper word times (`whisper-words.ts`) stay as the measuring step, unchanged | n/a |
| Consumers of the word times (captions, visual cues) | Not applicable: none exist in this repository; nothing was added | |
| Timing saved with a project or contact | Not applicable: the batch panel keeps no timing (it saves WAVs) | |

Paid-request check repaired: `e2e/helpers/paidRequestCheck.ts` (empty capture fails; paid speech hosts and routes fail; hosts outside the free allow-list fail). `e2e/smart-speech-batch-live.spec.ts` now runs it inside each generation on the requests that page made, plus a negative-control test that fulfils a request to `api.elevenlabs.io` and requires the checker to flag it. Unit test with injected paid endpoints: `tests/smartSpeechPaidRequestCheck.test.ts`.

## Final release integration (Step 8 and the OpenHiggsBolt half of Step 9)

Reference: remix-new-editor `claude/adoring-hopper-4w4d8y` at `6b77b578e` (`SMART_SPEECH_SYNC_AUDIT.md`). This branch first merged `origin/main` (677 commits) by implementation intent: four conflicts, listed in the merge commit (`docs/features/README.md` both rows kept; `package-lock.json` taken from main, our only difference was one stray line; `FoundContentTabs.tsx` and `SpokenPersonalizationPanel.tsx` kept main's edit/identity/dub features and our colours, site-video and four-engine wording).

### Ported

| Remix fix | OpenHiggsBolt change | Why it applies |
|---|---|---|
| Piper runtime reliability: pinned `piper_phonemize.wasm`/`.data` served by the app, CDN last resort, never keep an HTML page, bounded retry, OPFS cache | `localAI/speech/vendor/piper/assetFetch.js` (copy of remix `assetFetch.js`), `runtime/piper_phonemize.{wasm,data}` (unmodified `@diffusionstudio/piper-wasm` 1.0.0, same SHA-256 as remix, checked by a test), `piper.worker.js` (`new URL(..., import.meta.url)`, so webpack emits hashed files under `_next/static/media`), `vendor/piper/vits-web.js` (own copy first, CDN second, `wasmBinary` from the cached bytes) | OHB had the same dependency: `vits-web.js` loaded `cdn.jsdelivr.net/npm/@diffusionstudio/piper-wasm@1.0.0/build/piper_phonemize.{wasm,data}` on every synthesis with no retry, no cache, in a cross-origin worker. Runtime version unchanged (1.0.0). Model-download consent is untouched (the consent dialog and the 63 MB voice download are as before). Licence text is not copied: one factual entry in the existing `THIRD_PARTY_NOTICES.md` (package, version, declared licence, hashes). |
| `assetFetch.js` unit tests | `speech/__tests__/piper-asset-fetch.test.js` (retry, 4xx final, early-ended body, store reuse, own copy first, 403 challenge never used, HTML page refused and not stored, bad cached copy ignored, pinned hashes, worker and vits-web wiring) | same code |
| Paid-request check that fails on an empty capture, negative control | Already present from `11c5a01e0` (`e2e/helpers/paidRequestCheck.ts`, `tests/smartSpeechPaidRequestCheck.test.ts`, in-test capture, negative control). Re-checked on the live runs below. One real defect found and fixed: the route pattern `\/api\/[^?]*tts` flagged the model host's own file `huggingface.co/api/resolve-cache/models/Supertone/supertonic-3/.../onnx%2Ftts.json` as a paid route (a false positive, so the Supertonic run failed). The route pattern is no longer applied to `huggingface.co`/`hf.co`; the same path on this app or on any other host is still flagged (new unit test). | consumer exists |
| Model caching and cancellation | Already present and verified (`speechRegistry`, batch panel, `e2e/smart-speech-batch-live.spec.ts`: Retry after Cancel, stored consent after reload, cache reuse). The batch spec now also asserts that Piper asks for no runtime file on the second run and never asks `piper-wasm` on any run. | consumer exists |
| Recipient isolation, batch generation, quality checks | Already present (`BatchSpeechPanel`, `speechBatch.ts`, `spokenLineQa.ts`, leak assertions in the batch spec). Nothing in remix since `11c5a01e0` changes them for OHB. | |

### Narration length (remix `planVideoEndOverrun`): the OHB equivalent already exists

OHB has no scene or clip model to lengthen, so "measured audio decides the length" cannot extend a scene here. What it has: the Spoken personalization panel measures the generated audio (`result.durationSec`, no second generation) against the source video (`fitSpeech`), shows a visible alert with the overrun in seconds ("so the end would be cut off"), offers the exact speed that fits or a shorter wording (`shortenLine.ts`), asks before adding a speech that is longer than the video, and `spokenLineQa` reports "Speech fits the video" as a failed check. The audio itself is stored whole, never trimmed. `fitSpeech` uses a 0.05 s tolerance, so the 0.3 s overrun seen in the remix two-recipient test is flagged; a regression test with that exact length was added (`speechScripts.test.ts`: 10.3 s speech in a 10 s video is not fitting, over by 0.3 s, fix 1.05x). The batch panel saves standalone WAVs and has no video to fit, so it has no overrun to warn about.

### Intentionally not ported

| Remix item | Reason |
|---|---|
| `planVideoEndOverrun` extending the video end, freeze/loop fitting, caption/overlay/ripple sync, timeline clip moves, exported-duration agreement | No Timeline Editor, caption layer or project clip model in OHB; building one is out of scope. |
| One music-ducking control (`audioDuck`) | Audio-mix consolidation in remix's Smart Speech audio panel; OHB's audio mix is main's own and unrelated to the four engines. |
| Browser specs `wave9-*`, timeline specs | Exercise the Timeline Editor. |
| HeadTTS loading `@huggingface/transformers` 4.3.1 (and its ONNX Runtime files) from `cdn.jsdelivr.net` | Superseded: now served from the app, see "HeadTTS runtime reliability" below. |
| Kokoro Japanese and Mandarin | Task rule. |

### Test baseline (Vitest, `src/shared/personalization` plus `tests/smartSpeechPaidRequestCheck.test.ts`)

The earlier "49 failures in 10 files" were environmental: that checkout's `node_modules` lacked packages that `origin/main` had added (`@remotion/rounded-text-box`, `libphonenumber-js`, `compromise`, ...). With those 17 declared packages installed outside the repo and linked in (`/tmp/ss-nm-overlay`), clean `origin/main` (`a91ec48ff`) and this branch each show 0 failing tests:

| | files | tests | passed | failed | skipped |
|---|---|---|---|---|---|
| clean `origin/main` | 462 | 4984 | 4981 | 0 | 3 |
| this branch after the merge and the changes above | 479 | 5106 | 5103 | 0 | 3 |

Without those packages both trees fail the same 192 suites at import time (identical lists), which is environmental, not a Smart Speech regression. The 49 individual failures were not reproduced at the old tip in this run (not re-run).

### Gates

`npx tsc --noEmit`: the same 4 errors on `origin/main` and here (`mediaPersistence.test.ts`, `seedSettings.test.ts`, `studioSeedHandoff.test.tsx`), none new. `next lint`: main 2845 error lines, here 2844, no new message (the one difference is a `useLine` hook error on main that this branch's panel no longer has). `node scripts/build-feature-index.mjs --check`: one problem (`apps/agentsdr-beam-secrets-status.md` missing front matter), identical on main. `node scripts/completion-tracker.mjs check`: ok. `next build` (dummy Supabase and Clerk variables): succeeds; the two runtime files are emitted as `_next/static/media/piper_phonemize.<hash>.wasm` and `.data`.

### Browser runs (production build, `next start`, headless Chrome, one at a time)

| Run | Result | First attempt |
|---|---|---|
| Piper, 5 fresh contexts (`e2e/smart-speech-piper-runtime.spec.ts`), both recipients each | 5 of 5: `2 of 2 done`; runtime files requested from the app's own origin; 0 requests to jsdelivr; 0 failed runtime requests; no paid request; no leakage between recipients | 5 of 5 passed on the first attempt |
| Piper, own wasm answers HTTP 503 once | retried (2 requests), batch done, 0 jsdelivr requests | passed first attempt |
| Kokoro: asks for the model, then cached run downloads nothing | pass | **failed once** (Hugging Face answered HTTP 429 for `tokenizer_config.json`, environmental, the page showed the error); passed on retry with a fresh profile |
| Piper batch: asks once; cached run asks for no model and no runtime file | pass | first attempt in the retried invocation |
| HeadTTS: cancel during download leaves no downloaded flag, Retry completes, next run cached | pass | first attempt in the retried invocation |
| Supertonic English and French F2: cached model, no model file fetched again | pass | **failed once** on the paid-request check false positive described above (a defect in the check, fixed); the 398 MB model was downloaded once into a scratch profile (the earlier profile did not hold it) and not again |
| Paid-request check non-empty in every generation; negative control flags `api.elevenlabs.io` | pass in both invocations | |

Evidence: `docs/evidence/smart-speech/piper-runtime/results.json`, `docs/evidence/smart-speech/ohb-release/` (WAVs, per-run request summaries, the Kokoro 429 page context).

### Not verified

- The 49 earlier failures were not re-run at the old tip.
- Piper's last-resort CDN path and the HTML-page refusal are unit tested only; a live Cloudflare challenge cannot be provoked on demand.
- Chromium only; no Firefox/Safari run of the worker change.
- The cold Kokoro, Piper and HeadTTS invocation ran with the pre-fix paid-route pattern (it does not match any of those engines' URLs); the helper change only narrows the pattern for the model host and has its own unit test.
- Whisper agreement on the new WAVs was not re-run (unchanged generation code).

## HeadTTS runtime reliability

HeadTTS did depend on jsdelivr at run time: `transformers.min.js` 4.3.1, and (inside it) the ONNX Runtime loader and wasm (`onnxruntime-web` 1.31.0-dev.20260914-8d85527a0), so the Cloudflare challenge that hit Piper could stop it too. Now served from `public/vendor/headtts/transformers-4.3.1/` (same versions, unmodified npm files): `transformers.min.js` 586 KB (not committed: `scripts/copy-headtts-transformers.mjs` takes it from the exact npm package in prebuild/predev and checks size and SHA-256), `ort-wasm-simd-threaded.mjs` 24 KB, `ort-wasm-simd-threaded.wasm` 14.3 MB (plain CPU build, about 3.7 MB gzipped; transformers' default would fetch the 27 MB asyncify build, which only WebGPU/JSPI needs and HeadTTS does not use) plus licence texts (about 0.4 MB). `headRuntimeFiles.ts` fetches each file with `assetFetch.js` (bounded retry, now with an engine-specific error), refuses an HTML page, and checks the exact size and SHA-256 (one re-fetch bypassing the browser copy on a mismatch); an error names the file and host, says nothing was sent to another engine, and Retry works because failures are not remembered. No CDN fallback exists for HeadTTS. Model download consent and the model/voice caching (huggingface.co, Cache API, `smartSpeech.headOk`) are unchanged; `worker-tts.mjs` sets `wasmPaths` next to the transformers file. `next.config.mjs` serves the folder as immutable.

Real browser (production `next build` and `next start`, Chromium, `e2e/smart-speech-head-runtime.spec.ts`, evidence `docs/evidence/smart-speech/head-runtime/`): HeadTTS `am_adam`, two recipients, 2 of 2 done, WAV peaks 0 and -1.5 dB (4.1 s and 3.7 s), the three runtime files requested from the app origin (200), 0 jsdelivr requests, 0 failed requests, paid-request check on 81 captured requests found none. First attempt failed in the spec's own ffmpeg output parsing (stderr not read), fixed, second attempt passed. The model came from a copy of the existing profile (not downloaded again); the run does not exercise a forced runtime failure (unit tested) or Firefox/Safari.

## Final validation on origin/main 473754fcb (Chromium only)

Merged `origin/main` (473754fcb) with no conflicts. Real-browser checks (production `next build`, `next start`, Chromium, one at a time): HeadTTS runtime spec re-run after deleting `transformers.min.js` and restoring it with `scripts/copy-headtts-transformers.mjs` (passed on the first attempt, runtime files served by the app, 0 jsdelivr requests, 98 captured requests, no paid host); the batch spec for Kokoro (first attempt hung until stopped, retry passed), Supertonic English and French, Piper, and HeadTTS with cancel then Retry (all first attempt); each run captured requests and the negative control flagged `api.elevenlabs.io`. Firefox and WebKit could not be installed here (download hosts refused), so they were not run, and nothing is claimed for Safari.

Unsupported capabilities: no WebAssembly now gives a clear message before any download (Piper, Supertonic, HeadTTS) and never another or paid engine; the audio decoder also accepts `webkitAudioContext`. No OPFS, no threads/SharedArrayBuffer and no WebGPU already degrade to memory cache, single thread and WebAssembly. Unit tested in `speech-registry.test.ts`.

## Port 2: newest remix Smart Speech work (remix `claude/integ-1` at `37987f521`, compared with the `6b77b578e` this branch last followed)

Remix gained about 7,800 commits; almost all of them are the Timeline Editor, the video analyzer, captions, alignment and browser evidence, none of which has a host here. The Smart Speech source files that changed were compared one by one against this repository.

### Ported

| Remix change | OpenHiggsBolt change | Check |
|---|---|---|
| Piper voices fetched from a fixed Hugging Face commit (`840e38a7e26d813bd6221b78cfbaefa3585b3f71`) instead of the moving `main` branch (remix `vits-web.js`, `b3fb854a8`) | `localAI/speech/vendor/piper/vits-web.js` | New `speech/__tests__/speech-pins.test.js` (every voice file address is a 40-character commit, CDN script addresses name a version). The pinned address answers 200 for a Piper voice file. |
| Scene-by-scene translation (remix `translateScenes`): every blank-line block is translated on its own and joined with the same separators, so scene count, order and blank lines survive | `localAI/translation/LocalTranslationEngine.ts` (`splitScenes`; the engine used to collapse all blank lines) | `__tests__/localTranslation.test.ts` (new cases) |
| A changed number is never shipped silently: the same number in another grouping (`1,234.50` as `1.234,50`) passes, a different number marks the result not ok so the person reviews it (remix `protectedTokens.hasAmount`) | same file (`lostAmounts`); the Translate panel already shows `lost` entries | same tests |

### Already in this repository (nothing to port)
Clear batch purging the spoken-sentence cache, Piper stall timeout (`stallWatchdog.js`), HeadTTS runtime checks and Cancel during download, Retry after Cancel, `overlayBatchNaming` ASCII file names, .wav download ("Save audio").

### Skipped, and why
| Remix item | Reason |
|---|---|
| Timeline fit extras (`fixedSpeech`, closing-transition trim, picture hold), `planVideoEndOverrun`, track timing plan, spoken cues, caption overlap fix, timing export, alignment and scene matching | No Timeline Editor, captions layer or clip model here |
| Video analyzer changes (`analysis/*`, `sceneMatch`, `semanticAssets`, `visualTags`, CLIP `scoreImagesAgainstText`), footage matching, Scrapling owner shapes | OHB has no analyzer or dubbing surface |
| `speechLocale.localizeNumbers`/`localizeFormats`, `speechTranslate` glossary and memory | Depend on the remix Smart Speech window pipeline; the panel translates through `LocalTranslationEngine` only. Only the scene and number-safety parts above were carried over |
| Voice library Region filter, `speechVoiceStatus` refresh (every-voice pass) | OHB has provider, language and voice selects, no searchable library and no voice-status table |
| `batchQa` identity-only leak rule, `projectQa` | OHB has no batch QA module or project QA inputs; recipient isolation is checked in the batch spec |
| `duckingKeyframes` start and end levels, audio track work | No music ducking in this repository |
| Kokoro in its own worker (`kokoroSession.worker.js`, phonemizer worker), `heavyGate` log cap, Kokoro Japanese and Mandarin | OHB runs Kokoro through `kokoro-js` and releases it with `releaseEnginesExcept`; the rest is remix-only or not ported by rule |
| `workerSpeech` idempotency key, Beam worker panel | Paid GPU worker, not part of this product |
| `WordTiming.confidence`, `speechTimingExport` | Nothing here consumes word confidence or exports timing files |
| Chatterbox, Qwen3-TTS, Sherpa-ONNX | Out of scope by rule |

### What was run
See the pull request description for the numbers of this pass.
