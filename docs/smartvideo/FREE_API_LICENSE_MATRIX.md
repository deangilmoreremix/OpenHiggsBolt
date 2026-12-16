# Free API and library licence matrix

Licences below were read from the installed packages' `package.json` in this repository (2026-12-16). Hosted-API and model-weight terms were **not** re-read from the providers' current pages in this pass; those rows say so. Free to use is not free to run: storage, bandwidth, Netlify and Beam cost still apply.

| Package | Installed | Licence (from package.json) | Note |
|---|---|---|---|
| @puckeditor/core | 0.24.2 | MIT | The page editor |
| remotion, @remotion/player | 4.0.540 | "SEE LICENSE IN LICENSE.md" | Remotion's own company licence; review its terms before commercial use beyond the existing arrangement. Not circumvented here |
| mediabunny | 1.50.8 | MPL-2.0 | File-level copyleft: changes to MPL files must be shared; using it unmodified as a dependency is fine |
| @huggingface/transformers | 3.8.1 | Apache-2.0 | Model weights carry their own licences (below) |
| onnxruntime-web | 1.22.0-dev | MIT | |
| @mediapipe/tasks-vision | 0.10.17 | Apache-2.0 | Model files (selfie segmenter, face landmarker) have their own cards |
| @ffmpeg/ffmpeg | 0.12.10 | MIT | The wrapper only. The FFmpeg core build is LGPL or GPL depending on how it was built, and codec patents are separate: confirm which core is shipped before relying on it |
| wavesurfer.js | 7.12.12 | BSD-3-Clause | |
| gifenc | 1.0.3 | MIT | |
| lottie-web | 5.13.0 | MIT | |
| cheerio | 1.0.0-rc.12 | MIT | |
| crawlee | 3.18.1 | Apache-2.0 | |
| qrcode | 1.5.4 | MIT | |
| motion | 11.18.2 | MIT | |
| zod | 4.3.6 | MIT | |
| axe-core | 4.11.3 | MPL-2.0 | Dev/test use |

Listed in `package.json` but not installed in the container used for this pass, so not checked: react-konva, and any of react-easy-crop, dompurify, web-vitals, papaparse, idb, dexie, meyda, jszip, pica (these are not in `package.json` at all; the product uses its own equivalents, for example `zipStore.js` for ZIP).

## Hosted APIs (terms not re-read in this pass)

| API | How it is used | Handling in code |
|---|---|---|
| Pexels | Existing proxy | Free key, rate limited; attribution encouraged |
| Pixabay | Existing proxy | Free key, rate limited |
| Openverse | New proxy `netlify/functions/openverse.js` | No key; anonymous use is rate limited, a 429 is shown to the user and never retried around. Only commercial + modification licences are requested; each result's licence is re-checked in `_shared/mediaLicense.js` (public domain, CC0, BY, BY-SA kept; NC, ND and unknown dropped). Attribution text is saved with the pick |
| Wikimedia Commons | New proxy `netlify/functions/wikimedia.js` | Licence read per file from `extmetadata`; the same filter. Descriptive User-Agent sent as Wikimedia asks. Not verified live: it answered 429 to this container |
| Freesound | **Not added** | Terms for commercial redistribution not reviewed |
| OpenStreetMap Overpass, Nominatim | Existing Lead Finder | Public endpoints are not unlimited commercial services; existing caching applies. Not changed |

## Model weights in use (licence per each model card, not re-read)

| Model | Use |
|---|---|
| onnx-community/whisper-base_timestamped, whisper-tiny_timestamped | Local transcription with word times |
| onnx-community/Kokoro-82M-v1.0-ONNX | Local speech |
| MediaPipe selfie_segmenter, face_landmarker (.tflite) | Presenter background and framing |

Models are downloaded only after the user agrees (`modelManager.js`).
| hls.js | 1.7.5 | Apache-2.0 | Installed; dynamic import only for HLS links |
