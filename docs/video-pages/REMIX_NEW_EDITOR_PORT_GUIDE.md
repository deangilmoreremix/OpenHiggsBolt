# Porting the Video Pages server work to remix-new-editor

**Status: not applied.** `remix-new-editor` was NOT modified by this work, and nothing here has been ported or deployed there. Port only after the OpenHiggsBolt branch is reviewed and the owner approves. This guide is written from the code and `git log` of the branch, not from older docs.

| | |
|---|---|
| Source repository / branch | OpenHiggsBolt, branch `ccr-1c391769-xzdge2` |
| **Canonical commit (branch tip)** | `36d0fbc44` (`36d0fbc446f36eb6d23b92dc704364487329b3f0`) "Reserve signed-out and email-warmup link names after merging main" |
| **Base** | `origin/main` = `0596b2eaa` (`0596b2eaadb7d562524f6063026929e40af57f68`); merge-base with the branch is the same commit, because `origin/main` was merged into the branch at `ac420f5f1` |
| Commits ahead of base | 33 (`git log --oneline origin/main..HEAD`) |
| Changed files | 209 (`git diff --name-status origin/main...HEAD`), inventory in section 2 |
| Dependencies added | none (`package.json` only gains one script, `check:video-pages-manifest`) |
| Migrations | 3 files, all **already applied to the production Supabase project of OpenHiggsBolt** (see section 6) |

The inventory and contracts below describe the branch tip. Documentation edited after that commit is not in the counts. Re-run `git log -1` and `git diff --name-status <base>...HEAD` before porting; if the branch has moved, trust the commands over this page.

The older UI-only port steps (copying `enhance/`, `puck/*`, the studio panels, merging `PageEditor.tsx`) still apply and are listed in section 8. This rewrite adds everything the server work changed.

## 1. What the server work does (one paragraph per area)

- **Publish gates.** Publishing a page is refused by the server when the saved page has a critical quality issue (`PUBLISH_BLOCKED`, HTTP 422, with the issues), when the schedule ends before it starts (`BAD_SCHEDULE`) or the expired-page link is not https (`BAD_EXPIRY_URL`). Saving a draft or unpublishing is never blocked.
- **Custom link names.** `config.publish.slug` is what the owner types; the database column `landing_pages.slug` is the claimed name, set in the same statement that saves the page, with a unique index on `lower(slug)`. `/p/<name>` resolves to the claimed page (a page id wins over a name).
- **Visibility, schedule, expiry, SEO, embed.** Decided on the server at read time for every request of `/p/<key>`: private pages are visible to their owner only, scheduled and ended pages are not served, metadata (title, description, social card, robots) is built from the saved publish settings, and `frame-ancestors` comes from the saved embed origins.
- **Server drafts and versions.** One private autosave draft per page and the newest 20 saved versions, both owner-only, in two new tables.
- **Per-visit events.** Browsers send batches of up to 20 anonymous events with a random per-visit session id to the existing `/events` route; the owner reads them back through `/interactions`.
- **Leads.** Idempotent by `submissionId`, stored with sanitised attribution, and a repeat e-mail is flagged (not merged or dropped) when the owner lists leads.
- **Per-contact variants.** The owner approves a variant per contact; the public page applies it on the server, only for that contact's link.
- **Saved business profile.** Stored under `config.businessProfile` (owner-only, stripped from every public read).

## 2. Changed-file inventory (`git diff --name-status origin/main...HEAD`, 209 files)

`A` added, `M` modified. Grouped by area. Screenshots are listed by name in `FINAL_COMPLETION_REPORT.md`.

### Other (1)

- `M` `README.md`

### API routes (app/api/landing-pages) (9)

- `A` `app/api/landing-pages/[id]/contacts/[contactId]/variant/route.ts`
- `A` `app/api/landing-pages/[id]/draft/route.ts`
- `M` `app/api/landing-pages/[id]/events/route.ts`
- `A` `app/api/landing-pages/[id]/interactions/route.ts`
- `M` `app/api/landing-pages/[id]/lead/route.ts`
- `M` `app/api/landing-pages/[id]/route.ts`
- `A` `app/api/landing-pages/[id]/versions/[versionId]/route.ts`
- `A` `app/api/landing-pages/[id]/versions/route.ts`
- `A` `app/api/landing-pages/frame-policy/route.ts`

### Public page (app/p/[slug]) (3)

- `M` `app/p/[slug]/PublicPage.tsx`
- `A` `app/p/[slug]/not-found.tsx`
- `M` `app/p/[slug]/page.tsx`

### Documentation (27)

- `M` `docs/features/studio/video-pages.md`
- `A` `docs/marketing/video-pages/FAQ.md`
- `A` `docs/marketing/video-pages/FEATURE_CARDS.md`
- `A` `docs/marketing/video-pages/FEATURE_MANIFEST.json`
- `A` `docs/marketing/video-pages/LANDING_PAGE_CONTENT.md`
- `A` `docs/marketing/video-pages/PRODUCT_DEMONSTRATIONS.md`
- `A` `docs/marketing/video-pages/ROI_AND_TIME_SAVINGS.md`
- `A` `docs/marketing/video-pages/SALES_PAGE_CONTENT.md`
- `A` `docs/marketing/video-pages/USE_CASES.md`
- `A` `docs/marketing/video-pages/browser-verified.json`
- `A` `docs/video-pages/ANALYTICS_GUIDE.md`
- `A` `docs/video-pages/BROWSER_API_FEATURES.md`
- `A` `docs/video-pages/BROWSER_TEST_REPORT.md`
- `A` `docs/video-pages/CAMPAIGN_AUTOMATION_GUIDE.md`
- `A` `docs/video-pages/COMPLETE_FEATURE_INVENTORY.md`
- `A` `docs/video-pages/FEATURE_MATRIX.md`
- `A` `docs/video-pages/IMPLEMENTATION_GUIDE.md`
- `A` `docs/video-pages/INTERACTIVE_VIDEO_GUIDE.md`
- `A` `docs/video-pages/LEAD_GENERATION_GUIDE.md`
- `A` `docs/video-pages/PERSONALIZATION_GUIDE.md`
- `A` `docs/video-pages/REMIX_NEW_EDITOR_PORT_GUIDE.md`
- `A` `docs/video-pages/WEBSITE_TO_PAGE_GUIDE.md`
- `A` `docs/video-pages/browser-results/results-analytics.json`
- `A` `docs/video-pages/browser-results/results-discovery.json`
- `A` `docs/video-pages/browser-results/results-editor.json`
- `A` `docs/video-pages/browser-results/results-interactive.json`
- `A` `docs/video-pages/browser-results/results-publish.json`

### Screenshots (29)

29 PNG files under `docs/marketing/video-pages/screenshots/` (listed in FINAL_COMPLETION_REPORT.md).

### Middleware, CSP and package.json (3)

- `M` `lib/pageCsp.js`
- `M` `middleware.js`
- `M` `package.json`

### E2E harness (scripts/e2e-video-pages) (26)

- `M` `scripts/e2e-video-pages/README.md`
- `A` `scripts/e2e-video-pages/enhancements.cjs`
- `M` `scripts/e2e-video-pages/fake-supabase.cjs`
- `A` `scripts/e2e-video-pages/features-analytics.cjs`
- `A` `scripts/e2e-video-pages/features-discovery.cjs`
- `A` `scripts/e2e-video-pages/features-drafts.cjs`
- `A` `scripts/e2e-video-pages/features-editor.cjs`
- `A` `scripts/e2e-video-pages/features-events.cjs`
- `A` `scripts/e2e-video-pages/features-interactive.cjs`
- `A` `scripts/e2e-video-pages/features-profile-persist.cjs`
- `A` `scripts/e2e-video-pages/features-publish.cjs`
- `A` `scripts/e2e-video-pages/features-variant-authoring.cjs`
- `A` `scripts/e2e-video-pages/features-variants.cjs`
- `A` `scripts/e2e-video-pages/harness-analytics.tsx`
- `A` `scripts/e2e-video-pages/harness-drafts.tsx`
- `A` `scripts/e2e-video-pages/harness-editor.tsx`
- `A` `scripts/e2e-video-pages/harness-library.tsx`
- `M` `scripts/e2e-video-pages/harness-page.tsx`
- `A` `scripts/e2e-video-pages/harness-publish.tsx`
- `A` `scripts/e2e-video-pages/interactive.cjs`
- `A` `scripts/e2e-video-pages/library.cjs`
- `A` `scripts/e2e-video-pages/memdb.cjs`
- `M` `scripts/e2e-video-pages/public.cjs`
- `M` `scripts/e2e-video-pages/run.sh`
- `M` `scripts/e2e-video-pages/seed.mjs`
- `A` `scripts/e2e-video-pages/showcase.cjs`

### Generators (scripts) (2)

- `A` `scripts/video-pages-browser-report.mjs`
- `A` `scripts/video-pages-features.mjs`

### Studio UI (src/apps/video-pages) (21)

- `M` `src/apps/video-pages/AnalyticsTab.tsx`
- `A` `src/apps/video-pages/BusinessProfilePanel.tsx`
- `A` `src/apps/video-pages/BusinessProfileReview.tsx`
- `A` `src/apps/video-pages/CampaignPanel.tsx`
- `M` `src/apps/video-pages/ContactsTab.tsx`
- `A` `src/apps/video-pages/InsightsPanel.tsx`
- `M` `src/apps/video-pages/LandingPagePickerModal.tsx`
- `M` `src/apps/video-pages/LeadsTab.tsx`
- `A` `src/apps/video-pages/LibraryPanel.tsx`
- `A` `src/apps/video-pages/MyTemplates.tsx`
- `M` `src/apps/video-pages/PageEditor.tsx`
- `A` `src/apps/video-pages/PublishPanel.tsx`
- `A` `src/apps/video-pages/PuckSelectBridge.tsx`
- `A` `src/apps/video-pages/QualificationPanel.tsx`
- `A` `src/apps/video-pages/QualityPanel.tsx`
- `A` `src/apps/video-pages/VersionHistory.tsx`
- `M` `src/apps/video-pages/VideoPagesStudio.tsx`
- `A` `src/apps/video-pages/draftSync.ts`
- `A` `src/apps/video-pages/useAutosave.ts`
- `A` `src/apps/video-pages/useBusinessDiscovery.ts`
- `A` `src/apps/video-pages/useVersions.ts`

### Component tests (src/apps/video-pages/__tests__) (10)

- `A` `src/apps/video-pages/__tests__/CampaignPanel.test.tsx`
- `A` `src/apps/video-pages/__tests__/InsightsPanel.test.tsx`
- `A` `src/apps/video-pages/__tests__/InteractionsInsightsLeads.test.tsx`
- `M` `src/apps/video-pages/__tests__/LandingPagePickerModal.test.tsx`
- `A` `src/apps/video-pages/__tests__/LibraryPanel.test.tsx`
- `A` `src/apps/video-pages/__tests__/QualificationLeads.test.tsx`
- `A` `src/apps/video-pages/__tests__/autosaveVersions.test.tsx`
- `A` `src/apps/video-pages/__tests__/businessProfile.test.tsx`
- `A` `src/apps/video-pages/__tests__/businessProfilePersist.test.tsx`
- `A` `src/apps/video-pages/__tests__/qualityPublish.test.tsx`

### Unit and route tests (src/lib/landingPages/__tests__) (27)

- `A` `src/lib/landingPages/__tests__/contactVariant.test.js`
- `A` `src/lib/landingPages/__tests__/contactVariantRoute.test.ts`
- `A` `src/lib/landingPages/__tests__/draftRoutes.test.ts`
- `A` `src/lib/landingPages/__tests__/enhanceAnalytics.test.js`
- `A` `src/lib/landingPages/__tests__/enhanceCampaign.test.js`
- `A` `src/lib/landingPages/__tests__/enhanceFormsSales.test.js`
- `A` `src/lib/landingPages/__tests__/enhanceInteractive.test.js`
- `A` `src/lib/landingPages/__tests__/enhanceLibrary.test.js`
- `A` `src/lib/landingPages/__tests__/enhanceProfile.test.js`
- `A` `src/lib/landingPages/__tests__/enhancePublishing.test.js`
- `A` `src/lib/landingPages/__tests__/enhanceQuality.test.js`
- `A` `src/lib/landingPages/__tests__/enhanceVariantAuthoring.test.js`
- `A` `src/lib/landingPages/__tests__/enhanceVariants.test.js`
- `A` `src/lib/landingPages/__tests__/featureManifest.test.js`
- `A` `src/lib/landingPages/__tests__/helpers/fakeLandingDb.js`
- `A` `src/lib/landingPages/__tests__/interactionRoutes.test.ts`
- `A` `src/lib/landingPages/__tests__/interactionsServer.test.js`
- `A` `src/lib/landingPages/__tests__/proposalAcceptance.test.jsx`
- `M` `src/lib/landingPages/__tests__/puck.test.jsx`
- `A` `src/lib/landingPages/__tests__/savedProfile.test.jsx`
- `A` `src/lib/landingPages/__tests__/serverContactVariant.test.js`
- `A` `src/lib/landingPages/__tests__/serverDrafts.test.js`
- `A` `src/lib/landingPages/__tests__/serverPublish.test.js`
- `A` `src/lib/landingPages/__tests__/serverVariant.test.jsx`
- `A` `src/lib/landingPages/__tests__/serverVisibility.test.jsx`
- `A` `src/lib/landingPages/__tests__/tracker.test.js`
- `A` `src/lib/landingPages/__tests__/videoPagesRender.test.jsx`

### Client helpers and templates (src/lib/landingPages) (4)

- `M` `src/lib/landingPages/api.js`
- `M` `src/lib/landingPages/csv.js`
- `M` `src/lib/landingPages/templates.js`
- `A` `src/lib/landingPages/tracker.js`

### Shared pure logic (src/lib/landingPages/enhance) (16)

- `A` `src/lib/landingPages/enhance/analyticsModel.js`
- `A` `src/lib/landingPages/enhance/brand.js`
- `A` `src/lib/landingPages/enhance/businessProfile.js`
- `A` `src/lib/landingPages/enhance/campaign.js`
- `A` `src/lib/landingPages/enhance/configExtras.js`
- `A` `src/lib/landingPages/enhance/drafts.js`
- `A` `src/lib/landingPages/enhance/formRules.js`
- `A` `src/lib/landingPages/enhance/interactive.js`
- `A` `src/lib/landingPages/enhance/library.js`
- `A` `src/lib/landingPages/enhance/performance.js`
- `A` `src/lib/landingPages/enhance/profilePatch.js`
- `A` `src/lib/landingPages/enhance/publishing.js`
- `A` `src/lib/landingPages/enhance/qualityGate.js`
- `A` `src/lib/landingPages/enhance/sales.js`
- `A` `src/lib/landingPages/enhance/savedProfile.js`
- `A` `src/lib/landingPages/enhance/variants.js`

### Page renderer / Puck config (src/lib/landingPages/puck) (12)

- `M` `src/lib/landingPages/puck/components.jsx`
- `M` `src/lib/landingPages/puck/config.jsx`
- `M` `src/lib/landingPages/puck/context.js`
- `M` `src/lib/landingPages/puck/designCss.js`
- `M` `src/lib/landingPages/puck/formOptions.jsx`
- `A` `src/lib/landingPages/puck/interactiveLayer.jsx`
- `A` `src/lib/landingPages/puck/leadMeta.js`
- `A` `src/lib/landingPages/puck/salesBlocks.jsx`
- `M` `src/lib/landingPages/puck/slotFields.js`
- `M` `src/lib/landingPages/puck/viewerScope.jsx`
- `A` `src/lib/landingPages/puck/visibility.jsx`
- `A` `src/lib/landingPages/puck/visibilityRules.js`

### Server data layer (src/lib/landingPages/server) (13)

- `A` `src/lib/landingPages/server/attribution.js`
- `A` `src/lib/landingPages/server/contactVariant.js`
- `A` `src/lib/landingPages/server/contactVariantAdmin.js`
- `A` `src/lib/landingPages/server/drafts.js`
- `A` `src/lib/landingPages/server/errors.js`
- `M` `src/lib/landingPages/server/http.ts`
- `A` `src/lib/landingPages/server/interactions.js`
- `A` `src/lib/landingPages/server/leadStore.js`
- `M` `src/lib/landingPages/server/leadsHeat.js`
- `M` `src/lib/landingPages/server/pages.js`
- `A` `src/lib/landingPages/server/publicAccess.js`
- `A` `src/lib/landingPages/server/publishGate.js`
- `A` `src/lib/landingPages/server/slugs.js`

### Styles (3)

- `A` `src/styles/landing-pages/puck-enhance.css`
- `M` `src/styles/landing-pages/puck-pages.css`
- `M` `src/styles/landing-pages/puck/06-mono.css`

### Database migrations (3)

- `A` `supabase/migrations/20261210000000_landing_page_publish.sql`
- `A` `supabase/migrations/20261210100000_landing_page_drafts.sql`
- `A` `supabase/migrations/20261210120000_landing_page_interactions.sql`

## 3. API contracts

Conventions shared by all routes (`src/lib/landingPages/server/http.ts`): every route is `dynamic = 'force-dynamic'`, `runtime = 'nodejs'`, uses the Supabase **service role** (`createServerClient` from `@/lib/supabase`) and scopes every owner query to the Clerk user id itself. Owner routes answer `401 { "error": "UNAUTHENTICATED" }` when signed out. A page id that does not exist or belongs to someone else is `404 { "error": "Page not found", "code": "NOT_FOUND" }` (the same answer, so ids cannot be probed). Errors are `{ "error": <message>, "code": <CODE>, ...extra }` (`errorResponse` now merges an `extra` object from `HttpError`, which is how `issues` reaches the body). Rate limits answer `429 { "error": "Rate limit exceeded. Please wait before retrying." }` with `Retry-After`. Unexpected errors are `500 { "error": "Something went wrong", "code": "SERVER_ERROR" }`. Rate limits are in-memory per server instance (`lib/rateLimit`), so they are defence in depth, not a global quota.

### 3.1 Owner: page (`app/api/landing-pages/[id]/route.ts`, changed)

- `GET` returns `{ page }`. New: when the owner has a claimed link name, `page.slug` is present (absent when none, or when migration 1 is not applied).
- `PATCH` body keys `title`, `config`, `posterUrl`, `published` (unchanged), returns `{ page }` (again with `page.slug` when claimed). New behaviour on save:
  - `config.publish.slug` is checked first: `400 BAD_SLUG` (bad characters or length) or `400 SLUG_RESERVED` ("That name is reserved").
  - When the page is live after the save (`published` true), the raw `config.publish` is checked: `400 BAD_SCHEDULE` ("The end time must be after the time the page goes live."), `400 BAD_EXPIRY_URL` ("The link shown after the page ends must be a secure (https) link.").
  - When this save sets `published: true`, the saved page is run through the quality gate: `422 PUBLISH_BLOCKED`, body `{ error: "This page cannot be published yet. <critical messages>" (max 600 chars), code: "PUBLISH_BLOCKED", issues: [{ severity, rule, message, componentId?, prop? }] }`.
  - The claim and the save are one statement: a name already held by another page saves nothing and answers `409 SLUG_TAKEN` ("That link name is already taken. Try another one."). The database unique index decides races.
  - If the `slug` column does not exist yet (migration 1 not applied) the save is retried without it, the name stays in `config.publish.slug` only, and the public page keeps working by id. The server remembers "column missing" for 60 seconds.
  - `config.profileRevision` only ever goes up. `config.businessProfile` (the saved profile) is kept when a save does not mention it, removed only by an explicit `null`, and its revision never goes down.
- `POST` (create) and `DELETE` are unchanged.

### 3.2 Owner: drafts (`.../[id]/draft/route.ts`, new)

One private draft per page. It never changes the live page.

| Method | Body | Success | Errors |
|---|---|---|---|
| `GET` | none | `{ draft: null }` or `{ draft: { puck, title, baseUpdatedAt, updatedAt, stale } }` (`stale` true when the live page is newer than the draft's start) | `503 DRAFTS_UNAVAILABLE` |
| `PUT` | `{ puck, title?, baseUpdatedAt? }` (max 320,000 characters of JSON; draft max 250,000 bytes of Puck data after sanitising) | `{ draft: { puck, title, baseUpdatedAt, updatedAt } }` | `400 BAD_BODY`, `400 BAD_DRAFT`, `413 DRAFT_TOO_LARGE`, `409 DRAFT_CONFLICT` ("This page changed somewhere else since you started editing"), `429` (90 per minute per user), `503 DRAFTS_UNAVAILABLE` |
| `DELETE` | none | `{ ok: true }` | `503 DRAFTS_UNAVAILABLE` |

`503 DRAFTS_UNAVAILABLE` ("Draft sync is not available yet") is what any "table or column does not exist" database error becomes; the editor then falls back to this-device storage.

### 3.3 Owner: versions (`.../[id]/versions/route.ts` and `.../versions/[versionId]/route.ts`, new)

Newest 20 saved versions per page (Puck data only: no contacts, leads or secrets).

- `GET /versions` returns `{ versions: [{ id, label, title, at }] }` newest first, without page data.
- `POST /versions` body `{ puck, title?, label? }` (max 320,000 characters; 30 per minute per user). Returns `201 { version, added: true }`, or `200 { version, added: false }` when the content is identical to the newest version. Errors: `400 BAD_BODY`, `400 BAD_DRAFT`, `413 DRAFT_TOO_LARGE`, `429`, `503 DRAFTS_UNAVAILABLE`. The server trims to 20; a database trigger does the same as a backstop.
- `GET /versions/<versionId>` returns `{ version: { id, label, title, at, puck } }`. Reading never changes the live page; the editor applies it and saves normally. `404 NOT_FOUND` for a non-UUID id, another owner's version or another page's version.
- `DELETE /versions/<versionId>` returns `{ ok: true }`.

### 3.4 Owner: visit events (`.../[id]/interactions/route.ts`, new)

`GET ?days=` (1 to 400, default 30). Returns `{ available: true, rows: [...] }` where each row is `{ eventId, session, kind, ts (ms), contactId, device, source, variant, componentId, clipId, experimentId, revision, value, from?, to? }`, at most 5,000 rows (the RPC allows up to 20,000). `{ available: false, rows: [] }` means the events table or RPC is missing (migration 3 not applied); the Insights panel then shows totals only. Implemented with the service-role-only RPC `landing_page_interactions_for_owner_for(owner, page, since, limit)` after the page is checked as owned.

### 3.5 Public: events (`.../[id]/events/route.ts`, changed)

No sign-in. Two body shapes on the same route:

- **Old, single event** `{ kind, contactId? }`, raw body max 2,000 characters, 90 per minute per client IP. `kind` is one of `view, play, progress_25, progress_50, progress_75, complete, cta_click, lead, like` (`PAGE_EVENT_KINDS`); counted in the page totals as before.
- **New, batch** `{ session, events: [...], contactId? }`, raw body max 12,000 characters, 60 batches per minute per client IP.
  - `session` must match `^[A-Za-z0-9_-]{6,40}$`. A random id the browser makes for one visit (sessionStorage, not a cookie, never joined to a person).
  - At most 20 events are used per batch. Each event: `{ kind, eventId?, ago?, device?, source?, variant?, componentId?, clipId?, experimentId?, revision?, value?, from?, to? }`.
  - Allowed browser kinds: `view, play, progress_25, progress_50, progress_75, complete, cta_click, like, watch, seek, cue_shown, cue_click, form_start, scroll_25, scroll_50, scroll_75, scroll_100, booking_click, ab_exposure`. **Never accepted from a browser:** `lead`, `booking_confirmed`, `purchase_confirmed` (the lead row is written by the lead route).
  - `ago` is milliseconds before the batch was sent (capped at 1 hour) so the server dates the event, not the browser clock. `watch` needs `from` < `to`. `device` is `mobile|tablet|desktop`. A repeated `eventId` is ignored by the database, so a retry counts once.
  - Not stored: IP address, user agent, form values, keystrokes, free text, query strings. A source containing `@` is dropped.
  - Response `{ ok: true }` (also when the table is missing, in which case the events are dropped silently). `400 BAD_BODY`, `400 BAD_EVENTS` ("Send a session id and up to 20 events"), `400 BAD_PAGE`, `429`.
  - The database RPC `record_page_interaction` only stores events for **published** pages and stops a single session at 2,000 rows.

### 3.5a Public: A/B arm (`.../[id]/arm/route.ts`, new)

`GET ?exp=<test id>&arm=<arm id>`, no sign-in, 60 per minute per client IP, `Cache-Control: no-store`. Returns `{ changes: { headline?, subhead?, ctaLabel?, video? } }` for one non-first arm of a RUNNING test on a live published page, otherwise `{ changes: null }` (original, unknown arm, stopped or draft test, unpublished page, bad ids). Never returns another arm, labels or results.

How a live test works: `config.experiments` (see `enhance/configExtras.js`, `enhance/experiments.js`); the first arm is the page as it is, the others carry `changes`. `app/p/[slug]/page.tsx` renders only the original and passes `ab = { id, arms: [{ id, weight }] }` (null for personal links and pages that are not live). `PublicPage.tsx` keeps the page hidden, calls `tracker.assign()` (`assignVariant` on the per-visit id), fetches the arm's changes, applies them with `applyVariantToPuck`, then `tracker.exposure()` records one `ab_exposure` per visit (`variant` = arm, `experimentId` = test). Do Not Track, Global Privacy Control, opt-out and personal links get the original and record nothing. Conversions are attributed by visit id (`abReport`). The editor for tests is `ExperimentsPanel.tsx` in the Analytics tab; tests save with the page (`extras.experiments`).

Related events: `cue_shown` (once per cue per visit, `componentId` `cue-<id>` or `video-button`) feeds "click rate when shown"; `form_start` rows carry the box number reached (`value`, `componentId` `form-<n>`), read by `formFieldReport`.

### 3.6 Public: lead (`.../[id]/lead/route.ts`, changed)

Body max 20,000 characters, 12 per 10 minutes per client IP. Existing keys `{ contactId?, data, kind? }` (`kind`: `lead-form | list-builder | personalizer`). New optional keys:

- `submissionId` (`^[A-Za-z0-9_-]{8,40}$`): the same id twice is stored once. The browser makes one per distinct submission in a visit (`makeSubmissionId`, kept for a double click or a retry after a timeout).
- `attribution`: allow-listed and bounded by `sanitizeLeadAttribution`: `source, medium, campaign, term, content` (also read from `utm_*`; plain strings 1 to 80 characters, no `@`, no 7+ digit runs), `referrerHost` (host name only), `landingPath` (path only, no query string), `variant` (id). Anything else is dropped. Stored in `landing_page_leads.attribution` (max 1,024 bytes).
- `session`: the visit id; used only to write the server-only `lead` event row.

Behaviour: a stored submission returns `{ ok: true }` and triggers the funnel row and webhook delivery. A **duplicate** `submissionId` also returns `{ ok: true }` (the visitor sees success) but creates no second lead, event, alert or webhook. A different submission from the same e-mail address is **not** merged or dropped: it is stored and the owner's Leads list flags it with `repeatCount` (read-time, case-insensitive e-mail match, earlier leads on the same page only). Errors unchanged (`400 BAD_EMAIL`, `400 BAD_DATA`, `404 NOT_FOUND`, `429`). Note: a code comment in the route says a quick re-submit by the same e-mail "changes nothing else"; the data layer (`leadStore.js`) is what actually runs, and it stores and flags. If the database migration is missing, the lead is stored in the old shape so it is never lost.

The owner's Leads list (`pageLeads` in `leadsHeat.js`) now also returns `attribution` and `repeatCount` per lead (it falls back to the old column list when `attribution` does not exist).

### 3.7 Owner: per-contact variant (`.../[id]/contacts/[contactId]/variant/route.ts`, new)

- `PUT { variant }` returns `{ contact }` (row with `id, page_id, fields, external, created_at`). The variant is validated and size-limited (`storableVariant`; the contact's `fields` JSON must stay within 7,000 bytes). The **profile revision it is approved against is read on the server** from the owner's saved page (`config.profileRevision`), never from the request, and stored next to the variant so a later profile change makes it stale (a stale, invalid or oversized variant falls back to the generic page at render time). Other contact fields are kept. Body max 60,000 characters; 400 per 10 minutes per user.
- `DELETE` returns `{ contact }` with the variant and its revision stamp removed.
- Errors: `400 BAD_BODY`, `400 BAD_CONTACT`, `400 BAD_VARIANT`, `400 VARIANT_EMPTY`, `400 VARIANT_TOO_LARGE`, `404 NOT_FOUND`, `429`.
- The existing contacts import route (`POST .../contacts`) now also accepts an optional `variant` per contact, validated the same way; a bad one rejects the batch.

### 3.8 Internal: frame policy (`app/api/landing-pages/frame-policy/route.ts`, new)

`GET ?key=<page id or link name>` returns `{ frameAncestors: "<csp source list>" }` with `cache-control: no-store`. `''` means no restriction. Derived only from the owner's published embed settings (https origins), so nothing private is in it; a private page may only be framed by `'self'`. **Fails open**: any error answers `{ frameAncestors: "" }`. Called only by `middleware.js`; it is publicly reachable and carries no private data.

## 4. Middleware, CSP and the public page

- `middleware.js`: sets request header `x-pathname` to `url.pathname` (always overwritten, never trusted from the client; `app/p/[slug]/not-found.tsx` reads it to say whether a page is scheduled or ended). For a path matching `/p/<one segment>` that is loaded in a frame (`Sec-Fetch-Dest: iframe|frame`) or with `?embed=1`, it fetches `<origin>/api/landing-pages/frame-policy?key=...` (1.5 second timeout, fail open) and sets `Content-Security-Policy` with `frame-ancestors <value>` (`lib/pageCsp.js`: `pageKeyOf`, `isFramedLoad`, `withFrameAncestors` which ignores a value that could break out of the directive, `frameAncestorsLookup`). Ordinary (non-framed) page loads pay nothing.
- `app/p/[slug]/page.tsx`: resolves the key (page id first, then link name) with `loadPublicPage`, one lookup per request shared by `generateMetadata` and the page. Metadata comes from `buildMetadata` (generic Open Graph; `personal` links get no personal data in previews) and is `noindex` unless the page is live. Not allowed (private for this viewer, scheduled, ended): an ended page with an https fallback link redirects there, otherwise `notFound()` and `not-found.tsx` explains "not live yet" or "has ended"; private and unknown pages look identical. The owner can preview their own non-live page. For a personal link (`?c=`), the contact's approved variant is applied on the server first, then hidden sections (personal-link, company, city, field and date rules) are removed **before** the data is serialised, so hidden text is not in the HTML. The route stays `force-dynamic`, so nothing personal is cached.
- `app/p/[slug]/PublicPage.tsx`: view event plus the batch tracker (`tracker.js`) with Do Not Track, Global Privacy Control and opt-out honoured (nothing is sent), submission ids and first-touch attribution on leads, and a skip link and `<main>` landmark.
- `app/p/[slug]/not-found.tsx` is new.
- Public reads strip `config.businessProfile` and `config.imports` (`publicRow` in `pages.js`), so the owner's private research never reaches a public route.

## 5. Dependencies and environment

- `package.json`: **no dependency changes.** One new script `"check:video-pages-manifest": "node scripts/video-pages-features.mjs"` (read-only check that `FEATURE_MANIFEST.json` is in step). Uses existing `@clerk/nextjs`, `@puckeditor/core`, `qrcode`, `lucide-react`, Supabase client.
- **No new environment variables** are introduced by the server work. Existing ones it relies on: Clerk keys, `NEXT_PUBLIC_SUPABASE_URL` or `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY` (service role is required: the owner routes and the interaction RPC for owners are service-role-only), `WEBHOOK_SIGNING_SECRET` (lead delivery, existing), `LANDING_REWRITE_MODEL` (existing AI rewrite). The scripts-only e2e run sets dummy values itself.
- Optional retention: run `select public.prune_landing_page_interactions(400);` daily from a scheduled job (service role). No such job exists yet; without it rows are kept indefinitely.

## 6. Migrations (apply BEFORE the code)

All three are in `supabase/migrations/` and have **already been applied to the production Supabase project of OpenHiggsBolt** (applied names below). They are additive and idempotent (`if not exists`, `drop ... if exists` before `add constraint`, `create or replace`), safe to run twice. They have **not** been applied to any remix-new-editor database by this work. I could not re-verify the production state from this session (no database access was used); confirm with `supabase migration list` or the dashboard before relying on it.

| # | File | Applied name | Adds |
|---|---|---|---|
| 1 | `20261210000000_landing_page_publish.sql` | `landing_page_publish` | `landing_pages.slug`, constraints `landing_pages_slug_format` and `landing_pages_slug_not_reserved`, a backfill of empty slugs from `config.publish.slug` (only names asked for by exactly one page and allowed), unique index `landing_pages_slug_lower_uniq` on `lower(slug)`, lookup index `landing_pages_slug_idx`. RLS untouched. |
| 2 | `20261210100000_landing_page_drafts.sql` | `landing_page_drafts` | Tables `landing_page_drafts` (one row per page, PK `page_id`) and `landing_page_versions`, owner-only RLS (owner = `clerk_user_id` = JWT `sub`), no anon access, trigger `landing_page_versions_prune` keeping 20 versions. |
| 3 | `20261210120000_landing_page_interactions.sql` | `landing_page_interactions` | Table `landing_page_interactions` (RLS on, no client policy), functions `record_page_interaction`, `landing_page_interactions_for_owner_for` (service role), `landing_page_interactions_for_owner` (authenticated), `prune_landing_page_interactions` (service role), and on `landing_page_leads` the columns `submission_id` and `attribution`, their check constraints and the unique index `landing_page_leads_page_submission_uq`. |
| 4 | applied as `landing_page_slug_reserved_add_signed_out_email_warmup` (in the repo it is the final content of migration 1 from commit `36d0fbc44`, not a separate file) | `landing_page_slug_reserved_add_signed_out_email_warmup` | Re-ran only the `landing_pages_slug_not_reserved` constraint with `'signed-out'` and `'email-warmup'` added, because merging `main` brought in two new top-level routes. |

### 6.1 The reserved-slug list must be recomputed for the target app

The reserved list is the set of top-level URL segments the app serves. It exists in two places that must match: `RESERVED_SLUGS` in `src/lib/landingPages/enhance/publishing.js` and the two `array[...]` literals in migration 1 (the constraint and the backfill). A unit test (`serverPublish.test.js`, "reserved words match the real routes") enforces both: every top-level folder of `app/` (route groups flattened, names starting with `_`, `[` or `@` skipped) and `public/` must be an invalid slug, and the SQL lists must equal `RESERVED_SLUGS`.

**remix-new-editor has different top-level routes. Do not copy this list.** Port steps:

1. List the target's top-level segments: folders of `app/` (flatten `(groups)`), folders of `public/`, and file routes such as `sitemap`, `robots`, `favicon`, `manifest`.
2. Replace `RESERVED_SLUGS`, then regenerate both SQL arrays in migration 1 from it (the test fails if they differ).
3. Re-run only the constraint on the target database, before any custom name is claimed:
   ```sql
   alter table public.landing_pages drop constraint if exists landing_pages_slug_not_reserved;
   alter table public.landing_pages add constraint landing_pages_slug_not_reserved
     check (slug is null or slug <> all (array[ /* the recomputed list */ ]));
   ```
   Adding a constraint fails if an existing slug is now reserved; fix or release those rows first (`update public.landing_pages set slug = null where slug in (...)`, the name stays in `config.publish.slug`).
4. Repeat whenever the target app gains a new top-level route, or a customer name could shadow it.

### 6.2 Rollback SQL (manual; each is safe, data in dropped objects is lost)

```sql
-- Migration 4 (reserved-word change): restore the list without the two added words
-- (re-create the constraint with the previous array: the same words minus 'signed-out' and 'email-warmup')

-- Migration 3: landing_page_interactions (reverse order)
drop function if exists public.prune_landing_page_interactions(integer);
drop function if exists public.landing_page_interactions_for_owner(text, timestamptz, integer);
drop function if exists public.landing_page_interactions_for_owner_for(text, text, timestamptz, integer);
drop function if exists public.record_page_interaction(text, text, jsonb, text);
drop table if exists public.landing_page_interactions;
drop index if exists public.landing_page_leads_page_submission_uq;
alter table public.landing_page_leads drop column if exists submission_id, drop column if exists attribution;

-- Migration 2: drafts and versions (live pages are not affected)
drop trigger if exists landing_page_versions_prune on public.landing_page_versions;
drop function if exists public.landing_page_versions_prune();
drop table if exists public.landing_page_versions;
drop table if exists public.landing_page_drafts;

-- Migration 1: custom link names (pages keep working by id; names remain in config.publish.slug)
drop index if exists public.landing_pages_slug_idx;
drop index if exists public.landing_pages_slug_lower_uniq;
alter table public.landing_pages drop constraint if exists landing_pages_slug_not_reserved;
alter table public.landing_pages drop constraint if exists landing_pages_slug_format;
alter table public.landing_pages drop column if exists slug;
```

Roll back the code first, then the database, and only if the objects themselves cause a problem: the code degrades without them (below), and dropping `landing_page_leads.submission_id`/`attribution` or the interactions table discards data.

### 6.3 What the code does when a migration is missing

Designed so an out-of-order deploy never breaks a page: no `slug` column means names stay in config and pages open by id; missing drafts tables answer `503 DRAFTS_UNAVAILABLE` and the editor uses this-device storage; missing interactions table or RPC means batch events are dropped and the Insights panel shows totals; missing lead columns mean the lead is stored in the old shape. Still, apply the migrations first.

## 7. Tests to port and commands

Server tests (the ones that cover this work; they use `src/lib/landingPages/__tests__/helpers/fakeLandingDb.js`, an in-memory stand-in, not a real database):

`serverPublish.test.js`, `serverVisibility.test.jsx`, `serverDrafts.test.js`, `draftRoutes.test.ts`, `interactionsServer.test.js`, `interactionRoutes.test.ts`, `serverVariant.test.jsx`, `serverContactVariant.test.js`, `contactVariantRoute.test.ts`, `contactVariant.test.js`, `tracker.test.js`, `savedProfile.test.jsx`, plus `pageCsp.test.js` (existing). Client/logic tests: `enhance*.test.js`, `videoPagesRender.test.jsx`, `featureManifest.test.js`, and the component tests in `src/apps/video-pages/__tests__/`.

```bash
npx vitest run src/apps/video-pages src/lib/landingPages   # unit + route + component
npm run check:video-pages-manifest                          # manifest in step with scripts/video-pages-features.mjs
npm run lint && npm run build                               # required by the OpenHiggsBolt and remix-new-editor PR rules
```

Latest local run (this documentation pass, one run): 59 test files, 2,160 tests, 2,159 passed, 1 failed. The one failure was the "reserved words match the real routes" test, caused by the temporary dev-only folders `app/harness-e2e` and `app/harness-e2e-library` that the e2e run creates and removes; it is an environment artefact of a concurrent e2e run, not a code defect, but it was not re-run clean here. Re-run the command with no e2e run in progress.

## 8. UI and client port steps (unchanged from the first guide, plus new files)

1. Copy `src/lib/landingPages/enhance/` (now including `drafts.js`, `savedProfile.js`, `variants.js`, `publishing.js`) and the pure helpers it needs. Export `cell` from `csv.js`.
2. Merge `templates.js` (`sanitizeConfig` spreads `sanitizeExtras`) and `puck/*` (new `interactiveLayer.jsx`, `visibility.jsx`, `visibilityRules.js`, `salesBlocks.jsx`, `leadMeta.js`; edits to `components.jsx`, `slotFields.js`, `viewerScope.jsx`, `config.jsx`, `formOptions.jsx`, `context.js`, `designCss.js`) and the styles.
3. Copy `src/apps/video-pages/` (new `draftSync.ts`, `useAutosave.ts`, `useVersions.ts`, `useBusinessDiscovery.ts`, the panels) and merge the existing studio files.
4. Server: copy `src/lib/landingPages/server/` (new `errors.js`, `drafts.js`, `slugs.js`, `publishGate.js`, `publicAccess.js`, `interactions.js`, `leadStore.js`, `attribution.js`, `contactVariant.js`, `contactVariantAdmin.js`; changed `pages.js`, `leadsHeat.js`, `http.ts`), `src/lib/landingPages/tracker.js`, and the `api.js` client additions. `HttpError` moved to `server/errors.js` and is re-exported from `pages.js`.
5. Routes under `app/api/landing-pages/`, `app/p/[slug]/`, `middleware.js` and `lib/pageCsp.js`, adapting to the target's auth (`signedInUser()` is `auth().userId` from Clerk) and Supabase client helper.
6. Discovery for "Create from website": `POST /api/personalization/discover-assets { websiteUrl }` then `GET .../status?jobId=` (existing shared service; this work added no worker). The target must expose the same routes or the picker entry stays hidden/failing with a friendly message. Live discovery was not verified (see `KNOWN_LIMITATIONS.md`).

## 9. Differences to check in the target app

- **Auth and entitlement:** routes assume Clerk and `clerk_user_id = JWT sub`. Confirm the target uses the same convention for `landing_pages`; if the RLS or owner column differs, the policies in migrations 2 and 3 need adapting.
- **Existing tables:** migrations assume `public.landing_pages`, `public.landing_page_leads` (with `page_id`, `contact_id`, `data`, `kind`) and `landing_page_contacts` already exist with the same shape.
- **Docs and PR rules of remix-new-editor** (from its `CLAUDE.md`, not verified from this session): PR against `develop`, run lint and build first, add or update the studio guide in `src/data/askKb/<route>.json` and run `npm run docs:studios`. Follow its file, not this page.
- **Route layout and middleware:** the target's `middleware.js` must run for `/p/*` and for `/api/landing-pages/frame-policy` (the second is public and must not require sign-in).

## 10. Deployment order

1. Review and merge the OpenHiggsBolt branch (see `DEPLOYMENT_AND_ROLLBACK.md`).
2. In the target: recompute the reserved list (6.1), then apply migrations 1 to 3 to its Supabase project (staging first).
3. Deploy the code. Do not ship the code before the migrations.
4. Smoke test (section 12), then enable for customers.

## 11. Netlify notes

- The middleware calls `frame-policy` with `fetch(<request origin>/api/landing-pages/frame-policy?...)` on the same deployment, using the request's own origin. **This was not tested on a Netlify deploy.** Points to check on a deploy preview: the self-fetch resolves and returns within the 1.5 second budget (it fails open, so the worst case is a framed page without a `frame-ancestors` restriction), the route is not blocked by any edge auth, and the response is not cached (`cache-control: no-store`).
- Middleware runs on every matched request; the extra work is only for framed or `?embed=1` loads of `/p/<key>`.
- `app/p/[slug]` is `force-dynamic` and must not be cached publicly (personal and schedule-dependent). Do not add CDN caching rules for `/p/*`.
- Rate limits are per server instance; on serverless they reset with each cold instance.
- The e2e harness and the browser run were never executed on Netlify.

## 12. Verification checklist (run in the target, on staging)

- [ ] Migrations 1 to 3 applied; `select slug from public.landing_pages limit 1`, `select count(*) from public.landing_page_drafts`, `select proname from pg_proc where proname = 'record_page_interaction'` all succeed.
- [ ] Reserved list recomputed; the "reserved words match the real routes" unit test passes with no e2e folders present.
- [ ] Publish a page with a critical problem: `422 PUBLISH_BLOCKED` with `issues`. Fix it: publish succeeds.
- [ ] Claim a link name on page A; claiming it on page B (another owner) answers `409 SLUG_TAKEN`; `/p/<name>` opens page A; a reserved name answers `400 SLUG_RESERVED`.
- [ ] Private page: 404 when signed out, visible to the owner. Scheduled and ended pages: friendly not-available screen, `noindex`, ended page with an https link redirects.
- [ ] Embed: a page with listed origins loads in an iframe from a listed site and is refused from another; a deploy-preview check of the middleware self-fetch.
- [ ] Draft: autosave, reload, restore; edit the page from a second tab then save the first: `409 DRAFT_CONFLICT`. Versions: 21st save keeps 20.
- [ ] Events: open a published page, check rows in `landing_page_interactions` (no IP, no form values); Insights panel shows per-visit numbers; Do Not Track sends nothing; a browser cannot send `lead`.
- [ ] Lead: submit twice with the same `submissionId`: one row. Same e-mail, new submission: two rows, second flagged. Attribution has no URL or query string.
- [ ] Variant: two contacts of one page see different approved content; the generic link and view-source of another contact's link show none of it.
- [ ] Public HTML and `/api/landing-pages/*` public responses contain no `businessProfile`, `imports`, owner id or contact e-mail.
- [ ] `npm run lint`, `npm run build`, `npx vitest run src/apps/video-pages src/lib/landingPages`, `npm run check:video-pages-manifest` all pass.

## 13. E2E harness (`scripts/e2e-video-pages`)

`bash scripts/e2e-video-pages/run.sh` (or `npm run e2e:video-pages`; about 3 minutes, mostly the first Next.js compile; port 3111, override with `PORT`). It starts a stand-in Supabase REST server (`fake-supabase.cjs`) seeded by `seed.mjs`, copies the `harness-*.tsx` pages into `app/harness-e2e*` (dev-only pages that mount signed-in-only panels with a fixed owner) and removes them afterwards, runs `next dev` with dummy Clerk keys and signed-out cookies, then the specs: `public`, `enhancements`, `library`, `interactive` (needs `ffmpeg`), the per-feature specs `features-discovery`, `-profile-persist`, `-editor`, `-interactive`, `-publish`, `-analytics`, `-drafts`, `-events`, `-variants`, `-variant-authoring`, and `studio.cjs`. The server logic under test is the real `src/lib/landingPages/server/*.js` running against `memdb.cjs`, an in-memory query builder, so it exercises the real code paths but **not** real Supabase, RLS, SQL functions, unique indexes or Clerk. Results are written to `E2E_OUT`; `scripts/video-pages-browser-report.mjs` turns them into `BROWSER_TEST_REPORT.md`. `studio.cjs` has stale selectors (known, documented in the harness README). To port: copy the folder, adapt `seed.mjs` and the route list, and expect to re-point selectors at the target's studio shell.

## 14. Rollback

See `DEPLOYMENT_AND_ROLLBACK.md`. In short: revert the merge; new `config` keys (`publish`, `imports`, `businessProfile`, `profileRevision`, `qualification`, ...) are ignored by older code; migrations are additive and can stay in place.

## 15. Not modified

`remix-new-editor` was not modified, cloned into, or deployed to by this work. No duplicate discovery worker was created. Everything above is a plan to be executed after OpenHiggsBolt is reviewed.


---

## 16. Outreach phase (added 2026-12-13): profiles, approvals, thumbnails, pages, bulk, engagement

**Status: not ported.** `remix-new-editor` was not read, modified, cloned into or deployed to by this phase. Nothing here has been verified in production; see `docs/outreach/KNOWN_LIMITATIONS.md` and `docs/video-outreach/FEATURE_MATRIX.md` (per-item verification state) before promising anything.

### 16.1 Ports are rebuilds, not copies

`remix-new-editor` is a **Vite** app (not Next.js). The Outreach studio code under `apps/video-outreach/src` is plain JavaScript and maps by path (table in [`../video-outreach/REMIX_NEW_EDITOR_PORT_GUIDE.md`](../video-outreach/REMIX_NEW_EDITOR_PORT_GUIDE.md): `apps/video-outreach/src/lib/outreach/*` becomes `src/lib/outreach/*`), but everything that touches the host is different: no `app/` routes (routes live under `netlify/functions/_personalization/`), different auth wiring, a different `draft.js`, and its own router and studio catalog. Treat each item as a rebuild against the target's structure and re-run its tests there. Two items cannot be copied at all: the Video Pages screens (`src/apps/video-pages/*`, `src/lib/landingPages/*`) and the Supabase-backed pieces must be matched to whatever the target already has.

**`remix-new-editor` has no Scrapling worker.** The shared website reader is deployed once from OpenHiggsBolt (`services/scrapling-worker/` is canonical) and the target only calls it through `BEAM_DISCOVERY_URL` and `BEAM_DISCOVERY_SECRET`. Do not copy or fork the worker, and do not create a second one. The target must hold the same secret value as the worker (a mismatch is the known failure, see `docs/outreach/SHARED_BACKEND_VERIFICATION.md`).

### 16.2 Canonical commits

Source: OpenHiggsBolt, branch `ccr-1c391769-xzdge2`, tip `a72ffd17a1ee9970bca09c295b4f033f69623e88` at the time of writing (documentation edited afterwards is not in the counts). Port from the tip, and re-run `git log` first: other changes may land after this page.

| Commit | What |
|---|---|
| `2fe06c4fda51db73b851c20a44227c0320f34d7b` | Website insights, scripts, messages (copy and export only) |
| `9d0781cf03500ac28d102a5e9d57506af40dc30b` | Profiles, duplicate checks, approvals; migration `20261211090000_outreach_reviews.sql` |
| `a0a79494bf26f3fd4df9c05c75b86c70db30fba5` | Per-prospect pages, bulk, engagement, template matching, Create-from; reserved link name `video-outreach-app` |
| `c331e3b145f1a82099ae39379748650ef1bfcf9d` | Thumbnails, face framing, website backgrounds, per-prospect video overlays |
| `a72ffd17a1ee9970bca09c295b4f033f69623e88` | Personal page per prospect (draft), bulk buttons, page-visit events; migration `20261213000000_outreach_prospect_page_link.sql` |
| `08ec62753f4e29d659972bccde632606d7cccc4b` | (Shared, just before) worker profile mapping, complete-profile request, paid fallback opt-in, cancel reaches worker |

### 16.3 Changed files (`git diff --name-status 2fe06c4fd^ HEAD`, 115 files, +8,647 / -106)

A = added, M = modified.

**Outreach components (apps/video-outreach/src/components) (11)**

```
M apps/video-outreach/src/components/OutreachStudio.js
M apps/video-outreach/src/components/modals/RecorderModal.jsx
A apps/video-outreach/src/components/outreach/BulkAndPages.js
A apps/video-outreach/src/components/outreach/CampaignInsights.js
A apps/video-outreach/src/components/outreach/PersonalPages.js
A apps/video-outreach/src/components/outreach/PersonalizedPanel.js
M apps/video-outreach/src/components/outreach/ResearchPanel.js
A apps/video-outreach/src/components/outreach/ReviewPanel.js
M apps/video-outreach/src/components/outreach/ThumbnailDesigner.js
A apps/video-outreach/src/components/outreach/ThumbnailLayoutsPane.js
A apps/video-outreach/src/components/outreach/WebsiteInsights.js
```

**Outreach logic (apps/video-outreach/src/lib/outreach) (12)**

```
A apps/video-outreach/src/lib/outreach/bulkCampaign.js
A apps/video-outreach/src/lib/outreach/bulkDriver.js
A apps/video-outreach/src/lib/outreach/bulkSteps.js
M apps/video-outreach/src/lib/outreach/draft.js
A apps/video-outreach/src/lib/outreach/engagement.js
A apps/video-outreach/src/lib/outreach/experience.js
A apps/video-outreach/src/lib/outreach/followUpText.js
A apps/video-outreach/src/lib/outreach/hostBridge.js
A apps/video-outreach/src/lib/outreach/personalPage.js
A apps/video-outreach/src/lib/outreach/prospectPage.js
A apps/video-outreach/src/lib/outreach/siteLayouts.js
M apps/video-outreach/src/lib/outreach/thumbnail.js
```

**Research additions (apps/video-outreach/src/lib/outreach/research) (8)**

```
A apps/video-outreach/src/lib/outreach/research/exportItems.js
A apps/video-outreach/src/lib/outreach/research/facts.js
A apps/video-outreach/src/lib/outreach/research/itemShape.js
A apps/video-outreach/src/lib/outreach/research/messagePack.js
M apps/video-outreach/src/lib/outreach/research/profile.js
A apps/video-outreach/src/lib/outreach/research/scriptPrep.js
A apps/video-outreach/src/lib/outreach/research/siteObservations.js
A apps/video-outreach/src/lib/outreach/research/siteOpportunities.js
```

**Profiles, duplicates, approvals (apps/video-outreach/src/lib/outreach/review) (8)**

```
A apps/video-outreach/src/lib/outreach/review/approvals.js
A apps/video-outreach/src/lib/outreach/review/business.js
A apps/video-outreach/src/lib/outreach/review/dedupe.js
A apps/video-outreach/src/lib/outreach/review/merge.js
A apps/video-outreach/src/lib/outreach/review/registry.js
A apps/video-outreach/src/lib/outreach/review/remote.js
A apps/video-outreach/src/lib/outreach/review/savedBusiness.js
A apps/video-outreach/src/lib/outreach/review/sync.js
```

**Thumbnails (apps/video-outreach/src/lib/outreach/thumb) (15)**

```
A apps/video-outreach/src/lib/outreach/thumb/bulk.js
A apps/video-outreach/src/lib/outreach/thumb/bulk.worker.js
A apps/video-outreach/src/lib/outreach/thumb/compose.js
A apps/video-outreach/src/lib/outreach/thumb/cropMath.js
A apps/video-outreach/src/lib/outreach/thumb/fitText.js
A apps/video-outreach/src/lib/outreach/thumb/fontLoader.js
A apps/video-outreach/src/lib/outreach/thumb/fonts.js
A apps/video-outreach/src/lib/outreach/thumb/layouts.js
A apps/video-outreach/src/lib/outreach/thumb/link.js
A apps/video-outreach/src/lib/outreach/thumb/plan.js
A apps/video-outreach/src/lib/outreach/thumb/quality.js
A apps/video-outreach/src/lib/outreach/thumb/render.js
A apps/video-outreach/src/lib/outreach/thumb/settings.js
A apps/video-outreach/src/lib/outreach/thumb/studioBridge.js
A apps/video-outreach/src/lib/outreach/thumb/variants.js
```

**Recorder (apps/video-outreach/src/lib/recorder) (3)**

```
M apps/video-outreach/src/lib/recorder/effects.js
A apps/video-outreach/src/lib/recorder/faceFrame.js
A apps/video-outreach/src/lib/recorder/mediapipeAssets.js
```

**Docs and samples (5)**

```
M docs/marketing/video-pages/FEATURE_MANIFEST.json
A docs/outreach/BULK_BENCHMARK.md
A docs/outreach/samples/personalized-thumbnails-standin.png
M docs/video-pages/COMPLETE_FEATURE_INVENTORY.md
M docs/video-pages/FEATURE_MATRIX.md
```

**Scripts (2)**

```
A scripts/outreach-bulk-benchmark.mjs
M scripts/video-pages-features.mjs
```

**Host bridge (src/lib/outreach, src/shared/profileBridge, src/apps/video-outreach) (5)**

```
M src/apps/video-outreach/VideoOutreachStudio.tsx
A src/lib/outreach/personalPageHost.ts
M src/lib/outreach/profileContext.ts
A src/shared/profileBridge/__tests__/workerFactsBridge.test.ts
M src/shared/profileBridge/profileBridge.ts
```

**Video Pages screens (src/apps/video-pages) (4)**

```
M src/apps/video-pages/BusinessProfileReview.tsx
A src/apps/video-pages/CreateFromPanel.tsx
M src/apps/video-pages/LandingPagePickerModal.tsx
A src/apps/video-pages/__tests__/workerFactsReview.test.tsx
```

**Video Pages shared logic and tests (src/lib/landingPages) (11)**

```
A src/lib/landingPages/__tests__/createFrom.test.js
M src/lib/landingPages/__tests__/savedProfile.test.jsx
A src/lib/landingPages/__tests__/templateMatch.test.js
A src/lib/landingPages/__tests__/workerFactsPersist.test.js
M src/lib/landingPages/api.js
M src/lib/landingPages/enhance/brand.js
M src/lib/landingPages/enhance/businessProfile.js
A src/lib/landingPages/enhance/createFrom.js
M src/lib/landingPages/enhance/publishing.js
M src/lib/landingPages/enhance/savedProfile.js
A src/lib/landingPages/enhance/templateMatch.js
```

**Migrations (supabase/migrations) (4)**

```
M supabase/migrations/20261210000000_landing_page_publish.sql
M supabase/migrations/20261210130000_landing_page_slug_reserved_studios.sql
A supabase/migrations/20261211090000_outreach_reviews.sql
A supabase/migrations/20261213000000_outreach_prospect_page_link.sql
```

**Tests (tests/outreach) (27)**

```
A tests/outreach/bulk/bulkCampaign.vitest.test.ts
A tests/outreach/bulk/bulkDriver.vitest.test.ts
A tests/outreach/bulk/bulkSteps.vitest.test.ts
A tests/outreach/bulk/campaignInsights.vitest.test.ts
A tests/outreach/bulk/engagement.vitest.test.ts
A tests/outreach/bulk/insightsWiring.vitest.test.ts
A tests/outreach/bulk/noPaidNoSend.vitest.test.ts
A tests/outreach/bulk/personalPage.vitest.test.ts
A tests/outreach/bulk/personalPageHost.vitest.test.ts
A tests/outreach/bulk/prospectPage.vitest.test.ts
A tests/outreach/faceFrame.vitest.test.ts
A tests/outreach/recorder-effects-frame.vitest.test.ts
A tests/outreach/research/noautosend.vitest.test.ts
A tests/outreach/research/scriptmessages.vitest.test.ts
A tests/outreach/research/siteinsights.vitest.test.ts
A tests/outreach/research/websiteinsights.vitest.test.tsx
A tests/outreach/review/approvals.vitest.test.ts
A tests/outreach/review/dedupe.vitest.test.ts
A tests/outreach/review/merge.vitest.test.ts
A tests/outreach/review/panel.vitest.test.ts
A tests/outreach/review/saved.vitest.test.ts
A tests/outreach/review/sync.vitest.test.ts
A tests/outreach/site-experience.vitest.test.ts
A tests/outreach/thumb-bridge.vitest.test.ts
A tests/outreach/thumb-compose-bulk.vitest.test.ts
A tests/outreach/thumb-fonts-plan.vitest.test.ts
A tests/outreach/thumb-math.vitest.test.ts
```

`git diff --stat 08ec62753^ HEAD` (which also includes the shared discovery commit) is 124 files, +9,254 / -168. The shared commit adds `netlify/functions/_personalizationAssets.js`, `netlify/functions/personalizer-api.js` and `netlify/functions/__tests__/personalization-assets-paid-fallback.test.js`, which the target has under its own `netlify/functions/` layout: compare, do not copy.

### 16.4 API contracts

No new HTTP route was added in this phase (`git diff --name-only 08ec62753^ HEAD -- app` is empty). What changed on the wire:

- `POST /api/personalization/discover-assets` (existing): Video Pages and Outreach now send `depth: "complete_profile"` for every scope, with `maxPages` 4 (quick) or 5 (deep); a complete read sends no `maxPages`. The worker returns a business profile only for this depth. Poll `GET /api/personalization/discover-assets/status?jobId=...` every 2 seconds (the worker forgets idle jobs after about 10 seconds).
- `POST /api/personalization/discover-assets/cancel` (existing): the client now calls it with `{ jobId }` when a person cancels, fire-and-forget with `keepalive`. The route must be owner-scoped (another user's job id answers 404).
- `POST /api/personalizer/discover-assets` (Netlify function): optional `allowPaidFallback`. Only the boolean `true` opts in. The paid provider also needs `FIRECRAWL_API_KEY`, runs last, and only when fewer than 3 pictures were found. The cache key gains `|paid` when opted in.
- Existing `POST /api/outreach/site-shot` is unchanged here (its optional same-site `page` was added in an earlier phase).
- Supabase tables, written through the Clerk token on `anon`/`authenticated`: `outreach_business_profiles` (one row per business per account, keyed `d:<domain>` or `n:<name>|<address>`), `outreach_prospect_reviews` (one row per prospect per campaign), both with a `rev` guard that rejects a non-increasing revision with error `40001` ("stale revision"); and five nullable columns on `outreach_prospects`: `page_id`, `page_contact_id`, `page_url`, `page_status` (`draft`, `approved`, `published`), `page_updated_at`.
- Host contract used by the studio (`apps/video-outreach/src/lib/outreach/hostBridge.js`, `src/lib/outreach/personalPageHost.ts`): the host exposes a "create a draft personal page from approved facts" call and a "read page interaction events" call. The studio treats both as optional and shows "not available yet" without them. The target must implement them against its own Video Pages, or leave them off.

### 16.5 Migrations (both unapplied; apply BEFORE the code that needs them)

| File | Adds | Needed by | Without it |
|---|---|---|---|
| `supabase/migrations/20261211090000_outreach_reviews.sql` | tables `outreach_business_profiles`, `outreach_prospect_reviews`, function `outreach_rev_guard`, two triggers, owner-only policies | VO-P16 account sync of approvals | The studio keeps approvals on the device and says "Not synced yet" |
| `supabase/migrations/20261213000000_outreach_prospect_page_link.sql` | 5 columns, a check constraint and a partial index on `outreach_prospects` | VO-L17 page link on the prospect | The prospect saves without the columns; the link stays in the browser draft |

Requirements: `outreach_prospects` must already exist (its own migration predates these); the owner convention is `clerk_user_id` = JWT `sub`, the same as `20261118130000_outreach_watch_alerts.sql`; the file 2 constraint requires https page urls. Both are idempotent. Rollback SQL: `docs/outreach/ROLLBACK.md` (file 1's is in its header; file 2's was written for that page and is untested). The reserved link-name list in the Video Pages migrations was edited to add `video-outreach-app`; the **target's** list must be recomputed from the target's own routes (section 6.1), not copied.

### 16.6 Dependencies

**None added.** `git diff 08ec62753^ HEAD -- package.json package-lock.json apps/video-outreach/package.json` is empty. The target must already have what this phase imports: `@mediapipe/tasks-vision` (face framing reuses the recorder's segmenter; `mediapipeAssets.js` uses Vite `?url` imports, which suit the target), and every `@fontsource` / `@fontsource-variable` package named in `apps/video-outreach/src/lib/outreach/thumb/fontLoader.js` (24 packages: caveat, dm-sans, figtree, fraunces, fredoka, inter, lexend, lora, manrope, montserrat, newsreader, nunito, onest, outfit, playfair-display, plus-jakarta-sans, space-grotesk, work-sans, anton, archivo-black, bebas-neue, dm-serif-display, permanent-marker, poppins). Check the target's `package.json` for each before porting the Layouts tab; a missing one needs adding there, so confirm licences are open (SIL OFL) first.

### 16.7 Tests

In OpenHiggsBolt: `tests/outreach/` (review 6 files, bulk 10, research additions 4, thumbnails 4, face framing 2, site experience 1, plus the older research tests), `src/lib/landingPages/__tests__/{createFrom,templateMatch,workerFactsPersist,workerProfileMapping}.test.js`, `src/shared/profileBridge/__tests__/workerFactsBridge.test.ts`, `src/apps/video-pages/__tests__/workerFactsReview.test.tsx`. One run on 2026-12-13 of those suites: 65 files, 720 tests, all passed. Fixture: `src/lib/landingPages/__tests__/fixtures/beamWorkerComplete.json` (shaped like the extractor's output; not a live capture). Command:

```bash
npx vitest run tests/outreach src/lib/landingPages src/apps/video-pages src/shared/profileBridge
node scripts/video-outreach-matrix.mjs --check
node scripts/video-pages-features.mjs --check
npm run lint && npm run build
```

Record the target's pre-existing failures before porting so they are not blamed on the port. Simulated timing only: `docs/outreach/BULK_BENCHMARK.md` (`node scripts/outreach-bulk-benchmark.mjs`).

### 16.8 Deployment steps (in order, on staging first)

1. Confirm the shared worker is deployed from OpenHiggsBolt and that `BEAM_DISCOVERY_URL` and `BEAM_DISCOVERY_SECRET` in the target match it. Run one deep read of a public site and expect a review screen, not "could not read that website".
2. Apply the migrations the chosen features need (16.5) to a **staging** database first; confirm RLS with a second account.
3. Rebuild the studio pieces in dependency order (16.3 groups: `review/`, `research/` additions, `thumb/`, Outreach logic, components, recorder), merging the target's `draft.js`, `OutreachStudio.js` and `ResearchPanel.js` instead of replacing them. Add the studio's guide under `src/data/askKb/` and run `npm run docs:studios` and `npm run check:docs`, as the target's PR rules require.
4. Implement or deliberately omit the two host calls (16.4).
5. Run the tests (16.7), then lint and build, then open a pull request against the target's `develop` branch.
6. After a preview deploy, run a real-browser pass with a signed-in QA account and save the results in the repository; only then change any row's verification state.
7. If the worker's structured-fact extractor (`structured_facts.py`) is to be used, redeploy the worker from OpenHiggsBolt and confirm a real site returns the fields; until then VO-O06, O07, O11, O12, O13 stay `deployment-blocked`.

### 16.9 Do not port as complete

Anything marked `implemented-not-runtime-verified` is code with simulated tests. Do not advertise it as live in the target. `production-verified` is currently zero rows.
