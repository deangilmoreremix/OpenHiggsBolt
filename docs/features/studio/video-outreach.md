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

## Depends on
`/api/outreach/campaigns` routes (Clerk sign-in plus the `video_outreach` entitlement), Stripe (a price mapped to `video_outreach` in `STRIPE_PRODUCT_MAP`, and `NEXT_PUBLIC_VIDEO_OUTREACH_CHECKOUT_URL` for the buy button; see `.env.example`), Supabase tables `outreach_campaigns` and `outreach_recipients` (service role only, RLS on with no policies), the shared media chooser from Video Pages for the video.

## How to test
Unit: `npx vitest run tests/outreach src/access`. Manual: sign in without the purchase and open /studio/video-outreach (sample plus upgrade prompt); then grant the account a `video_outreach` entitlement (or buy it) and the working studio appears. With the purchase: open /studio/video-outreach, New campaign, pick a video, import a CSV with an email column, check the preview and the Email button.
