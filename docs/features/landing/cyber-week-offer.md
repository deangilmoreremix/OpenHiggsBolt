---
name: Cyber Week offer (banner, pricing, exit pop-up)
area: landing
status: beta
added: 2026-12-03
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: / (banner at the top, #pricing, and a pop-up when the visitor is about to leave)
code:
  - src/lib/cyberWeek.ts
  - app/api/cyber-week/route.ts
  - app/api/stripe/checkout/route.ts
  - components/landing/CyberWeek.tsx
  - components/landing/LandingPage.js
  - components/landing/__tests__/CyberWeek.test.tsx
  - src/server/__tests__/zz-stripe-cyber-week.test.ts
---

## What it does
50% off the Pro lifetime plan ($149.50 instead of $299) for a limited number of buyers. While seats remain, the landing page shows a banner at the top, the sale price and seats left on the pricing card, and a one-time pop-up when the visitor moves to leave (desktop) or returns to a tab left hidden for a minute (touch). When the seats run out, or the coupon is missing, everything disappears and the page shows the normal $299 price.

## Where in the app
go.smartvid.app `/`: banner above the header, `#pricing`, pop-up (shown once per browser session; Esc, the close button or "No thanks" dismiss it).

## Depends on
- Stripe coupon (50% off, once, `max_redemptions` = number of seats) whose id is in env `STRIPE_CYBER_WEEK_COUPON`. The seat cap is the coupon's `max_redemptions`; seats left come from its `times_redeemed`, via `GET /api/cyber-week` (cached 30 s).
- Checkout: the page sends `offer: "cyber-week"`; `/api/stripe/checkout` re-checks the coupon, applies it, and answers 409 `offer_unavailable` if it is gone rather than charging $299.
- To extend: create a new coupon with a higher cap and point the env var at it. Unset the env var to switch the offer off.

## How to test
`npx vitest run components/landing/__tests__/CyberWeek.test.tsx src/server/__tests__/zz-stripe-cyber-week.test.ts`. On production, set the env var, then check the banner, the price and a checkout page showing $149.50.
