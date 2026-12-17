---
name: Wikimedia Commons stock proxy with licence and credit kept
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#401
route: Server only for now: /api/wikimedia/images/search (no picker tab yet; the Free stock picker offers Pexels and Openverse)
code:
  - netlify/functions/_shared/mediaLicense.js
  - netlify/functions/wikimedia.js
  - netlify.toml
  - netlify/functions/__tests__/open-media-proxies.test.js
---

## What it does
Adds a Wikimedia Commons search route that returns only files whose licence allows commercial use and changes (public domain, CC0, CC BY, CC BY-SA), each with its licence, creator and source link. NonCommercial, NoDerivatives, unknown-licence and non-free files are left out.

## Where in the app
Not yet in the Free stock picker. The picker's Openverse and Pexels tabs come from the Openverse work that landed on main (see the Openverse media picker page); Wikimedia Commons has no tab there because the picker's licence and credit handling is written for Openverse items. Until a tab is added, this route is reachable only by code.

## Depends on
`/api/wikimedia/*` (Netlify function, no API key needed; Wikimedia rate-limits anonymous use and the limit is passed on, never worked around). Openverse is served by main's own function.

## How to test
`npx vitest run netlify/functions/__tests__/open-media-proxies.test.js`. Wikimedia Commons could not be checked against the live service (the test container's shared address is rate-limited by Wikimedia), so its parser is covered by fixtures shaped like the documented response.
