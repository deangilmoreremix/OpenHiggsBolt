---
name: Free stock search adds Openverse and Wikimedia Commons, with licence and credit kept
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#401
route: Personalized Images window > any upload zone > "Free stock" > Openverse / Wikimedia Commons
code:
  - netlify/functions/_shared/mediaLicense.js
  - netlify/functions/openverse.js
  - netlify/functions/wikimedia.js
  - netlify.toml
  - src/shared/personalization/StockMediaPicker.tsx
  - netlify/functions/__tests__/open-media-proxies.test.js
  - src/shared/personalization/__tests__/stockMediaPicker.test.tsx
---

## What it does
The free stock picker in the Personalized Images window now searches Openverse and Wikimedia Commons as well as Pexels. Only files whose licence allows commercial use and changes (public domain, CC0, CC BY, CC BY-SA) are shown. NonCommercial, NoDerivatives, unknown-licence, non-free and adult-content files are left out. Each result shows its licence and "credit needed" where the licence requires it, and picking one saves its credit line, licence and source link (in this browser tab, and passed to `onPicked`).

## Where in the app
Personalized Images window > an upload zone > Free stock. Pick a source tab (Pexels, Openverse, Wikimedia Commons). Openverse and Wikimedia need a search word; Pexels also shows popular items.

## Depends on
`/api/openverse/*` and `/api/wikimedia/*` (Netlify functions, no API key needed; both providers rate-limit anonymous use and a limit is shown to the user, never worked around). Pexels is unchanged.

## How to test
`npx vitest run netlify/functions/__tests__/open-media-proxies.test.js src/shared/personalization/__tests__/stockMediaPicker.test.tsx`. Openverse was checked against the live API; Wikimedia Commons could not be (the test container's shared address is rate-limited by Wikimedia), so its parser is covered by fixtures shaped like the documented response.
