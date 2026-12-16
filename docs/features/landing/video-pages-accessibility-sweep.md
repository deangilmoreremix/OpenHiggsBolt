---
name: Video Pages accessibility sweep (published pages)
area: landing
status: live
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#local
route: /p/<page> (every published Video Page design)
code:
  - scripts/e2e-video-pages/a11y-sweep.cjs
  - docs/video-pages/browser-results/results-a11y.json
  - src/lib/landingPages/puck/config.jsx
  - src/lib/landingPages/puck/components.jsx
  - src/styles/landing-pages/puck-pages.css
---

## What it does
Every published Video Page design is opened at 1280 and 390 pixels wide and checked with axe-core against the WCAG 2.0 A and AA rules. The sweep found low-contrast text and buttons, table cells without a cell role, and a scrollable testimonial strip the keyboard could not reach; those are fixed in the design styles and components. Visitors see slightly darker or lighter text on some designs, button text that switches between white and near-black to stay readable on the accent colour, and the testimonial strip can now be scrolled with the keyboard.

## Where in the app
Nothing to open: it applies to every published page at /p/<page>. The before and after counts per design are in docs/video-pages/browser-results/results-a11y.json.

## Depends on
axe-core 4.11.3 (devDependency, MPL-2.0, test use only; see docs/smartvideo/FREE_API_LICENSE_MATRIX.md), the Playwright browser and the stand-in Supabase server in scripts/e2e-video-pages. No rule is disabled and no element is excluded; third-party iframes (video embeds) are not entered because axe runs in the top frame only.

## How to test
Start the dev server and the stand-in server (FAKE_PORT sets its port), then run `LABEL=after BASE=http://localhost:3501 FAKE=http://127.0.0.1:54601 node scripts/e2e-video-pages/a11y-sweep.cjs`. ONLY=puck-lead,puck-reach limits the designs and WIDTHS=390 limits the widths.
