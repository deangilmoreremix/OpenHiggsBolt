---
name: Video Pages - choose which product or service details appear
area: landing
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > page editor > a Product, service, team or event cards section
code:
  - src/lib/landingPages/puck/profileBlocks.jsx
  - src/lib/landingPages/puck/config.jsx
  - src/lib/landingPages/puck/components.jsx
  - src/lib/landingPages/enhance/profileBlocks.js
  - src/lib/landingPages/__tests__/t0506GapClosure.test.jsx
  - scripts/e2e-video-pages/features-t0506-workflows.cjs
---

## What it does
Each product or service cards section has four Show / Hide switches: the picture, the price (short fact), the description and the link. All four are on by default, so existing pages look exactly as before. A switch you turn off applies to the editor preview, the published page and every personal link page of that section, including the cards filled from a prospect's approved products and services. Hiding a detail only hides it: nothing is ever invented to take its place, and a price, description or link the business never published stays empty.

## Where
Page editor > select the cards section > Show the picture / Show the price / Show the description / Show the link.

## After a form is sent
The thank-you booking button is an ordinary link that opens the sender's booking page in a new tab (`rel="noopener noreferrer"`) and is only drawn for a safe https link. The prospect's own booking address never replaces the sender's.

## How to test
`node node_modules/vitest/vitest.mjs run src/lib/landingPages/__tests__/t0506GapClosure.test.jsx`; browser: `SPECS=t0506-workflows bash scripts/e2e-video-pages/run.sh` (stand-ins, not production).
