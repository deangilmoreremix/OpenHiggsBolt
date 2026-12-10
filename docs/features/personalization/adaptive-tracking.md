---
name: Remembered page elements (adaptive tracking)
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Runs inside Deep and Complete discovery (no screen of its own)
code:
  - services/scrapling-worker/adaptive_store.py
  - services/scrapling-worker/business_extractor.py
  - supabase/migrations/20261210000300_scrapling_adaptive_elements.sql
---

## What it does
When a business redesigns its website, the block that held its opening hours can stop matching the worker's selector. The worker now
remembers what that block looked like and looks for it again on the new page. A block is only remembered or accepted if it reads as
real opening hours, so a wrong match finds nothing rather than something wrong. Only the opening-hours block uses this; product
cards are found from their prices and do not need it.

## Where in the app
No screen. It makes Deep and Complete profile runs find hours more often on sites that were crawled before.

## Depends on
- Table `scrapling_adaptive_elements` (migration written, not applied). Without Supabase configured on the worker, remembering
  only lasts for one crawl.
- Up to 4 remembered elements per website; rows not refreshed for 90 days are ignored and pruned.

## How to test
Run `python -m pytest services/scrapling-worker/tests/test_adaptive_store.py`. Live: crawl a site with hours, then a changed copy of it.
