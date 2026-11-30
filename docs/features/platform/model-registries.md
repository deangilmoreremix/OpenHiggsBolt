---
name: Model Registries and Parameter Controls
area: platform
status: live
added: 2026-09-10
pr: TBD
route: Model pickers in Image and Video studios
code:
  - packages/studio/src/klingModels.js
  - packages/studio/src/ltxModels.js
  - packages/studio/src/alibabaModels.js
  - packages/studio/src/happyHorseModels.js
  - packages/studio/src/groupedVideoRegistry.js
  - packages/studio/src/components/ModelParameterControls.jsx
---

## What it does
Static registries of video and image models per provider (Kling, LTX, Alibaba, HappyHorse and grouped video) with their parameter definitions, and a shared control panel that renders each model's parameters.

## Where in the app
Model and parameter controls in the Image, Video and other studios.

## Depends on
Matching `*Parameters.js` files next to each registry.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
