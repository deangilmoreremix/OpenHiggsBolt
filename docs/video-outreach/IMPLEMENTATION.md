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
| Discovery | `app/api/personalization/discover-assets/*` (unchanged here) | Uses the shared route as it is on `main`, including its own `POST .../cancel`. This work adds no route of its own for discovery. |
| Worker | `services/scrapling-worker/structured_facts.py`, `schemas.py`, `crawler.py` | Adds FAQs, job postings, menu items, listings and credentials from a page's own schema.org data, on top of the worker already on `main` (authentication, cancel, business profile). Needs the worker redeployed. |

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

Nothing is left unbuilt, but 8 items are partial and the matrix says exactly what is missing for each. L02 to L09 are built as settings, per-prospect values and safety checks here, while the page that draws them is the watch page in remix-new-editor. B05 (fonts) is partial because only fonts every computer has can be drawn on a thumbnail; a custom font is shown by name but not used.

New in this batch: per-prospect scenes (opening and closing frames, product, service and location showcases, a brand overlay), page settings and reusable saved setups, bulk message and picture preparation, industry scripts, an introduction email, saved brand profiles, a website finder, branch picking, contact details from quick scans, and structured extraction of menu items, jobs, FAQs, listings and credentials in the worker (needs the worker to be redeployed to take effect).

## Verification at this commit

- Tests for this work: 30 files, 298 tests (`tests/outreach/` plus the discover-assets cancel, mirror and site-shot page tests), all passing, and 4 worker tests for `structured_facts.py` (`services/scrapling-worker/tests/test_structured_facts.py`), all passing. In the worker suite as a whole 42 pass and 2 fail: `test_validate_url_allows_public_https` and `test_validate_redirect_blocks_private_target` in `test_security.py` need real DNS lookups, which this environment blocks.
- Full root run: 10,465 passed, 173 failed, 11 skipped (10,649). The same 22 files and 173 tests fail on the unchanged base commit, so there are no regressions from this work.
- `apps/video-outreach` builds (`vite build`).
- Repo lint reports errors in many untouched files; the files changed here add none. `apps/video-outreach` builds.
- Not verified: anything against a real deployed worker, real cost, scale-to-zero, a 100-site benchmark, or screenshots/demos from a running app. See BENCHMARK.md.

## Rollback

All of this is on one branch and is additive. To remove it: revert the merge commit or do not merge. The research card is the only new screen; hiding it requires removing the `research` card from `renderContacts` in `OutreachStudio.js`. Saved drafts keep working because `research` is an optional key (`loadDraft` merges over defaults). The cancel route and worker changes are additive.


## Last round: the partial items that could be finished (B01, B02, B03, B10, P07, P08, T04, T05, V04, V05, V06, V14)
- **Brand Kit window:** a Look deeper button runs the same scan as the Research card and fills only empty fields (`lib/brandKitDeep.js`, `components/modals/BrandKitModal.js`). Scan more pages is unchanged. The logos it finds are listed, and the one you pick is kept on save.
- **Customer quote as text (B10):** usable only after permission is ticked and the quote is chosen; withdrawing permission removes it.
- **Product and service pictures (P07, P08, T04, T05):** `research/pictures.js` labels pictures by the category the scan gave and lets you choose one for each prospect's thumbnail.
- **Logo file types (B03):** each logo says what its file type can do (read from the file type, not from the image).
- **Fonts (B05, still partial):** fonts every computer has can be used on the thumbnail text (`SAFE_FONTS` in `lib/outreach/thumbnail.js`).
- **Location background (V05):** uses the picked branch's own page picture when the scan found one.
- **Brand card background (V06):** `lib/outreach/brandCardImage.js` draws it in the browser, the studio uploads it with its own uploader, and `applyBrandCard` sets it. It never replaces a screenshot you uploaded.
- **Background note (V04, V14):** `backgroundNote()` in `lib/outreach/draft.js` says what each prospect will get, including a failed capture.
- **Tests:** `tests/outreach/research/finish.vitest.test.ts` (26) and `branddeep.vitest.test.ts` (9). Not run against a live worker, and the brand card has not been looked at in a real browser by eye.

## VO-04: free browser voiceovers and local script writer

Evidence files: `evidence/vo-04-kokoro.md`, `evidence/vo-04-writer.md`, `evidence/vo-04-workflow.md`. Levels use the vocabulary above. "Runtime" here means real Chromium, real model inference, WASM only; only the Supabase storage and REST backend was a local stand-in.

| Capability | Level | Notes |
| --- | --- | --- |
| Kokoro voiceover: preview, personalised greetings, batch, retry, Stop, progress | runtime-verified | 3 distinct greetings; Stop in about 150 ms; retry voices only the missing prospects |
| Kokoro full-script voiceover | runtime-verified (preview only) | 23.8 s clip plays; not added as an editor track |
| Greeting to editor Voiceover track, save, reload, reopen | runtime-verified (stand-in backend) | `provider: local-kokoro`, 3 variants survive reopen |
| Voiceover in the exported per-prospect MP4 | runtime-verified | H.264+AAC, 12 s; correlation 0.73 with that prospect's own greeting |
| Model caching and reuse (both engines) | runtime-verified | 0 model requests after first use and after a full browser restart |
| No download at studio open | runtime-verified | 0 external requests |
| Local writer: intro, CTA, script, promotion, Write again, Stop and retry | runtime-verified | about 1 token/s; full scripts from the 360M model are weak and are flagged |
| Facts check gates Use | runtime-verified (gate), unit-verified (45-draft coverage) | the 45-draft run was Node CPU, not the browser |
| Script to teleprompter; script to Kokoro hand-off | runtime-verified | |
| Unsupported browser and low-memory fallbacks | browser-verified (simulated) | WebAssembly or IndexedDB removed; 2 GB device memory |
| WebGPU and `shader-f16` path | unit-verified only | no GPU adapter in the sandbox |
| Free memory button | unit-verified only | |
| Firefox, Safari, real Supabase and sign-in | not verified | |
| `kokoro.worker.js` (template-generator voiceover) | implemented, not integrated | no UI uses it |

Known limits: browser memory stays high after Kokoro release (about 4.3 GB peak process tree); a q4f16 install whose WebGPU session fails would silently download the 372 MiB WASM file; Hugging Face 429s clear on retry. The eSpeak NG / phonemizer GPL-3.0 notice is kept; the owner has confirmed the licence.
