---
name: Video Outreach prospect research
area: studio
status: beta
added: 2026-12-09
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Outreach > Prospects > Research
code:
  - apps/video-outreach/src/components/outreach/ResearchPanel.js
  - apps/video-outreach/src/lib/outreach/research/runner.js
  - apps/video-outreach/src/lib/outreach/research/personalize.js
  - docs/video-outreach/FEATURE_MATRIX.md
---

## What it does
Reads each prospect's website and shows what was found with the page it came from. You approve what is used in the script, message, thumbnail and landing-page link. Nothing is sent or paid for automatically.

## Where in the app
Video Outreach > Prospects step > Research card.

## Depends on
`POST/GET /api/personalization/discover-assets` and `POST /api/personalization/discover-assets/cancel` (shared discovery), `POST /api/outreach/site-shot` (page capture), env names `BEAM_DISCOVERY_URL`, `BEAM_DISCOVERY_SECRET`.

## How to test
`npx vitest run tests/outreach/research` (this work's test files, see docs/video-outreach/IMPLEMENTATION.md). Live deployment and the 100-site benchmark are not yet verified: see docs/video-outreach/BENCHMARK.md.
