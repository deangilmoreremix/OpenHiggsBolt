---
name: December to Remember Sale checkout
area: landing
status: beta
added: 2026-12-29
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: smartvideo-go-december.netlify.app > The offer (#offer) and /upgrades/*
code:
  - src/lib/stripeProductEntitlements.ts
---

## What it does
One-time sale prices sold through Stripe Payment Links: SmartVideo GO AI Lifetime with six optional upgrades in one checkout, and a single link per upgrade. The Stripe product map grants the matching access after purchase.

## Where in the app
The sale pages are a separate static Netlify site (`smartvideo-go-december`). Access is granted by the Stripe webhook on go.smartvid.app.

## Depends on
- Stripe products with metadata `campaign: december_to_remember_2026`.

## How to test
A purchase of each product records the entitlements listed in `DEFAULT_PRODUCT_ENTITLEMENTS`.
