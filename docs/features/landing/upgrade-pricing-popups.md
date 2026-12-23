---
name: Upgrade pricing pop-ups and exit offers
area: landing
status: beta
added: 2026-12-13
pr: deangilmoreremix/OpenHiggsBolt#0
route: Landing page > Studio demos > an upgrade demo (GO-Viral, SmartWarmupAI, Video Outreach, SmartAgentSDR) > Upgrade card
code:
  - src/data/upgradePricing.ts
  - src/data/upgradeContent.ts
  - src/lib/upgradeCheckout.ts
  - components/landing/UpgradePricingModal.tsx
  - components/landing/OfferExitPopup.tsx
  - components/landing/StudioDemosSection.tsx
  - app/api/stripe/checkout/route.ts
---

## What it does
Each upgrade demo on the landing page has an Upgrade card with its price and a button that opens a pricing pop-up. The pop-up reads like a studio demo page: what it is, who it is for, every feature explained, how it works, ways to use it, questions people ask and honest limits, then the plans with a Stripe checkout button for each. The price and buy buttons stay in the header while you scroll.

An exit pop-up in the Cyber Week layout opens once per session per offer when the mouse leaves through the top of the window (or the tab is hidden for a minute on touch devices).

## Where in the app
Landing page > Studio demos > pick an upgrade demo > Upgrade card > "See every feature and buy". The Feature price list has a "See pricing and buy" link for the same offers.

## Depends on
- Prices: GO-Viral $99 once; SmartWarmupAI $499 a year or $129 a month; Video Outreach $399 a year or $99 a month; SmartAgentSDR $499 a year or $199 a month; AI Apps $197 or $597 (from `src/lib/reseller/packages.ts`).
- `POST /api/stripe/checkout` with `{ product, billing }`, and the `STRIPE_PRICE_*` env vars listed in `.env.example`. AI Apps uses `/api/reseller/checkout`.
- Checkout buttons return an error until the Stripe prices exist and their ids are set.
- Webhook: each price id must be in `STRIPE_PRODUCT_MAP` so the purchase grants the entitlement.

## How to test
`pnpm vitest run src/data/__tests__/upgradeContent.test.ts src/data/__tests__/upgradePricing.test.ts components/landing`. In the browser, open an upgrade demo, click the Upgrade card button, scroll the pop-up, then move the mouse out through the top of the window after about 4 seconds.
