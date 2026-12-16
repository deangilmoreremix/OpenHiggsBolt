# Video Outreach integration repair: acceptance tracker (VO-FIX-001 to 030)

Statuses: NOT STARTED, INVESTIGATING, IMPLEMENTED, UNIT VERIFIED, BROWSER VERIFIED, PRODUCTION VERIFIED, BLOCKED.

**How to read BROWSER VERIFIED here.** Real Chromium (Playwright) against the production-mode Vite build of the Video Outreach bundle, served in an iframe of a stand-in host page (`scripts/e2e-outreach/harness.html`). The signed-in user, the host's Video Pages / Personalization windows, Supabase and the research service are test doubles. **Nothing is PRODUCTION VERIFIED**: no signed-in run on go.smartvid.app or smartvid.app has been made for this work.
The host's real windows (Video Pages with Puck, Personalized Images) were not opened from the iframe in a browser; their bridge is unit tested only. Rows that depend on them say so.

Specs: `scripts/e2e-outreach/videopages.cjs` (56 checks), `styles.cjs` (50), plus the existing `thumbnails`, `recorder`, `prospects`, `insights` specs. Results: `docs/outreach/browser-results/*.json`. Screenshots: `docs/outreach/screenshots/vo-*.png`.

| ID | Requirement | Status | Evidence and what is missing |
|---|---|---|---|
| VO-FIX-001 | Pages button opens the correct modal | UNIT VERIFIED | Studio side: BROWSER VERIFIED against the stand-in (`videopages.cjs`: the host hook is called once, buttons disabled while open). Host side (`hostModals.ts` opening the real `LandingPagePicker`): 11 unit tests, not opened in a browser. |
| VO-FIX-002 | Complete landing page template library loads | IMPLEMENTED | The host picker is the existing one (77 Puck templates, counted from `src/lib/landingPages/templates.js`). Not exercised from the iframe in a browser. |
| VO-FIX-003 | Page previews render | IMPLEMENTED | Existing host component; not exercised from the iframe. |
| VO-FIX-004 | Puck editor opens | IMPLEMENTED | Existing `PageEditor`; "Edit page" re-opens the remembered page id. Not exercised from the iframe. |
| VO-FIX-005 | Page edits save and reopen | UNIT VERIFIED | The chosen page id survives a refresh (browser, stand-in). Saving inside Puck is the existing host feature (its own e2e under `scripts/e2e-video-pages`), not re-run here. |
| VO-FIX-006 | Campaign video loads automatically | BROWSER VERIFIED | The request to the host carries the campaign's https video and title (stand-in host). |
| VO-FIX-007 | Personalized Images modal opens | UNIT VERIFIED | `__ovOpenPersonalization` validated and gated by purchase in `hostModals.ts` / `VideoOutreachStudio.tsx`. Studio side browser verified against the stand-in. Real modal not opened. |
| VO-FIX-008 | Existing image templates load | INVESTIGATING | They belong to the host's Personalization window; not checked from Video Outreach. No count reported. |
| VO-FIX-009 | Personalized image exports successfully | INVESTIGATING | Returned https pictures are saved per prospect and shown (stand-in outputs, survives refresh). A real export from the host window was not run. |
| VO-FIX-010 | Thumbnail Designer opens | BROWSER VERIFIED | `styles.cjs`, desktop and phone. |
| VO-FIX-011 | All 30 thumbnail templates appear | BROWSER VERIFIED | 29 in the list before the links exist, 30 after (QR style); the gallery shows 30 cards. |
| VO-FIX-012 | All 30 previews render | BROWSER VERIFIED | Every card drawn by the engine with the prospect's name, none blank, none errored. QR card draws only when a link exists. |
| VO-FIX-013 | Static thumbnail generates | BROWSER VERIFIED | Real JPEG bytes uploaded for each of 5 prospects, different per prospect. Uploads go to a stand-in storage. |
| VO-FIX-014 | Animated GIF generates | BROWSER VERIFIED | Real GIF89a bytes for each of 5 prospects, different per prospect. |
| VO-FIX-015 | Contact data resolves correctly | UNIT VERIFIED | Engine tests (730 tests under `tests/outreach` + `components/social-publishing/thumbnail`); names visible in the drawn cards. |
| VO-FIX-016 | Business assets load | UNIT VERIFIED | Existing `thumbnails.cjs` uses stand-in website pictures and logos. Approved-facts-only rule kept (logo only when approved). |
| VO-FIX-017 | Fonts load successfully | BROWSER VERIFIED | `/thumbnail-fonts/*.woff2` all 200. (The 404s seen earlier were the test server not serving that folder; fixed in `serve.cjs`. Not a production bug.) |
| VO-FIX-018 | Personalized assets transfer to Video Pages | INVESTIGATING | The campaign video and prospects are passed. Personalized images and thumbnails are NOT yet passed into the Puck page. |
| VO-FIX-019 | Saved pages associate with correct prospects | UNIT VERIFIED | Master page id kept on the campaign (browser). Per-prospect pages use the existing `__ovCreatePersonalPage` path (existing tests). |
| VO-FIX-020 | Bulk generation works | BROWSER VERIFIED | 5 prospects with the QR style, GIF and still. Not run at 1, 10, 30, 100. The existing `prospects.cjs` runs a 35-prospect page run (80 checks pass). |
| VO-FIX-021 | Campaign state survives modal changes | BROWSER VERIFIED | Closing without saving keeps the earlier page; a failed open changes nothing (stand-in host). |
| VO-FIX-022 | Campaign state survives refresh | BROWSER VERIFIED | Page id and per-prospect pictures survive reload. |
| VO-FIX-023 | Existing buyer permissions work | UNIT VERIFIED | `studio-access.vitest.test.tsx` (the Personalization window is mocked there). The personalization window opens only with the purchase; if the check refuses, the studio is told "could not open". |
| VO-FIX-024 | Unauthorized access remains restricted | UNIT VERIFIED | Same tests; no new route or table. |
| VO-FIX-025 | No unexpected AI credit consumption | IMPLEMENTED | Nothing added calls an AI service. The Personalized Images window can spend credits only when the user generates inside it. Not measured against a real account. |
| VO-FIX-026 | Production-built iframe works | BROWSER VERIFIED | The Vite production build of the bundle in an iframe (stand-in host). The Next.js host build result is in the repair doc. |
| VO-FIX-027 | Native remix-new-editor integration works | INVESTIGATING | remix-new-editor runs the same studio natively with its full `designs/` folder (76 files). Same 30 style ids confirmed by the parity check. The QR/gallery/host-window changes have not been ported or run there. |
| VO-FIX-028 | Mobile layout works | BROWSER VERIFIED | Phone viewport in every new spec; no sideways overflow on the Page step. |
| VO-FIX-029 | No unhandled JavaScript errors | BROWSER VERIFIED | Asserted in `videopages.cjs` and `styles.cjs`. |
| VO-FIX-030 | No unrelated feature regressions | BROWSER VERIFIED | The four older studio specs (thumbnails 62, recorder 24, prospects 80, insights 98 checks) pass after the changes. The full host test suite was not re-run. |

Counts: BROWSER VERIFIED 14, UNIT VERIFIED 8, IMPLEMENTED 4, INVESTIGATING 4 (30 total). PRODUCTION VERIFIED 0.
