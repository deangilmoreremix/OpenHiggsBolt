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

## Embedded caption and brand fonts

The Caption Studio and the brand-font feature embed Latin-subset woff2 fonts from Fontsource packages as data inside the app, so previews and exports make no font request. Each font keeps its own licence (SIL Open Font License 1.1, except Permanent Marker, Apache-2.0), named in the first line of its file in `src/shared/captionStudio/fonts/data/`. Added in this release with `scripts/build-caption-fonts.mjs`: Lora, Manrope, Figtree, Fraunces, Lexend, Nunito, Onest, DM Sans, Newsreader, Work Sans, Caveat, Fredoka, Baloo 2, Be Vietnam Pro, Cormorant Garamond, DM Serif Display and Patrick Hand. A website's own font files are never downloaded or reused: a website's font only decides which embedded font is nearest.
