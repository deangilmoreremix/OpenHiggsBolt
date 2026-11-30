---
name: Stripe Checkout and Purchase Webhooks
area: platform
status: live
added: 2026-09-03
pr: TBD
route: Checkout from the Apps studio and reseller pages
code:
  - app/api/stripe/checkout
  - app/api/webhooks/stripe
  - app/api/reseller/checkout
  - src/lib/reseller
---

## What it does
Checkout sessions for paid packages, and a webhook that records purchases and grants entitlements from checkout metadata only after payment is verified. Duplicate events are ignored by event id, and disputes and refunds revoke the matching entitlement. Other events, such as `payment_intent.succeeded`, are acknowledged without changes.

## Where in the app
No UI of its own; used by the Apps studio and reseller flows.

## Depends on
Stripe; Supabase `user_purchases` and `user_entitlements`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
