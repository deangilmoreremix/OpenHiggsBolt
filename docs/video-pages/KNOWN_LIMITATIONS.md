# Video Pages: known limitations

An honest list, written at branch tip `36d0fbc44`. Sources: the `limitation` fields in `scripts/video-pages-features.mjs` (the matrix source behind `FEATURE_MATRIX.md` and `FEATURE_MANIFEST.json`), `BROWSER_TEST_REPORT.md`, and a read of the code. Where the generated documents and the code disagree, this page says so rather than choosing the more flattering one.

## 1. The generated documents are older than the server work

`FEATURE_MANIFEST.json`, `FEATURE_MATRIX.md`, `COMPLETE_FEATURE_INVENTORY.md`, `BROWSER_TEST_REPORT.md` and `browser-verified.json` were last generated on 2026-12-09 at 16:54 UTC, before the final server commits of the branch (server drafts and versions, publish enforcement, interaction events, lead de-duplication and attribution, per-contact variants, saved business profile). They are produced by `scripts/video-pages-features.mjs` and `scripts/video-pages-browser-report.mjs` and are not hand-edited. Consequences, all still to be fixed by regenerating after the matrix source is updated:

- Many `limitation` fields still say "Needs the deferred server wiring" or "Drafts are kept on this device. A private server-side draft is not built" (VP-035, VP-036, VP-046..053, VP-056, VP-078, VP-079, VP-091..096, VP-098..100, VP-117). The code now has server routes, tables and tests for drafts, versions, events, de-duplication, attribution and variants. Whether each of those items can move to `implemented` is decided by evidence (a passing real-browser run plus the matrix source edit), which this page does not assume.
- `BROWSER_TEST_REPORT.md` notes for VP-044 and VP-105..114 say the server enforcement "is not in the code". It is in the code now (`server/publishGate.js`, `slugs.js`, `publicAccess.js`, migrations). The saved results behind the report are five files (discovery, editor, interactive, publish, analytics). The newer specs `features-drafts`, `features-events`, `features-variants`, `features-variant-authoring` and `features-profile-persist` exist and are part of `run.sh`, but their results are **not saved in `docs/video-pages/browser-results/`**, so the committed report does not cover them.
- The report header line ("Failing: 1. Not covered: 1.") counts the words "FAILED" and "not covered" inside the explanatory notes. The table has 134 rows: 80 browser-tested, 45 tested in part, 9 not testable in a browser, and the saved results are 697 of 697 checks passed (one dev-server compile timeout check is excluded by the report script).
- `docs/marketing/video-pages/browser-verified.json` lists 80 ids; 53 of those are `implemented` or `existing` and therefore `advertisable`.

## 2. What has not been verified

| Not verified | Why | State |
|---|---|---|
| **Production** | Nothing from this branch has been deployed or exercised on smartvid.app / go.smartvid.app. | The three migrations are applied to the production Supabase project (reported, not re-checked here); the code is not deployed. |
| **Real Clerk sign-in** | Every browser run used dummy Clerk keys with signed-out cookies. Owner-only screens and routes were mounted through dev-only harness pages with a fixed owner, or called through the real server functions with a stand-in database. | A signed-in QA-account run on production or a preview has not happened (`AGENTS.md` describes the QA accounts). |
| **Real database behaviour** | The e2e and unit tests run the real `src/lib/landingPages/server/*.js` code against an in-memory stand-in (`memdb.cjs`, `fake-supabase.cjs`, `helpers/fakeLandingDb.js`). Row-level security, the SQL functions (`record_page_interaction`, the owner RPCs), the unique indexes, check constraints and the prune trigger were not exercised by any automated test. | Migration text was reviewed; applying it to production was done by hand. |
| **Netlify deploy** | The middleware `frame-policy` self-fetch (`request origin + /api/landing-pages/frame-policy`, 1.5 s, fails open) and `x-pathname` have only run under `next dev`. | Untested on any Netlify deploy or preview. |
| **Live discovery** ("Create from website", VP-001..013) | Verified live on 2026-12-10 for two public sites through production (`go.smartvid.app`) and the shared Beam worker: python.org returned 10 pictures from 16 pages, example.com completed. The Video Pages screen reached its review step against the live service (10/10 browser checks, `results-discovery-live.json`). NOT yet seen live: business text fields (name, hours, offers), a real small-business site, the complete-profile scope. Sites that block automated access (CAPTCHA) return a generic error by design. | Open for the items above. |
| **Discovery at scale** | No benchmark across business types, no measured accuracy, coverage, cost or worker time. | Pending. |
| **Performance** | No measured page-load, layout-shift, bundle-size or interaction numbers. | Pending; no figure is claimed anywhere. |
| **Demonstration recordings** | None recorded. Screenshots exist (stand-in backend, generated test clip). | Pending the recording task. |
| **Email/booking/payment providers** | No external service was called. Lead-magnet e-mail, confirmed bookings, confirmed purchases need integrations that are not wired. | Not covered. |

## 3. The stand-in-backend caveat

All real-browser evidence in this repository was produced against a stand-in backend: a small fake Supabase REST server, an in-memory query builder and a fixed signed-out test session, with OpenAI and MailerLite mocked in the browser. It proves the UI, the real server logic and the real Next.js routes behave as written for the cases tested. It does not prove production behaviour, RLS, SQL, performance, real Clerk or third-party services. A passing mocked test is not production verification.

Unit and component totals: see the completion report (one run of `npx vitest run src/apps/video-pages src/lib/landingPages`: 2,159 of 2,160 passed; the failure is the reserved-words test reacting to temporary `app/harness-e2e*` folders created by a concurrent e2e run).

## 4. Not built

From the matrix source (`status` partial or implemented-but-not-advertised, with the reason given there):

- **Shared profiles and kits:** profiles are shared through the per-browser saved-clients store only: not across devices or teammates until server storage exists, and the Outreach side was verified through its host bridge with stand-ins (VP-012, still partial); a brand imagery library shared across pages (VP-027) and reusing a brand kit on a new page (VP-031) are not wired. Profiles live on the page and in a per-browser-session cache.
- **Discovery depth:** no scope control in the UI; it always runs a bounded complete-profile read (quick 4 / deep 5 page budget, VP-002). Discovered videos are not checked for rights or playability and are not imported (VP-007). Per-service pictures stay in the saved profile (VP-005).
- **Website-to-page fills what exists:** products, services, galleries, FAQs and offers fill the cards a design already has; they do not add new sections (VP-017..021). Logo variations (VP-024) and website-derived tone suggestions (VP-029) exist as logic with no screen.
- **Libraries are per browser:** saved sections and "My templates" are kept in the signed-in owner's browser, not on the server, and do not follow them to another device (VP-038, VP-039). Their picker tab is covered by component tests only.
- **Sales designs:** the picker has a Page type filter (browser-verified). 33 designs are video sales letters, 3 product demonstrations and 1 a service proposal; no designs were added for these types (VP-081..083, now implemented).
- **Forms and rules:** a personal link hides the name-like boxes it already answers (VP-071, browser-verified); each form can carry up to five after-send rules that choose a thank-you button or https redirect from the typed answers (VP-090); rules do not change the stored lead, the score or send e-mail, and the Puck rules editor itself was not driven in a browser; a lead-magnet e-mail needs an ESP key (VP-074); confirmed bookings need a booking integration (VP-077).
- **A/B testing (VP-103) is built end to end but only verified against the stand-in backend:** arms are set up in the editor, a visitor's arm comes from a random first-party id kept in this browser's `localStorage` (`vp-vid`, never sent, not created with Do Not Track or an opt-out), and the arm is in the page (`data-ab-arm`) before the first view is sent. The test is not seen on a deployed build. Visitors who clear their browser data, use another browser or device, or block storage (they then fall back to a per-visit id) can see a different arm on a later visit. Personal links are never part of a test.
- **Interactive transcript** lives in the legacy template renderer and is not rendered on Puck pages (VP-062). Answers to interactive questions are not stored (VP-064).
- **Sharing assets:** QR and social-image settings exist; branded asset generation does not (VP-114).
- **Campaigns:** the import works from saved customers, not a spreadsheet of businesses (VP-115); cached public profiles are not wired into bulk preparation (VP-116); the video section is not visible in the real editor because `PageEditor` does not pass `videos` to the contacts tab (VP-118); batch resume uses this browser's storage, not a durable server job (VP-122). No cost cap, durable jobs or cancellation across devices exist.
- **Performance:** lazy video loading helpers exist but the player keeps its metadata preload (VP-127); responsive images are opt-in per image and only for hosts that resize (VP-128); reduced-motion support covers the new interactive layer, older design animations are unchanged (VP-133); an `http://` picture is not reported by broken-asset detection (VP-132).
- **Analytics:** version-aware heat-map overlay is not implemented (VP-097); consent and retention policies are limited to Do Not Track, Global Privacy Control, an opt-out key and a 400-day prune function that **nothing schedules** (VP-101).
- **No feature flags.** There is no switch to turn the new server behaviour off in place; rollback is a redeploy (see `DEPLOYMENT_AND_ROLLBACK.md`).
- **Rate limits** are in memory per server instance, not a global quota.
- **`studio.cjs`** was re-run against the current UI (24 of 24 checks passed against the stand-ins), so it is no longer described as stale; like every spec here it runs against stand-ins, not production.
- **Interactive reporting (VP-094, VP-096):** the field-level form report records only the NAME of each box a visitor moved to, stored as `form_start` rows with the component id `ff-<form number>-<box name>` so that no database change is needed. Only forms on the page are covered (the form shown inside the video is counted as started or sent). A cue that opens by itself (a video form) has no click rate. Both reports read the visit-events table and show an empty state until it exists and has such events.

## 5. Features marked partial and why (summary)

The matrix counts at generation time were: implemented 56, existing 12, partial 54, depends 12, not built 0 (134). By reason:

- **Discovery (12):** VP-001 and VP-006 are implemented and verified live for public sites; VP-002..005, 007..011 and VP-013 are partial (the live worker's text facts, a real business site and the complete-profile scope are not yet observed).
- **Partial because the server side was deferred when the matrix was last generated (about 30):** the items listed in section 1. The server pieces now exist in code; the status is unchanged until regenerated with evidence.
- **Partial because a piece is genuinely not built or needs deployment:** after the close-out pass the manifest has 8 partial rows: VP-012 (cross-device store, deployed Outreach), VP-031, VP-035, VP-036, VP-038, VP-039 (each needs a server table and an unapplied migration), VP-044 (needs the unapplied publish migration) and VP-128 (needs an image host that resizes). VP-071, 081..083, 090, 114 and 133 moved to implemented.
- **Implemented or existing but not advertisable (15):** VP-024, 029, 062, 064, 065, 074, 077, 080, 097, 101, 104, 116, 118, 122, 132. They have unit or component tests but a part is not testable in a browser (reasons in `BROWSER_TEST_REPORT.md`) or is not connected to a screen.

## 6. Data and privacy notes an operator should know

- Detail events are retained until pruned; no scheduled prune exists.
- A repeat lead from the same e-mail address is stored and flagged, not merged. This is deliberate (no data is dropped) and differs from the wording in a code comment on the lead route.
- The saved business profile (research, approvals, picture rights, quote permission) is private to the owner; public reads strip it. Third-party pictures and quotes still need the owner's rights confirmation before publishing; the product records the approval, it does not check legal rights.
- Personalised content is applied on the server for that contact's link only and the route is never publicly cached; this was tested with the stand-in backend, not on production.


## Discovery set-up notes (2026-12-10)
- Video Pages previously sent no `depth`, so the shared route used its quick path, which does not use Beam and cannot launch a browser on the hosting platform (`BROWSER_LAUNCH_FAILED`). It now sends `depth: "complete_profile"` with a bounded `maxPages` (quick 4, deep 5), because the worker returns a business profile only for that depth (`deep` returns pictures only). The worker profile is mapped by `enhance/workerProfile.js` and checked on the extractor's real output shape in a unit test; it has not been seen live.
- The Beam worker keeps jobs in memory and idles after 10 seconds. A status poll slower than that loses the job ("Job not found"). The app polls every 2 seconds. A backgrounded browser tab or a very slow connection could still hit this.
- `go.smartvid.app` is served by the Netlify project `marvelous-strudel-a6dc23`; `BEAM_DISCOVERY_URL` and `BEAM_DISCOVERY_SECRET` must be set there and match the Beam secret.
