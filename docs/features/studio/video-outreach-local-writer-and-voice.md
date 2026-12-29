---
name: Video Outreach - free local script writer and local voice
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#489
route: Video Outreach > Script (Write with a model on this device) and Video Outreach > Voice (Free local voice)
code:
  - apps/video-outreach/src/components/outreach/LocalWriterPanel.js
  - apps/video-outreach/src/components/outreach/LocalVoicePanel.js
  - apps/video-outreach/src/components/OutreachStudio.js
  - apps/video-outreach/src/lib/outreach/localWriter.js
  - apps/video-outreach/src/lib/outreach/localLlm.js
  - apps/video-outreach/src/lib/outreach/localVoiceover.js
  - apps/video-outreach/src/cinegen/lib/local-ai/audio-manager.ts
  - apps/video-outreach/src/cinegen/lib/local-ai/local-ai.worker.js
  - tests/outreach/audioManagerQueue.vitest.test.ts
  - tests/outreach/localVoiceoverRuntime.vitest.test.js
  - docs/video-outreach/evidence/vo-04-writer.md
  - docs/video-outreach/evidence/vo-04-kokoro.md
  - docs/video-outreach/IMPLEMENTATION.md
---

## What it does
Two optional helpers that run in the browser, with no account, key or credit. The writer drafts outreach text (video intro, call to action, script, product promotion, teleprompter script, headline, description) from the approved facts about a prospect with a small model (SmolLM2 360M); every draft passes a facts check before "Use" is offered, and nothing is sent. The local voice (Kokoro) speaks a greeting or a whole script on this device: a preview, one personalised greeting per prospect, and a full-script voiceover. Both download their model only after asking, keep it in the browser, and can be stopped.

New controls on the writer card: **Write again** (a different wording from the same facts; only for model drafts), **Hear it with the free local voice** (plays the draft in the chosen voice before it is used; Stop ends it; nothing is saved), and **Free memory** (stops the model running in the background; the downloaded file stays and loads again for the next draft). **Delete the model from this device** removes the download.

## Where in the app
Video Outreach > Script step > "Write with a model on this device" (Show). Video Outreach > Voice step > mode "Free local voice" (voice, speed, respellings, preview, Stop).

## Depends on
Hugging Face model files (downloaded once, after consent), the ONNX runtime from the existing CDN, WebAssembly and IndexedDB (WebGPU is optional). No server, new dependency, key or table. A stop is felt at once, but the model is released only when the sentence being spoken finishes, so a second voice job never runs at the same time as a stopped one.

## How to test
`npx vitest run tests/outreach/audioManagerQueue.vitest.test.ts tests/outreach/localVoiceoverRuntime.vitest.test.js apps/video-outreach/src/components/outreach/__tests__/LocalWriterPanel.test.js`. Browser evidence and limits (about 1 token a second, weak long scripts, WebGPU path untested): `docs/video-outreach/evidence/vo-04-writer.md`, `vo-04-kokoro.md`.
