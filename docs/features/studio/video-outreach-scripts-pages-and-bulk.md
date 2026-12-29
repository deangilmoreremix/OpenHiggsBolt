---
name: Video Outreach - scripts, messages, personal pages, bulk campaigns and engagement
area: studio
status: beta
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt
route: Video Outreach > Script and message steps; Generate and share > bulk card, Personal pages, Engagement
code:
  - apps/video-outreach/src/lib/outreach/research/scriptPrep.js
  - apps/video-outreach/src/lib/outreach/research/messages.js
  - apps/video-outreach/src/lib/outreach/research/messagePack.js
  - apps/video-outreach/src/lib/outreach/research/followup.js
  - apps/video-outreach/src/lib/outreach/followUpText.js
  - apps/video-outreach/src/components/outreach/BulkAndPages.js
  - apps/video-outreach/src/components/outreach/PersonalPages.js
  - apps/video-outreach/src/components/outreach/CampaignInsights.js
  - apps/video-outreach/src/lib/outreach/bulkCampaign.js
  - apps/video-outreach/src/lib/outreach/bulkDriver.js
  - apps/video-outreach/src/lib/outreach/bulkSteps.js
  - apps/video-outreach/src/lib/outreach/engagement.js
  - apps/video-outreach/src/lib/outreach/prospectPage.js
  - apps/video-outreach/src/lib/outreach/personalPage.js
  - src/lib/outreach/personalPageHost.ts
  - scripts/e2e-outreach/insights.cjs
  - docs/video-outreach/FEATURE_MATRIX.md
---

## What it does
Scripts and messages: business-specific scripts, introductions, subject lines, follow-up text and a research-assisted teleprompter, all drafted from approved research (VO-S01..S14, VO-C07..C09). Messages are copy and export only; the app never sends email. Personal pages: "Create personal page" asks Video Pages for a draft page per prospect and saves its link on the prospect (VO-L16, VO-L17). Bulk campaigns: stage-by-stage runs with Start, Continue, Cancel, Retry failed, "Add the next stage" and resume after reload (VO-C17), a readiness table and CSV (VO-C18), an Engagement card with page visit events (VO-C19) and copy-only suggested follow-up text (VO-C20).

**Update personal page on a live campaign page**: the updated prospect's link is switched off (visitors see the generic page) until a person ticks that page in the review table, the same hold the bulk "Make draft pages" run and Publish use; an update with identical facts and thumbnail keeps its tick. If the link cannot be switched off the message says it may still be open.

## Where in the app
Video Outreach > Script and message steps; Generate and share > bulk card, Personal pages card, Engagement card; Follow-up list > Copy suggested follow-up.

## Depends on
The shared research profile, the Video Pages host hook `__ovCreatePersonalPage` (`src/lib/outreach/personalPageHost.ts`), page visit events, and for saving the page link on a prospect migration `20261213000000_outreach_prospect_page_link.sql` (not applied).

## Verification status (from docs/video-outreach/FEATURE_MATRIX.md)
- VO-C17..C20 and VO-L16: `runtime-verified-standin`, run in real Chromium by `scripts/e2e-outreach/insights.cjs` (results in `docs/outreach/browser-results/insights.json`) against stand-in host hooks. The personal-page hook returns draft pages and never publishes; real Video Pages page creation and the published page are not covered.
- VO-L17 (link saved on the prospect): `deployment-blocked` until its migration is applied.
- Scripts, messages, bulk preparation and bulk page items other than those above (VO-S01..S14, VO-C01..C16, VO-L01..L15): implemented, not runtime-verified (unit and component tests only; research contract fixtures, no live worker).
- No item has live deployment evidence and none is production-verified. Real email clients are not covered.

## How to test
`npx vitest run tests/outreach`. Browser: `bash scripts/e2e-outreach/run.sh`. Stand-in demo video: `docs/marketing/demos/README.md`.
