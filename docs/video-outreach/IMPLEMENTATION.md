# Video Outreach research enhancements: implementation

Branch: `feat/video-outreach-scrapling-enhancements`. The per-item status is in [FEATURE_MATRIX.md](FEATURE_MATRIX.md) (generated from `scripts/video-outreach-matrix.mjs`). Read that first: this work does **not** deliver all 104 items. See "What is and is not done" below.

## What was added to the existing studio

Everything lives inside the existing Video Outreach app (`apps/video-outreach`). Nothing was duplicated: the research card is one new section on the existing Prospects step, and the existing writer, thumbnail, website-background and landing-link code was extended rather than replaced.

| Area | File | What it does |
|---|---|---|
| Contract | `src/lib/outreach/research/profile.js` | Normalises the discovery result into a `PublicBusinessProfile`: every fact carries its source page, method and time. Rejects unsafe addresses (`safeUrl`). Cache rules (`cacheSatisfies`, `isFresh`). |
| Identity | `.../research/identity.js` | Which contacts are eligible and which share one business, so one website is read once. Branches are not merged. |
| State | `.../research/state.js` | Per-contact research state, kept apart from generated, sent and watched state. Idempotent start, protected finished states, cancel, resume, retry, approvals, overrides, plan preview. |
| Runner | `.../research/runner.js`, `client.js` | Starts, follows, cancels and resumes jobs through the shared discovery route, 3 at a time, with a cache of the deepest result per business. |
| Store | `.../research/store.js` | Browser cache of public results (`outreach-research-cache-v1`). |
| Ideas | `.../research/opportunities.js` | Pitch ideas that cite the page they came from. Where the scan cannot rule something out the idea says "not checked", never "absent". |
| Text | `.../research/personalize.js` | Script templates, closings, subjects, call-to-action suggestions. Only approved or typed facts are used. A sentence that needs a missing fact is dropped whole. An offer is used only if approved and not expired. |
| Assets | `.../research/recommend.js` | Ranks images for the pitch, logo choices, colour checks. |
| Apply | `.../research/apply.js` | Fills empty contact fields from research (never overwrites), applies a page, home or location background, with undo. |
| Screen | `src/components/outreach/ResearchPanel.js` | The research card. Mounted from `OutreachStudio.js`. |
| Groups | `.../research/segment.js` | Show prospects by approved industry, city or service. |
| Follow-up | `.../research/followup.js` | "Could mention" talking points from approved facts; never changes the measured score. |
| Tokens | `src/lib/outreach/draft.js` | `registerTokenSource` lets approved research fill the same `{{tokens}}` as the greeting, email and thumbnail text. Page-aware website capture keys. |
| Links | `src/lib/outreach/landingPage.js` | Landing links carry approved city and industry. The prospect's own offer is never passed. |
| Capture | `app/api/outreach/site-shot/route.ts` (+ mirror) | Optionally captures one page of the same site; other hosts are refused. |
| Discovery | `app/api/personalization/discover-assets/route.ts` (+ mirror) | Adds `DELETE ?jobId` to cancel. A finished job is never overwritten. |
| Worker | `services/scrapling-worker/*` | Authentication, cancel, and `profile_extract.py` (structured data and page extraction). |

## Rules the code enforces (each has a test)

- A researched value reaches text only after it is approved or typed. Nothing is sent and nothing paid is generated automatically.
- Coverage unknown is not absence.
- Inferred values are labelled as inferred.
- A choice you made survives a refresh but is dropped if the contact's website changes to a different business.
- A shallow scan never satisfies a request for a deeper one.
- The sender's own booking link is never overwritten.
- Untrusted URLs go through `safeUrl`; the page capture refuses a host that is not the contact's own site.

## What is and is not done

Counts are generated, not typed. See FEATURE_MATRIX.md. At this commit: 8 existing and unchanged, 8 enhanced, 68 new, 20 partial, 0 not implemented (104 total).

Nothing is left unbuilt, but 20 items are partial and the matrix says exactly what is missing for each. The main gaps: the landing-page items (L02 to L04, L06 to L09) are built as settings, per-prospect values and safety checks here, while the page that draws them is the watch page in remix-new-editor; the Find My Brand screen and Brand Kit are not changed (B01 to B03); fonts and testimonials are shown but not applied anywhere (B05, B10); pictures are chosen by you, not labelled product or service by the scan (T04, T05, P07, P08).

New in this batch: per-prospect scenes (opening and closing frames, product, service and location showcases, a brand overlay), page settings and reusable saved setups, bulk message and picture preparation, industry scripts, an introduction email, saved brand profiles, a website finder, branch picking, contact details from quick scans, and structured extraction of menu items, jobs, FAQs, listings and credentials in the worker (needs the worker to be redeployed to take effect).

## Verification at this commit

- Tests for this work: 29 files, 267 tests (`tests/outreach/` plus the discover-assets cancel, mirror and site-shot page tests), all passing, and 11 worker tests (`services/scrapling-worker/tests/test_profile_and_auth.py`), all passing. Three other worker tests in `test_security.py` fail with or without this work.
- Full root run: 10,465 passed, 173 failed, 11 skipped (10,649). The same 22 files and 173 tests fail on the unchanged base commit, so there are no regressions from this work.
- `apps/video-outreach` builds (`vite build`).
- Repo lint reports errors in many untouched files; the files changed here add none. `apps/video-outreach` builds.
- Not verified: anything against a real deployed worker, real cost, scale-to-zero, a 100-site benchmark, or screenshots/demos from a running app. See BENCHMARK.md.

## Rollback

All of this is on one branch and is additive. To remove it: revert the merge commit or do not merge. The research card is the only new screen; hiding it requires removing the `research` card from `renderContacts` in `OutreachStudio.js`. Saved drafts keep working because `research` is an optional key (`loadDraft` merges over defaults). The cancel route and worker changes are additive.
