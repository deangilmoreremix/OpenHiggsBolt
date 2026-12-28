# Local AI model inventory

All run in the visitor's or user's browser after an explicit download agreement. No camera frames or audio are sent to a third-party inference service for these. Licences: see each model card (not re-read in this pass).

| Purpose | Model | Loaded by | Size note |
|---|---|---|---|
| Transcription with word times | onnx-community/whisper-base_timestamped (default), whisper-tiny_timestamped | `apps/video-outreach/src/lib/outreach/modelManager.js`, transformers.js | Cached in browser storage; removable in the UI |
| Speech | onnx-community/Kokoro-82M-v1.0-ONNX | personalization local-AI registry | |
| Presenter segmentation | MediaPipe selfie_segmenter (.tflite) | `apps/video-outreach/src/lib/recorder/effects.js` | |
| Face framing | MediaPipe face_landmarker | personalization model registry | |

Not present: browser-local text generation (WebLLM). RNNoise noise reduction is present as an optional recorder setting (off by default, loaded only when switched on; `@jitsi/rnnoise-wasm` 0.2.1, see the licence matrix). WebLLM was not added; deterministic template messages are used instead of generated text.
