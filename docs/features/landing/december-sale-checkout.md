---
name: December to Remember Sale checkout
area: landing
status: beta
added: 2026-12-29
pr: deangilmoreremix/OpenHiggsBolt#588
route: smartvideo-go-december.netlify.app > The offer (#offer) and /upgrades/*
code:
  - src/lib/stripeProductEntitlements.ts
  - app/api/webhooks/stripe/route.ts
---

## What it does
One-time sale prices sold through Stripe Payment Links: SmartVideo GO AI Lifetime and each of six upgrades are sold as separate offers, one link each. The SmartVideo GO offer grants SmartVideo GO only. White Label grants SmartVideo GO, GO-Viral, Video Outreach, SmartWarmupAI, SmartAgentSDR and AI Apps. Neither grants SmartVideo AI. The Stripe product map grants the matching access after purchase.

## Where in the app
The sale pages are a separate static Netlify site (`smartvideo-go-december`). Access is granted by the Stripe webhook on go.smartvid.app.

## Depends on
- Stripe products with metadata `campaign: december_to_remember_2026`.

If the webhook cannot read a checkout's line items, access falls back to the payment link's `entitlement` label (accepted for `apps_studio_training` too). Every checkout needs `STRIPE_SECRET_KEY` to be set, or the webhook returns an error. The White Label link has no label, so it needs a valid key: without one, the sale is neither recorded nor granted.

## How to test
A purchase of each product records the entitlements listed in `DEFAULT_PRODUCT_ENTITLEMENTS`.
