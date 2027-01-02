# Third-party notices

## Background removal (Asset Finder)

On-device background removal in the Personalization Modal's Asset Finder uses:

- **@bg0/browser** 0.1.1 — Apache License 2.0. <https://github.com/opencoredev/bg0>
  Runs entirely in the user's browser (WebGPU, with a WebAssembly fallback); no server or paid API is involved.
- **BiRefNet** model weights (the `studioludens/birefnet-lite-512` ONNX export), downloaded by the browser
  from huggingface.co on first use (about 192 MB) and cached locally. BiRefNet is MIT licensed; see the
  model card and BG0's third-party notices for the full terms:
  <https://github.com/opencoredev/bg0/blob/main/THIRD_PARTY_NOTICES.md>
- **@huggingface/transformers** (3.x, installed as a nested dependency of @bg0/browser) — Apache License 2.0.

BG0's own documentation lists additional third-party components (for example HEIC decoding under the LGPL) in
other BG0 packages. Version 0.1.1 of `@bg0/browser` does not include them; if a later version is adopted,
re-check its notices and keep any required attribution and distribution terms.

## Noise reduction (Video Outreach recorder)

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

- **mediainfo.js** 0.3.x — BSD 2-Clause License (<https://github.com/buzz/mediainfo.js>), a WebAssembly build of MediaInfoLib by MediaArea.net
  (BSD 2-Clause). Used unmodified in the browser to read a video's duration, size, codecs, frame rate, bitrate, container and audio sample rate
  (`apps/video-outreach/src/lib/editor/metadataExtractor.js`); the `.wasm` is emitted by the studio build and loaded from this site. Nothing is uploaded.

## Warmbly dashboard

`apps/warmbly-web/` contains the dashboard from <https://github.com/warmbly/warmbly>, licensed under the Apache License 2.0 (copy in `apps/warmbly-web/LICENSE`). See `apps/warmbly-web/UPSTREAM.md` for the source commit and local changes.

## Email provider merge-tag list (Personalization Modal, Email tab)

Providers marked "More providers (not checked)" in the email picker were imported from the provider list in
`lib/constants/campaigns/email-providers.js` of the upstream editor, <https://github.com/strategic-limited/remix-new-editor>
(author "Digital Strategies"; its `package.json` declares the ISC license, and the repository has no LICENSE file).
Only provider names and merge-tag syntax (opening/closing characters and the first name / last name / email fields) were
used. These entries have not been checked against the vendors' own documentation. The providers marked as checked were
written from vendor documentation instead.

The ISC license requires this notice to be kept with copies of the covered material.

## AgentSDR (shown in the app as SmartAgentSDR)

`apps/agentsdr/` contains AgentSDR from https://github.com/Kandid-ai/AgentSDR, licensed under the MIT License (copy in `apps/agentsdr/LICENSE`). See `apps/agentsdr/UPSTREAM.md`.

## SmartReports (shown in the app as SmartReports)

`apps/smartreports/` contains PhantomReach from https://github.com/calesthio/PhantomReach, licensed under the GNU Affero General Public License v3.0 (copy in `apps/smartreports/LICENSE`). It is vendored unmodified; see `apps/smartreports/UPSTREAM.md`. Because the licence is AGPL-3.0, the source of the running service is this repository's `apps/smartreports` folder, and the SmartReports tab links to it. The name and a few visible strings are changed only at image build time (`apps/smartreports-brand/patches/`), never in the vendored files.

## Voice Studio (VoiceStudio)

`public/voice-studio/` is the web interface of VoiceStudio (https://github.com/debpalash/VoiceStudio), licensed under the GNU Affero General Public License v3.0 (copy in `public/voice-studio/LICENSE.txt`). It is built from our fork's `smartvideo/hosted` branch; `public/voice-studio/SOURCE.json` names the exact commit, and the studio links to it, which is the licence's network-use source offer. It is a separate program shown in a frame and reached over HTTP: this repository's own code stays under its own licence. The voice model it uses, VoxCPM2, is Apache-2.0.

## Embedded caption and brand fonts

The Caption Studio and the brand-font feature embed Latin-subset woff2 fonts from Fontsource packages as data inside the app, so previews and exports make no font request. Each font keeps its own licence (SIL Open Font License 1.1, except Permanent Marker, Apache-2.0), named in the first line of its file in `src/shared/captionStudio/fonts/data/`. Added in this release with `scripts/build-caption-fonts.mjs`: Lora, Manrope, Figtree, Fraunces, Lexend, Nunito, Onest, DM Sans, Newsreader, Work Sans, Caveat, Fredoka, Baloo 2, Be Vietnam Pro, Cormorant Garamond, DM Serif Display and Patrick Hand. A website's own font files are never downloaded or reused: a website's font only decides which embedded font is nearest.

## SmartReports free site audit

`apps/smartreports-brand/free-audit` uses, unmodified:

- **cheerio** 1.x — MIT. <https://github.com/cheeriojs/cheerio>
- **jsdom** 26.x — MIT. <https://github.com/jsdom/jsdom>
- **axe-core** 4.x — Mozilla Public License 2.0 (file-level copyleft; used as published, not modified). Source: <https://github.com/dequelabs/axe-core>
- **playwright-core** 1.x — Apache License 2.0. <https://github.com/microsoft/playwright>
- **Lighthouse** 12.x — Apache License 2.0. <https://github.com/GoogleChrome/lighthouse>
- **Chromium** (installed in the container image, used headless) — BSD-style licences. <https://www.chromium.org/>
- **sharp** 0.34.x — Apache License 2.0; it ships the libvips image library as prebuilt binaries (LGPL-3.0-or-later), used unmodified. <https://github.com/lovell/sharp>
- **vader-sentiment** 1.x — Apache License 2.0 (the JavaScript port of VADER). <https://github.com/vaderSentiment/vaderSentiment-js>
- **pixelmatch** 8.x — ISC. <https://github.com/mapbox/pixelmatch>
- **docx** 9.x — MIT. <https://github.com/dolanmiu/docx>
- **pptxgenjs** 4.x — MIT. <https://github.com/gitbrent/PptxGenJS>
- **exceljs** 4.x — MIT. <https://github.com/exceljs/exceljs>
- **Transformers.js** (`@huggingface/transformers`) 4.3.2 — Apache License 2.0; **ONNX Runtime Web** 1.31.x — MIT (its WebAssembly runtime is served from the pod itself). **WebLLM** (`@mlc-ai/web-llm`) 0.2.89 — Apache License 2.0. They are bundled into separate files for the optional Browser AI page, which downloads nothing until a person asks. <https://github.com/huggingface/transformers.js>, <https://github.com/microsoft/onnxruntime>, <https://github.com/mlc-ai/web-llm>
- **Models for Browser AI** are not bundled and are fetched at the person's request from a host the operator names. The built-in list holds three, each Apache-2.0 by its base model's card (read 2026-12-28): DistilBERT SST-2 (`distilbert/distilbert-base-uncased-finetuned-sst-2-english`), Qwen2.5-0.5B-Instruct (`Qwen/Qwen2.5-0.5B-Instruct`) and SmolLM2-360M-Instruct (`HuggingFaceTB/SmolLM2-360M-Instruct`); the browser-ready conversions have no licence field of their own. An operator who adds a model states its licence (permissive only) and is responsible for it.
- **React** and **react-dom** 19.x — MIT; **esbuild** 0.25.x — MIT (build tool only; it is not in the running image). <https://github.com/facebook/react>, <https://github.com/evanw/esbuild>
- **Remotion** (`remotion`, `@remotion/web-renderer`, `@remotion/media`) 4.0.x — source-available under the Remotion licence, **not** an open-source licence: free for individuals and companies of up to three people, otherwise a paid company licence. The video report maker bundles it and renders in the visitor's browser; the operator must hold the licence that applies to them and may set its key in `REMOTION_LICENSE_KEY`. While rendering, Remotion's code sends its licence key, the page's host name and whether the render succeeded to `https://www.remotion.pro` (no audit data). <https://www.remotion.dev/license>

It runs on the server inside the SmartReports container and calls no paid or keyed API of its own. Optional lookups use free-tier keys the operator sets on the pod (YouTube Data API, US Census Bureau, GeoNames, FRED, BLS; each used under its own terms), and the voiceover and written summary use the signed-in person's own OpenAI key.
Public data the audit can read, each from its own public endpoint with no key and a generic client name, never any contact detail: OpenStreetMap (Nominatim and Overpass; map data © OpenStreetMap contributors, ODbL, shown with that credit), Wikidata (CC0), GLEIF, GDELT, and the public read endpoints of Bluesky and Mastodon. SEC EDGAR is off unless an operator supplies a contact string. Calls are spaced and cached to respect each service's usage policy.

## Free local voiceovers and local writer (Video Outreach)

Downloaded to the visitor's browser only after they agree, with the size shown first.

- Kokoro 82M voice model (`onnx-community/Kokoro-82M-v1.0-ONNX`, base `hexgrad/Kokoro-82M`): Apache-2.0 per the model card. Its training data list includes CC BY audio (Koniwa tnc, SIWIS); the card asks for no attribution of outputs.
- `kokoro-js` 1.2.1 and `@huggingface/transformers`: Apache-2.0.
- `phonemizer` 1.2.1 (used by `kokoro-js`): the package declares Apache-2.0, but it embeds eSpeak NG compiled to WebAssembly, and eSpeak NG is GPL-3.0 upstream. Licence review: the project owner has confirmed that SmartVideo holds the licence needed to ship it (confirmed in the VO-02 review conversation; the licence document itself is not stored in this repository). This is no longer a release blocker. Keep the eSpeak NG notice with the build, and keep any terms of that licence the owner holds with the company records.
- SmolLM2 360M Instruct (`HuggingFaceTB/SmolLM2-360M-Instruct`, writing helper): Apache-2.0 per the model card.

## RNNoise background noise removal (Video Outreach)

`public/media/rnnoise/rnnoise.wasm` (152,656 bytes, sha256 `8b60a2ab88fdae2d1a9f940249d0eb072f28ba8e796f7304347b4e07839c8853`) is
the RNNoise noise-suppression network (xiph/rnnoise, BSD-3-Clause, Copyright Jean-Marc Valin, Amazon, Mozilla, Xiph.Org Foundation,
Mark Borgerding) built to WebAssembly by shiguredo/rnnoise-wasm 2022.2.0 (Apache-2.0, Shiguredo Inc.) and taken from the npm package
`@sapphi-red/web-noise-suppressor` 0.4.2 (MIT, Copyright (c) 2022 green). Only the `.wasm` file is used; none of the package's JavaScript
is. It is downloaded by the browser only after the user agrees. The three licence texts are in `public/media/rnnoise/LICENSES.txt`.

## Smart Speech runtimes (Piper, eSpeak NG, HeadTTS)

Full list, licence copies and corresponding-source pointers: `public/licenses/smart-speech/SOURCE-AND-NOTICES.txt` (served at `/licenses/smart-speech/`).

- **Piper phonemiser runtime** (`src/shared/personalization/localAI/speech/vendor/piper/runtime/`): `@diffusionstudio/piper-wasm` 1.0.0 `build/piper_phonemize.wasm` and `.data`, unmodified. The package declares MIT (author Konstantin Paulus). The binary is built from piper-phonemize (MIT, Copyright (c) 2023 Michael Hansen; fork wide-video/piper-phonemize) and **eSpeak NG (GPL-3.0-or-later**, fork rhasspy/espeak-ng, upstream espeak-ng/espeak-ng), whose data files are embedded in the `.data` file. GPL-3.0 text: `public/licenses/smart-speech/espeak-ng-COPYING-GPL-3.0.txt`; piper-phonemize licence: `piper-phonemize-LICENSE-MIT.txt`. Corresponding source: https://github.com/rhasspy/espeak-ng and https://github.com/wide-video/piper-phonemize, build steps in the package README (https://www.npmjs.com/package/@diffusionstudio/piper-wasm/v/1.0.0). SHA-256: wasm `b777cd10…7a9d6`, data `29f1025e…78f8c` (a unit test checks the full hashes). Open item: the package does not pin the espeak-ng and piper-phonemize commits (see `SMART_SPEECH_BLOCKERS.md`).
- **Piper loader**: `vendor/piper/vits-web.js` is vendored from `@diffusionstudio/vits-web` 1.0.3 (MIT, declared in the package; changes listed in the file header). It uses `onnxruntime-web` (MIT, Copyright (c) Microsoft Corporation). Piper voice files are downloaded from huggingface.co (`diffusionstudio/piper-voices`) after the user agrees; each voice carries its own licence on its model card.
- **HeadTTS** 1.4.0 (`@met4citizen/headtts`, MIT, Copyright (c) 2025 Mika Suominen) in `public/vendor/headtts/` (licence: `public/vendor/headtts/LICENSE`); `worker-tts.mjs` carries two marked local changes. `en-us.txt` is the CMU Pronouncing Dictionary 0.7b (Copyright (C) 1993-2015 Carnegie Mellon University, BSD-style; the full notice is at the top of that file).
- **HeadTTS runtime served from this app** (`public/vendor/headtts/transformers-4.3.1/`, instead of cdn.jsdelivr.net): `@huggingface/transformers` 4.3.1 `dist/transformers.min.js` (Apache-2.0, `LICENSE-transformers.js.txt`; https://github.com/huggingface/transformers.js) and the `onnxruntime-web` 1.31.0-dev.20260914-8d85527a0 files `ort-wasm-simd-threaded.mjs` and `.wasm` (MIT, Copyright (c) Microsoft Corporation, `LICENSE-onnxruntime.txt`; Microsoft's third-party notices for that commit in `ThirdPartyNotices-onnxruntime.txt`; source https://github.com/microsoft/onnxruntime). All three are unmodified npm files; sizes and SHA-256 are in `headRuntimeFiles.ts` and checked by a unit test and at runtime. The Kokoro model and voices (Apache-2.0 per the model card) are downloaded from huggingface.co after the user agrees.

## aid-studio (AI Micro Drama storyboard, assets, video and voice screens, and step bar)

`src/apps/microdrama/aid/` holds view components, stylesheets, icons and small helpers copied from
[aid-studio](https://github.com/shijue-aid/aid-studio) (commit bef4539), with the text translated to English and some controls removed.
`src/apps/microdrama/aid.scoped.css` is generated from those stylesheets by `scripts/build-microdrama-aid-css.mjs`. The files in
`src/apps/microdrama/shim/` stand in for modules those views import. No logos are included.

MIT License

Copyright (c) 2026 光子讯息(杭州)科技有限公司

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
