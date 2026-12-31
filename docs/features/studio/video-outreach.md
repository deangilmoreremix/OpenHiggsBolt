---
name: Video Outreach
area: studio
status: live
added: 2026-12-02
pr: deangilmoreremix/OpenHiggsBolt
route: Studio tab bar > Video Outreach (/studio/video-outreach)
code:
  - src/apps/video-outreach/VideoOutreachStudio.tsx
  - src/apps/video-outreach/VideoOutreachPreview.tsx
  - src/lib/outreach/gate.ts
  - src/access/entitlements.ts
  - src/lib/outreach/merge.ts
  - src/lib/outreach/server.ts
  - src/lib/outreach/api.ts
  - app/api/outreach/campaigns/route.ts
  - supabase/migrations/20261202000000_video_outreach.sql
---

## What it does
A studio for sending one video to a list of people, each with a message that uses their name and company. A campaign holds a video, a subject and message with merge tags ({{firstname}}, {{company}}, {{video_link}} ...) and recipients imported from a CSV. Each recipient row previews the finished message and opens it in the user's own mail app, copies it, or goes out through a mail-merge CSV export. Nothing is sent from the app itself. Status (draft, ready, sent, replied) is tracked per recipient.

## Who can use it
Video Outreach is **sold separately** (its own Stripe product). Everyone can open the studio and look around: without the purchase they see a read-only sample campaign, and every button opens the "Unlock Video Outreach" prompt. Only users with a `video_outreach` entitlement (a Stripe purchase with an active or lifetime status) and the super user can create or send anything. GO-Viral, reseller and founders purchases do not unlock it, and base SmartVideo GO access (free for every signed-in user) does not either.

The same rule is enforced on the server: every `/api/outreach` handler answers 401 when signed out and 403 `PAYMENT_REQUIRED` without the purchase, before touching the database. The preview screen is not the security boundary.

## Where in the app
Studio tab bar > Video Outreach, after Smartvid Downloader. It is a studio inside this app (it used to be a link to smartvid.app).

## Prospect pages
The public page each prospect opens (`/watch/<id>`, and `/embed/<id>`) is played by the Smart Video app. This site has no player of its own, so it redirects those addresses, and `/v/<business>/<name>`, to `https://smartvid.app` with the query kept (`next.config.mjs`). Both apps read the same published videos.

## Depends on
`/api/outreach/campaigns` routes (Clerk sign-in plus the `video_outreach` entitlement), Stripe (a price mapped to `video_outreach` in `STRIPE_PRODUCT_MAP`, and `NEXT_PUBLIC_VIDEO_OUTREACH_CHECKOUT_URL` for the buy button; see `.env.example`), Supabase tables `outreach_campaigns` and `outreach_recipients` (service role only, RLS on with no policies), the shared media chooser from Video Pages for the video.

## Stripe setup (what to set on the host)
The webhook maps a Stripe **price** to entitlements through `STRIPE_PRODUCT_MAP` (a JSON object; `NEXT_PUBLIC_STRIPE_PRODUCT_MAP`, if set, takes precedence). A value can name several entitlements joined with `+`, so a bundle price grants everything it contains. Prices that are not in the map are ignored: the purchase is not recorded and nothing is granted.

Add these entries (live account). If a price is already in your map, keep its existing entitlements and add the new ones with `+` rather than replacing it.

| Price | Product | Value |
|---|---|---|
| `price_1UcGNyBdz48jmuog4SSLiu2b` | Video Outreach, $99 | `video_outreach` |
| `price_1UhMKfBdz48jmuogTxoVIHgN` | Video Outreach, Cyber Monday $79 | `video_outreach` |
| `price_1UhM59Bdz48jmuogyWJJSCz5` | Upgrade Bundle: Viral + Warmbly + Video Outreach, $149 | `go_viral_ai+video_outreach` |
| `price_1UhM4XBdz48jmuog387eLcak` | Cyber Monday Viral + Warmbly + Video Outreach bundle, $199 | `go_viral_ai+video_outreach` |
| `price_1UhMnEBdz48jmuogRh5dTMqz` | Cyber Monday GO AI Full Bundle, $199 | `smartvideo_go+go_viral_ai+video_outreach` |
| `price_1UhM4mBdz48jmuogF4tZuHc5` | SmartVideo AI Complete Bundle, $299 | `smartvideo_ai+go_viral_ai+video_outreach` |
| `price_1UhM4SBdz48jmuog5HemEtXJ` | Cyber Monday SmartVideo AI Complete Bundle, $299 | `smartvideo_ai+go_viral_ai+video_outreach` |

```json
{
  "price_1UcGNyBdz48jmuog4SSLiu2b": "video_outreach",
  "price_1UhMKfBdz48jmuogTxoVIHgN": "video_outreach",
  "price_1UhM59Bdz48jmuogyWJJSCz5": "go_viral_ai+video_outreach",
  "price_1UhM4XBdz48jmuog387eLcak": "go_viral_ai+video_outreach",
  "price_1UhMnEBdz48jmuogRh5dTMqz": "smartvideo_go+go_viral_ai+video_outreach",
  "price_1UhM4mBdz48jmuogF4tZuHc5": "smartvideo_ai+go_viral_ai+video_outreach",
  "price_1UhM4SBdz48jmuog5HemEtXJ": "smartvideo_ai+go_viral_ai+video_outreach"
}
```

Buy button: set `NEXT_PUBLIC_VIDEO_OUTREACH_CHECKOUT_URL` to a Payment Link for the product, for example the regular-price one: `https://buy.stripe.com/28E8wO2Oo2rS0THd2E5Rm0N`.

Refunds and disputes already revoke the whole entitlement row, so they cover every entitlement a bundle granted.

## Existing buyers
Before the webhook knew these prices, purchases of them were ignored. On 2026-12-03 the ten buyers of Video Outreach (standalone or in the Upgrade Bundle) found in Stripe since 2026-11-16, none refunded or disputed, were granted `video_outreach` directly in `user_entitlements`, and their 11 purchases were recorded in `user_purchases` (marked `metadata.backfill = video_outreach_2026-12-03`) so that a later refund revokes them. Anyone who buys from now on is handled by the webhook once the map above is set.

## How to test
Unit: `npx vitest run tests/outreach src/access`. Manual: sign in without the purchase and open /studio/video-outreach (sample plus upgrade prompt); then grant the account a `video_outreach` entitlement (or buy it) and the working studio appears. With the purchase: open /studio/video-outreach, New campaign, pick a video, import a CSV with an email column, check the preview and the Email button.
