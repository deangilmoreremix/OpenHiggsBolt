# Video Pages production verification (go.smartvid.app)

Date: 2026-12-15. Signed in with the Go QA test account (emailed-code flow in AGENTS.md), real Chromium, production only. Nothing paid, no email sent. Session state was kept outside the repo and deleted afterwards. Screenshots are in `docs/marketing/video-pages/screenshots/production/` and contain no QA email (only the fake lead address `qa-test@example.invalid`).

## Summary

| # | Check | Result |
|---|---|---|
| 1 | Entry, picker, My pages, editor tabs, console | PASS with notes |
| 2 | Create from template, edit, autosave, reload, versions | PASS |
| 3 | Create from website (example.com) | PASS (quick read only) |
| 4 | Publish settings, public page signed-out, private/unlisted, schedule/expiry | FAIL (blocker) |
| 5 | Public lead form, leads tab, repeat, attribution | PARTIAL: stored and attributed; repeat is flagged, not merged |
| 6 | Play video, CTA, analytics from real events | PASS (viewed as the page owner) |
| 7 | Isolation | PASS for signed-out; cross-account NOT RUN |
| 8 | Outreach studio | PARTIAL: loads; Research/Review/Personal pages panels NOT RUN |
| 9 | Cleanup | PASS |

## BLOCKER: every published page returns 404 to signed-out visitors

- Observed: published page (public visibility, link name claimed) returns 404 "Page not found" signed-out, by page id and by link name, in a fresh context and with curl. The same URLs return 200 and render for the signed-in owner. The API confirmed `published: true`, `visibility: public`, `slug` claimed.
- Root cause: `readPublished` selects `PUBLIC_COLUMNS` (`src/lib/landingPages/server/pages.js:20`, query at `:120`), which does not include `published`. `accessFor` (`src/lib/landingPages/enhance/publishing.js:107`) starts with `if (!page?.published)` and so treats every row as unpublished for non-owners. The owner passes only through the `isPageOwner` branch in `loadPublicPage` (`publicAccess.js`).
- Effect: nobody but the owner can open a published page. Unlisted and public behave the same (404). Not fixed here (report only); the likely fix is adding `published` to the select.

## 1. Entry, picker, My pages, editor: PASS with notes
- Video Pages is NOT a top-level menu item. `/studio/video-pages` (signed in) opens the "My Video Pages" modal over the Image studio (URL becomes `/studio/image`); signed-out it redirects to `/sign-in`. In-app it is reached from each studio's Personalize/Video Pages button, which is disabled ("Upload or generate something first") until the account has a creation.
- Starting state: "No pages yet". Picker (page types, search, categories, Create from website, My pages, upload, paste link) renders. Editor renders with Design, Personal links (the "Contacts" tab), Leads, Analytics, plus Rewrite with AI, Business profile, Quality check, Publish settings, Version history, Saved sections.
- Console/network errors seen: `401 GET /api/personalization/business-profiles` on first load of every session (the same request returns 200 once the Clerk session cookie is fresh; best-effort call, no visible effect). Intermittent `502 upstream request failed` / connection reset on `/studio/...` (3 of ~25 loads, recovered on retry). In Video Outreach: three `400 POST supabase.co/rest/v1/user_onboarding` when skipping the welcome steps. No page (JS) errors.
- Screenshots: 01a, 01b, 02.
- Test video: `https://go.smartvid.app/white-label/studio-reel/reel-3.mp4` pasted as a link (no upload).

## 2. Template, edit, autosave, persistence: PASS
- Template "Editable landing page", "Save as my page" created draft `puck-starter`, listed in My pages as Draft.
- Edited the hero headline in the right-hand field: status went "Unsaved changes" then "Draft saved" about 4.5 s later.
- Fresh browser context (no local storage): opening the page showed "We found unsaved changes from your last session" with Restore; Restore showed the edited headline, so the draft is stored on the server.
- Explicit Save then Publish: Version history lists 2 versions (saved, published).

## 3. Create from website (https://example.com): PASS (quick read only)
- Progress "Reading your website…" with Cancel; `POST /api/personalization/discover-assets` 202 at 3.6 s, status poll 200, review screen at about 11 s total.
- Result: description "This domain is for use in documentation examples..." (source example.com), method "scrapling_static", 0 pictures, "No business name was found. Type it in." Approve all text, then Approve and see designs showed the design list ("Best fits"), tone "Not enough text on the site". No page was created.
- Not confirmed: that the deeper Beam path ran; the UI reported only a static read. Screenshot 03.

## 4. Publish settings and public page: FAIL
- Link name `qa-vp-verify-1215`, search title and description saved and published: editor showed "Live", "This link name is yours", meta preview correct. Custom link name works in the editor and API.
- Signed-out public page: 404 (see blocker), so meta tags, link rendering and page render could NOT be checked signed-out. Owner view `/p/<slug>` returns 200 with title "QA Verify Page Title".
- Visibility unlisted and private: both 404 signed-out (unlisted should be viewable; private correct only by accident).
- Expiry in the past (message set): signed-out shows "This page has ended / QA ended message" (HTTP 404, not 410). Start date in the future: "This page is not live yet". Both come from the not-found screen, which re-reads the page itself. Screenshot 04 shows the signed-out 404.

## 5. Lead form: PARTIAL
- Filled and submitted the hero form (fake data) on the page with `?utm_source=qa&utm_medium=verify&utm_campaign=vp1215`, as the owner (the page does not render signed-out). Lead request carried attribution `{source, medium, campaign, landingPath}` and a `submissionId`; the Leads tab shows source "qa / verify".
- Second submission with the same email: stored as a second row flagged "Same e-mail sent 1 time before". By design (`leadStore.js` comment: nothing merged); the "deduplicated" expectation is met only for the same `submissionId`: two signed-out POSTs with one `submissionId` gave one lead (3 total, not 4).
- Signed-out POST to the lead API works (200). Screenshot 05.

## 6. Events and analytics: PASS (as owner)
- Page view, play, progress 25/50/75, complete, CTA click ("Book a Demo") and scroll events were sent to `/events` with 200. Analytics tab showed views 6, plays 1, completed 1, button clicks 1, leads 2, funnel and form start/send counts from those real events (not simulated). Owner views are counted. Screenshot 06.

## 7. Isolation: PASS (signed-out); cross-account NOT RUN
- Signed-out: `/studio/video-pages` redirects to sign-in; GET page, draft, versions, leads, stats, contacts, PUT draft, DELETE all return 401 `UNAUTHENTICATED`.
- The QA account's list contained only its own single page. A second signed-in account was not used.

## 8. Outreach studio: PARTIAL
- Menu entry "Video Outreach" (`/studio/video-outreach`) loads an iframe app (`/video-outreach-app/index.html`). Welcome steps ("Step 5 of 6") were skipped; the Dynamic Videos home (0 campaigns/contacts) and the Record step render. Screenshot 08.
- Research, Review and Personal pages panels NOT RUN: the later steps stay locked without a recorded or uploaded video and a campaign, which I did not create. Nothing was sent.

## 9. Cleanup: PASS
- Deleted the page through the editor ("Delete this page"). Afterwards the list is `{"pages":[]}` ("No pages yet", same as the start) and page, leads, draft, versions and stats all return 404. Screenshot 09. No API key was saved on the account. The local session file was deleted.
