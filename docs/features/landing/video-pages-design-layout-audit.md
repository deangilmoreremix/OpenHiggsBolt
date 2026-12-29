---
name: Video Pages - every design fits a phone and a desktop screen
area: landing
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > any of the 77 page designs, published page at /p/<slug>
code:
  - src/styles/landing-pages/puck-pages.css
  - src/styles/landing-pages/puck/01-leadiq.css
  - src/styles/landing-pages/puck/03-reach.css
  - src/styles/landing-pages/puck/08-local.css
  - src/lib/landingPages/__tests__/tapTargets.test.js
  - scripts/e2e-video-pages/features-designs-layout.cjs
---

## What it does
Every one of the 77 designs was checked as a real published page at 390 px (phone) and 1280 px (desktop) with a video, two hero buttons, the lead form, product and service cards and a booking button. Buttons and text boxes are never shorter than 36 px, the hero buttons no longer sit on the form's Send button (Neon lead-gen), the sign-up box in the Reach design keeps a usable width, and the Local design's sign-up title wraps instead of running under the name box. Looks are unchanged otherwise.

## Where
Any published Video Page (`/p/<slug>`), every design.

## How to test
`node node_modules/vitest/vitest.mjs run src/lib/landingPages/__tests__/tapTargets.test.js`; browser: `SPECS=designs-layout bash scripts/e2e-video-pages/run.sh` writes `docs/video-pages/browser-results/designs-layout.json` (stand-ins, not production).
