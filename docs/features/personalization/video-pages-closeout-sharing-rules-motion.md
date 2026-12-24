---
name: Video Pages - branded sharing pictures, form action rules, reduced motion and the CSV bulk route
area: personalization
status: beta
added: 2026-12-24
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages editor > Publish > Branded sharing pictures; Video Pages editor > a lead form's options > Rules; published page with reduced motion on; Video Pages > Personal links > Import a CSV
code:
  - src/lib/landingPages/enhance/shareAssets.js
  - src/apps/video-pages/PublishPanel.tsx
  - src/lib/landingPages/enhance/sales.js
  - src/lib/landingPages/puck/formOptions.jsx
  - src/lib/landingPages/puck/components.jsx
  - src/styles/landing-pages/puck-pages.css
  - scripts/e2e-video-pages/features-closeout.cjs
  - scripts/e2e-video-pages/features-t09-csv.cjs
---

## What it does
Branded sharing pictures (VP-114): from a published page the owner can download a 1200 x 630 social card (title, business name, link, the page's colours and a QR) and a QR code in the page's accent colour. The QR keeps at least 4.5:1 contrast with white, otherwise it is near-black so it still scans. They are downloads: nothing is hosted, so the owner uploads the card and pastes its https link into "Social card picture".

Form action rules (VP-090): a lead form can carry up to five rules ("when company contains dental, show the Dentist booking button"; "when budget is over-20k, open the VIP booking page"). The first rule that matches what the visitor typed decides the thank-you button or https redirect. A rule with an unsafe destination is dropped.

Reduced motion (VP-133): when a visitor's device asks for less motion, every published page (including older designs) runs animations and transitions for one near-instant step and does not scroll smoothly.

Also browser-verified, no code change: personal links hide boxes they already answer (VP-071), the Page type filter in the design picker (VP-081..083), and a CSV of businesses imported through the Personal links importer into the bulk personalized pages panel, then approved, saved and shown on each business's own link (VP-115, VP-119..123).

## Where in the app
Video Pages > open a page > Publish > Branded sharing pictures. Lead form options > Rules. Video Pages > Personal links > Import a CSV, then Campaign preparation.

## Depends on
No new endpoints, tables or env vars. The social card and QR are built in the browser (`qrcode` package already in the app).

## How to test
`SPECS="closeout t09-csv" bash scripts/e2e-video-pages/run.sh` (stand-ins only, not production verification); unit tests `shareAssets.test.js`, `afterRules.test.js`, `a11yAndVitals.test.js`, `qualityPublish.test.tsx`.
