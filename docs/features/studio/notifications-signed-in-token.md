---
name: Notifications use the signed-in database token
area: studio
status: live
added: 2026-12-31
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Bell icon (notifications) on every signed-in page of go.smartvid.app
code:
  - src/lib/supabase.ts
  - src/lib/supabaseToken.ts
  - src/lib/supabaseToken.test.ts
  - src/lib/notifications/supabaseSync.js
---

## What it does
The notification bell loads your own notifications. Before, the page asked the database with the public key only, so the database refused it (HTTP 401) and the request showed as failed. Now, once you are signed in, the page first gets a short-lived database token for your account and sends it with every request. Signed out, or if the token cannot be fetched, it falls back to the public key as before.

## Where in the app
Every signed-in page (the notification provider is in the root layout).

## Depends on
- `netlify/functions/supabase-token` (turns the Clerk session into a database token; needs `SUPABASE_JWT_SECRET` on the site).
- Table `public.owner_notifications`: SELECT is granted to the `authenticated` role only.

## How to test
`npx vitest run src/lib/supabaseToken.test.ts`. Manually: sign in on go.smartvid.app and check the network tab: `owner_notifications` requests answer 200.
