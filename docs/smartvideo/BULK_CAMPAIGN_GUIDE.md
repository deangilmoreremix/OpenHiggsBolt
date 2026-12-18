# Bulk campaign guide

How to run a campaign for many prospects: importing a list, the bulk run (drafts, thumbnails, draft pages), generating personal videos and links, personal links for a Video Page in batches, and discovering businesses in bulk. Checked against the source files at the end.

**Status:** implemented, **speed and scale unmeasured, not production-verified**. Four different bulk features exist and have different limits; they are described separately so they are not confused.

- The bulk benchmark (`docs/outreach/BULK_BENCHMARK.md`) is a simulation of the app's own bookkeeping with a fake 2 ms step. It says nothing about how long real research, thumbnail or page creation takes at 500 prospects. Staged limits (30, 100, 250, 500) are a safety choice, not a measured capacity. Raise a stage only after a supervised real run at the stage below.
- Thumbnail bulk rendering was run in real Chromium at 1, 10, 30 and 100 prospects against stand-in data (tracker, section I).
- Nothing was run against a real 500-prospect list.

## What it does

1. **Import (Video Outreach > Prospects):** a CSV or manual list, up to **500 prospects** per campaign. Columns are matched by name (first name, last name, email, company, job title, website, address, background image, LinkedIn URL). Rows with no usable email or name are skipped and counted. Duplicates can be detected (same email, else name plus company) and put back.
2. **Generate (Video Outreach > Generate & share):** voices a greeting for each prospect (repeated names voiced once), optionally lip-syncs, publishes one campaign with one personal link per prospect, and makes the thumbnails. This step **costs money** (see below).
3. **Bulk run / readiness card (local and free):** a staged run that, for each prospect, builds script and message drafts from approved facts (plain text, no AI), optionally draws the thumbnail, and optionally asks Video Pages to create a **draft** page. It never sends, publishes or generates paid content. It reports per prospect what is ready (profile, brand, summary, pictures, script, video, thumbnail, message, page, link); a prospect with no video, link or message is "blocked". It can export a readiness CSV with links; email addresses are left out unless asked.
4. **Personal links for one Video Page (Video Pages > Contacts tab):** import up to 1,000 CSV rows as contacts, then "Create links" in batches of up to 200, in chunks, with Cancel, Resume (also after a reload, in the same browser) and Retry failed (3 attempts). Export the links as CSV; cells that start with `=`, `+`, `-` or `@` are neutralised so a spreadsheet does not run them.
5. **Bulk discovery (Personalization window > Find your business > Bulk discovery):** pick 30, 100, 250 or 500 businesses to research. Up to 30 can run while the page is open; larger ones, or any run with "Keep going if I close this page" ticked, are queued on the server and worked through a few at a time. Businesses found recently are reused. Signed-in users only; can be cancelled.

## Where in the app

Studio tab bar > Video Outreach (`/studio/video-outreach`) for items 1 to 3; the page editor's Contacts tab for item 4; the Personalization window for item 5.

## Steps (Video Outreach)

1. Record or upload the campaign video (`VIDEO_RECORDING_GUIDE.md`, `VIDEO_CREATION_GUIDE.md`).
2. Import the CSV in Prospects. Review skipped rows and duplicates.
3. In the readiness card, choose a stage (30 first), choose whether to make thumbnails and draft pages, and press **Start**.
4. While it runs you can **Cancel** (items already running finish, queued ones stop), then **Continue**. If the tab closes, a saved run is offered again on reload: interrupted items go back to the queue and finished ones are never redone. **Retry failed** re-queues failed prospects that are under 3 attempts. When a stage finishes, **raise** to the next stage (30 to 100 to 250 to 500); earlier results stay.
5. Generate the campaign. Confirm the cost question.
6. Share links from each row, or download the thumbnail zip and the share pack zip. Nothing is emailed by the app.

## Limits

- Hard cap 500 prospects per Outreach campaign. The run works in chunks of 10 by default (1 to 25), 3 at a time (1 to 6), with a 250 ms pause between chunks, up to 3 attempts per prospect. Only ids and statuses are saved in the browser's `localStorage` between chunks (about 54 KB at 500 in the simulation).
- One tab edits the campaign at a time (Web Locks). A second tab is told the campaign is open elsewhere and can take over; the other goes read-only. Without Web Locks you get only a "changed in another tab" notice.
- **Video Pages personal links:** 1,000 rows per import, 200 links per batch (a first-release limit chosen on purpose). Whether Video Pages accepts 500 contacts for one page from Outreach is not proven.
- **Bulk discovery:** each user may have 3 unfinished campaigns and 500 unfinished items. The research worker allows 3 crawls at once and answers 503 when full; the drainer retries later. A business that runs too long is marked failed ("Took too long") and the run goes on. A rate-limited start waits up to about a minute and retries up to five times. Its migration is reported applied to production, but "nothing calls it there until this branch is merged and deployed" (`docs/features/personalization/bulk-campaigns.md`). The background drainer is a scheduled Netlify function that needs the research worker URL and secret.
- **Draft pages from Outreach:** created as drafts only; a real Video Pages session creating one for a prospect was never run, only a fake. Per-prospect page details from the research worker depend on a worker redeploy (five items are deployment-blocked).
- **Approvals sync** and the saved page link on each prospect need migrations `20261211090000` and `20261213000000`. These are reported applied to production on 2026-12-13 but the code that uses them is not deployed, so approvals live in the browser until it is.
- **Not applied anywhere (per the tracker):** `20261216000000_page_responses_bucket.sql` (visitor video replies), `20261216100000_landing_page_leads_reply_review.sql` (owner review of replies) and `20261215000000_reserve_white_label_slug.sql`. This was not re-checked against a database.
- Duplicate detection quality on real lists is not measured. It never blocks and never merges without a click.
- Not built: sending email from Outreach. There is a mail-merge CSV and copyable messages.

## Browser support

- Bulk run and resume: `localStorage`, Web Workers (thumbnails; a main-thread fallback exists), Web Locks and BroadcastChannel (multi-tab guard).
- Tab throttling or storage limits at 250 or 500 prospects were not tested.
- Tested: Chromium only. Not tested: Firefox, Safari.

## Free APIs and AI credits

| Part | Cost |
|---|---|
| Import, de-duplication, readiness, script and message drafts, thumbnails, zip and CSV export, resume and retry | Free and local. No AI. |
| **Generate:** per-prospect voiced greeting | Paid speech request on **your MuAPI key**, one per distinct greeting. |
| **Generate:** lip-sync (optional) | One paid lip-sync request per distinct greeting (the app's own text says about $0.05). Earlier results are reused. |
| Website screenshots and research | Shared research service (Beam); cost is not shown in the app. |
| Bulk discovery | Research service and OpenStreetMap-based search, rate limited. |
| Draft pages | Free; they use the Video Pages tools and your storage. |

The bulk run itself cannot trigger voice, lip-sync, AI writing or video generation (it only calls the local steps it is given). Only Generate does, after a confirmation that states the number of requests.

## Source

`apps/video-outreach/src/lib/outreach/bulkCampaign.js`, `bulkDriver.js`, `bulkSteps.js`, `tabGuard.js`, `zipStore.js`, `contactQa.js`, `draft.js` (`MAX_CONTACTS`, CSV parsing), `apps/video-outreach/src/components/outreach/BulkAndPages.js`, `PersonalPages.js`, `apps/video-outreach/src/components/OutreachStudio.js` (`generateCampaign`, `makeThumbnails`), `apps/video-outreach/src/lib/outreach/thumb/bulk.js`, `src/lib/landingPages/enhance/campaign.js`, `src/lib/landingPages/csv.js`, `src/apps/video-pages/ContactsTab.tsx`, `docs/features/personalization/bulk-campaigns.md` (bulk discovery; its code `src/server/finderContinuity/bulkCampaign.ts` and `netlify/functions/bulk-campaign-drain.mts` were not read), `docs/outreach/BULK_BENCHMARK.md`, `docs/outreach/KNOWN_LIMITATIONS.md`, `docs/video-pages/CAMPAIGN_AUTOMATION_GUIDE.md`.
