---
name: Audio model picker
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/openhiggsbolt
route: Studio > Audio
code:
  - packages/studio/src/components/AudioModelPicker.jsx
  - packages/studio/src/components/AudioStudio.jsx
---

## What it does
Choosing an audio model uses the same style of picker as Video Studio: type tabs (All, Speech, Music, SFX, Clone, Edit), provider filters and search.

## Where in the app
Studio > Audio > Audio Model.

## Depends on
The audio model list in `packages/studio/src/models.js`. Provider logos come from cdn.muapi.ai.

## How to test
`npx vitest run packages/studio/src/components/AudioModelPicker.test.jsx`, then open Studio > Audio and switch tabs.
