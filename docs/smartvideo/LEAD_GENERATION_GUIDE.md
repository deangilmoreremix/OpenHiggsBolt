# Lead generation guide

How leads are captured and handled with Video Pages (lead forms, video questions, visitor video replies, scoring, delivery), and what the app offers to find prospects in the first place. Checked against the source files at the end.

**Status:** implemented, not production-verified. Lead capture was run against a stand-in database in real Chromium (`docs/video-pages/browser-results/`, `scripts/e2e-video-pages/`); real database behaviour (row-level security, SQL functions, unique indexes) and real webhook receivers were not exercised (`docs/video-pages/KNOWN_LIMITATIONS.md`, tracker section L). The visitor **video reply** block needs a migration that is **not applied** (see below).

## What it does

1. **Lead forms on a published Video Page** (`/p/<slug>`): multi-step forms (up to 4 steps), boxes that show only when an earlier answer matches (`showIf`), qualification dropdowns (budget, timeframe, service presets), and a thank-you message (the form can redirect when the page allows it; the other thank-you actions in the older doc were not individually checked).
2. **In-video forms and questions** (see `INTERACTIVE_VIDEO_GUIDE.md`): answers become leads on the same page.
3. **Video reply block:** a visitor records a short video answer (10 to 120 seconds, the owner sets the limit) and it appears as a lead with a Play button.
4. **Leads tab:** list, score and band with reasons, CSV download, attribution, repeat-email flag, webhook delivery with a test button, an "Email me new leads" alert to yourself, and a list of recent delivery results.
5. **Finding prospects:** the Personalization window's "Find your business" search and the "Bulk discovery" campaigns (see `BULK_CAMPAIGN_GUIDE.md`). The separate Lead Finder studio is not described here; it was not read for this guide.

## Where in the app

- Editor: Video Pages > open a page > add sections (forms, "Video reply" under Add section > Sections).
- Results: Video Pages > My pages > the page > **Leads** tab. Personal links live in the **Contacts** (personal links) tab.
- Sending leads on: Leads tab > "Where leads go".

## Steps

1. Add a form or video-reply section to a page and publish it.
2. A visitor submits. The lead route stores it (limit 12 submissions per client per 10 minutes), after checking the page is published and that any email-like box really holds an email address.
3. Open the Leads tab. Each row shows the answers, the score and band (if you set rules), the source, and any repeat note.
4. Set scoring rules (points per matching answer) in the Leads tab. The score adds up how well answers match your own criteria and shows the reasons beside the number; it does not predict whether someone will buy.
5. Under "Where leads go", enable up to three https webhook addresses. Webhooks run after the lead is saved; "Test webhook" sends a test and shows the result per host. Optionally switch on "Email me new leads" (off by default), then Save and use "Send test e-mail". "Recent deliveries" lists the last 10 results, with the reason for any failure.
6. Download the CSV.
7. For a video reply, press "Play video reply" on the lead. The link is private and lasts ten minutes.

## Limits

- A lead keeps at most 12 answers, each up to 500 characters; a lead body is limited to about 20 KB.
- Webhook addresses must be public https endpoints (no localhost, private IPs or odd ports); at most 3.
- Duplicates: the page sends a submission id; the same id is stored once (a double click or a retry). A different submission from the same email is **kept** and flagged in the Leads list, not merged or dropped.
- Attribution stores only allow-listed campaign tags and the referring site's host (never its path or query), the landing path and the A/B variant.
- Video replies: WebM or MP4 only (the server checks the file's own header, not just its label), up to 25 MB, 1 to 120 seconds, 4 per client per 10 minutes and 30 per page per hour (counted from stored reply leads; fails open if the count cannot be read), stored in a private bucket `page-responses`. The upload must carry a Content-Length (411 if missing, 413 if over 25 MB) and the body is read with a hard 25 MB cap. Each reply is a lead whose `VIDEO REPLY` answer holds the private file path.
- **Not applied:** `supabase/migrations/20261216000000_page_responses_bucket.sql` (creates the private bucket). Until it is applied, video replies cannot be stored. The reply route was tested only with a stand-in Supabase.
- **Reported, not re-checked:** the migration that adds `submission_id`, `attribution` and the events table (`20261210120000_landing_page_interactions.sql`) is reported as applied to production (`docs/video-pages/DEPLOYMENT_AND_ROLLBACK.md`). Without it, leads still save in the old shape (the code retries) but no de-duplication or attribution is stored. The migration's code is not deployed.
- The older `docs/video-pages/LEAD_GENERATION_GUIDE.md` says the server does not store or de-duplicate `submissionId` or attribution yet. The code in `leadStore.js` does both, so that sentence is out of date.
- **Email alert to yourself:** "Email me new leads" sends each new lead (answers only, escaped) to the signed-in owner's verified account address. You cannot enter another address here, and it is capped at 20 alert e-mails per hour per page (extra leads are still saved and sent to webhooks; the log says the limit was hit). It uses the app's existing Resend setup and needs `RESEND_API_KEY`, `ALERT_EMAIL_FROM` and `CLERK_SECRET_KEY` on the server; without them the log shows "e-mail sending is not set up on this server". Not run against the real provider (tests use a fake sender). Attribution (campaign tags, referrer) is not in this e-mail.
- **Older e-mail setting:** the `lead-capture` edge function also mails up to 3 addresses typed into the older `emailEnabled` / `emailAddress` settings (the other app's panel). The Leads tab does not show these, they are not limited to your own address, and a failed send there is only logged on the server, not in "Recent deliveries".
- Kit or MailerLite list delivery from the Leads tab is **not available** here (the other app's panel and the edge function can do it). A sync panel in the Contacts (personal links) tab can push personal-link contacts (not form leads) to your own MailerLite account (up to 200 contacts); Kit is not implemented.
- Real delivery to a configured webhook was not run against a live receiver.
- Video replies can be approved, rejected or reset to pending in the Leads tab (a rejected reply is dimmed but stays playable). This needs migration `20261216100000_landing_page_leads_reply_review.sql`, which is written but NOT applied; until it is, everything shows as pending and changing it answers 503. Not built: a reply library. Reply e-mail alerts and webhooks fire on arrival, before review.

## Browser support

- Forms work in any browser that runs the published page.
- Video reply recording needs `getUserMedia`, `MediaRecorder` and an `https` page; otherwise the visitor can choose or take a video file with the device (phones open the camera). Detected by features, not by browser name. Recording format: WebM (vp9 or vp8) preferred, then MP4; Safari may produce MP4, which the server accepts. Tested in Chromium with a fake camera (48/48 on desktop and phone sizes); Firefox and Safari not tested.
- Nothing is uploaded before the visitor presses Send. Upload progress uses XMLHttpRequest.

## Free APIs and AI credits

- No AI credits for forms, scoring, questions or video replies.
- Prospect search uses OpenStreetMap services (Nominatim for places, Overpass for businesses) through the app's server route. These are public, rate-limited services and not commercial SLAs; the route limits itself (50 businesses per search, 50 mile radius, a request budget with a timeout) and answers with a clear error when the services fail. The route also limits each client to 10 searches a minute (a higher ceiling applies to the shared anonymous bucket).
- Storage and bandwidth for replies are yours (Supabase).

## Source

`src/lib/landingPages/enhance/formRules.js` (fields, steps, scoring, attribution), `src/lib/landingPages/leadPipeline.js`, `src/lib/landingPages/server/pages.js` (`submitLead`), `server/leadStore.js`, `server/leadDelivery/logic.ts`, `server/videoReply.js`, `src/lib/landingPages/videoReply.js`, `src/lib/landingPages/puck/videoReply.jsx`, `app/api/landing-pages/[id]/lead/route.ts`, `app/api/landing-pages/[id]/response/route.ts`, `src/apps/video-pages/LeadsTab.tsx`, `server/leadsHeat.js` (`deliverLead`, `alertOwner`), `app/api/landing-pages/[id]/form-settings/`, `supabase/functions/lead-capture/index.ts`, `docs/features/landing/lead-email-alert.md`, `SyncPanel.tsx`, `src/lib/landingPages/server/mailerlite.js`, `supabase/migrations/20261210120000_landing_page_interactions.sql`, `supabase/migrations/20261216000000_page_responses_bucket.sql`, `app/api/personalization/find-businesses/route.ts`, `docs/features/landing/video-reply-request.md`, `docs/video-pages/KNOWN_LIMITATIONS.md`, `docs/video-pages/DEPLOYMENT_AND_ROLLBACK.md`, `docs/smartvideo/BROWSER_COMPATIBILITY_MATRIX.md`.
