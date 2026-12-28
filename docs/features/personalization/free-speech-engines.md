---
name: Free speech engines in Spoken personalization
area: personalization
status: live
added: 2026-12-27
pr: none
route: Personalization modal > Personalize step > What to personalize > Voice Personalization > Spoken personalization
code:
  - src/shared/personalization/guided/SpokenPersonalizationPanel.tsx
  - src/shared/personalization/localAI/speech/speechRegistry.ts
  - src/shared/personalization/localAI/speech/speakLine.ts
  - src/shared/personalization/localAI/speech/piper.worker.js
  - src/shared/personalization/localAI/speech/supertonic.worker.js
  - src/shared/personalization/localAI/speech/supertonicSpeech.ts
  - src/shared/personalization/localAI/speech/headRuntime.ts
  - src/shared/personalization/localAI/speech/headSpeech.ts
  - src/shared/personalization/localAI/batch/BatchPersonalizationQueue.ts
  - public/vendor/headtts/worker-tts.mjs
  - src/shared/personalization/localAI/speech/pronunciationDictionary.js
  - src/shared/personalization/guided/FoundContentTabs.tsx
  - src/shared/personalization/guided/BatchSpeechPanel.tsx
  - src/shared/personalization/localAI/batch/speechBatch.ts
  - src/shared/personalization/localAI/qa/spokenLineQa.ts
  - src/shared/personalization/localAI/qa/paidWatch.ts
  - src/shared/personalization/guided/SpokenLineQaList.tsx
  - src/shared/personalization/localAI/fitting/shortenLine.ts
---

## What it does
The spoken line can be voiced by Kokoro, by one of 124 Piper voices in 34 languages, by Supertonic (10 voices, 31 languages) or by HeadTTS (20 American English voices that report their own word times). All run in the browser and are free. The line is voiced one sentence at a time, with a pause and a volume the person chooses, and one sentence can be voiced again on its own. A pronunciation dictionary changes only what the voice is told to say, never what is written. On the Found content tabs, the website headline, its colors and a video it publishes can be put on the project with one press.

Batch spoken lines use the same registry: one engine, language and voice for the whole batch, each saved contact voiced with their own details, free only. A Piper voice, Supertonic (398 MB) or HeadTTS (92 MB) asks once, before the batch starts, for its one-time download; saying no stops the batch and no other engine is tried. A failing job is reported as failed, never retried on another engine. Cancel stops the running line at once and Retry (even pressed right after Cancel) runs the unfinished lines again with the same engine. Only one heavy engine stays in memory: when a line goes to a different engine, the previous one is released (worker stopped, Kokoro unloaded) and its files stay cached, so coming back never downloads again. An engine, language or voice that does not exist is an error that says what to pick.

Under a voiced line the panel shows a Quality check list computed from that line: variables filled in (sample data is named as such), silence and clipping measured from the samples, speech against the video length, pronunciation entries applied (always "listen to confirm", never a pass), and a paid-request detector over this page's own network requests. When the speech is longer than the video, "Use shorter wording" removes only low-value words (a repeated greeting, "very", "really", a trailing "today") and never touches names, numbers, web addresses, {{variables}} or the business name; the person previews again before adding it.

## Not included (and why)
- Sherpa-ONNX: not ported (separate runtime).
- Kokoro Japanese and Mandarin: audited against remix-new-editor and not ported (three extra packages and about 24 MB of dictionaries, a Vite-only loader and a phoneme entry OHB's Kokoro does not have); details in `SMART_SPEECH_PARITY_AUDIT.md`.
- HeadTTS word times are kept on the spoken line and counted in the result line; nothing here reads them yet (no caption or timeline step). Other engines report none.
- HeadTTS offers English only and not the British voices; Supertonic and HeadTTS run on WebAssembly (no WebGPU path).
- The wording-shortening step is text only. The rest of the fitting chain (trim silence, stretch, extend the scene, hold the last frame) needs a scene or timeline, which this panel does not have; the existing "speed up to fit" button covers the speed step.
- The project checks that read captions, layers, audio tracks or an exported file, and the Whisper "listen and check" step, are not here: this panel has none of those inputs.

## Where in the app
Personalization modal, Personalize step. Tick a Voice Personalization option, open Spoken personalization, then pick the voice engine, language, voice, speed, pause and volume.

## Depends on
Hugging Face (voice and model files) and cdn.jsdelivr.net (only the pinned transformers module for HeadTTS; Piper's phonemiser runtime is the app's own copy and the CDN is a last resort if that copy cannot be fetched), only after the person agrees to the one-time download. No paid service is called and none is a fallback. `onnxruntime-web` from the app's own dependencies.

## How to test
`npx vitest run src/shared/personalization/localAI src/shared/personalization/__tests__/batchQueue.test.ts src/shared/personalization/guided/__tests__/spokenSpeechEngines.test.tsx src/shared/personalization/guided/__tests__/batchSpeechPiper.test.tsx`. In a browser, open the Spoken personalization panel, choose Piper and en_US-ryan-medium (or Supertonic F1, or HeadTTS af_heart), press Preview speech and confirm the download. Evidence from real runs (Piper batch of two contacts, Supertonic English and Spanish, HeadTTS English: ffprobe, volumedetect, Whisper, the quality list) is in `docs/evidence/smart-speech/`. The personalized batch of two recipients with every engine (Kokoro, Supertonic English and French, HeadTTS, Piper) is `e2e/smart-speech-batch-live.spec.ts` (opt-in with `SMART_SPEECH_LIVE=1`; it downloads the models once into one browser profile) with its results in `docs/evidence/smart-speech/batch-live/`.
