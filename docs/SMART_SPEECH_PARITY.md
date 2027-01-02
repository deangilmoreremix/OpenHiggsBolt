# Smart Speech parity: remix-new-editor (PR #722, claude/integ-1) vs OpenHiggsBolt

Scope: free, local functionality only. No paid API, GPU worker, Beam deployment, new backend or database. OHB's earlier pass is in
`SMART_SPEECH_PARITY_AUDIT.md` (branches `claude/adoring-hopper-4w4d8y` and `claude/piper-stall-timeout` are already merged into `main`).
This file records the re-audit against remix `claude/integ-1`.

| Remix capability | Status in OHB | Action here |
|---|---|---|
| Kokoro (English), Piper (124 voices), Supertonic (31 languages), HeadTTS (20 voices, word times) | Already in OHB | none |
| Piper self-hosted runtime, retry, cache, stall watchdog | Already in OHB (`vendor/piper/assetFetch.js`, `stallWatchdog.js`) | none |
| Model download consent and caching | Already in OHB (registry, panels, Cache Storage) | none |
| Supertonic long-text chunking fix | Already in OHB (`supertonicCore.js`) but untested | ported remix test `__tests__/supertonicChunking.test.ts` (8 cases) |
| Batch recipient isolation (per-recipient text, own variables) | Already in OHB (`batch-engines.test.ts`, batch live spec) | none |
| SEC-005: purge recipient speech from the cache on "Clear batch" | Missing applicable: the sentence cache in `speakLine.ts` (holds recipient names) survived Clear/Discard | `BatchSpeechPanel.clear()` now calls `clearVoicedSentences()`; test added in `speakLine.test.ts`. Remix's `SpeechCache`/`speechIsolationCache.ts` is not ported: its only consumers are the video batch, which OHB lacks |
| Quality checks (variables, silence, clipping, fit, paid-request) | Already in OHB (adapted `spokenLineQa.ts`, `paidHosts.ts`) | none |
| networkAudit script | Missing | ported `scripts/speech-live/networkAudit.mjs` (summarises saved capture JSON) |
| Duration fitting chain (`durationFit`, `chooseWording`, `stretch`) | Partly: speed step and shorter wording exist | Not ported: needs a scene/timeline OHB does not have; a port would be unreferenced code (tried, tests passed, then removed) |
| Speech/visual sync, caption alignment (`alignNarration`, `spokenCues`, `trackTimingPlan`), timing export | Not applicable: no timeline, caption layer or clip model in OHB | none |
| Local dubbing (M2M100 etc.) | Already in OHB (Dub panel from main, OPUS-MT) | none |
| Whisper "listen check", `transcriptDiff`, project/export QA | Not applicable (need project layers or an exported file) | none |
| Kokoro Japanese/Mandarin, Sherpa-ONNX | Not ported (task rule; separate runtimes) | none |
| Chatterbox / Qwen3-TTS worker, `backend/beam` | Not ported (paid GPU, forbidden) | none |
| "Advanced: your own GPU worker (not included)" label | Not applicable: OHB has no such panel; no paid engine is registered | none |
| Timeline Editor | Not applicable: OHB has none | none |

## Verification
- Vitest (focused): `speakLine.test.ts`, `batchSpeechPiper.test.tsx`, `supertonicChunking.test.ts`, `shortenLine.test.ts` pass.
- Real Chromium (`e2e/smart-speech-piper-runtime.spec.ts`, one fresh context, Piper, two recipients, `next dev` on 3501 with dummy Supabase/Clerk values):
  passed on the first attempt, "Finished 2 of 2 done", runtime files served from the app origin, no jsdelivr request, 55 requests captured, 0 paid.
  Hosts: the app, `huggingface.co` (model), `fonts.googleapis.com`, `fonts.gstatic.com`, the dummy `clerk.example.com`. Evidence: `docs/evidence/smart-speech/ohb-port/piper-runtime-results.json`.
- A first attempt used a wrong dummy Clerk host (`dummy.clerk.example.com`) and failed the host allow-list check; that was a setup error, fixed by using `clerk.example.com`.
