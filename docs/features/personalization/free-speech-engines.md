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
  - src/shared/personalization/localAI/speech/pronunciationDictionary.js
  - src/shared/personalization/guided/FoundContentTabs.tsx
---

## What it does
The spoken line can be voiced by Kokoro or by one of 124 Piper voices in 34 languages. Both run in the browser and are free. The line is voiced one sentence at a time, with a pause and a volume the person chooses, and one sentence can be voiced again on its own. A pronunciation dictionary changes only what the voice is told to say, never what is written. On the Found content tabs, the website headline, its colors and a video it publishes can be put on the project with one press.

## Where in the app
Personalization modal, Personalize step. Tick a Voice Personalization option, open Spoken personalization, then pick the voice engine, language, voice, speed, pause and volume.

## Depends on
Hugging Face (voice files) and cdn.jsdelivr.net (the phonemiser), only after the person agrees to the one-time download. No paid service is called and none is a fallback. `onnxruntime-web` from the app's own dependencies.

## How to test
`npx vitest run src/shared/personalization/localAI/speech src/shared/personalization/guided/__tests__/spokenSpeechEngines.test.tsx`. In a browser, open the Spoken personalization panel, choose Piper and en_US-ryan-medium, press Preview speech and confirm the download.
