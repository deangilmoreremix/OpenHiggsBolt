# Website to Video Page guide

How a business website becomes a draft Video Page: reading the site, reviewing what was found, choosing a design, and publishing rules. Checked against the source files listed at the end. A shorter, older version is `docs/video-pages/WEBSITE_TO_PAGE_GUIDE.md`.

**Status:** implemented, **not production-verified**. Browser checks used a stand-in backend with mocked discovery answers (`scripts/e2e-video-pages/features-discovery.cjs`; a `features-discovery-live.cjs` spec also exists and was not run in this pass). Real reads depend on the shared research service on Beam, which in production is an older build than the code (`docs/personalization/SCRAPLING_BEAM_DEPLOYMENT.md`: prepared, not deployed). Five Video Outreach items that need the newer structured-fact extractor are recorded as deployment-blocked.

## What it does

1. Reads a public business website with the shared discovery service and builds a **profile to review**: business name, contact, hours, brand colours and fonts, products, services, offers, FAQs, locations, testimonials, ratings, pictures, videos, calls to action and where each fact came from.
2. The owner **approves** facts, items and pictures one by one and records rights for pictures and videos; nothing is ticked for them.
3. Recommends up to **three designs** out of 77 templates, with reasons, scored by industry (specific trade first, then parent group, then a short general list).
4. Opens the editor with only the approved material applied to existing Puck components, and keeps the profile with the page (private, never rendered on the public page).
5. Other starting points under "Create from": Brand kit, Product, Service, Published offer and Prospect (a Video Outreach prospect), all built from a saved business profile and sent through the same review screen.

## Where in the app

Video Pages > new page (the picker) > **Create from website**. In the editor, the Design tab > **Business profile** refreshes from the website and applies suggestions. Video Outreach opens the same picker through the host window bridge (`docs/features/studio/video-outreach-host-windows.md`).

## Steps (as coded in `LandingPagePickerModal.tsx`)

1. Pick a video or picture first. Without one, choosing a design answers "Choose a video or picture first".
2. Enter the website and a goal (objective keys from `brand.js`, default `leads`). The first read always starts as scope `quick`.
3. While the read runs, partial pictures appear and the status shows progress; cancel tells the server to stop the crawl too (the cancel route is owner-scoped). The client polls every 2 seconds, up to 60 times (about two minutes), then says "Reading the website is taking too long." A job that ends in error still shows any pictures that were found, with a note.
4. Review (`BusinessProfileReview.tsx`). Each fact has its source and confidence. Quotes need the customer's permission to be confirmed. A video needs approval plus "I own it" or "I have a licence" before it can be used ("Ready to use"). Ratings are shown exactly as the website publishes them and are not turned into claims by themselves.
5. Pick a design from the top three. Your approved profile is applied by `applySiteProfile`: approved text, rights-cleared pictures and permitted quotes only (`approvedView`); proposals that carry warnings, suggestions and blocked items are not applied by default; links on buttons are never changed automatically; a brand kit (approved name, tagline, logo, site colours and fonts, chosen tone) is set on the page.
6. Save creates a draft (`published: false`). A personal link per chosen customer can be created at the same time.
7. Publish. If any section still holds sample content (made-up names, numbers or quotes) the picker asks to confirm. The server then re-runs the quality gate and refuses a page with a critical problem (see Publishing).

## What is sent and read

- Only the website address (plus scope, depth and page count) is sent to the discovery route. The route (`/api/personalization/discover-assets`) accepts anonymous callers for discovery, scopes jobs to the caller, and limits 10 requests per minute per owner.
- Video Pages asks for `depth: complete_profile` for every scope, because the worker returns the business profile only for that depth (comment in `useBusinessDiscovery.ts`). Scope only changes the page budget: quick sends `maxPages: 4`, deep `maxPages: 5`, complete the worker default (40 maximum). The file's comment says the worker "crawls up to 5x" that number; the worker code does not do that (a given number is the whole budget), so quick reads about 4 pages and deep about 5. See `BEAM_COST_OPTIMIZATION.md`.
- The worker's answer (snake_case, with objects for each fact) is mapped to the page profile by `workerProfile.js`; nothing is invented, and a field the worker did not send stays empty.

## Reuse and caching

- A read is kept in browser memory for the session and reused while fresh (14 days by `isFresh`) and while its scope is at least as deep as the new request. Refresh skips it.
- If this signed-in user already has a saved profile for the website (saved from Personalization, Video Outreach or another page, on this browser), "Use saved profile" shows it for review without a new website read. Nothing is approved automatically. Saved profiles older than 7 days are treated as stale elsewhere (`SAVED_PROFILE_MAX_AGE_DAYS`).
- The reviewed profile is saved with the page (`config.businessProfile`), its revision only goes up, and a save that omits it keeps the stored one; only an explicit `null` removes it (`pages.js` `updatePage`).

## Publishing rules enforced on the server

`publishGate.js` is called when publishing: `assertPublishable` runs the same `checkPage` as the editor and answers **422 PUBLISH_BLOCKED** with the critical issues; publish settings (schedule, expiry link) are validated first (`BAD_SCHEDULE`, `BAD_EXPIRY_URL`). Saving a draft and unpublishing are never blocked. The public route `/p/<slug>` applies visibility (public, unlisted, private to the owner), schedule and expiry, adds `noindex` for anything not live, and resolves either the page id or a custom link name. `docs/video-pages/IMPLEMENTATION_GUIDE.md` still says publish enforcement, drafts, versions, interaction collection and per-contact variants are "deliberately not done yet"; routes and code for all of them exist (see `VIDEO_PAGES_IMPLEMENTATION_GUIDE.md`).

## Limits and known gaps

- **Production unverified.** No real website was read through the deployed worker in this pass.
- The first read is always "quick"-sized (about 4 pages). A fuller profile needs the owner to ask for a deeper read; Video Pages' own copy of this choice was not re-read beyond the hook.
- Pictures start unapproved. Third-party pictures need a rights decision before they can be used.
- Template matching is deterministic and free; it never calls a model. A business with no purpose-built design (for example an electrician) gets designs from its parent group plus a general list.
- Brand-kit reuse: commit `71d6dc10` (VP-031) added "My brand kits" to the saved-sections panel (`LibraryPanel.tsx`, `enhance/brandKits.js`): save a page's colours, fonts, logo and tone under a name and apply it to another page. Per the commit message the kits are kept in this browser, private per owner, so they do not follow the owner to another device. `LibraryPanel.tsx` was not read here (commit message and file list only); the older docs (`KNOWN_LIMITATIONS.md`, `FEATURE_MATRIX.md`, `BROWSER_TEST_REPORT.md`) still say reuse on a new page is not wired, which this commit supersedes (the Design-tab path and sync across devices were not checked).
- The migrations behind drafts, publishing and interactions are reported applied to production; `20261215000000_reserve_white_label_slug.sql` is not applied (tracker). Not re-checked against a database.
- Chromium only for any browser run.

## Free APIs and AI credits

Reading, review, matching and applying are free for the user; they use the shared Beam research service (cost is the operator's, see `BEAM_COST_OPTIMIZATION.md`). The optional AI rewrite of page wording (`/api/landing-pages/rewrite`) was not read for this guide.

## Source

`src/apps/video-pages/LandingPagePickerModal.tsx`, `useBusinessDiscovery.ts`, `CreateFromPanel.tsx` (head), `SavedProfileBridge.tsx` (head), `BusinessProfileReview.tsx` (grep), `src/lib/landingPages/enhance/createFrom.js`, `templateMatch.js` (head), `applySiteProfile.js`, `approvedView.js` (head), `workerProfile.js` (head), `businessProfile.js` (`isFresh`, `publishable`), `brand.js` (`recommendTheme` signature), `qualityGate.js` (head), `src/lib/landingPages/server/publishGate.js`, `server/pages.js`, `app/p/[slug]/page.tsx` (head), `app/api/personalization/discover-assets/route.ts`, `status/route.ts`, `services/scrapling-worker/app.py` (page budgets), `scripts/e2e-video-pages/README.md`, `docs/video-pages/WEBSITE_TO_PAGE_GUIDE.md`, `IMPLEMENTATION_GUIDE.md`, `DEPLOYMENT_AND_ROLLBACK.md` (grep). **Skipped:** `profilePatch.js` (what exactly each proposal changes; `defaultSelection` rules), `savedProfile.js`, `assetIntel.js`, the rest of `BusinessProfileReview.tsx`, `BusinessProfilePanel.tsx` (the Design-tab refresh and Undo flow), `AiRewritePanel.tsx`, and the rest of `qualityGate.js` (so the list of critical rules is not given here).
