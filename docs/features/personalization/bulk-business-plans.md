---
name: A plan per business for the chosen video
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Find business > Bulk > Review personalization plans
code:
  - src/shared/personalization/bulkPlans.ts
  - src/shared/personalization/BulkDiscoveryPanel.tsx
---

## What it does
After a bulk run, lists each business with a sourced headline, call to action, offer and phone for the video you chose, plus a details-found count and a CSV download. Built from that business only; nothing is applied and no video or paid generation is started. Photos are picked when you open the business.

## Where in the app
Personalization window > Find business > Bulk > Review personalization plans.

## Depends on
A saved or discovered business profile. No new service and no AI credits.

## How to test
Run a bulk read on two or more businesses, open "Review personalization plans": each row shows only that business's own facts.

## Landing page preparation per business
Each business row also says what a landing page could start with: the offer, products or services, call to action, phone and logo the site published. It is ready only when there is something to promote and a way to contact the business; template headlines do not count. Customer quotes and opening hours are listed as held back, because each needs a person to confirm it (permission for a quote, "still current" for hours). The CSV has a `landing_page` column. Nothing is created from here: pages are made one at a time through "Create landing page".

Status: built and unit-tested, not live-verified.
