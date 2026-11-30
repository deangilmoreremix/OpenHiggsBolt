---
name: SmartVideo GO AI Apps
area: studio
status: live
added: 2026-06-07
pr: TBD
route: /studio/apps
code:
  - packages/studio/src/components/AppsStudio.jsx
---

## What it does
Catalog of SmartVideo GO AI apps with reseller package purchase through live Stripe Checkout links. Payment is verified on the server by the Stripe webhook before any entitlement is granted.

## Where in the app
Studio tab "SmartVideo GO AI Apps" at `/studio/apps`.

## Depends on
Stripe Checkout; `/api/webhooks/stripe`; `/api/reseller/*`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
