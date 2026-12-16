---
name: Video Outreach - Reduce background noise (recorder)
area: studio
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt
route: Video Outreach > Record > camera / screen / audio recorder > Settings > Reduce background noise
code:
  - apps/video-outreach/src/lib/recorder/rnnoiseFraming.js
  - apps/video-outreach/src/lib/recorder/rnnoiseDenoise.worklet.js
  - apps/video-outreach/src/lib/recorder/denoiseStream.js
  - apps/video-outreach/src/lib/recorder/audio.js
  - apps/video-outreach/src/components/modals/RecorderModal.jsx
  - apps/video-outreach/package.json
  - tests/outreach/recorder-denoise.vitest.test.ts
  - scripts/e2e-outreach/recorder-denoise.cjs
  - THIRD_PARTY_NOTICES.md
  - docs/smartvideo/FREE_API_LICENSE_MATRIX.md
---

## What it does
An optional switch in the recorder's Settings panel, "Reduce background noise", off by default. When on, the microphone sound is cleaned of fans, traffic and room noise on this device (RNNoise, a small neural-network noise suppressor) before it is recorded. If the browser cannot do it, or it fails to start, the take is recorded on the normal microphone path and a message says so.

## Where in the app
Video Outreach > Record > open the recorder (camera, screen or audio) > Settings > "Reduce background noise". It is saved with the other recorder audio settings (`recorder-audio-settings` in local storage). It is separate from "Noise suppression" (the browser's own filter) and "Even out my voice" (gate, level and limit; not machine learning). When both this and "Even out my voice" are on, the noise reduction runs first. The "Test my microphone" clip does not use it.

## Depends on
`@jitsi/rnnoise-wasm` 0.2.1 (Apache-2.0 wrapper; RNNoise is BSD-3-Clause), declared in `apps/video-outreach/package.json` and bundled by Vite into the AudioWorklet file, which is fetched only when the switch is on. Needs AudioWorklet and WebAssembly (the switch is disabled with the reason where either is missing). RNNoise works on 48 kHz mono in 480-sample frames: the recorder asks for a 48 kHz audio context, and where the browser gives another rate the worklet converts to 48 kHz and back itself (`rnnoiseFraming.js`). The stage adds about 10 ms of delay. Licences: `THIRD_PARTY_NOTICES.md`, `docs/smartvideo/FREE_API_LICENSE_MATRIX.md`.

## How to test
`npx vitest run tests/outreach/recorder-denoise.vitest.test.ts` (framing, resampling, settings, fall-back path; also runs the real wasm on a synthetic noisy voice when the studio's dependencies are installed). Browser: `bash scripts/e2e-outreach/run.sh`, or `node scripts/e2e-outreach/recorder-denoise.cjs` against a served build: Chromium's fake microphone plays a synthetic noisy voice, three takes are recorded (off, on, off) and their loudness measured. Not covered: a real microphone, real speech and room noise.
