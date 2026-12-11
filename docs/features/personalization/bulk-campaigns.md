---
name: Bulk discovery campaigns (30 / 100 / 250 / 500)
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization > Find your business > Bulk discovery
code:
  - src/shared/personalization/BulkDiscoveryPanel.tsx
  - src/shared/personalization/bulkCampaignClient.ts
  - src/server/finderContinuity/bulkCampaign.ts
  - app/api/personalization/bulk-campaigns/route.ts
  - netlify/functions/bulk-campaign-drain.mts
  - services/scrapling-worker/app.py
  - supabase/migrations/20261210000200_personalization_bulk_campaigns.sql
---

## What it does
Pick a campaign size of 30, 100, 250 or 500 businesses. Up to 30 can run while the page is open. Larger campaigns, or any run with
"Keep going if I close this page" ticked, are queued on the server and worked through a few at a time. Businesses already found
recently are reused, not crawled again. The sizes are limits, not measured speeds. "Refresh saved ones" runs in this page only: a background run always reuses what is still fresh, so the button is turned off (with the reason) while "Keep going if I close this page" is ticked or a size above 30 is chosen.

## Where in the app
Personalization window > Find your business > Bulk discovery. Signed-in users only. A campaign can be cancelled while running.

## Depends on
- Tables for campaigns and their items, plus claim / finish functions (migration applied on the production project; nothing calls it there until this branch is merged and deployed).
- A scheduled Netlify function (`bulk-campaign-drain`, every minute) that needs the Beam worker URL and secret.
- The worker allows 3 crawls at once (`SCRAPLING_MAX_CONCURRENT_JOBS`) and answers 503 when full; the drainer retries later.
- Each user may have 3 unfinished campaigns and 500 unfinished items.

## How to test
Create a 30-business campaign, close the page, reopen it: progress resumes. Cancel it: running crawls stop. Start a second campaign
for the same sites: finished ones show as reused.

## When the worker stops answering
A business that has run too long is stopped and marked failed ("Took too long"). The stop request to the worker has its own time limit (30 seconds at the worker client, 20 seconds in the background run), and if it never gets an answer the business is still marked failed and the run moves on to the next one. Without that limit, one silent worker could hold up every other business in the campaign.

## When the discovery route says "too many requests"
A business whose start is turned away with a rate limit is not marked failed. The run waits as long as the route asked (at most about a minute) and tries the same business again, up to five times. Any other error still fails that business on its own, and the rest of the run carries on.
