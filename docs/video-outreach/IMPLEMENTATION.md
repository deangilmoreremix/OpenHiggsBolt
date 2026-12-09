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

Counts are generated, not typed. See FEATURE_MATRIX.md. At this commit: 8 existing and unchanged, 8 enhanced, 38 new, 30 partial, 20 not implemented (104 total).

Not implemented: brand personality (B08), multi-scene video, opening and closing frames, product and service showcases and brand overlays (V08 to V13), teleprompter context (S12), brand-colour and product or service image thumbnails (T02, T04, T05), most landing page content blocks (L02 to L04, L06, L08, L11, L13), and two opportunities (O06, O13) that are deliberately not claimed.

## Verification at this commit

- Tests for this work: 16 files, 159 tests (13 under `tests/outreach/research/`, plus `tests/discover-assets-cancel.vitest.test.ts`, `tests/mirror-discover-assets.vitest.test.ts`, `tests/outreach-site-shot-page.vitest.test.ts`), all passing, and 9 worker tests (`services/scrapling-worker/tests/test_profile_and_auth.py`), all passing.
- Full root run: 10,465 passed, 173 failed, 11 skipped (10,649). The same 22 files and 173 tests fail on the unchanged base commit, so there are no regressions from this work.
- `apps/video-outreach` builds (`vite build`).
- Repo lint reports errors in many untouched files. The one `any` cast this work added was removed.
- Not verified: anything against a real deployed worker, real cost, scale-to-zero, a 100-site benchmark, or screenshots/demos from a running app. See BENCHMARK.md.

## Rollback

All of this is on one branch and is additive. To remove it: revert the merge commit or do not merge. The research card is the only new screen; hiding it requires removing the `research` card from `renderContacts` in `OutreachStudio.js`. Saved drafts keep working because `research` is an optional key (`loadDraft` merges over defaults). The cancel route and worker changes are additive.
