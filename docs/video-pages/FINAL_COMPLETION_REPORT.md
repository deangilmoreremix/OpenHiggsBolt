# Video Pages enhancements: final completion report

Anything not backed by evidence in this repository is marked **unverified** or **pending**. Nothing here claims production success: no production deployment was made, and `remix-new-editor` was not modified.

## 1. Canonical commit and base

| | |
|---|---|
| Repository / branch | OpenHiggsBolt, `ccr-1c391769-xzdge2` |
| Base SHA | `0596b2eaadb7d562524f6063026929e40af57f68` (`origin/main`) |
| Final SHA (at this report) | `36d0fbc446f36eb6d23b92dc704364487329b3f0` (`36d0fbc44`) |
| Commits ahead of base | 33 (32 plus the merge of `origin/main`, `ac420f5f1`) |
| Files changed | 209, +28,275 / -175 (`git diff --stat origin/main...HEAD`) |
| Branch scope check | `node scripts/check-branch-scope.mjs`: "OK: 0 files changed that the branch never touched (limit 20)" |
| Pull request | not opened by this work; unauthorised production rollout: none |

Documentation edited after `36d0fbc44` (these reports, the README section, marketing drafts) is not in that file count.

## 2. Status of all 134 features

Source: `docs/marketing/video-pages/FEATURE_MANIFEST.json` (matrix: [FEATURE_MATRIX.md](FEATURE_MATRIX.md), inventory: [COMPLETE_FEATURE_INVENTORY.md](COMPLETE_FEATURE_INVENTORY.md)). `npm run check:video-pages-manifest` reports "manifest ok" with these counts.

| Status | Count | Meaning |
|---|---|---|
| implemented | 56 | UI, logic and tests exist |
| existing | 12 | shipped before this work; regression-tested |
| partial | 54 | part is not built or was waiting on server wiring |
| depends | 0 | (discovery rows moved after live verification, see KNOWN_LIMITATIONS.md) |
| not built | 0 | |
| **advertisable** (in a real browser and implemented/existing) | **53** | the only features marketing may call available |

| Area | Total | Implemented | Existing | Partial | Depends | Advertisable |
|---|---|---|---|---|---|---|
| Discovery | 12 | 0 | 0 | 1 | 11 | 0 |
| Website to page | 10 | 4 | 0 | 5 | 1 | 4 |
| Brand | 10 | 8 | 0 | 2 | 0 | 6 |
| Editor | 12 | 4 | 3 | 5 | 0 | 7 |
| Personalization | 12 | 1 | 3 | 8 | 0 | 4 |
| Interactive video | 12 | 11 | 1 | 0 | 0 | 9 |
| Leads | 12 | 7 | 2 | 3 | 0 | 6 |
| Sales | 10 | 6 | 0 | 4 | 0 | 6 |
| Analytics | 14 | 2 | 2 | 10 | 0 | 1 |
| Publishing | 11 | 0 | 0 | 11 | 0 | 0 |
| Campaigns | 10 | 8 | 0 | 2 | 0 | 5 |
| Performance | 9 | 5 | 1 | 3 | 0 | 5 |

**Important:** these figures were generated on 2026-12-09 at 16:54 UTC, before the final server commits. The matrix source still calls drafts, versions, publish enforcement, events, de-duplication, attribution and variants "deferred" even though routes, tables and tests for them now exist (see [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md) section 1). **The statuses of those items have not been re-evaluated**, so the partial count is likely to fall once the matrix source is updated and the files are regenerated with a passing real-browser run. Until then this page does not claim them as available.

## 3. Enhanced existing features

Existing Video Pages behaviour (designs, editor, personal links, lead form with signed webhooks, heat maps, publish and embed) was kept and extended:

- **Page editor:** section visibility by device, personal link, field or date; image focus, fit and ratio; quality and accessibility checks; draft recovery; version history; publish settings; business-profile panel (all in the existing Puck editor, not a replacement).
- **Public page (`/p/<key>`):** by page id or by a custom link name; visibility, schedule and expiry decided on the server for each request; SEO and social metadata from saved settings; embed origins as `frame-ancestors`; hidden sections removed before the page is sent; per-contact approved variants; skip link and `main` landmark; anonymous per-visit events honouring Do Not Track and Global Privacy Control.
- **Personal links / Contacts tab:** per-contact variant authoring and render; campaign readiness, batch progress, retry, export; formula-safe CSV.
- **Leads:** conditional and multi-step forms, qualification, rule-based scoring; idempotent submission, attribution stored, repeat e-mail flagged in the Leads list.
- **Analytics:** funnel, observations, per-visit events table and Insights panel (totals only when the events table is missing).
- **Interactive video:** timed buttons, hotspots, chapters, end screen, timed form, branching, playlists, speed, picture-in-picture, inside the existing viewer.

## 4. Completely new features

- **Create from website** in the picker: review of discovered facts, rights approval, reviewable page patch applied as one undoable change, three recommended designs, brand colours, fonts, logo; Refresh from website; the reviewed business profile saved with the page (`config.businessProfile`, private).
- **Quality gate** (editor and server): critical issues block publishing; `PUBLISH_BLOCKED` with issues.
- **Server-backed publishing:** unique custom link names, SEO, scheduling, expiry with fallback link, private/unlisted visibility, embed origins, QR code.
- **Server drafts and the last 20 versions** per page, owner-only.
- **Saved sections, "My templates" and proposal acceptance** (kept in the browser).
- **Sales blocks:** pricing packages, checkout buttons on allow-listed hosts, savings calculator, countdown.
- **Campaign preparation** in the Personal links tab.
- **Per-contact variants** approved by the owner and applied on the server.

Which of these are advertisable is decided only by `FEATURE_MANIFEST.json`.

## 4a. Changed-file inventory

209 files. Summary by area (full list with A/M status in [REMIX_NEW_EDITOR_PORT_GUIDE.md](REMIX_NEW_EDITOR_PORT_GUIDE.md) section 2):

| Area | Files |
|---|---|
| Database migrations | 3 |
| API routes (`app/api/landing-pages`) | 9 |
| Public page (`app/p/[slug]`) | 3 |
| Middleware, CSP, `package.json` | 3 |
| Server data layer | 13 |
| Shared pure logic (`enhance/`) | 16 |
| Page renderer / Puck config | 12 |
| Client helpers and templates | 4 |
| Studio UI (`src/apps/video-pages`) | 21 |
| Styles | 3 |
| Unit and route tests | 27 |
| Component tests | 10 |
| E2E harness | 26 |
| Generators (`scripts/`) | 2 |
| Documentation | 27 |
| Screenshots | 29 |
| `README.md` | 1 |

Dependencies: none added. New environment variables: none. Migrations: three, already applied to the production Supabase project (plus a constraint-only change for the reserved link names), additive and idempotent. Feature flags: none exist.

## 5. Test results

**Unit, route and component tests.** One run of `npx vitest run src/apps/video-pages src/lib/landingPages` while writing this report: 59 test files, 2,160 tests, **2,159 passed, 1 failed**. The failure is "reserved words match the real routes": it found the temporary dev-only folders `app/harness-e2e` and `app/harness-e2e-library` (created by an e2e run that was in progress at the time) and treated them as top-level routes. It was not re-run in a clean tree, so treat the result as "one failing test, cause identified, fix not re-verified". The tests use an in-memory stand-in database, not Supabase.

**Real-browser results** (from the generated [BROWSER_TEST_REPORT.md](BROWSER_TEST_REPORT.md), generated 16:54 UTC, Chromium at 1500, 768 and 390 px, stand-in backend, signed-out test session):

- 697 of 697 checks passed across five saved result files (discovery, editor, interactive, publish, analytics). One dev-server compile-timeout check is excluded by the report script.
- Of 134 features: 80 browser-tested, 45 tested in part, 9 not testable in a browser (the report header's "Failing: 1, Not covered: 1" are word matches inside notes, not failures).
- **Not in the report:** results of `features-drafts`, `features-events`, `features-variants`, `features-variant-authoring` and `features-profile-persist` (specs exist and run in `run.sh`; results are not saved in `docs/video-pages/browser-results/`). **Unverified in the committed evidence.**
- The report notes describing server enforcement as missing are out of date.

**Not run for this report:** lint, build, the browser suite, any production check.

## 6. Screenshots

All under `docs/marketing/video-pages/screenshots/`, captured against the stand-in backend with a generated test clip (not production, not a signed-in session):

`picker-desktop.png`, `picker-mobile.png`, `website-review-desktop.png`, `website-review-mobile.png`, `editor-business-profile-desktop.png`, `editor-publish-desktop.png`, `editor-quality-desktop.png`, `editor-quality-tablet.png`, `editor-quality-mobile.png`, `interactive-desktop.png`, `interactive-end-desktop.png`, `interactive-mobile.png`, `proposal-accepted-desktop.png`, `proposal-accepted-mobile.png`, `saved-sections-templates-panel-test-page.png`.

Full-size set in `screenshots/full/`: `01-my-video-pages-list.png`, `02-video-pages-modal-picker.png`, `03-video-pages-modal-video-chosen.png`, `04-create-from-website-form.png`, `05-create-from-website-review.png`, `06-create-from-website-review-approved.png`, `07-create-from-website-recommended-designs.png`, `08-editor-design-tab.png`, `09-editor-business-profile-review.png`, `10-editor-business-profile-saved-proposals.png`, `11-editor-all-panels-open.png`, `12-tab-personal-links-campaign.png`, `13-tab-leads-scoring.png`, `14-tab-analytics-insights.png`.

No screenshots exist yet for server-side behaviours (a claimed link name, a scheduled or ended page, per-visit Insights, two contacts' variants).

## 7. Demonstration videos

**Pending: produced by the recording task.** No screen recording of any enhancement has been made; no file paths are listed because none exist.

## 8. Performance benchmarks

**Pending.** No page-load, layout-shift, bundle-size, interaction-response or discovery timing has been measured on a repeatable set. `enhance/performance.js` measures the editor page in the user's browser and is not a benchmark. No baseline or improvement is claimed.

## 9. Shared-backend verification

- **Verified (from the repository):** the branch contains a merge of `origin/main` (`ac420f5f1`), and `main` includes the deployed shared discovery integration (`/api/personalization/discover-assets` and `.../status`, documented in `README.md`). This work added no discovery worker and no duplicate service; the picker calls the existing routes.
- **Unverified / pending:** live calls to the shared discovery service from this work, discovery results for a permitted real website, cache reuse, scale-to-zero and idle billing of the shared service, per-user quotas and cost. The browser tests used mocked discovery answers.

## 10. README and marketing changes

- `README.md`: only the "Video Pages" section under Studio Deep Dives was rewritten to describe what is now server-backed, with pointers to these documents. No other README content was changed.
- `docs/features/studio/video-pages.md` is unchanged by this pass.
- Marketing drafts in `docs/marketing/video-pages/` (`FEATURE_CARDS.md`, `LANDING_PAGE_CONTENT.md`, `SALES_PAGE_CONTENT.md`, `USE_CASES.md`, `FAQ.md`, `ROI_AND_TIME_SAVINGS.md`, `PRODUCT_DEMONSTRATIONS.md`) were brought in step with `FEATURE_MANIFEST.json`: only the 53 advertisable features are written as available; everything else is omitted or marked "coming". They remain **drafts, not published**; no live marketing page was changed. `ROI_AND_TIME_SAVINGS.md` still holds no measured figure.

## 11. Known limitations

See [KNOWN_LIMITATIONS.md](KNOWN_LIMITATIONS.md). The main ones: nothing verified on production; no real Clerk sign-in, real database RLS or SQL tests, or Netlify deploy; live discovery and discovery at scale unverified; the generated documents predate the server work; libraries are per browser; no feature flags.

## 12. Remaining blockers before a release

1. Update `scripts/video-pages-features.mjs` for the server work, save the newer specs' browser results, regenerate the manifest, matrix, inventory and browser report (not hand-edited).
2. Run `npm run lint` and `npm run build` and fix any failure; re-run the unit tests with no e2e folders present.
3. Check on a Netlify deploy preview: the middleware self-fetch, `x-pathname`, no public caching of `/p/*`.
4. Signed-in QA-account verification of owner routes (publish gate, link claim, drafts, versions, events, variants) against the real database, since RLS and SQL functions have not been exercised by tests.
5. Confirm which branch Netlify builds for production; this repository's own procedure (`RELEASE_PROCEDURE.md`) requires a preview, smoke tests and explicit human approval.
6. Live discovery check on a permitted website; demonstrations and benchmarks; a schedule for pruning visit events.

## 13. Rollback instructions

See [DEPLOYMENT_AND_ROLLBACK.md](DEPLOYMENT_AND_ROLLBACK.md). Short form: roll back the Netlify deploy (previous deploy ID) and revert the merge; new config keys are ignored by older code; the migrations are additive and may stay; rollback SQL for each migration is in the port guide section 6.2 and the migration headers.

## 14. Port to remix-new-editor

Not started, by instruction. [REMIX_NEW_EDITOR_PORT_GUIDE.md](REMIX_NEW_EDITOR_PORT_GUIDE.md) holds the canonical commit, contracts, migration order, the reserved-link-name recomputation the target app needs, tests, Netlify notes and a verification checklist.


## Update 2026-12-10: live discovery
Production discovery (`go.smartvid.app` to the shared Beam worker) was verified: python.org (10 pictures, 16 pages) and example.com completed, and the Video Pages "Create from website" screen reached review against it (10/10 checks, `docs/video-pages/browser-results/results-discovery-live.json`, screenshot `docs/marketing/video-pages/screenshots/full/15-live-create-from-website-python-org.png`). Counts are now implemented 61, existing 12, partial 61, depends 0. Open: business text facts from a real small-business site, the complete-profile scope, and a friendlier message for sites that block crawlers.


## Update 2026-12-13: Outreach and shared-discovery phase

Dated 2026-12-13, branch tip `a72ffd17a` (`ccr-1c391769-xzdge2`). This section covers the work after `08ec62753^`. Nothing here claims production success: no deployment was made, no migration was applied, no production service was called, and `remix-new-editor` was not touched. Where the repository holds no evidence, the item is marked not verified.

**Scope (commits):** `08ec62753` (discovery: worker business profile mapped into Video Pages, complete profile requested, paid fallback needs an opt-in, cancel reaches the worker, VP-022/025/026 demoted), then `2fe06c4fd`, `9d0781cf0`, `a0a79494b`, `c331e3b14`, `a72ffd17a` (Outreach). `git diff --stat 08ec62753^ HEAD`: 124 files, +9,254 / -168. Outreach-only (`2fe06c4fd^..HEAD`): 115 files (90 added, 25 modified), +8,647 / -106. `package.json`, `package-lock.json` and `apps/video-outreach/package.json`: unchanged (no dependency added).

**What was built (all tested in code, none verified in production):** Outreach saved business profiles per prospect, duplicate-business check, per-prospect approvals (device copy; account sync needs a migration), website insights and opportunities, personalised script and message drafts (copy and export only), picture-layout thumbnails with brand-font mapping to open fonts, text and picture fitting, a quality check, bulk and variations, face framing in the recorder, website background layouts, per-prospect video overlay text, a draft personal Video Pages page per prospect, bulk campaigns in stages with cancel/retry/resume, engagement analytics and copy-only follow-ups; and, for Video Pages, Create-from entry points, automatic template matching, the worker-profile mapping and the profile field persistence. Per-item list with ids and states: [../video-outreach/FEATURE_MATRIX.md](../video-outreach/FEATURE_MATRIX.md) (128 rows: the original 104 plus 24 added VO-P13..P18, VO-O15, VO-S13..S15, VO-T10..T14, VO-V15..V17, VO-L16, VO-L17, VO-C17..C20).

**Verification states of the Outreach matrix (generated):** 119 implemented-not-runtime-verified, 2 runtime-verified-standin (VO-T10 and VO-T12, evidence: `docs/outreach/samples/personalized-thumbnails-standin.png`, a stand-in image whose generating script is not committed), 7 deployment-blocked (VO-P16, VO-L17, VO-O06, O07, O11, O12, O13), 0 production-verified, 0 not-built.

**Tests:** one run on 2026-12-13 of `tests/outreach`, `src/lib/landingPages/__tests__/{createFrom,templateMatch,workerFactsPersist,workerProfileMapping}.test.js`, `src/shared/profileBridge` and `workerFactsReview.test.tsx`: 65 files, 720 tests, all passed. This is jsdom and unit evidence only. Lint, build and the browser suites were not run for this report. The bulk benchmark (`docs/outreach/BULK_BENCHMARK.md`) is a simulation of our own bookkeeping, not a measurement of real campaigns.

**Unapplied migrations:** `supabase/migrations/20261211090000_outreach_reviews.sql` (two tables for synced approvals) and `20261213000000_outreach_prospect_page_link.sql` (five columns on `outreach_prospects`). Rollback SQL and the revert commands: [../outreach/ROLLBACK.md](../outreach/ROLLBACK.md). The two already-applied Video Pages migrations had `'video-outreach-app'` added to their reserved link-name list in the repository; this does not change any database, so production's list may lack it and a new migration would be needed.

**Shared discovery backend:** verified live on 2026-12-10 for `example.com` and `python.org` through production (results file `browser-results/results-discovery-live.json`); health and enforced authentication were reported by the operator session without saved output; the earlier secret mismatch is documented as reported history. **Not** seen live: a complete business profile on a real business, deeper scopes, and the worker's FAQ, rating, job, listing and credential fields (worker redeploy unconfirmed); no event or team-member extraction exists; CAPTCHA detection is a heuristic with unmeasured false positives. Details: [../outreach/SHARED_BACKEND_VERIFICATION.md](../outreach/SHARED_BACKEND_VERIFICATION.md).

**Port:** not started. Section 16 of [REMIX_NEW_EDITOR_PORT_GUIDE.md](REMIX_NEW_EDITOR_PORT_GUIDE.md) lists the canonical commits, the changed files, contracts, migrations and deployment steps; remix-new-editor is a Vite app, so each item is a rebuild, and it has no worker of its own (`services/scrapling-worker` here is canonical).

**Documentation changed in this update:** `README.md` (three new sections and one sentence about the matrix), `scripts/video-outreach-matrix.mjs` and its generated outputs, `docs/outreach/{SHARED_BACKEND_VERIFICATION,KNOWN_LIMITATIONS,ROLLBACK}.md`, the port guide, and this report. `docs/video-pages/FEATURE_MATRIX.md` and `scripts/video-pages-features.mjs` were not edited in this update.

**Still open before any release:** apply (or consciously defer) the two migrations on staging; redeploy the worker and see a real business's complete profile; a signed-in real-browser pass for Outreach with saved results (an Outreach harness was being added under `scripts/e2e-outreach/`, untracked, when this was written); a measured, supervised bulk run at 30 prospects before raising the stage; lint and build; a Netlify preview check; explicit human approval to deploy.
