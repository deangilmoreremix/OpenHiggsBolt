---
name: Video Outreach - saved profiles, duplicates, approvals and website insights
area: studio
status: beta
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt
route: Video Outreach > Prospects step (saved-profile chips, duplicate notice, Review card, Research > Website insights)
code:
  - apps/video-outreach/src/components/outreach/ProspectTable.js
  - apps/video-outreach/src/components/outreach/ReviewPanel.js
  - apps/video-outreach/src/components/outreach/WebsiteInsights.js
  - apps/video-outreach/src/components/outreach/ResearchPanel.js
  - apps/video-outreach/src/lib/outreach/review/approvals.js
  - apps/video-outreach/src/lib/outreach/review/dedupe.js
  - apps/video-outreach/src/lib/outreach/review/merge.js
  - apps/video-outreach/src/lib/outreach/review/researchFacts.js
  - apps/video-outreach/src/lib/outreach/review/savedBusiness.js
  - apps/video-outreach/src/lib/outreach/review/sync.js
  - apps/video-outreach/src/lib/outreach/research/siteObservations.js
  - apps/video-outreach/src/lib/outreach/research/siteOpportunities.js
  - src/lib/outreach/profileContext.ts
  - scripts/e2e-outreach/prospects.cjs
  - scripts/e2e-outreach/insights.cjs
  - docs/video-outreach/FEATURE_MATRIX.md
---

## What it does
Four things on the Prospects step. (1) A prospect whose website matches a business already saved in Video Pages shows a "saved profile" chip (fresh, stale or device-local), and a Quick research on it is answered without a new site read (VO-P13). (2) When two prospects look like the same business, a duplicate notice offers merge, skip or keep both; nothing is merged automatically (VO-P14). (3) The Review card lists each prospect's facts, pictures, script, thumbnail, message and page; the user approves or takes back each item, an item that is missing must say why, and "approve all" is available (VO-P15). (4) Research > Website insights shows observations from the site and video ideas drawn from them, as drafts the user can copy; nothing is sent (VO-P17, VO-O15).

Business facts follow Research: a business name, product, service or offer the owner approved or typed in Research also approves that prospect's "Business facts" in the Review card, so the personal page maker, which needs both, no longer stops a prospect whose Research is done. The approval is stamped "Approved in Research" in the approval history. It never approves what research only found, never undoes an item the owner approved, overrode or took back, and a refreshed research profile still asks for a second look (`review/researchFacts.js`).

## Where in the app
Video Outreach > Prospects step. Needs the `video_outreach` purchase to create anything; others see a read-only sample.

## Depends on
The shared discovery service (`/api/personalization/discover-assets`), saved business profiles from the Video Pages host (`profileContext.ts`, read through `__ovSavedBusinesses` in the harness), and, for account sync of approvals, migration `20261211090000_outreach_reviews.sql` (not applied).

## Verification status (from docs/video-outreach/FEATURE_MATRIX.md)
- VO-P13, VO-P14, VO-P15, VO-P17: `runtime-verified-standin`. Drawn and run in real Chromium by `scripts/e2e-outreach/prospects.cjs` and `insights.cjs` at 1440x900 and 390x844, against a stand-in host page, stand-in Supabase and a fixed research profile. Results in `docs/outreach/browser-results/prospects.json` and `insights.json`. This is not a real business and not production.
- VO-P16 (approvals synced to the account): `deployment-blocked` until the migration is applied; the Review card says "Not synced yet" until the tables exist.
- VO-P18 (worker business profile mapping, shared with Video Pages): implemented, not runtime-verified (checked against fixtures shaped like the worker's output).
- Insight rows from the worker's structured facts for real estate, restaurant menu, recruitment, FAQ and credibility opportunities (VO-O06, VO-O07, VO-O11..O13) are `deployment-blocked`: the worker must be redeployed with the structured-fact extractor.
- Production-verified items: none.

## How to test
`npx vitest run tests/outreach`. Browser: `bash scripts/e2e-outreach/run.sh` (about 6 minutes). The stand-in demo video is listed in `docs/marketing/demos/README.md`.
