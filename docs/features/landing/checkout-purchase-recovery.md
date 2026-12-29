---
name: Checkout email and purchase recovery
area: landing
status: beta
added: 2026-12-29
pr: deangilmoreremix/OpenHiggsBolt#548
route: Any buy button > Stripe checkout; upgrade pop-up > "Restore access"
code:
  - src/lib/checkoutEmail.ts
  - app/api/stripe/checkout/route.ts
  - app/api/reseller/checkout/route.ts
  - app/api/reseller/upgrade/route.ts
  - src/access/resolveAccess.ts
  - app/api/access/restore/route.ts
  - app/api/webhooks/stripe/route.ts
  - app/api/webhooks/clerk/route.ts
---

## What it does
A signed-in buyer sees their verified primary email filled in and locked at Stripe checkout. A guest purchase reaches only an account that has verified the same email, and a purchase made while signed in reaches that account. "Restore access" does not take a purchase from another account; those buyers are asked to contact support.

## Where in the app
Buy buttons on the landing page, pricing and reseller pages; "Restore access" in the upgrade pop-up.

## Depends on
`POST /api/stripe/checkout`, `POST /api/reseller/checkout`, `POST /api/reseller/upgrade`, `POST /api/access/restore`, the Stripe and Clerk webhooks, and the `user_entitlements` and `user_purchases` tables. The Stripe key must be able to read invoice payments, which some refunds and disputes need.

## How to test
`npx vitest run src/access src/lib/__tests__/checkoutEmail.test.ts`. Not tried against real Stripe or the production database.
