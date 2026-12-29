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
  - tests/outreach/engagementHonesty.vitest.test.js
  - scripts/e2e-outreach-vo10d2/render.cjs
---

## What it does
The engagement numbers now say what they know. A number the report has no data for (a column the database did not return, the thumbnail function not installed, page visit events not read yet) shows a dash or "not measured"; a real 0 shows 0. Conversion rates show their denominator ("50% (1 of 2)"; "— (0 of 0)" when there is nothing to divide by, never 0%). Per-prospect watch time (seconds) is a column; plays with no recorded seconds show as not measured. Button clicks are labelled "not bookings"; the Engagement card separates "Clicked to book" (a click) from "Booking confirmed" (only a recorded confirmation event). A short legend explains the dash.

The "Compare campaigns" table follows the same rule: a campaign whose numbers are not loaded yet (still loading, or its stats call failed) is listed with "not measured" in every column and is never named the leader; a loaded campaign with nothing recorded shows a real 0.

## Not measured here
Form starts, video replies and landing-page A/B results are not in this report. Unique viewers stay an estimate (consent-gated random id).

## Verifiable
`reconcileEngagement` (`engagementReconcile.js`) recomputes the per-prospect numbers from raw sessions, events and thumbnail clicks and lists any field that differs. Tests use synthetic events, not production data.
