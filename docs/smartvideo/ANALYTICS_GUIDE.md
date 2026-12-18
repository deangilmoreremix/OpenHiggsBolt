# Analytics guide

What you can see about how prospects and visitors use your Video Outreach campaign and your Video Pages: counts, funnel, watch drop-off, forms, scroll depth, heat maps, A/B tests, and per-prospect engagement. Checked against the source files at the end.

**Status:** implemented, **partly dependent on a database migration and an undeployed build**. Totals work from older counters. The detailed reports (retention, forms, scroll, device, source, A/B) need the table from `supabase/migrations/20261210120000_landing_page_interactions.sql`, which the repository docs report as applied to production (reported, not re-checked here). Per the trackers, none of this branch's code was deployed and nothing was seen with real visitors. Tests ran against a stand-in database (`docs/video-pages/KNOWN_LIMITATIONS.md`, `docs/outreach/KNOWN_LIMITATIONS.md`).

## What it does

**Video Pages > page > Analytics tab**

- Eight totals: views, plays, play rate, completed plays, button clicks, leads, likes, and people (personal links). These are totals, not per visitor.
- **Insights panel:** a funnel of totals (per 100 views) and, when detailed events exist, a funnel by visit (viewed the page, started the video, watched half, finished, clicked a button, submitted the form), watch retention with the biggest drop-off, button performance (clicks per button and "click rate when shown"), form starts, submissions and where visitors stopped in the form, scroll depth (25, 50, 75, 100 percent), device split, source split, and plain-language observations that state the numbers and sample size behind them. When no detailed events are available the panel says: "Detailed visit events are not collected yet, so retention, form, scroll, device and source reports are not shown. Nothing here is estimated."
- **Heat maps:** where visitors click (a 40 by 40 grid overlaid on your page), scroll depth, and which video seconds are watched, by device and time range.
- **A/B tests:** compare versions of a page that differ in headline, sub headline or button text. Visitors are split by the shares you set and keep the same version for their visit. Personal links never take part. A winner is named only when both versions have at least 100 exposures and 10 conversions and their 95 percent intervals do not overlap; otherwise it says why not. No lift is estimated.

**Video Outreach > campaign**

- Campaign card: opened, played, finished, clicked, sent the form, came back, booked, per prospect, from what the published video and page actually recorded.
- **Engagement score** per prospect: fixed rules over recorded activity (for example a button click is worth 14 points, a form submission 24, a booking 20). Bands: no activity, light, engaged (15 or more), highly engaged (40 or more). It says nothing about whether someone will buy or reply. A prospect with no activity scores 0.
- Scroll depth and booking clicks from page visits appear only when the host can read the events; otherwise the card says "not available yet".

## Where in the app

- Video Pages editor > **Analytics** tab (next to Contacts and Leads). Heat maps need the page to be published.
- Video Outreach > Generate & share and the campaign's insights and engagement cards.

## Steps

1. Publish a page (or a campaign) and share the link.
2. Open the Analytics tab. Totals appear at once. Choose a device and a time range (the heat view allows different ranges).
3. To test two headlines, open "A/B tests" in the Analytics tab, add a test, change at least one thing in version B, set shares for at least two versions above zero, set the test to Running and save the page.
4. Use the observations as hints only.

## Limits

- **What is collected in the visitor's browser:** a random per-visit id (session storage, not a cookie, not tied to a person), an event kind, device class, a short traffic-source label (campaign tag or referring host), A/B version, scroll milestones, the number of the button clicked (never its text), watched seconds, and counts (a form started, a question answered). **Never** form values, keystrokes, typed or visible text, IP addresses, full URLs or query strings. Heat samples hold only coordinates, a depth percentage and a second index.
- **Opt-out:** Do Not Track, Global Privacy Control, or `localStorage vp-optout = "1"` stops collection entirely. Visitors who opt out never reach the numbers, so counts understate real visits.
- Nothing is collected from the editor preview.
- The database accepts batches of at most 20 events from published pages only, with allow-listed kinds; browsers cannot write "lead", "booking confirmed" or "purchase confirmed". Booking and purchase steps count only integration-confirmed events, never clicks.
- If the migration is missing, writes are dropped silently, the API answers `available: false` and the panel shows totals only. Heat maps use an older table (`20261118100000_landing_page_leads_heat.sql`), whose application status was not checked.
- Retention: the migration documents keeping detail events for 400 days and provides a pruning function, but no scheduled job that runs it was found, so nothing deletes old events unless one is set up.
- Watched time counts only normal playback; a jump of more than 2.5 seconds is treated as a seek, not watching.
- Real row-level security, the SQL functions and the unique indexes were not exercised against a real database. Production verification: none.
- Not built or not verified: a response-approval workflow; no click-rate, ranking, traffic or revenue forecast is produced anywhere.
- The older `docs/video-pages/ANALYTICS_GUIDE.md` says the detailed reports "show not collected yet until the server records interaction events". The server code and migration for recording them exist; whether production returns them depends on the build being deployed and the migration being present.

## Browser support

- Collection uses `fetch`/Beacon, `sessionStorage` and IntersectionObserver in the visitor's browser, and fails silently if any are missing. Not tested outside Chromium.
- The analytics tabs are part of the signed-in studio; tested in Chromium only.

## Free APIs and AI credits

- No AI credits. No third-party analytics service: events go to the app's own routes (`/api/landing-pages/<id>/events`, `/interactions`, `/heat`) and your Supabase database. Storage grows with traffic.

## Source

`src/lib/landingPages/enhance/analyticsModel.js`, `src/lib/landingPages/tracker.js`, `src/lib/landingPages/heat.js`, `src/lib/landingPages/server/interactions.js`, `app/api/landing-pages/[id]/interactions/route.ts`, `app/p/[slug]/PublicPage.tsx`, `src/apps/video-pages/AnalyticsTab.tsx`, `InsightsPanel.tsx`, `HeatPanel.tsx`, `ExperimentsPanel.tsx`, (A/B rules are from `analyticsModel.js`; `enhance/experiments.js` was not read), `supabase/migrations/20261210120000_landing_page_interactions.sql`, `apps/video-outreach/src/lib/outreach/campaignStats.js`, `apps/video-outreach/src/lib/outreach/engagement.js`, `apps/video-outreach/src/components/outreach/BulkAndPages.js`, `docs/video-pages/DEPLOYMENT_AND_ROLLBACK.md`, `docs/outreach/KNOWN_LIMITATIONS.md`.
