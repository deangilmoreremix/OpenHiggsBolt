---
name: Cyber Week offer (banner, pricing, exit pop-up)
area: landing
status: beta
added: 2026-12-03
pr: deangilmoreremix/OpenHiggsBolt#306
route: / (banner at the top, #pricing, and a pop-up when the visitor is about to leave)
code:
  - src/lib/cyberWeek.ts
  - app/api/cyber-week/route.ts
  - app/api/stripe/checkout/route.ts
  - components/landing/CyberWeek.tsx
  - components/landing/LandingPage.js
  - components/landing/__tests__/CyberWeek.test.tsx
  - src/server/__tests__/zz-stripe-cyber-week.test.ts
  - src/server/cyberWeekStatus.ts
  - components/landing/FeaturePriceList.tsx
  - components/landing/CyberWeekUrgency.tsx
  - components/landing/CyberWeekPricing.tsx
  - components/landing/CyberWeekBand.tsx
  - components/landing/CyberWeekStickyBar.tsx
---

## What it does
Cyber Week offer: SmartVideo GO Pro with four upgrades (GO-Viral, Video Outreach, Smart AI Warmup and SmartVidSDR, shown at $397/year each, $1,588/yr in all) as a $199 one-time payment (regular $299) or $99/year. While the offer is live the landing page shows a scrolling banner at the top, a two-plan pricing table in `#pricing`, buy strips through the page and a sticky bottom bar, and a one-time exit pop-up with both plans and the upgrades. The pop-up opens when the mouse leaves through the top of the window (desktop) or when a tab left hidden for a minute is returned to (touch). When the offer is off, all of it disappears and the page shows $299.

The full feature list (`components/landing/FeaturePriceList.tsx`) shows every studio from `src/data/studioDemos.ts` (grouped by category, with its one-line description) plus the four upgrades, each with a sample price of $397/yr crossed out and marked Included. A total box strikes out the combined value ($12,704/yr for 32 features) above the $199 / $99 Cyber Week price. It appears under the pricing card and inside the pop-up, only while the offer is live. The $397 is a display value, not a Stripe price.

The "ending soon" warning (`CyberWeekUrgency.tsx`, on the pricing card and in the pop-up, plus the banner) only states what is true: spots left and "N people have already claimed this offer" come from real paid Cyber Week checkouts counted in Stripe, and "ends in …" from the end time. If neither a cap nor an end time is set, no warning is shown.

Cyber Week buttons (`CyberWeekCta` in `CyberWeek.tsx`) sit in the header ("Cyber Week deal", desktop), the hero button row ("Cyber Week: $199 lifetime + 4 upgrades") and the final call-to-action ("Claim Cyber Week — $199 lifetime"). Each jumps to `#pricing`; they render only while the offer is live.

`#pricing` shows both plans side by side (`CyberWeekPricing.tsx`: Lifetime $199 "Best value", Yearly $99/yr, each with its own buy button; the yearly card only when its price is live). Slim buy strips (`CyberWeekBand.tsx`) sit after the reels gallery, the studio, the workflow section and before the FAQ, and a sticky bottom bar (`CyberWeekStickyBar.tsx`) appears after the first screen and hides while `#pricing` is in view; all link to `#pricing`. When the offer is off, the page shows the single $299 card and none of these.

The lifetime card, the pricing card and the banner cross out the true total value ($12,704/yr: 32 features at $397/yr, from `FEATURE_COUNT` / `TOTAL_VALUE` in `src/lib/cyberWeek.ts`, checked by a test against the studio list) next to the $199 price, rather than the $299 Pro price.

## Where in the app
go.smartvid.app `/`: banner above the header, `#pricing`, pop-up (once per browser session; Esc, the close button or "No thanks" dismiss it).

## Depends on
- Created in the live Stripe account on 2026-12-03, each with every feature and upgrade in the product description:
  - Lifetime, $199 one-time: product `prod_VkC0OOYBCco8GQ`, price `price_1UiheKBdz48jmuoghOoShvGg` → env `STRIPE_PRICE_CYBER_LIFETIME`. (An earlier $149 price on this product, `price_1UihcPBdz48jmuogpJ9XXh5d`, was archived; do not use it.)
  - Yearly, $99/year: product `prod_VkC0DT6y7gN00v`, price `price_1UihcdBdz48jmuogo5GyAH1E` → env `STRIPE_PRICE_CYBER_YEARLY`.
  - `STRIPE_PRODUCT_MAP` entries for both prices are optional. The page's checkout puts the access keys in the Stripe session itself (falling back to the bundle), so purchases made through it are granted without a map entry. Add `"<price id>": "smartvideo_go+go_viral_ai+video_outreach"` for each only if people will buy through a plain Stripe buy link, which carries no keys.
  - Netlify limit: all variables scoped to functions together may not exceed 4KB (AWS Lambda). Going over fails every deploy with "Your environment variables exceed the 4KB limit". Keep build-only variables (such as the `VITE_` ones) scoped to builds only.
  - If the feature list changes, update both product descriptions in Stripe to match (they are written out by hand, not generated).
- The offer is live while the lifetime price is active; the yearly card shows only if its price is set and active. Archive the lifetime price in Stripe (or unset the env var) to end the offer. `GET /api/cyber-week` reports status (cached 30 s).
- Entitlements: checkout sends the bundle (`smartvideo_go+go_viral_ai+video_outreach`) in the session metadata, or the map's entry for the price if there is one; the webhook grants it.
- Checkout: the page sends `offer: "cyber-week"` and `billing: "lifetime" | "yearly"`; `/api/stripe/checkout` re-checks the price (409 `offer_unavailable` if gone, never the regular price), and uses subscription mode for yearly.
- Only GO-Viral and Video Outreach have access keys in this app. Smart AI Warmup and SmartVidSDR are listed as included, but a purchase does not grant them yet; how they are delivered still needs wiring.
- Limits (both optional, set on the host): `CYBER_WEEK_SEATS_TOTAL` (number of spots) and `CYBER_WEEK_ENDS_AT` (ISO time, e.g. `2026-12-06T23:59:00-05:00`). Checkout refuses with 409 once the spots are gone or the time has passed, same as the page. Buyers are counted from paid Checkout Sessions (last 90 days) whose metadata has `offer=cyber-week`, in `src/server/cyberWeekStatus.ts`. To extend, raise the number or the date.

## How to test
`npx vitest run components/landing/__tests__/CyberWeek.test.tsx src/server/__tests__/zz-stripe-cyber-week.test.ts`. On production, set the env vars, then check the banner, the price and both checkout pages.

## Payment Link fallback

If the site cannot reach the Stripe API (for example `STRIPE_SECRET_KEY` is not a valid Stripe key), `getCyberWeekStatus` falls back to `offerFromLinks` (`src/lib/cyberWeek.ts`): the offer shows while `CYBER_WEEK_ENDS_AT` is in the future, no spot count is claimed, and `startCheckout` sends buyers to the Stripe Payment Links in `CYBER_PAYMENT_LINKS` (lifetime link capped at 10 completed sessions in Stripe). Access is then granted by hand (Clerk public metadata `legacy_access: true` on the buyer's email). Deactivate both links when the offer ends.
