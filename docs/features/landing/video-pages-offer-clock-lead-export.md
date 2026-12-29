---
name: Video Pages - offer clock in the browser, lead CSV download, submission id readiness
area: landing
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Video Pages > Leads tab (Download CSV); public page /p/<slug> (offers)
code:
  - src/lib/landingPages/enhance/offerWindow.js
  - app/p/[slug]/PublicPage.tsx
  - src/apps/video-pages/LeadsTab.tsx
  - src/lib/landingPages/server/leadStore.js
  - src/lib/landingPages/server/leadsHeat.js
  - src/apps/video-pages/__tests__/leadsExport.test.tsx
  - src/lib/landingPages/__tests__/submissionIdMigration.test.js
  - scripts/e2e-video-pages/features-offer-clock.cjs
---

## What it does
- **Offer clock.** An offer has an end time. A public page that stays open in a browser removes the offer when that time passes, with no reload; an offer that has already ended is not on the page at all when it loads. The sender's offers and the prospect's own offer (shown on a personal link) have separate end times and are removed independently. The rest of the page stays.
- **Download CSV (owner).** The Leads tab has a "Download CSV" button. It writes the rows the Leads tab already loaded for that page (the owner-only leads route), every cell quoted, and a cell that starts with `=`, `+`, `-` or `@` gets a leading quote so a spreadsheet does not run it as a formula.
- **Before the submission id migration.** A lead is still stored and the Leads list still loads when migration `20261210120000` (`leads.submission_id`, `leads.attribution`) has not been applied; once it is applied, the same submission id is stored once. This pass did not apply any migration.

## Where
Video Pages > a page > Leads > Download CSV. Offers: the page's offer sections and banner on /p/<slug>.

## How to test
`node node_modules/vitest/vitest.mjs run src/apps/video-pages/__tests__/leadsExport.test.tsx src/lib/landingPages/__tests__/submissionIdMigration.test.js`; browser: `SPECS=offer-clock bash scripts/e2e-video-pages/run.sh` (stand-in database, Playwright fake clock; verified on stand-ins, not production).
