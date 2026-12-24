---
name: Free stock picker has a Wikimedia Commons tab, with licence and credit kept
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#401
route: Personalized Images window > any upload zone > "Free stock" > Wikimedia Commons tab
code:
  - netlify/functions/_shared/mediaLicense.js
  - netlify/functions/wikimedia.mjs
  - netlify.toml
  - netlify/functions/__tests__/open-media-proxies.test.js
  - src/shared/personalization/StockMediaPicker.tsx
  - src/shared/personalization/openverseMedia.ts
  - src/shared/personalization/assetProvenance.ts
  - src/shared/personalization/__tests__/stockMediaPicker.test.tsx
---

## What it does
The Free stock picker has a third tab, Wikimedia Commons, next to Pexels and Openverse. Only files whose licence allows commercial use and changes (public domain, CC0, CC BY, CC BY-SA) are shown; NonCommercial, NoDerivatives, unknown-licence and non-free files are left out. Picking an image saves its creator, licence and credit line with it, the same way an Openverse pick does (provenance provider "wikimedia"), and the credit shows wherever the licence needs it.

## Where in the app
Personalized Images window > an upload zone > Free stock > Wikimedia Commons. It needs a search word and offers photos only (no video tab, as with Openverse).

## Depends on
`/api/wikimedia/*` (Netlify function, no API key needed; Wikimedia rate-limits anonymous use and the limit is passed on, never worked around). The Openverse tab is served by main's own `/api/openverse/*` function.

## How to test
`npx vitest run netlify/functions/__tests__/open-media-proxies.test.js src/shared/personalization/__tests__/stockMediaPicker.test.tsx`. Wikimedia Commons could not be checked against the live service (the test container's shared address is rate-limited by Wikimedia), so its parser is covered by fixtures shaped like the documented response.
