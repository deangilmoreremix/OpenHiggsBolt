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
  - apps/video-outreach/src/lib/outreach/research/client.js
  - apps/video-outreach/src/lib/outreach/research/state.js
  - apps/video-outreach/src/lib/outreach/research/categories.js
  - apps/video-outreach/src/lib/outreach/research/selectedItem.js
  - apps/video-outreach/src/lib/outreach/research/personalize.js
  - docs/video-outreach/FEATURE_MATRIX.md
---

## What it does
Reads each prospect's website and shows what was found with the page it came from. You approve what is used in the script, message, thumbnail and landing-page link. Nothing is sent or paid for automatically.

### Controls on the research card
- **How deep:** Quick scan, Deep scan or Complete profile. Quick scans are free; deeper scans read more pages.
- **Refresh selected:** reads the selected prospects' websites again. It always asks the discovery service to bypass its stored result (`cacheReuse: false`), so changed prices and offers are seen.
- **Look again at only some kinds (scope):** tick any of the twelve content kinds (products, services, offers, testimonials, logos, people, contact and social links, headlines and messaging, calls to action and others, the same list as the personalization modal) and press Look again. Only those kinds are replaced in the stored profile; the rest, and everything you approved, typed or rejected, is kept. Repeating Look again with the same kinds also reads the site again.
- **Scoped scans never claim more depth than they read.** A scoped scan does not raise the stored profile's depth (a Quick profile followed by a products-only Complete scan is still Quick, so a later full Complete request reads the whole site). What each scoped scan covered is kept in the stored entry (`scans`: kinds and depth). A first-ever scoped scan is marked partial and never answers a full request.
- **Chosen item and script variables:** pick one product, service or offer per prospect (`selectedItem.js`) and use it in the script through the item variables.
- **Resume, Retry failed, Stop:** a scan interrupted by a reload or lost connection can be resumed; the chosen kinds and the refresh intent are saved on the prospect's research record (`scope`, `refresh`), so Resume merges only those kinds into the earlier profile and records the changes the same way a direct run does.

## Where in the app
Video Outreach > Prospects step > Research card.

## Depends on
`POST/GET /api/personalization/discover-assets` and `POST /api/personalization/discover-assets/cancel` (shared discovery), `POST /api/outreach/site-shot` (page capture), env names `BEAM_DISCOVERY_URL`, `BEAM_DISCOVERY_SECRET`.

## How to test
`npx vitest run tests/outreach/research` (this work's test files, see docs/video-outreach/IMPLEMENTATION.md). Live deployment and the 100-site benchmark are not yet verified: see docs/video-outreach/BENCHMARK.md.
