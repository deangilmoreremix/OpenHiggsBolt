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

## RNNoise background noise removal (Video Outreach)

`public/media/models/rnnoise/rnnoise.wasm` (152,656 bytes, sha256 `8b60a2ab88fdae2d1a9f940249d0eb072f28ba8e796f7304347b4e07839c8853`) is
the RNNoise noise-suppression network (xiph/rnnoise, BSD-3-Clause, Copyright Jean-Marc Valin, Amazon, Mozilla, Xiph.Org Foundation,
Mark Borgerding) built to WebAssembly by shiguredo/rnnoise-wasm 2022.2.0 (Apache-2.0, Shiguredo Inc.) and taken from the npm package
`@sapphi-red/web-noise-suppressor` 0.4.2 (MIT, Copyright (c) 2022 green). Only the `.wasm` file is used; none of the package's JavaScript
is. It is downloaded by the browser only after the user agrees. The three licence texts are in `public/media/models/rnnoise/LICENSES.txt`.

## Free local voiceovers and local writer (Video Outreach)

Downloaded to the visitor's browser only after they agree, with the size shown first.

- Kokoro 82M voice model (`onnx-community/Kokoro-82M-v1.0-ONNX`, base `hexgrad/Kokoro-82M`): Apache-2.0 per the model card. Its training data list includes CC BY audio (Koniwa tnc, SIWIS); the card asks for no attribution of outputs.
- `kokoro-js` 1.2.1 and `@huggingface/transformers`: Apache-2.0.
- `phonemizer` 1.2.1 (used by `kokoro-js`): the package declares Apache-2.0, but it embeds eSpeak NG compiled to WebAssembly, and eSpeak NG is GPL-3.0 upstream. This was not re-read from the eSpeak NG repository. The project owner should confirm that shipping it is acceptable before this feature is promoted.
- SmolLM2 360M Instruct (`HuggingFaceTB/SmolLM2-360M-Instruct`, writing helper): Apache-2.0 per the model card.
