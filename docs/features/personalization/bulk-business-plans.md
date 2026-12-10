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
