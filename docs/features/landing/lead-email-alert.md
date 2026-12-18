---
name: Email me new leads - owner e-mail alert for Video Pages
area: landing
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: Video Pages > My pages > the page > Leads tab > "Where leads go" > "Email me new leads"
code:
  - src/lib/landingPages/server/leadsHeat.js
  - app/api/landing-pages/[id]/form-settings/email-test/route.ts
  - app/api/landing-pages/[id]/form-settings/deliveries/route.ts
  - src/lib/landingPages/api.js
  - src/apps/video-pages/LeadsTab.tsx
  - src/lib/landingPages/__tests__/leadsHeatServer.test.js
  - src/apps/video-pages/__tests__/OwnerEmailAlert.test.tsx
  - netlify/functions/_shared/emailAdapter.js
  - netlify/functions/_shared/resendAdapter.js
  - docs/smartvideo/LEAD_GENERATION_GUIDE.md
---

## What it does
A switch (off by default) in the Leads tab's "Where leads go" card. When on, each new lead on that page sends the page owner one e-mail with the lead's answers. The only recipient is the e-mail address on the signed-in owner's account (the primary address Clerk has verified); it is looked up on the server and cannot be typed in or changed here, so the feature cannot mail anyone else. A page sends at most 20 alert e-mails per hour; further leads are still saved and sent to webhooks, and the log says the limit was reached. Every submitted value is escaped in the e-mail.

"Send test e-mail" sends a sample to the same address. A "Recent deliveries" list in the card shows the last 10 results for webhooks and the e-mail alert, with the reason when one failed (not set up on the server, no verified address, provider error, hourly limit).

## Where in the app
Video Pages > My pages > the page > Leads > "Where leads go".

## Depends on
- Setting `emailOwner` in `landing_page_form_settings.settings` (no migration).
- The repo's existing Resend adapter (`netlify/functions/_shared/emailAdapter.js`): server env `RESEND_API_KEY`, `ALERT_EMAIL_FROM` and `CLERK_SECRET_KEY`. Without them the alert is logged as "e-mail sending is not set up on this server".
- Delivery log table `webhook_deliveries` (rows with host `owner-email` and `owner-email-limited`); the hourly cap is counted from it.
- Routes: `POST .../form-settings/email-test`, `GET .../form-settings/deliveries`.
- Not changed: the older `emailEnabled` / `emailAddress*` settings (up to 3 typed addresses, sent by the `lead-capture` edge function) are still honoured if set through the API or the other app; this Leads tab does not show them.

## How to test
`npx vitest run src/lib/landingPages/__tests__/leadsHeatServer.test.js src/apps/video-pages/__tests__/OwnerEmailAlert.test.tsx` (injected fake sender; no mail is sent). Real delivery was not run.
