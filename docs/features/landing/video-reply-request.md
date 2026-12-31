---
name: Video reply block - visitors record a video answer on a published page
area: landing
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#401
route: Video Pages > editor > Add section > Sections > "Video reply"; answers appear in Video Pages > Leads
code:
  - src/lib/landingPages/videoReply.js
  - src/lib/landingPages/puck/videoReply.jsx
  - src/lib/landingPages/puck/config.jsx
  - src/lib/landingPages/server/videoReply.js
  - src/lib/landingPages/server/knownContact.js
  - src/lib/landingPages/__tests__/videoReplyAttribution.test.js
  - src/lib/landingPages/server/replyStorage.js
  - src/lib/landingPages/server/pages.js
  - src/lib/landingPages/server/http.ts
  - app/api/landing-pages/[id]/response/route.ts
  - src/lib/landingPages/api.js
  - app/p/[slug]/PublicPage.tsx
  - src/apps/video-pages/LeadsTab.tsx
  - supabase/migrations/20261216000000_page_responses_bucket.sql
  - supabase/migrations/20261216100000_landing_page_leads_reply_review.sql
  - app/api/landing-pages/[id]/leads/route.ts
  - scripts/e2e-video-pages/features-reply-review.cjs
  - scripts/find-disconnected.mjs
  - scripts/e2e-video-pages/features-video-reply.cjs
  - scripts/e2e-video-pages/fake-supabase.cjs
  - src/styles/landing-pages/puck-pages.css
---

## What it does
A "Video reply" section for the Puck page editor. On the published page a visitor presses Record, answers with their own camera and microphone (up to the length you set, 10 seconds to 2 minutes), watches the recording back, and presses Send. The video is stored privately and the reply shows up as a lead in the Leads tab, with a Play button, the visitor's name and email (if you asked for them), and the personal link it came from. The existing lead alerts, CSV export and webhooks run as for any other lead.

Nothing is uploaded before Send. Where the browser cannot record (no camera API, or a page that is not https), the visitor can choose or take a video with their device instead. Only WebM and MP4 are accepted, up to 25 MB. The recorder uses fixed bitrates (video 1.5 Mbit/s, audio 64 kbit/s, about 23.5 MB for the longest 2 minute take) and stops by itself, with a note on screen, if the take nears the 25 MB limit.

Keyboard and screen reader use: focus moves to the first control of each step (Stop recording, the recording, the thank-you message), the completion message is announced from a status region that is always on the page, and the file choice shows a focus ring.

## Reviewing replies
Each reply in the Leads tab has a state badge (Pending, Approved or Rejected) with Approve / Reject buttons; after a review the buttons become one Undo that returns the reply to Pending. A rejected reply stays in the list and can still be played; only its player is dimmed, so the badge and buttons keep full contrast. The buttons and player are named with the visitor (for example "Approve video reply from Ann"), and focus moves to the video once it loads. The state is private to the page owner, is saved on the lead (it is not a free-form tag and the visitor cannot set it), comes back from the leads list after a refresh, and appears as a "Reply review" column in the CSV once any reply has been reviewed. It is not added to lead webhooks or alerts, which fire when the reply arrives, before it can be reviewed.

Replies of a deleted page are deleted with it: deleting a page first removes its folder in the private bucket. If storage cannot be cleaned the page is still deleted, the failure is logged and the delete answers `{ ok: true, warning }`.

Server: `PATCH /api/landing-pages/<id>/leads` with `{ leadId, review: "approved" | "rejected" | "pending" }` (owner only: 401 signed out; 404 for a page, lead or reply that is not yours; 400 for anything else; other body keys are ignored). Stored in the nullable column `landing_page_leads.reply_review` (NULL = pending) by migration `20261216100000_landing_page_leads_reply_review.sql`, which is reversible and **not applied by this change**. Until it is applied the Leads tab lists everything as Pending and the PATCH answers 503 with "Reply review is not available yet".

## Which prospect replied
A reply sent from a personal link (`?c=<contact id>`) is saved with that contact, so the Leads tab shows which prospect answered. The contact is kept only when it belongs to that page (`knownContactId`); a made-up or another page's id is ignored and the reply is saved unattributed. The same rule applies to replies stored by the remix app's `video-response` edge function (`landing_page_video_responses.attribution.contactId`); that function lives only in remix-new-editor and is not part of this repository. Test: `src/lib/landingPages/__tests__/videoReplyAttribution.test.js`.

## Where in the app
Editor: Add section > Sections > Video reply (heading, instructions, button text, ask for name / email, longest reply). Leads tab: the reply column has "Play video reply"; the link it loads lasts ten minutes and is only given to the page's owner.

## Depends on
Native browser APIs only (getUserMedia, MediaRecorder, Blob, XMLHttpRequest for upload progress). Server: `POST /api/landing-pages/<id>/response` (public, published pages only). The raw video is the body. The small answers travel in headers, never in the URL: `X-Reply-Contact`, `X-Reply-Name`, `X-Reply-Email`, `X-Reply-Message`, `X-Reply-Submission`, `X-Reply-Session` and `X-Reply-Attribution` (JSON), each URL-encoded. Caps: the raw value is cut to 40 / 120 / 200 / 400 / 80 / 64 characters, and an encoded header over 2000 characters is not sent (the server ignores it). Attribution is limited to 600 characters by dropping whole fields, never by cutting the JSON. Size: a `Content-Length` is required (411 when missing, 400 when not a positive whole number, 413 when over 25 MB), and the body is read as a stream that is cancelled with 413 the moment more than 25 MB arrive, whatever the header said. Type: the first bytes are sniffed. MP4 needs an `ftyp` box with a video brand (isom, iso2 to iso6, mp41, mp42, avc1, dash, M4V); heic, mif1, M4A and QuickTime (qt) are refused. WebM needs an EBML header whose DocType is `webm` (Matroska is refused). Limits: 4 per client per 10 minutes (keyed on `x-nf-client-connection-ip`, the address Netlify sets, then the first `x-forwarded-for`; in-process, so per server instance) and 30 replies per page per hour (counted from the page's stored reply leads, so shared across instances; 429). The route uses the page's real id, not a custom link name, for the lead's interaction and delivery. `GET` (owner only, signed link). Storage: private bucket `page-responses`, created by migration `20261216000000_page_responses_bucket.sql` (not applied by this change; apply it before publishing the block). No AI credits are used. Storage and bandwidth are your usual Supabase costs.

## How to test
`npx vitest run src/lib/landingPages/__tests__/videoReply.test.js src/lib/landingPages/__tests__/videoReplyBlock.test.jsx src/lib/landingPages/__tests__/videoReplyReview.test.js src/lib/landingPages/__tests__/videoReplyReviewRoute.test.ts src/apps/video-pages/__tests__/ReplyReview.test.tsx src/lib/landingPages/__tests__/videoReplyRoute.test.ts src/lib/landingPages/__tests__/clientIp.test.ts src/lib/landingPages/__tests__/serverPages.test.js` and `bash scripts/e2e-video-pages/run.sh` (the `video-reply` spec uses Chromium's fake camera against the real route and a stand-in Supabase; the `reply-review` spec drives Approve / Reject / Undo in the real Leads tab, desktop and phone, with the owner routes answered by the real server functions because the e2e has no Clerk session). Not yet run against real Supabase Storage or on a deployed page.


## One store for video replies (unified with remix-new-editor)

New replies are written to the private bucket `page-video-responses` (50 MiB bucket limit; this route still accepts at most 25 MB, which is stricter) and to the shared table `landing_page_video_responses` (page, owner, consent wording and time, duration, size, retry key, attribution, personal link, lead id, review). The lead row with the `VIDEO REPLY` answer is still written so the Leads tab, CSV, alerts and webhooks work as before. The visitor must tick the consent box; the wording and the take length travel in `X-Reply-Consent` and `X-Reply-Duration`. Replies stored earlier in the old bucket `page-responses` stay playable for the owner (the signing route picks the bucket from the file name: a dashed uuid means the old bucket); nothing new is written there. Deleting a page empties both buckets. Migration: `supabase/migrations/20261229120000_unify_video_replies.sql` (identical in remix-new-editor; apply once).

The table `landing_page_video_responses` is created by remix-new-editor's migration `20261216120000_page_video_responses.sql`; apply that first. The unify migration skips its column changes with a notice when the table is missing, and can be run again afterwards. A retry of a send whose first attempt is still running (or failed) gets HTTP 409 `IN_PROGRESS`, and the visitor simply sends again; only a finished earlier send is acknowledged as a duplicate.

The migration also adds `owns_landing_page(p_page text)` (SECURITY INVOKER, pinned search_path). remix-new-editor's `video-response` function (which runs with verify_jwt off) uses it, called on the caller's own token, to decide who may sign a legacy reply; this app does not call it and its owner routes keep using the server-side Clerk session.
