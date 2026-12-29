---
name: Video Outreach - analytics honesty (not measured vs 0, denominators, clicks vs bookings, reconcile)
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt
route: Video Outreach > Campaigns step (Engagement report) and Generate & share step (Engagement card)
code:
  - apps/video-outreach/src/components/outreach/EngagementReport.js
  - apps/video-outreach/src/components/outreach/CampaignInsights.js
  - apps/video-outreach/src/lib/outreach/engagementReport.js
  - apps/video-outreach/src/lib/outreach/engagement.js
  - apps/video-outreach/src/lib/outreach/engagementReconcile.js
  - apps/video-outreach/src/lib/outreach/campaignStats.js
  - apps/video-outreach/src/components/outreach/ProspectTable.js
  - apps/video-outreach/src/components/OutreachStudio.js
  - tests/outreach/engagementHonesty.vitest.test.js
  - tests/outreach/notMeasuredEverywhere.vitest.test.js
  - scripts/e2e-outreach-vo10d2/render.cjs
---

## What it does
The engagement numbers now say what they know. A number the report has no data for (a column the database did not return, the thumbnail function not installed, page visit events not read yet) shows "Not measured" (one wording, from `campaignStats.js`, on every surface); a real 0 shows 0. Conversion rates show their denominator ("50% (1 of 2)"; "— (0 of 0)" when there is nothing to divide by, never 0%). Per-prospect watch time (seconds) is a column; plays with no recorded seconds show as not measured. Button clicks are labelled "not bookings"; the Engagement card separates "Clicked to book" (a click) from "Booking confirmed" (only a recorded confirmation event). A short legend explains "Not measured".

The "Compare campaigns" table follows the same rule: a campaign whose numbers are not loaded yet (still loading, or its stats call failed) is listed with "Not measured" in every column and is never named the leader; a loaded campaign with nothing recorded shows a real 0.

The same rule now holds on every other place a campaign or prospect number is shown or exported:
- **Library cards** (Campaigns step): "Watched and clicks: Not measured" for a campaign whose stats did not load; a loaded campaign with nothing recorded reads "0 watched". "Most watched" sorts Not measured below a measured 0.
- **Totals row and "How far prospects watched" card**: Watched and Button clicks add up only the campaigns whose numbers loaded and say "(2 of 3 campaigns measured)"; with none loaded they read "Not measured". Campaigns and Contacts are counts the studio itself holds, so they stay numbers.
- **Results table and its drawer**: Watched and Clicks show "Not measured" for an unloaded campaign; the drawer says the numbers did not load instead of "Nobody has opened a personal link yet".
- **Prospect list** (Generated videos): the Watched column and the "Watched" tab read "Not measured" until the campaign's stats load; once they loaded, a prospect with no recorded visit is a measured 0%.
- **Engagement card** (Generate & share): a tile with no data reads "Not measured" (not a dash); until the activity loads the card says so instead of "appears once prospects open their links". Its CSV leaves the visit-event columns (booking clicks, bookings confirmed, form started, repeat visits, max scroll) and the product/service columns blank until they were measured.
- **CSV exports**: a number nothing measured is a blank cell, a measured zero is the digit 0 (both engagement CSVs). A rate with no denominator keeps "— (0 of 0)".
- Data-keyed lookups (contact, campaign and session ids) read own keys only, so an id such as `constructor` or `__proto__` is just an id.

## Not measured here
Form starts, video replies and landing-page A/B results are not in this report. Unique viewers stay an estimate (consent-gated random id).

## Verifiable
`reconcileEngagement` (`engagementReconcile.js`) recomputes the per-prospect numbers from raw sessions, events and thumbnail clicks and lists any field that differs. Tests use synthetic events, not production data.
