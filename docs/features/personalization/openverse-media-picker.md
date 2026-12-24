---
name: Openverse free image and audio picker (with credits)
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#443
route: Personalize modal > Add images / Add photos zones (free stock picker), product images zone (free audio)
code:
  - netlify/functions/openverse.mjs
  - src/shared/personalization/openverseMedia.ts
  - src/shared/personalization/OpenverseAudioPicker.tsx
  - src/shared/personalization/StockMediaPicker.tsx
  - src/shared/personalization/assetProvenance.ts
  - src/shared/personalization/webExport.ts
---

## What it does
Next to the Pexels stock picker, the Personalize modal can search Openverse for openly licensed images and music. Items with a licence that does not allow the use are refused, the creator and licence are kept with the asset, and the credit line is written into the exported video's description. Also in this release: the end card and logo plate drawing was corrected so logos sit on a plate that keeps them readable.

## Where in the app
Personalize modal (the Personalization studio and /personalization-demo): the free stock picker under each upload zone; audio under the product images zone.

## Depends on
- Netlify function `openverse` at `/api/openverse/*` (calls api.openverse.org; anonymous works, `OPENVERSE_API_TOKEN` or a header `x-openverse-api-key` raises limits).

## How to test
`npx vitest run src/shared/personalization netlify/functions/__tests__/openverse-proxy.test.js`.
