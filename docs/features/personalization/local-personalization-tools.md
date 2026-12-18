---
name: Free local personalization tools
area: personalization
status: beta
added: 2026-12-02
pr: deangilmoreremix/OpenHiggsBolt
route: Personalization window > editor step (Advanced editing) > "What to personalize"
code:
  - src/shared/personalization/registry/personalizationTypes.ts
  - src/shared/personalization/registry/modelCapabilityRegistry.ts
  - src/shared/personalization/registry/variableRegistry.ts
  - src/shared/personalization/registry/tokenSchema.ts
  - src/shared/personalization/guided/PersonalizationTypePicker.tsx
  - src/shared/personalization/guided/SpokenPersonalizationPanel.tsx
  - src/shared/personalization/guided/TranscriptVariableEditor.tsx
  - src/shared/personalization/guided/SpeechCompare.tsx
  - src/shared/personalization/guided/TranslatePanel.tsx
  - src/shared/personalization/guided/BatchSpeechPanel.tsx
  - src/shared/personalization/guided/TalkingPhotoPanel.tsx
  - src/shared/personalization/guided/BatchTalkingPhotoPanel.tsx
  - src/shared/personalization/localAI/voice/LocalVoiceEngine.ts
  - src/shared/personalization/localAI/runtime/audio-runtime.ts
  - src/shared/personalization/localAI/translation/LocalTranslationEngine.ts
  - src/shared/personalization/localAI/face/AudioToFaceEngine.ts
  - src/shared/personalization/localAI/face/VideoFaceTracker.ts
  - src/shared/personalization/localAI/batch/BatchPersonalizationQueue.ts
---

## What it does
A set of free tools that run in the person's own browser, with no per-use cost and nothing uploaded: a spoken line in a local voice (with name and business filled in and a pronunciation box), picking words from a video's own speech to re-speak, hearing the original and the personalized speech side by side, translating text between English and Spanish, French or German, a batch that speaks a line for every saved client, a basic talking photo, and a batch of talking-photo videos. They appear in the editor step once a matching feature is ticked in "What to personalize". Each model downloads only after the person agrees.

## Where in the app
Personalization window, Simple steps: **step 3 (Personalize)** has a "Voice, language and more (optional)" picker; **step 4 (Preview and approve)** has a "Your personalization options" block that says which choices are part of the video being approved (spoken audio) and which are separate downloads (translation, batch, talking-photo practice), and plays the original and personalized speech side by side once speech is built. Each option is set up in the editor (Advanced editing > "What to personalize"); the matching panel appears under the audio mix. The picker selection is shared across steps 3 and 4. The editor also has "My templates" (saved in the browser) and the website brand kit.

## Depends on
Models fetched from Hugging Face on first use, each after a prompt: Kokoro voice (93 MB, Apache-2.0), Whisper (the existing caption-studio model), OPUS-MT translation (about 110 MB per language pair; German carries a CC BY 4.0 attribution), the audio-to-face model (146.5 MB, Apache-2.0) and the MediaPipe face model (3.8 MB, from Google). ONNX Runtime WebAssembly files come from cdn.jsdelivr.net. New npm packages: `kokoro-js` and `onnxruntime-web` (pinned to the version Transformers.js already uses). No server routes, no database, no keys.

## How to test
Unit: `npx vitest run src/shared/personalization`. Manual: open the window, reach the editor step, open "What to personalize", tick "Spoken variables", press Download voice model, then Preview speech. The same code was exercised for real in the SmartVideo AI editor (speech, transcription, translation, batch, face tracking, talking photo, batch video); it was also run in Chromium inside this app's own Next.js dev server: Kokoro speech (14 s including the 93 MB download), the audio-to-face model (100 frames, 5 s), English to Spanish translation with names kept, and face detection (1 face, 478 landmarks). The new step 3 and step 4 blocks are covered by jsdom tests (`personalizationOptions.test.tsx`) and the modal flow was captured step by step in Chromium; speech, translation and talking-photo output were not re-run through the new step 4 block in a real browser.

## Limits (read before relying on it)
- Free real-person lip sync, voice cloning, spoken translation and 3D avatars are not available. The talking photo is basic mouth movement, not lip sync. Replacing a spoken name in a video's own audio is experimental because transcript word times are 0.2-0.4 s late; each cut can be nudged and listened to.
- Features this app does not have are listed as "not available in this window yet" (premium voices, upscaling, call/form buttons, per-contact links, AI Influencer).
- Content-Security-Policy: `https://storage.googleapis.com` was added to `connect-src` (middleware.js and netlify.toml) so the MediaPipe face model can load; without it face detection is blocked in this app.
- Dependency note: `pnpm-lock.yaml` was updated with only the new packages. `package-lock.json` was not regenerated (the Dockerfile's `npm install` reconciles it).

## Browser test results (steps 3 and 4)

Run in a real Chromium against the landing "Personalize this demo" button, each option ticked in step 3, then reviewed in step 4. Models download only after the confirm dialog.

| Option | Result |
| --- | --- |
| Spoken variables (build, add to video, approve, stale after change) | Pass |
| Translate (en to fr, `{{business_name}}` resolved, step 4 says "Separate download") | Pass |
| Talking photo practice (face found, result with the "AI-generated" label, no upload) | Pass |
| Batch speech (3 contacts, finished, Clear, interrupted batch offered again after reload) | Pass. Pause and Cancel buttons were not reachable in the browser because Kokoro finishes the three lines in seconds; both are covered by the queue unit tests |
| Transcript variables, build, add, A/B compare in step 4 | Pass with a generated speech clip (the demo clip only has music) |
| Advanced editing, Overlays & Create still shows the picker and panels; step 4 does not mount them twice | Pass |
| Batch videos (talking photo per contact) | Not run in a browser (records in real time); unit tests only |
| Anonymous visitor | Not a true test: the dev server runs with the auth bypass flags |

Bugs found by this testing and fixed: the transcript editor transcribed the opened demo instead of the video chosen in step 2; the before/after comparison disappeared when leaving step 3; step 4 asked for spoken audio when only translate was ticked.

## Landing access and stock

The landing page decides the modal's access from the visitor: signed in gives the full modal, everyone else gets the free preview. It is `components/landing/LandingDemoProvider.tsx`. Set `PEXELS_API_KEY` on the server to turn on Free stock (`app/api/stock/pexels`). Its answers are marked `private` so Netlify's CDN, which ignores the query string, never hands one search's results to another; `tests/stockPexelsRoute.test.ts` checks this.
