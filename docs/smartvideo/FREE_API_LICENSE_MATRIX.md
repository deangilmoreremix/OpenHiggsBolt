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
| @jitsi/rnnoise-wasm | 0.2.1 | Apache-2.0 | The WebAssembly build of RNNoise (Video Outreach recorder, "Reduce background noise", loaded only when switched on). RNNoise itself is BSD-3-Clause: notice below and in `THIRD_PARTY_NOTICES.md`. Licence review: GO |
| @ffmpeg/ffmpeg | 0.12.10 | MIT | The wrapper only. The FFmpeg core build is LGPL or GPL depending on how it was built, and codec patents are separate: confirm which core is shipped before relying on it |
| wavesurfer.js | 7.12.12 | BSD-3-Clause | |
| gifenc | 1.0.3 | MIT | |
| lottie-web | 5.13.0 | MIT | |
| cheerio | 1.0.0-rc.12 | MIT | |
| crawlee | 3.18.1 | Apache-2.0 | |
| qrcode | 1.5.4 | MIT | |
| motion | 11.18.2 | MIT | |
| zod | 4.3.6 | MIT | |
| axe-core | 4.11.3 | MPL-2.0 | Dev/test only (devDependency, pinned exact; never shipped to visitors). Runs in the Video Pages accessibility sweep, `scripts/e2e-video-pages/a11y-sweep.cjs`; MPL file-level copyleft applies only if axe-core files themselves were modified, and they are injected unmodified. Re-read from node_modules/axe-core/package.json: "license": "MPL-2.0" |

Listed in `package.json` but not installed in the container used for this pass, so not checked: react-konva, and any of react-easy-crop, dompurify, web-vitals, papaparse, idb, dexie, meyda, jszip, pica (these are not in `package.json` at all; the product uses its own equivalents, for example `zipStore.js` for ZIP).

## Hosted APIs (terms not re-read in this pass)

| API | How it is used | Handling in code |
|---|---|---|
| Pexels | Existing proxy | Free key, rate limited; attribution encouraged |
| Pixabay | Existing proxy | Free key, rate limited |
| Openverse | New proxy `netlify/functions/openverse.js` | No key; anonymous use is rate limited, a 429 is shown to the user and never retried around. Only commercial + modification licences are requested; each result's licence is re-checked in `_shared/mediaLicense.js` (public domain, CC0, BY, BY-SA kept; NC, ND and unknown dropped). Attribution text is saved with the pick |
| Wikimedia Commons | New proxy `netlify/functions/wikimedia.js` | Licence read per file from `extmetadata`; the same filter. Descriptive User-Agent sent as Wikimedia asks. Not verified live: it answered 429 to this container |
| Freesound | **Not added (NO-GO)** | API terms read 2026-12-16 (freesound.org/help/tos_api/): commercial use of the API "will be negotiated on a case by case basis with UPF" and may be charged for; Content may not be distributed or linked from outside the application; no full copies of the database; temporary copies must be deleted. Needs a written commercial agreement with UPF before any integration. Each sound's own CC licence still applies (CC0 / CC-BY only, never NC). |
| OpenStreetMap Overpass, Nominatim | Existing Lead Finder | Public endpoints are not unlimited commercial services; existing caching applies. Not changed |

## Model weights in use (licence per each model card, not re-read)

| Model | Use |
|---|---|
| onnx-community/whisper-base_timestamped, whisper-tiny_timestamped | Local transcription with word times |
| onnx-community/Kokoro-82M-v1.0-ONNX | Local speech |
| MediaPipe selfie_segmenter, face_landmarker (.tflite) | Presenter background and framing |

Models are downloaded only after the user agrees (`modelManager.js`).
| hls.js | 1.7.5 | Apache-2.0 | Installed; dynamic import only for HLS links |

## RNNoise notice (BSD-3-Clause) and wrapper credit

The optional "Reduce background noise" setting in the Video Outreach recorder runs **RNNoise**, a recurrent-neural-network noise suppressor
(<https://gitlab.xiph.org/xiph/rnnoise>), compiled to WebAssembly and shipped to the browser only when the setting is turned on. It runs on the
user's device; no audio is uploaded.

- **RNNoise** — BSD 3-Clause License:

  ```
  Copyright (c) 2007-2017, 2024 Jean-Marc Valin
  Copyright (c) 2023 Amazon
  Copyright (c) 2017 Mozilla
  Copyright (c) 2005-2017 Xiph.Org Foundation
  Copyright (c) 2003-2004 Mark Borgerding

  Redistribution and use in source and binary forms, with or without
  modification, are permitted provided that the following conditions
  are met:

  - Redistributions of source code must retain the above copyright
    notice, this list of conditions and the following disclaimer.

  - Redistributions in binary form must reproduce the above copyright
    notice, this list of conditions and the following disclaimer in the
    documentation and/or other materials provided with the distribution.

  - Neither the name of the Xiph.Org Foundation nor the names of its
    contributors may be used to endorse or promote products derived from
    this software without specific prior written permission.

  THIS SOFTWARE IS PROVIDED BY THE COPYRIGHT HOLDERS AND CONTRIBUTORS
  ``AS IS'' AND ANY EXPRESS OR IMPLIED WARRANTIES, INCLUDING, BUT NOT
  LIMITED TO, THE IMPLIED WARRANTIES OF MERCHANTABILITY AND FITNESS FOR
  A PARTICULAR PURPOSE ARE DISCLAIMED.  IN NO EVENT SHALL THE FOUNDATION
  OR CONTRIBUTORS BE LIABLE FOR ANY DIRECT, INDIRECT, INCIDENTAL,
  SPECIAL, EXEMPLARY, OR CONSEQUENTIAL DAMAGES (INCLUDING, BUT NOT
  LIMITED TO, PROCUREMENT OF SUBSTITUTE GOODS OR SERVICES; LOSS OF USE,
  DATA, OR PROFITS; OR BUSINESS INTERRUPTION) HOWEVER CAUSED AND ON ANY
  THEORY OF LIABILITY, WHETHER IN CONTRACT, STRICT LIABILITY, OR TORT
  (INCLUDING NEGLIGENCE OR OTHERWISE) ARISING IN ANY WAY OUT OF THE USE
  OF THIS SOFTWARE, EVEN IF ADVISED OF THE POSSIBILITY OF SUCH DAMAGE.
  ```

- **@jitsi/rnnoise-wasm** 0.2.1 — Apache License 2.0 (<https://github.com/jitsi/rnnoise-wasm>). The WebAssembly build and JavaScript glue
  of RNNoise, by the Jitsi project; used unmodified (`dist/rnnoise-sync.js`, bundled into the recorder's AudioWorklet). A copy of the licence is
  in the package (`apps/video-outreach/node_modules/@jitsi/rnnoise-wasm/LICENSE`) and at <http://www.apache.org/licenses/LICENSE-2.0>.
