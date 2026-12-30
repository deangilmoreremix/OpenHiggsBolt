# Video Outreach research enhancements: implementation

## VO-10 status (checked against the GitHub API on 2026-12-29; where an older section lower in this file says otherwise, this section is current)

Evidence levels: **implemented** (code present), **merged** (GitHub reports `merged: true` on the base branch), **build-verified**, **unit-tested**, **browser-verified**, **production-verified**. Nothing in VO-10 is production-verified. This file covers OpenHiggsBolt (OHB, base `main`); the remix-new-editor tracker is `docs/vo-06-rne-parity.md` in that repository. "Live-checked (synthetic)" below means run against the shared Supabase project with synthetic tokens or a SQL-simulated owner, not with a signed-in Clerk session. For code PRs, the tests and builds are the ones recorded in each PR and in the sections below; this docs update did not re-run them.

| # | VO-10 requirement | Status | Evidence level |
| --- | --- | --- | --- |
| 1 | Migration `20261229154350` (`unify_video_replies`, file `supabase/migrations/20261229120000_unify_video_replies.sql`) | Applied once to the shared Supabase project `bzxohkrxcwodllketcpz` | merged (RNE 706); applied live; not production-verified |
| 2 | Edge function `video-response` | Deployed as version 3; `verify_jwt` false by design (visitors upload without signing in; owner paths authenticate through the database with `owns_landing_page`) | deployed; live-checked (synthetic); not production-verified |
| 3 | Security verification of the video-reply store | Done with synthetic tokens and a SQL-simulated owner: forged and non-owner tokens refused, bucket private, duplicate submissions idempotent, WebM and MP4 accepted, owner approve and reject worked. **Not done:** a real signed-in owner path, a failed-upload retry | live-checked (synthetic) only |
| 4 | Pull requests | RNE 702, 703, 704, 706, 707, 708, 709, 710 merged into `develop`; OHB 558 to 563 and 567 merged into `main`; OHB 569 open (see the ledger below) | merged |
| 5 | Studio defects | Fixed and merged (OHB 563, 561; RNE 707, 708, 709, 710). The approval-speed item was investigated and needs no fix (see the approval-speed section below) | merged; unit-tested and build-verified as recorded per PR; approval speed: investigated, no fix needed (unit-measured, jsdom); not browser-verified in production |
| 6 | Thumbnail parity (30 layouts) | **Not done.** OHB already has 30 template styles; RNE's layout engine needs `konva`, a new dependency that is not allowed. Undecided; recommendation: skip | not implemented |
| 7 | Production workflow on `go.smartvid.app` / `smartvid.app` | **Not run.** Blocked: the QA account signs in with an emailed code | not production-verified |

### VO-10 merge ledger after the slices A to D (read from `gh api repos/<owner>/<repo>/pulls/<n>` on 2026-12-29; RNE base `develop`, OHB base `main`)

| Change | RNE PR | RNE merge commit on `develop` | OHB PR | OHB merge commit on `main` |
| --- | --- | --- | --- | --- |
| Freesound API terms finding, and Freesound gating | 702 | `dcdab3fed86ebab5b99f34b5929a518ba237457a` | 558 (terms finding and Scrapling worker deploy runbook); 567 (gate every Freesound path behind `FREESOUND_COMMERCIAL_ENABLED`) | `ac2440670cf15f7cf2eb14ef43f9db2aa2a7c037`; `d362d9ad8a6a8d1b6505191966823109bce56b96` |
| Face-model licence note (owner holds the licence) | 703 | `6791d54bae7ba6da29cdb483caac3278135d7f73` | 559 | `ae69bb640e28a3ee38ba5d43ac73a991b90c1f3a` |
| One research-approval store | 704 | `c04f329310eff6c0e33d211956ee3340409cf435` | 560 | `269aaa90e2a7214acfa7047c80579cb2dca406f2` |
| Visitor video replies in one private store | 706 | `31f7cb5dfa47a3ec9e25078cd5e03ca3d9cc7a49` | 562 | `e61aee183f7fd49c6f18af4a07a6662bcb1707dc` |
| Personal pages, approval and preview (slice C and the slice B hand-over) | 707 | `4255933e6e279ac6ea9572c798654f1f3e862cf0` | 561 (approved price on the personal page) | `2e5810e5bb2cf2dc99b48cf4d9839576fba53fa8` |
| Lead Finder follows the OpenStreetMap policies (slice D1) | 708 | `bfbf865867f58337527ccee4fca0969239d09405` | (544, earlier) | |
| Engagement report: "Not measured" (slice D2 follow-up) | 709 | `dd75366916209f69de44fa40e672d58c831f5384` | 569 is **open, not merged** (see the pull request for its current head) | none |
| Static page cover (the still thumbnail, not the animation) | 710 | `39e5ea7cdf81c67a52ea6617051ae63dad893916` | none recorded | |
| Studio gaps (retry-failed, link hold, and others) | none recorded here | | 563 | `07ea0f7a55a6cf9640b8360d16b1852543c4b160` |

### VO-10 limitations and open items (stated plainly)

- **Leftover test files.** Three synthetic test uploads remain in the private bucket `page-video-responses`: `vo10testpageA01/883eeb919c5a4f46a3da141ddc963f00.webm`, `vo10testpageA01/b7a06659cb4c4469854944d02229a4e7.mp4` and `vo10testpageB01/2f978669914e4c6bba1814f1a50964ac.webm`. Storage SQL deletes are blocked, so the owner must delete them in the Supabase dashboard.
- **Paid lip-sync cost dialogs** are unit-tested with stand-ins only; no real paid call was made.
- **Freesound** stays disabled behind `FREESOUND_COMMERCIAL_ENABLED` until a written commercial agreement exists.
- **Face-model licence** is held by the owner (already recorded in this file).
- **Scrapling worker:** the live build is older than the source. Deploying it needs the owner's approval and `BEAM_DISCOVERY_URL`.
- **Real-face, real-device, Firefox, Safari and mobile checks** are carried to VO-11 and VO-12.
- **Thumbnail layout port** is not done (row 6 above).
- **Approval speed:** investigated, no fix needed (unit-measured, jsdom); no code was changed. One approval or typed research value runs `update()` in `ResearchPanel.js`, which saves the draft and rebuilds the whole step view, every prospect row included. Measured on RNE only (jsdom, the real studio on the Prospects step, `change` fired on one prospect's City field, `performance.now()` around the synchronous dispatch, 5 events per size, two runs): 24 to 50 ms at 30 prospects, 36 to 55 ms at 100, 96 to 110 ms at 300; the draft save alone was 0.05 to 0.4 ms. That is roughly 0.3 ms per prospect plus a fixed part, tens of milliseconds at 100 prospects, so the earlier 54 s against 272 s was most likely test-harness time. No fix: patching single rows in place would change the studio's render model and would save only a few tens of milliseconds. Not verified: OHB itself was inferred from identical code and not timed, jsdom is slower than a real browser, nothing above 300 prospects was measured, and the earlier 54 s and 272 s runs were not re-run.
- **Review coverage:** the Codex review never re-reviewed the final head of RNE PR 707.
- **OHB 569** ("Not measured" on every campaign and page) is open and not merged; see the pull request for its current head. RNE 709 carries the same change on the RNE side.
- **Sandbox test failures** (`PresenterAccessibility` axe stub, `discoveryModes`, `offerContactTask03a` phone stub, `serverBundleLoads` sparse checkout) were environment-related; they were not confirmed against a clean `develop`.
- **Offer end rule:** a bare date (for example `2026-12-31`) lasts through the end of that UTC day; a full timestamp ends at that instant. Offers saved earlier as midnight cannot be recovered.

Branch: `feat/video-outreach-scrapling-enhancements`. The per-item status is in [FEATURE_MATRIX.md](FEATURE_MATRIX.md) (generated from `scripts/video-outreach-matrix.mjs`). Read that first: this work does **not** deliver all 104 items. See "What is and is not done" below.

## Merge ledger (VO-04 to VO-10)

Taken from the GitHub pull request records (`merge_commit_sha`, `merged_at`) when this table was written. "Merged" means merged into the base branch only; none of it is production-verified. OHB merges into `main`; remix-new-editor (RNE) merges into `develop`.

| Item | OHB pull request | OHB merge commit | RNE pull request | RNE merge commit |
|---|---|---|---|---|
| VO-04 local AI voiceover and script writer | 489 | `5b0a23ef22872a7dce13881d17c4802d416a5393` | 632 | `4de6c60c9019bd4da81eac5ad565db4bac7f8b74` |
| VO-04 review fixes | none recorded here | | 680 (fixes for PR 632 review defects) | `07ac954cf6dbfa525413697156cb9cce5178bea2` |
| VO-05 Scrapling research | 493 | `c363e58da9d0e1b1ec8f01a859ce25a1d329bcd3` | 633 | `05a458db555762016fb2b42d6496a14729eedf6e` |
| VO-05 review fixes | none recorded here | | 681 (port of OHB 493 review findings) | `7059cdb65314fafeb6d616fde592a315db10ebb3` |
| VO-06 recording, audio, editing, export | 499 | `a91ec48ff2cb32119e327feb554fda59ec161bbf` | 639 | `6e65b4096c86369826727e5ce89d760ecb3dbbbf` |
| VO-07 free sound effects, music, audio library | 505 | `44c80310920e2e91ba3245e0629fd62374406ed1` | 651 | `9087bb4110ff5011fec2f4c1abd007f844c93b34` |
| VO-07 review fixes | 510 | `9c6f550e7c5ad44304721faf44b87f9ec2b7ff15` | 653 | `dc77a5bc2294f947fe7be748f9be7ccf4f153fd0` |
| VO-08 eye-contact coaching and experimental gaze adjustment | 518 | `545424d4cb1c996af47d2dfc6d2c056c6c722184` | 658 | `10c0c4fdb8466ba66c5474689a0d50933d119414` |
| Recorder JSX runtime fix (studio build) | 524 | `34d4bcffa2e1b01f29db7e0ef412112d98552871` | none recorded here | |
| VO-09 name card, greeting cover, record-the-name, mouth check | 528 | `062eddb0998cee845c3578bffc01019139f99f7b` | 673 | `c3826eed84bf751e8f65ba581f8651e477a394de` |
| VO-10 slice B approved business variables and approval history | 537 | `06fea344dc47e4e44859ee7aec38321254e49137` | 707 (slice B hand-over, personal pages) and 694 | `4255933e6e279ac6ea9572c798654f1f3e862cf0` (707); `608f9d52dd7480b42406dd443592b1d317655207` (694) |
| VO-10 slice A batch reliability | 539 | `ad27e10e0323bfa608c00af5109c77416abb413e` | 694 (port of VO-10 slices A and B to `develop`) | `608f9d52dd7480b42406dd443592b1d317655207` |
| VO-10 slice D2 honest engagement analytics | 541 | `ae6cc9ec115f6d81f20329fed2c1260c9dd8b089` | 709 | `dd75366916209f69de44fa40e672d58c831f5384` |
| VO-10 slice C thumbnails on personal pages, draft pages review and sharing | 543 | `17c8c33844a35e40a495538794e4e1401ba9c5d0` | 707 | `4255933e6e279ac6ea9572c798654f1f3e862cf0` |
| VO-10 slice D1 Lead Finder follows the OpenStreetMap usage policies | 544 | `992436fd161865c8ce0b832d86e79ca04493a3a1` | 708 | `bfbf865867f58337527ccee4fca0969239d09405` |
| VO-10 Not measured on every surface | 569 (open, not merged when written) | pending | the RNE twin is 709, merged as above | |

Merge times (UTC, 2026-12-28): OHB 499 04:33, 505 06:27, 510 07:59, 518 11:46, 524 15:02, 528 16:09, 489 18:49, 493 18:50. RNE 632, 633, 639 04:13 to 04:14, 651 06:31, 653 07:59, 658 11:51, 680 17:19, 681 17:19, 673 18:39.

VO-10 merge times (UTC, from the GitHub pull request records): OHB 537 2026-12-28 19:45, 539 2026-12-28 20:12, 541 2026-12-28 20:37, 543 2026-12-28 20:53, 544 2026-12-29 00:21; RNE 694 2026-12-28 23:29 (merged into `develop`). Not production-verified.

### Owner decisions still open

These are not resolved by any pull request above.

- (a) Two competing approval stores on the shared Supabase project: OHB `outreach_prospect_reviews` / `outreach_business_profiles` against RNE `outreach_research_profiles` / `outreach_research_approvals`.  **Resolved in code on 2026-12-29** (OHB 560 and RNE 704: one store, the RNE pair survives). The migration `20261229090000_unify_outreach_approval_stores.sql` (a rows-only copy) is **not applied**: checked live on 2026-12-29, it is not in the migration history of project `bzxohkrxcwodllketcpz`, and all four tables are empty (`outreach_prospect_reviews`, `outreach_business_profiles`, `outreach_research_approvals`, `outreach_research_profiles`: 0 rows, 0 owners), so the copy would move nothing today. Apply it only if rows appear in the old pair before cut-over; the apps read the old pair as a fallback.
- (b) Two different 30-layout thumbnail engines (one in each repository).  **Still undecided; nothing ported.** OHB already has 30 template styles, and the RNE layout engine needs `konva` (a new dependency, not allowed). Recommendation: skip.
- (c) Two video-reply storage designs: bucket `page-responses` against bucket `page-video-responses`.  **Resolved in code and applied** (OHB 562 and RNE 706: one private bucket `page-video-responses`; migration applied once, see "VO-10 status" below).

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

### VO-04 review round (pull request 489)

- **Stop no longer lets a second job overlap (P2, `audio-manager.ts`).** Stop still rejects the caller at once, but the queue slot stays held until the runtime's own generation settles; a late result of a stopped job is dropped, a late failure is swallowed, and `remove()` waits for it before disposing the runtime (`unload()` already refused while busy). Regression tests `tests/outreach/audioManagerQueue.vitest.test.ts` (4; 3 fail on the previous code). Unit-verified with an injected runtime only; not re-run in a browser.
- **Feature registry (P1).** New page `docs/features/studio/video-outreach-local-writer-and-voice.md` (Write again, voice preview, Free memory, local voice) and the regenerated `docs/features/README.md`.
- **Merge with main.** Merged `origin/main` (VO-06 to VO-09); conflicts only in `draft.js` imports and this file, both sides kept. The VO-04 changes modify files that already exist on main (`localVoiceover.js`, `localWriter.js`, `localLlm.js`, `audio-manager.ts`, the two panels); no module was duplicated, so nothing was dropped.


## VO-06: recording, audio, editing and export

**Status: merged.** OpenHiggsBolt pull request 499 was merged into `main` as `a91ec48ff2cb32119e327feb554fda59ec161bbf` (head `c40f4b002`). remix-new-editor pull request 639 was merged into `develop` as `6e65b4096c86369826727e5ce89d760ecb3dbbbf`. Nothing in VO-06 is production-verified.

### VO-06 carried forward

**To VO-11 (Firefox, Safari, mobile)**
- The live A/V sync fix needs insertable streams, which only Chromium has. Other browsers keep the old, slightly late, live monitor.
- Web Locks are missing in old Safari, so two tabs can record at once there.
- The File System Access save path exists only in Chromium; other browsers download.
- WebCodecs / `VideoEncoder` support varies, so the export format and size options differ by browser.
- `MediaRecorder` codecs differ (WebM VP8/VP9 and Opus in Chromium and Firefox, MP4 in Safari).

**To VO-12 (final production verification and repository parity)**
- Nothing in VO-06 has been run on go.smartvid.app or smartvid.app.
- Real camera, microphone and screen runs: every recording so far used Chromium's fake devices and a canvas stand-in for the screen.
- The live-sync offset on real devices: only a synthetic Chromium fixture was measured (about 7 ms after the fix).
- Screen + Camera recovery and the File System Access write path in a real browser.
- remix-new-editor: re-run the full build on the final commit and review the 8 stubbed imports. The 27 changed source files of pull request 639 were checked: 452 imports, 0 unresolved.
- Lint and type errors that predate the branch: 36 `no-explicit-any` lint errors and 2 `tsc` errors.

### Recorder, recovery, teleprompter and presenter

Evidence and details: [evidence/vo-06-recorder.md](evidence/vo-06-recorder.md). Levels: implemented / build-verified / browser-verified (synthetic: fake camera and microphone, canvas stand-in for the screen, stand-in host page) / production-verified (none yet).

| Item | Level |
|---|---|
| Four recording modes, pause / resume, devices, resolution, frame rate, meter, countdown, retake, import into the editor | browser-verified (synthetic): each take decoded with ffmpeg |
| Recovery after reload, interruption and recover / delete, no duplicates, cleanup | browser-verified (synthetic): a reload mid-take, not a real crash |
| 5 s checkpoints, flush on hide / close / error | implemented, unit-tested; the reload case browser-verified (synthetic) |
| Storage quota warning, journal write failure handling | implemented, unit-tested, warning browser-verified with a stand-in estimate |
| One recording at a time (Web Locks), recovery claim lock | browser-verified (synthetic, two pages of one browser) |
| Teleprompter variables, position, pause / restart, not in the recording | browser-verified (synthetic): no script pixels in recorded frames |
| Presenter shapes, zoom, brightness, remembered look, preview matches final | browser-verified (synthetic) for shapes and brightness; zoom unit-tested only |
| Background blur / removal / image and video backgrounds, before / after | existing; not re-verified on a real face |
| Save through the File System Access API | implemented, unit-tested only |
| OffscreenCanvas, WebGPU as separate integrations | evaluated, not built |
| Studio build | build-verified |
| Production (go.smartvid.app, smartvid.app) | not verified |


### Audio, editor and metadata

| Item | Status | Evidence level |
|---|---|---|
| Live noise removal, strength, fallback, disable | already present (PR #468), reused unchanged except the delay fix below | unit + Chromium, SYNTHETIC speech, fake mic, BUILT |
| Strength blend misaligned by 20 ms (comb filter, -3 dB speech below 100%) | fixed (`WASM_LAG_SAMPLES_48K`); stage delay 1439 samples = 29.98 ms now reported correctly | 4 unit tests on the real worklet; Chromium |
| Noise measured: pause floor -34 -> -92 dBFS live (100%), speech -1.2 dB, SI-SDR 9.1 -> 10.6 dB | measured | SYNTHETIC, fake mic; not real voices or hardware |
| Original vs enhanced A/B in the recorder mic test | added (`micChain.js`, `RecorderModal.testMic`) | Chromium, BUILT, fake mic |
| Mic input gain -12..+12 dB with clip guard | added (`gainStream.js`) | unit + Chromium |
| Post-recording noise removal + bass/treble/speed/split/reorder/freeze/mute | reused; finishing-only edits skipped FFmpeg: fixed (`editPath.js`; same defect fixed independently on `feat/vo-06-export`) | exported file measured with ffmpeg, SYNTHETIC |
| Processed sound is in the exported video | verified on the exported file (pause floor -34.2 -> -65.0 dBFS) | Chromium, BUILT, STAND-IN storage |
| Undo / redo | added (`editHistory.js`) | unit + Chromium |
| Voiceover insertion (file, or text through the local voice) | added (`audioInserts.js`); 330 Hz clip found exactly over its slot in the export | Chromium, BUILT; the local voice was not run |
| Background audio insertion | reused; 880 Hz music present in the export | Chromium |
| Trim, split, reorder, delete, join, freeze, speed, frame step, volume, mute | reused; frame step, split, reorder, freeze, speed, mute, volume driven in Chromium; delete/join unit only | Chromium + unit |
| MediaInfo details panel and bug fixes (argument order, duration, bitrate, codecs) | fixed + added; matches ffprobe on an mp4 in the built page and on mp4/webm/wav in tests | Chromium BUILT + 4 tests; a recorder-made file was not run through it |
| MediaInfo wasm in the production build | emitted as `assets/MediaInfoModule-*.wasm`, loaded in the built page | Chromium, BUILT |
| WASM SIMD, WebCodecs, AudioWorklet fallback | evaluated, not added (no demonstrated benefit) | not run |
| Chain audio late vs picture: 30 ms (noise only) to about 97 ms (gain + noise + leveler) | fixed: one AudioContext chain (`liveChain.js`) plus picture delay (`delayVideo.js`); now within about 7 ms | browser-verified (SYNTHETIC fixture, Chromium only, no real hardware); see `evidence/vo-06-review-fixes.md` |

Details, measurements and limits: `docs/video-outreach/evidence/vo-06-audio-editor.md`. Tests: 14 files, 130 passed in `tests/video-outreach` (38 new).

### Overlays, export, performance and persistence

| Item | Status | Evidence level |
|---|---|---|
| Preview/export agreement for overlays, captions, intro/outro, transitions | done: 23 vitest tests build one project and compare preview vs 4 export sizes | unit (pure model) |
| Approved-only business info in overlays | done: 5 tests (unapproved/expired never drawn) | unit |
| Export format, resolution, fps, estimate, warnings, download | done: `exportPlan.js`, Export tab UI, 22 tests | unit + Chromium, STAND-IN studio |
| Real exports (24-file matrix, full composite, campaign video) | verified: exact size/fps/codec/duration, A/V delta 0, overlay boxes | headless Chromium, SYNTHETIC, software encoders |
| Cancel and retry (render, FFmpeg, studio Stop then Apply) | verified; 3 FFmpeg defects fixed | headless Chromium, SYNTHETIC |
| Duplicate-job guard, runner idle release (about 694 MB freed after 2 exports) | done | Chromium |
| Lazy loading of FFmpeg/RNNoise/segmentation | verified none requested at open or on any editor tab | Chromium, STAND-IN |
| Finishing-only edits skipped FFmpeg (RNNoise never ran) | fixed | Chromium |
| Intro/outro clips lost on reload | fixed (uploaded, saved) | unit; upload path not exercised in browser |
| Project persistence | draft/IDB/library round trip tested; unpublished drafts are device-local, no Supabase copy (needs a new table, out of scope) | unit |
| WebCodecs, StorageManager, File System Access | used with fallbacks | Chromium |
| OffscreenCanvas, WebGPU, PiP, WASM SIMD | evaluated, not added (no demonstrated benefit) | not run |

### Final repairs (PR #499 review round)

Evidence: [evidence/vo-06-review-fixes.md](evidence/vo-06-review-fixes.md). Fixed with regression tests: intro/outro lost on early save, undo/redo branching and limit, stale export after switching campaign/source, cancel not releasing the guard, partial downloads and masked write errors, MediaInfo on failed HTTP, micChain amount precedence, bounded e2e request log. Also: live A/V offset, voiceover continuity, combined Screen + Camera recovery, abort/idle release tests. Draft persistence: device-local only (localStorage, IndexedDB backup, Videos library); no table or migration added. Production-verified: none.

Details, file facts and limits: `docs/video-outreach/evidence/vo-06-export.md`.

### Whole workflow on the merged build (recorder + audio/editor + export)

Evidence: [evidence/vo-06-workflow.md](evidence/vo-06-workflow.md). One headless Chromium session through the BUILT studio UI, 66 checks, 66 passed. SYNTHETIC = fake camera / microphone / canvas screen / clap fixture; STAND-IN = host page, user, saved profile, Supabase storage, Video Pages window, CDN files served from disk. Nothing is production-verified.

| Item | Level |
|---|---|
| Approved profile -> local script writer (real SmolLM2-360M, wasm) -> teleprompter -> record camera + screen -> presenter blur / zoom -> RNNoise mic -> trim / split / reorder / freeze -> approved overlays -> real Kokoro voiceover -> preview -> export -> save -> reopen -> Video Pages hand-off | browser-verified (synthetic, stand-in host) |
| Exported MP4 (H.264/AAC, 960x720, 30 fps, 9.200 s = 8.2 s + 1 s freeze): decodes, overlay boxes, unapproved text absent, RNNoise floor kept (-140 dBFS pauses vs -84 / -31 in the takes), voiceover head at its placed time | browser-verified (synthetic), measured with ffprobe / ffmpeg |
| A/V sync of every export path (trim, render, freeze, reorder, reorder + freeze; MP4 and WebM sources) | browser-verified (synthetic clap fixture): delta under 0.5 ms; the 23.7 ms offset did not reproduce (the live-recording offset is a separate, now fixed, defect) |
| Export Stop then retry; interrupted take -> reload -> Recover -> import into the editor | browser-verified (synthetic, reload not a real crash) |
| MediaInfo panel vs ffprobe on the built page (take and export) | browser-verified: all values equal |
| Studio open downloads no FFmpeg / RNNoise / segmentation / Kokoro / model file | browser-verified (request log, 29 requests) |
| Recorder: last piece of a take could be dropped when `stop()` raced a timed piece (`startRecorder.js` `stopAndWaitUntilDone`) | fixed, 3 unit tests (fail on old code); not captured live in a browser log |
| Voiceover crossing a part boundary is cut up by reorder / freeze | fixed: voiceover mixed after the finishing pass; offsets 0 / -500 / -500 ms before, +5 / +5 / +5 ms after | browser-verified (synthetic), 9 unit tests |
| Local writer grounding check misses some unsupported claims in a model draft | existing, noted |
| Studio build | build-verified |
| Tests | `npx vitest run apps/video-outreach tests/video-outreach tests/outreach`: 106 files passed, 1 skipped; 1128 tests passed |
| Production (go.smartvid.app, smartvid.app) | not verified |


## VO-07: free sound effects, background music and audio library

**Status: merged.** OHB pull request 505 into `main` as `44c80310920e2e91ba3245e0629fd62374406ed1`; RNE pull request 651 into `develop` as `9087bb4110ff5011fec2f4c1abd007f844c93b34`. Not production-verified.

Evidence: [evidence/vo-07-audio.md](evidence/vo-07-audio.md). Levels: unit / build / browser (synthetic: stand-in providers, host page, storage) / live-provider (**none**) / production (**none**).

### Audit before the work

| Area | State before | Where |
|---|---|---|
| Stock media picker | partial: Pixabay / Pexels video and image picker; no audio | `src/lib/editor/addons/stockBrowser.js` |
| Openverse | partial: proxy returned audio records; studio never used them. A React audio picker existed for the personalization modal only | `netlify/functions/openverse.mjs`, `src/shared/personalization/OpenverseAudioPicker.tsx` |
| Wikimedia Commons | partial: images only | `netlify/functions/wikimedia.mjs` |
| Freesound | blocked: API terms need a commercial agreement; a page scraper exists for another studio and is not used here | `src/server/freesound.ts` |
| Audio upload | existing: one background file | `EditorTools.js` |
| Music controls | partial: file, volume | `editTools.js` |
| Sound effects | missing | none |
| Audio timeline tracks | existing: music and voiceovers as timeline clips | `editTools.js` `editProject` |
| Mixing, fades, trim, loop, rate | existing in the composition (`trimBefore`, fades, volume keyframes) but not exposed | `TimelineComposition.jsx` |
| Ducking | partial: only for generated templates | `lib/editor/agent/audioGen.js` |
| FFmpeg audio processing | existing: finishing pass, loudness, voiceover remix | `mediaTools.js` |
| Procedural sound | missing | none |
| Licence / attribution | partial: `mediaLicense.js` for images; nothing stored per audio asset | `netlify/functions/_shared/mediaLicense.js` |
| Caching | partial: none for audio search | none |

### What was added (all inside the existing studio, no new service, no table)

- `lib/outreach/audio/audioSearch.js`: Openverse and Wikimedia search through `/api/openverse` and `/api/wikimedia`, shared in-flight requests, 5 minute cache, 429 hold until Retry-After, length filter. `audioImport.js`: https only, no credentials, audio content type, 25 MB cap, retry on network or server errors, abort. `audioLicense.js`: allow-list (CC0, public domain, CC BY; BY-SA only if ticked; NC, ND, unknown never), per-asset licence record and the credits text. `audioMix.js`: music, effects and ducking as data, turned into timeline clips. `soundGen.js`: seeded procedural effects and musical pieces.
- `components/outreach/AudioLibraryPane.js` (lazy chunk, with the generator) and `AudioControls.js`, wired into the existing Audio tab. Tabs: Background music, Sound effects, Ambient, Generated, Uploaded; debounced search, category chips, length and licence filters, one shared preview player, Add, Cancel, Show more.
- `wikimedia.mjs` `/audio/search`; `openverse.mjs` forwards `excluded_source`.
- `editTools.js`: `audio.sfx`, `audio.duck`, music `trimIn / fadeIn / fadeOut / loop / muted / at / license`; `deferredMix` hands effects to the FFmpeg pass with the voiceovers when that pass rearranges the video. `OutreachStudio.js`: speech ranges for ducking (captions, otherwise one silence scan per recording, cached).
- The recipe is `draft.edit`, so audio choices, ducking and licence data are saved with the draft and with campaign templates and apply to each prospect's personalised version. No campaign engine was added.

### Provider and licence matrix

| Provider | API key for customers | Asset licences offered | Provider terms | Status |
|---|---|---|---|---|
| Openverse | none (anonymous, server proxy) | CC0, public domain, CC BY (BY-SA opt-in); `license_type=commercial,modification`; Freesound-sourced results excluded | anonymous rate limits apply | built; **not verified live** (429 from the sandbox) |
| Wikimedia Commons | none | same allow-list, from the file's own licence metadata | request etiquette, rate limits | built; **not verified live** (429, upload host blocked); the `duration` field is unconfirmed |
| Freesound | would need its own commercial API agreement | n/a | API terms are separate from asset licences and need authorisation | **disabled** (`PROVIDERS.freesound.enabled = false`); no request is made |
| Generated here | none | original, no credit needed | none | built, tested |
| Uploads | none | recorded as "your own file" | none | built |

Provider API terms and asset licences are different things: a permissive asset licence does not authorise an API use that the provider's terms restrict, which is why Freesound stays off.

### Free API and library table

| Name | Purpose | Key | Licence | Decision |
|---|---|---|---|---|
| Openverse API | discovery of music and effects | no | API free, anonymous limits | used |
| Wikimedia Commons API | public domain and CC audio | no | free API | used |
| Freesound API | effects | would need one | commercial terms need an agreement | not enabled |
| Web Audio API / OfflineAudioContext | preview, decode | no | browser | used (existing) |
| FFmpeg.wasm | finishing pass, loudness, remix | no | existing dependency | used (existing) |
| ZzFX | tiny procedural effects | no | MIT | **not added**: the studio's own seeded generator covers the effects and the musical pieces and is deterministic for tests |
| Tone.js | sequencing and synths | no | MIT | **not added**: a real-time framework, not needed for short offline renders; size not measured here |

### Attribution

Each added asset stores title, creator, source URL, licence name and URL, the credit line and a modification note ("faded, looped, lowered under speech, mixed with other audio"). The Audio tab shows "Audio credits" with a Copy button. Generated sounds and your own uploads need no credit.

### Evidence summary

| Item | Level |
|---|---|
| Generator (every preset audible, seeded, loops join), licence rules, mix data, search, import, picker UI | unit: 47 new tests in `tests/video-outreach/audio`, 7 in `AudioLibrary.vitest.test.js`; scoped run `apps/video-outreach tests/video-outreach tests/outreach` plus the two proxy test files: 119 files passed, 1 skipped; 1265 tests passed, 1 skipped |
| Studio build | build (exit 0); lazy chunks `soundGen` and `AudioLibraryPane` |
| Picker, preview, add, licence record, credits, sound effects, ducking, loop, reload | browser (synthetic): 40 of 40 checks |
| MP4 and WebM exports analysed with ffprobe / ffmpeg: ducking -9.1 dB, effects at 5.000 s and 7.300 s, loop repeats exactly, loudness -15.4 LUFS | browser (synthetic) |
| Openverse and Wikimedia Commons answering real requests | live-provider: **not verified** |
| Production | **none** |

### Known limits

- Neither live provider was reached from the sandbox (429, proxy block). Wikimedia `duration` is unconfirmed.
- Music is rearranged with the video when the finishing pass reorders it; very long tracks are capped at 25 MB.
- Ogg decoding on Safari and Firefox, and mobile behaviour: VO-11.
- Share-alike results are opt-in and add a credit and licence obligation to the finished video.
- Freesound stays disabled until its API terms are authorised.

### VO-07 review fixes

**Status: merged.** OHB pull request 510 into `main` as `9c6f550e7c5ad44304721faf44b87f9ec2b7ff15`; RNE pull request 653 into `develop` as `dc77a5bc2294f947fe7be748f9be7ccf4f153fd0`. Not production-verified.

Follow-up to the review of pull request 505 (branch `fix/vo-07-review-findings`, after the merge `44c80310`). Every inline comment was checked against the code; a regression test was written first and seen to fail on the merged code where the defect was in code (browser check below for ducking). Levels: unit / build / browser (synthetic) / live-provider (**none**) / production (**none**).

| Finding | Verdict | Fix |
|---|---|---|
| Speech that runs through a trimmed clip mapped to nothing, so ducking turned off | fixed | `editTools.js` `remapSpeech` cuts each spoken stretch to the kept parts before moving it |
| Ducking not aligned with voiceovers mixed after the finishing pass | fixed | `finishFilters.js` `finishedRangesToSource` maps the voiceover ranges through speed, order and freeze before the music curve is built |
| A failed silence scan was cached as "no speech" | fixed | `audioMix.js` `createSpeechResolver`: failures are not kept (the next call retries), shared scans are shared, `OutreachStudio.js` says "Ducking could not analyse the speech" after Apply and in the preview |
| `deferredMix` dropped sound-effect trim and fades, and effects after the end | fixed | carries trim, fades and `playSeconds`; `voiceoverMixGraph` applies `atrim` / `afade`; effects after the finished length are left out. The Audio tab does not expose trim or fades for effects; they can come from a saved recipe |
| Same search sent again joined an aborted request | fixed | `audioSearch.js` removes an aborted entry at once |
| `hidden` mixed licence and length, and was replaced on "Show more" | fixed | `hidden` (licence) and `lengthHidden` are separate, both add up over pages; Commons files the proxy dropped for their licence are counted |
| Openverse audio route forwarded `license`, `source`, `excluded_source` unchecked | fixed | `openverse.mjs`: licence codes allow-listed (`cc0,pdm,by`; `by-sa` only with `allow_share_alike=true`), Freesound always excluded and never a requested `source`, `license_type` always includes `commercial` (all routes). A call with no `license` codes is unchanged (the personalization audio picker narrows by `license_type` only) |
| Wikimedia `AUDIO_MIME` omitted `audio/mp4`, `aac`, `x-m4a`; format drops counted as licence | fixed | added (the studio decodes AAC / M4A through the browser and FFmpeg, and already accepts any `audio/*` from Openverse); `hiddenByFormat` is counted apart |
| Effect of unknown length ran to the video end; `trimIn` past the file | fixed | unknown length plays at most 10 s; trim clamped to the file; an exhausted file is left out |
| Solo ("Listen") kept playing when its controls were removed | fixed | one player kept across redraws, stopped when its track is removed or replaced, when the Audio tab is left, and by `closeAudioLibrary` (now also called when the studio is closed) |
| Download buffered the body before the cap (no stream) | fixed | without a stream a declared size within the cap is required first |
| Tabs: no `tabpanel`, no arrow keys | fixed | `role=tabpanel`, `aria-controls` / `aria-labelledby`, roving tabindex, Left / Right / Home / End |
| Selected tab reset on redraw; Search button never submitted; preview URLs leaked on two quick Plays; upload ignored the 24-effect limit; stale uploads overwrote a later pick (Major); effect time read after the upload | fixed | `AudioLibraryPane.js`: mode applied once per opening, `type=submit`, a play token, capacity checked before commit and on the file input, per-operation claims (the later music pick wins; closing the project cancels), the playhead is read when Add is pressed |
| Credits de-duplicated by title, creator and licence only | fixed | the key includes the source URL |
| Music stopped after 200 repeats | fixed | 2000 repeats (a loop shorter than 0.5 s plays once) |
| Fades measured inside one repeat | fixed | a fade longer than its repeat is written as a volume curve across the repeats it touches |
| Ducking rose to full level at every loop join | fixed | the join keeps the ducked level when speech continues across it |
| Provider `Retry-After` lost in the proxy | fixed | `stockProxy.js` hands a 429's `Retry-After` on |
| Feature registry page missing (Codex P1) | fixed | `docs/features/studio/video-outreach-audio-library.md` and the generated index. `FEATURE_MATRIX.md` and `COMPLETE_FEATURE_INVENTORY.md` list the research enhancement items only, so no VO-07 row belongs there |
| Test counts in the tracker | declined | the counts were right: 47 `it` cases in `tests/video-outreach/audio` and 7 in `AudioLibrary.vitest.test.js` at the merge (per-file counts 6, 6, 17, 12, 6 and 7); the review's 72 and 22 do not match the files |
| Weak `soundGen` tests | fixed | pinned length and sample values, a real step-at-the-join measure (and a test that it can fail), WAV size from the written header |
| e2e script items | fixed | the "prospect" check is renamed to what it checks (a file name after reload; no prospect is rendered); `make-assets.sh` lists `.` |

Evidence for the fixes:

| Item | Level |
|---|---|
| 44 new tests (`reviewFixes.vitest.test.js` 23, `AudioReviewFixes.vitest.test.js` 12, `audio-proxy-policy.test.js` 9) plus 2 more in `soundGen`; scoped run `apps/video-outreach tests/video-outreach tests/outreach netlify/functions`: 170 files passed, 1 skipped; 1886 tests passed, 1 skipped (was 167 files, 1840 tests) | unit |
| Studio build `VITE_SUPABASE_URL=https://sb.test npx vite build`: exit 0 | build |
| `audio.cjs` re-run on the fixed build: 40 of 40 checks | browser (synthetic) |
| `ducking-trim.cjs` (new): continuous speech, kept 3 to 9 s, real MP4 exports with ducking on and off: music **-9.1 dB** under speech across the whole kept part (6 of 6 checks). The same spec on the merged code: **0 dB** (the defect; 5 of 6) | browser (synthetic) |
| Live Openverse / Wikimedia, production | **none** |

Limits left: a failed silence scan is retried on every preview refresh (not remembered), so a recording that cannot be decoded repeats the attempt; the ducking curve for a reordered or frozen finishing pass follows the music as rendered before that pass; Freesound is now excluded for every caller of the Openverse audio route, including the personalization audio picker.



## VO-08: experimental small gaze adjustment in the recorder (OpenHiggsBolt part)

**Status: merged.** OHB pull request 518 into `main` as `545424d4cb1c996af47d2dfc6d2c056c6c722184` (this pull request carries both the gaze adjustment and the coaching sections below); RNE pull request 658 into `develop` as `10c0c4fdb8466ba66c5474689a0d50933d119414`. Not production-verified; no real-face check.

Evidence: [evidence/vo-08-eye-correction.md](evidence/vo-08-eye-correction.md). Porting guide for remix-new-editor: [vo-08-port-note.md](vo-08-port-note.md). Levels: unit / build / browser (synthetic: a still, fake camera, software rendering, no GPU) / **real face (none)** / production (**none**).

Wording used everywhere: "experimental small gaze adjustment", "eye contact correction (experimental, small adjustments only)". Never "AI eye contact fix". Detection (the coaching measure) is never labelled as correction.

### Audit before the work

| Area | State before | Where |
|---|---|---|
| Face tracking engine | existing: MediaPipe Face Landmarker, 478 landmarks, used by the talking photo (IMAGE mode, CPU) | `features/personalization/.../localAI/face/FaceTrackingEngine.ts` |
| Frame pipeline on the recorded camera | existing: a canvas whose `captureStream(30)` replaces the camera track, with segmentation, blur, backgrounds, touch-up, face framing | `lib/recorder/effects.js` |
| Face framing | existing, from the person mask only (no landmarks) | `lib/recorder/faceFrame.js` |
| Gaze measure | missing in this repo (exists in remix-new-editor `faceFrame.js`) | none |
| Camera effects panel (modal and studio recorder) | existing | `components/modals/RecorderModal.jsx`, `features/recorder/app/CameraEffects.tsx` |
| Shared GL context | none (the effects canvas is 2D; MediaPipe makes its own) | so the warp uses Canvas 2D |
| Eye correction, calibration, coaching UI and reports | missing. Coaching, reports and calibration are another task's work and are **not** built here | none |

### What was added (this repository)

| File | What it does |
|---|---|
| `src/lib/recorder/gaze.js` | `gazeVector`, `gazeOf`, `eyeContactSummary`: a faithful copy of the remix-new-editor functions (same names, signatures, indices, thresholds; a test compares the sources). The coaching work reuses this file |
| `src/lib/recorder/eyeCorrect.js` | Pure geometry and state: per-eye shift, clamps, blink gate, bypass rules, smoothing, fade, status text. No browser APIs |
| `src/lib/recorder/eyeCorrectRender.js` | Canvas 2D renderer: feathered eyelid mask, displacement field `mask x shift`, bilinear warp of the eye patch, pure `warpPatch` for tests, scratch canvas freed on dispose |
| `src/lib/recorder/eyeLandmarker.js` | The shared Face Landmarker in VIDEO mode (CPU delegate), loaded only when the feature is on, reference counted, closed with its last user |
| `src/lib/recorder/effects.js` | Wired into the existing frame loop: `eyeCorrect` and `eyeStrength` settings, landmarks about 6 to 12 times a second with the last result reused, the adjusted frame replaces the camera frame for every later step, `onEyeStatus`, `eyeStatus()`, `eyeStats()`, release on stop or disable; `getEyeSession` / `setEyeSession` for the studio recorder; saved settings never keep it on |
| `RecorderModal.jsx` | Effects panel: the control, opt-in dialog, strength slider, hold-to-compare, live status line, persistent badge (page DOM only) |
| `CameraEffects.tsx`, `Stream.tsx` | The same control in the studio recorder; hold-to-compare shows the raw camera in a separate element, never touching the recorded track |

### The algorithm and its limits

- **Target**: slide each iris toward the middle of its eyelid opening. Deviation is the average of the two eyes (landmark noise differs eye to eye; per-eye correction would look cross-eyed), vertical weighted 0.5.
- **Proportional, never a fixed stare**: the shift is the deviation minus a dead band (4 % of the eye width) times the strength (UI default 0.3), so it is zero at the lens and grows smoothly.
- **Clamp**: at most 15 % of the centre-to-corner distance (half the eye width) by default, hard ceiling 25 %. The iris edge keeps at least 35 % of its radius clear of the eyelid (binary search shrinks the shift).
- **Large look-aways are left alone**: the gain falls from 1 at 16 % of the eye width to 0 at 30 %.
- **Bypass is gradual** (fade up 450 ms, down 180 ms) and names a reason: no face, eyes not clear, tracking paused (no landmarks for 0.6 to 1.2 s), face cut by the edge, face too small (under 12 px per eye, full from 28 px), head turned (0.10 to 0.18, the coaching "looking" limit is 0.12), head tilted (0.30 to 0.50 rad), tracking jumping, blink, look-away too large.
- **Blink**: gate closes with the eyelid opening (closed below 12 % of the eye width, open from 20 %) and with the blendshape blink score; ramps in and out.
- **Smoothing**: exponential (110 ms) with a 0.12 px dead band.
- **Renderer**: mask feather about a quarter of the eyelid opening (1.5 to 6 px), alpha exactly 0 outside the opening so every pixel outside the mask is copied unchanged.
- **Cannot be detected** (stated in the UI notes and the evidence): glasses, glare, reflections, hair or a hand over an eye, and naturalness.

### Rules the code enforces (each has a test)

- Off by default; never stored as on; the opt-in dialog is asked on every enable; the model and engine are not fetched until then.
- The adjustment is baked into the captured track at record time, so the **recording and the export use what the preview showed** (same code, same settings). The page's badge, status line and hold-to-compare are not in the recording (checked on the pixels of two takes).
- If the model cannot load, the take is recorded as the camera shows it and the status says so.
- No new dependency, model, server call, table, key or credit use.

### Evidence

| Item | Level |
|---|---|
| 47 new tests; scoped run 174 files passed, 1 skipped; 1933 tests passed, 1 skipped (was 170 / 1886) | unit |
| Studio `VITE_SUPABASE_URL=https://sb.test npx vite build`: exit 0; the Face Landmarker loader is its own lazy chunk | build |
| `scripts/e2e-outreach/recorder-vo08.cjs`: 28 of 28 checks (flow, takes, badge, bypass) | browser (synthetic) |
| `scripts/e2e-outreach/vo08/perf.cjs`: inference 27 to 52 ms, geometry 0.02 ms, render 0.8 to 1.9 ms, output 1 to 10 fps slower on a software-rendered 4 core machine (full table in the evidence file) | browser (synthetic), no GPU |
| Real faces, real look-aways, glasses, GPU, phone | **none** |
| Production | **none** |

### Recommendation and limits

Keep it **experimental and off by default** (it is). Ship the control only as a labelled experiment until people have reviewed real recordings made with it, on real webcams, with and without glasses. The model's gaze number reacts to only a fraction of a pixel shift, tracking runs on the main thread (30 to 50 ms a look on this CPU-only machine; a worker or the GPU delegate was not tried), and the correction is small by design. Calibration and coaching reports are not part of this slice.


### Review fixes (three defects found in review)

1. **Consent.** The eye adjustment's session flag (`eyeSession` in `lib/recorder/effects.js`) is module state, so closing the recorder and reopening it without a page reload used to bring the correction back with no new opt-in. `mountRecorderStudio` (`features/recorder/mount.tsx`) now clears it when the studio opens and again when it closes, and the camera stream (`Stream.tsx`) stops a camera that finished starting after the studio closed, so the face model and pipeline are released. The quick recorder panel keeps its setting only on its own instance and `saveEffects` stores it as off, so a new panel starts off. Test: `tests/video-outreach/recorder/recorderEyeConsent.vitest.test.tsx`.
2. **Run length.** A look-away run no longer stays open across a closed-eye (or no-face) interval, so closed time is never counted as looking away. Test: `gazeCoach` "review fixes".
3. **Share penalty.** `notLookingShare` is the time inside runs of at least 1 second over rated time, so glances under 1 second no longer lower the score; the percentages still count every second. Test: `gazeCoach` "review fixes".

`gazeCoach.js` stays identical in both repositories except its header comment and the `gazeVector` import line.

Browser check of fix 1 on the built studio: `scripts/e2e-outreach/recorder-vo08-reopen.cjs` (enable, Close, reopen the full-screen recorder without a reload: badge and switch off, no new face model request, a fresh opt-in is asked for; 11 of 11 checks, Chromium fake camera with no face). The full-screen recorder needs `jsx: 'automatic'` in a scratch Vite config to render in this repository's studio build (its `tsconfig` has `jsx: preserve` and the studio config sets no esbuild JSX mode); the tests set it in `vitest.config.ts`, which now also dedupes `react` and `react-dom`.

## VO-08 coaching: eye-contact tracking, live coach, calibration, teleprompter guidance and report (OpenHiggsBolt port)

**Status: merged** (with VO-08 above: OHB 518, RNE 658; see the merge ledger). Not production-verified; no real-face check.

Evidence: [evidence/vo-08-eye-coaching.md](evidence/vo-08-eye-coaching.md). Parity notes: [vo-08-port-note.md](vo-08-port-note.md) section 6. Feature page: `docs/features/studio/video-outreach-eye-coaching.md`. Levels: unit / build / browser (synthetic: an AI-generated still and a warped copy, fake camera, no GPU) / **real face (none)** / production (**none**).

Wording: it **measures and coaches**; it does not correct eye contact. The pixel correction above is a separate experimental option. Every figure is labelled "estimated".

### Ported from remix-new-editor (same behaviour and exports)

| Here | From remix-new-editor | Note |
|---|---|---|
| `src/lib/recorder/gazeCoach.js` | `src/lib/outreach/gazeCoach.js` | copy, importing `gazeVector` from `gaze.js` instead of `faceFrame.js`. Consistency score `100 - 40*min(1,notLooking/0.5) - 35*min(1,longestRun/8 s) - 25*min(1,runsPerMinute/6)` over runs of at least 1 second (a run ends at looking, no face or closed eyes; `notLooking` is the time inside those runs, glances under 1 second are not penalised), sensitivity presets, 400 ms blink filter, hysteresis and dwell, reading detection, calibration, timeline, report, teleprompter advice, throttled warnings. Storage keys `outreach-gaze-coach`, `outreach-gaze-sensitivity`, `outreach-gaze-calibration` |
| `tests/video-outreach/recorder/gazeCoach.vitest.test.js` | its 34 unit tests | ported unchanged |
| `src/lib/recorder/teleprompter.js` | `width` setting | `full` / `medium` / `narrow` (margin 0 / 15 / 28 %), old saved settings load as full |
| `src/components/outreach/EyeContactReport.js` | same file | scan 6 frames a second, at most 400; clickable ranges seek the preview; sensitivity menu re-reads saved frames; "Not sure" below 40% coverage |

### Added for this repository (it had no shared live loop, scanner or consent helper)

| File | What it does |
|---|---|
| `src/lib/recorder/gazeLive.js` | `startGazeLoop` (about 8 readings a second of the camera, over the shared Face Landmarker in `eyeLandmarker.js`; reuses a reading the eye adjustment made in the last 125 ms), `scanFaces` (hidden video seeked frame by frame, then released), `scanTimes`, `faceFromReading`, the face-model consent flag (same key as remix-new-editor, `outreach-vision-consent:face`) |
| `src/lib/recorder/eyeLandmarker.js` | one added method, `latest(maxAgeMs)`: the newest reading any user made, so two features on one camera run the model once. Nothing else changed |
| `RecorderModal.jsx` | the quick recorder (the one the Video Outreach Record step opens): settings switch, consent panel, sensitivity, calibrate and reset, live strip (chip, lens marker, warning, advice buttons), teleprompter Width select, `syncGaze` after every redraw, `stopGaze` on disable and close |
| `features/recorder/app/Teleprompter.tsx` | the full Recorder studio's teleprompter menu gets the Width setting (no live coach there) |
| `OutreachStudio.js` | the report card in the existing Checks tab, `editActions.seekMs` |

### Rules the code enforces (each has a test)
- Off by default; remembered once switched on, but only when the face-model download was agreed to in this browser. The model and engine load only when the coach is on and the camera is in use (the first loop tick), never before.
- One face engine: the same `face_landmarker.task` and instance as the eye adjustment; reference counted; the loop releases it on switch off, closing the recorder or an error.
- The live strip is a DOM layer over the preview (like the teleprompter), `pointer-events:none` except its advice buttons; the recording is made from the camera and screen streams, so it is never in the video (compared on the pixels of two takes).
- Warnings only while recording and not paused, after the state has lasted 2.5 to 5 s by sensitivity, then a cool-down of 8 to 20 s, and never during a blink.
- Calibration only before recording; refused with a plain message when the face is not clear.
- No server, key, credit, dependency, model, table or Beam call.

### Evidence

| Item | Level |
|---|---|
| 63 new tests; scoped run 179 files passed, 1 skipped; 1996 tests passed, 1 skipped (was 174 / 1933) | unit |
| Studio `VITE_SUPABASE_URL=https://sb.test npx vite build`: exit 0 | build |
| `scripts/e2e-outreach/recorder-vo08-gaze.cjs`: 36 of 36 checks | browser (synthetic) |
| Real faces, blinks, reading, calibration on a person, glasses, GPU, phone | **none** |
| Production | **none** |

### Limits left
Real-face thresholds and calibration quality are unverified. The Remotion Recorder studio has the teleprompter Width setting but no live coach. The coach reads the camera on the main thread with the CPU delegate. The consent in the recorder is an inline panel and in the Checks card a browser confirm box (remix-new-editor uses its own dialog for both). Calibration and the report do not know about glasses or glare.



## VO-09 A (gap A): name card and greeting cover, no lip-sync

**Status: merged.** VO-09 (A, B, C, the integration and the final repairs below) was merged as OHB pull request 528 into `main` as `062eddb0998cee845c3578bffc01019139f99f7b`; RNE pull request 673 into `develop` as `c3826eed84bf751e8f65ba581f8651e477a394de`. Not production-verified.

Wording used everywhere: "Covers the mouth while the personalised greeting plays, so no lip-sync is needed. The greeting is a synthetic voice." Nothing in this task lip-syncs, alters the mouth or face, or claims to. The optional paid MuAPI lip-sync (`lib/outreach/lipsync.js`) is unchanged, opt-in and never switched on here; when it is on, the cover steps aside (the mouth is already matched) and only the name card stays.

Why: a spoken name that is swapped in per prospect is played over a presenter whose mouth did not say it. Rather than fake the mouth, hide it for the few seconds the greeting plays, and show the name in writing.

### Audit before the work

| Area | State before | Where |
|---|---|---|
| Name strap | existing editor overlay (`overlay-lower-third`, 8 templates), personal when its text has `{{tokens}}`; no campaign setting, no link to the greeting length | `addons/lowerThirds.js`, `editTools.js` |
| Pictures per prospect | existing: scenes (`{{logoUrl}}`, product / service / location pictures chosen on the research card); a prospect without the picture just does not get the clip | `lib/outreach/scenes.js` |
| Greeting length | existing: the voiceover track runs to the longest per-prospect voiceover (`clipsTimeline` in `draft.js`) | `draft.js` |
| Freeze frame | existing only as the finishing pass (inserts time, one for the whole recording, mixes audio after); not usable as a per-prospect cover | `finishFilters.js` |
| Skip when a value is missing | missing for text: an unresolved `{{firstname}}` stays as written in the composition | `tokenSchema.js` |

### What was added

| File | What it does |
|---|---|
| `lib/outreach/greetingCover.js` (new) | Settings (`draft.greetingCover`, default: nothing), `coverWindow`, `coverProblem`, `greetingCoverTracks`, `greetingCoverTokens`. Builds ordinary timeline clips with the editor's own `newOverlay` / `overlayClip` (lower third, text), so preview, export and the Video Page read one model |
| `lib/outreach/greetingCoverRun.js` (new) | Studio side, at Generate: one JPEG frame of the recording (reused until the recording changes), and where the presenter's own first words start (same silence scan the lip-sync warning uses) |
| `components/outreach/GreetingCoverPanel.js` (new) | Settings under "Lip sync" in the Voice step, with the explanation and the optional "AI-personalized greeting" caption |
| `lib/editor/addons/requiredValues.js` (new) | `missingRequired(clip, profile)`: a clip with `requires: ['firstname']` is left out for a contact without that value (never a raw token, never an invented name) |
| Shared files (small edits) | `draft.js`: import, one `tracks.push(...greetingCoverTracks(...))` before `extraTracks`, one token in `campaignLinks`. `OutreachStudio.js`: import, panel created next to `localVoicePanel`, `voice.appendChild(greetingCoverPanel.render())` before the language row, one `prepareGreetingCover` call before `buildCampaignProject`. `timelineToComposition.js` and `overlayRender.js`: one `missingRequired` line each |

### How it behaves

- **Name card**: the editor's lower third, `{{firstname}}` (and `{{d company ""}}` if chosen), style and position from the existing lower-third templates, shown for the greeting window only. A prospect with no first name gets no card.
- **Window**: the longest voiceover's real duration (the same number the voiceover track uses), cut to the recording and to the start of the presenter's first words when known (`introEnd`), so the cover never hides what they say. The window is shared by the campaign: a shorter name is covered for the same length as the longest.
- **Hold a still**: a frame of the recording (0.1 s in) is held over the camera for the window, fading in (0.15 s) and out (0.25 s). Optional very slow push-in (to 103 %) so it does not read as a freeze-up. Not offered with a background layout (the recording is a bubble there).
- **Their picture** (cutaway): a dark plate plus the prospect's own approved picture (`{{logoUrl}}` and the product / service / location tokens, the same rule as scenes). **The cutaway shows no name by itself.** A prospect without the picture sees a plain dark screen; their first name is on screen only when the separate **Name card** toggle is on (it is off by default). The cutaway clips carry `coversCamera`, so `multiCam.js` draws them above the presenter's picture-in-picture bubble too (website / image / map backgrounds); before, the bubble was drawn above them and the presenter stayed visible, speaking, over the cutaway.
- **Caption**: "AI-personalized greeting", off by default, the editor's plain text overlay, for the same window.
- **Non-destructive**: the recording, its audio and the voiceover track are untouched; everything is extra clips on the published campaign, so export and the Video Page hand-off get it through `preparePublishProject` unchanged.
- **Default**: no `greetingCover` in the draft (or "none", nothing on) builds exactly the project built before (test).

### Evidence

| Item | Level |
|---|---|
| `tests/video-outreach/outreach/greetingCover.vitest.test.js` (22) and `components/GreetingCoverPanel.vitest.test.js` (3): defaults, normalisation, window from the real duration, card timing, skip without a name (in the composition), cutaway plate, freeze, lip-sync on, no-choice equals before, Video Page hand-off keeps the clips, studio preparation | unit |
| Scoped run `npx vitest run apps/video-outreach tests/video-outreach tests/outreach netlify/functions`: 182 files passed, 1 skipped; 2030 tests passed, 1 skipped (was 180 / 2005) | unit |
| Studio `VITE_SUPABASE_URL=https://sb.test npx vite build`: exit 0 | build |
| Real export (Chromium, the studio's export runner, WebCodecs) of four 8 s MP4s from a synthetic presenter (moving test pattern), a 1 kHz tone as the greeting and an orange square as the logo, measured with ffprobe / ffmpeg (`scripts/e2e-outreach-vo09/`): duration 8.000 s = plan, H.264 1280x720 30 fps + AAC. Hold a still: frame-to-frame difference 0.001 (YAVG) from 0.5 s to 2.1 s, against 2.4 to 3.2 on the same pattern without the cover; the frame at 1.2 s shows the 0.1 s timestamp. Card: visible 0.07 s to 2.37 s inside the 2.4 s window, gone after. Greeting tone 0.00 to 2.40 s, same start as the card. Cutaway: plate, logo and card on screen at 1.2 s. A prospect without a first name: no card, cover still held | browser (synthetic) |
| A real person, a real Kokoro greeting, a real prospect list, phone, how it looks to a viewer | **none** |
| Production | **none** |

### Limits left

- The window is the longest greeting of the campaign, not each prospect's own length.
- The cover starts at 0 s: the greeting plays at the start of the recording (the Record step already asks for a pause there). A greeting that is placed later is not supported.
- Hold a still needs the recording to fill the frame (no background layout); use the picture cutaway there. A still of a person who is moving at 0.1 s may be a blink or a half-open mouth: the first 0.1 s of a recording is not checked.
- The skip rule reads the contact's first name as it is in the list; a wrong or misspelt name is shown as written. Nothing is looked up.
- The caption wording is a plain disclosure the customer may show; whether it is required is the customer's decision, not legal advice.
- The studio preview of one prospect is not re-checked in a real browser UI: the settings panel is tested in jsdom, the clips in the real export.

### VO-09 gap A follow-up: each prospect's own window, the start, a better still, and the Generate flow proved in a browser

Corrections to the section above (the "Window" bullet and the first two "Limits left" no longer apply as written).

- **Per-prospect window.** The card and cover clips still end at the campaign-wide window (so the editor preview and a link with no contact show that), but each clip now carries `endByContact: { [contactId]: endSeconds }`, read by `timelineToComposition` (`clipSeconds(clip, T, profile)`; it only ever shortens). A prospect's end is their own voiceover duration (`variants[id].duration`), cut to the recording and to the presenter's first words (`introEnd`). A listed prospect with no greeting of their own (no first name, or not voiced) hears the fallback greeting, so they get the fallback's measured length (`draft.voice.fallbackDuration`); with no measured length they keep the campaign-wide end. A greeting under 0.5 s means no cover and no card for that prospect. "Same audio" campaigns still get nothing. A contact id the link does not carry (a bare page with no `?c=`) keeps the campaign-wide end, which is also what the editor preview shows. The slow push-in keyframe still runs to the campaign-wide end, so for a shorter prospect it stops a little short of 103 %.
- **Start offset.** The voiceover track starts at 0 today and still does. That value is now one constant (`GREETING_START` in `draft.js`) used by the voiceover item and passed to `greetingCoverTracks`, which starts the cover, the card and the caption from it and measures the window from it. Moving the greeting later would move all of them together; nothing places it later yet.
- **Still frame.** `lib/outreach/stillScore.js` (new, pure): `scoreStill` (face present; opening = `jawOpen` minus `mouthClose`; eyes from `eyeBlinkLeft/Right`; a mouth open more than 0.25 or an eye shut more than 0.5 is never chosen), `stillScanTimes` (0.1 s to 2.5 s at 4 fps), `pickStillTime` (best score, the earlier of near ties). `greetingCoverRun.js` `bestStillTime` reads those frames with the existing shared Face Landmarker (`acquireFaceLandmarker`, `videoSeeker`, `faceFromReading`) only after the same face-model consent as the eye check (`outreach-vision-consent:face`, a browser confirm box as in the other scans). Declined, no model, no face, or no frame that qualifies: the 0.1 s frame exactly as before. The landmarker and the hidden video are released in `finally`; only the already-uploaded still is uploaded. The chosen time is stored in `draft.greetingCover.still.at`. A still made earlier is reused for the same recording, so it is not re-chosen if the person agrees to the face model later (change the recording or clear the setting to redo it).
- **Shared-file edit sites.** `draft.js`: `GREETING_START` const, voiceover `start/end`, the `greetingCoverTracks(...)` call (adds `greetingStart`, `variants`, `fallbackSeconds`, `contactIds`). `timelineToComposition.js`: `clipSeconds` takes the profile and applies `endByContact`; one call site. `OutreachStudio.js`: the `prepareGreetingCover` call gains an `ask` function (the face-model question). `greetingCover.js`, `greetingCoverRun.js`: edited; `stillScore.js`: new.

#### Evidence (follow-up)

| Item | Level |
|---|---|
| `tests/video-outreach/outreach/greetingCoverFollowup.vitest.test.js` (18): own window per prospect (own, capped by recording and first words, fallback length, none, preview), same audio gets nothing, start offset, scoring, picking, scan times, consent asked first and declined means no model, release in `finally`, abort, the chosen time reaches the still | unit (synthetic readings, no real faces) |
| Real Chromium, the built studio, the real UI (`scripts/e2e-outreach-vo09/generate-flow.cjs`): AI intro step (the Voice section) > name card on > cover "hold a still" or "their picture" > Generate for 3 prospects (Annabelle, Bo, one with no first name). Stand-ins: host page and signed-in user, Supabase (uploads kept in memory), the speech service (tone files of 3.6 s, 1.4 s; the no-name prospect plays the 2.0 s fallback), a fake MuAPI key, the presenter (a moving test pattern, silent for 3 s then a 220 Hz tone), the face model file (upstream file served locally). No real person, voice or service | browser (synthetic) |
| What the UI really did: the cost question, then (hold a still only) the face-model question; the model was requested; the still was captured, uploaded (a 22 KB JPEG) and wired in; `introEnd` measured 3.0 s from the recording's audio; 3 campaign links; project tracks `track-greeting-freeze` / `track-greeting-cutaway` and `track-greeting-card`; no page errors. The test pattern has no face, so the scan found none and the 0.1 s frame was kept. Answering Cancel to the face-model question: no model request, same 0.1 s frame. With the model file unreachable: the model request failed and Generate still finished with the 0.1 s frame | browser (synthetic) |
| Export of the published project with the studio's own export runner (Chromium, WebCodecs), per prospect, measured with ffprobe / ffmpeg: 8.000 s H.264 1280x720 + AAC each. Hold a still, frame-to-frame difference near 0 inside each prospect's own window and 3.0 or more after it: Annabelle ends at 3.0 s (capped by her first words, her greeting is 3.6 s), Bo at 1.4 s, the no-name prospect at 2.0 s (the fallback). Card "Annabelle" and "Bo" visible in the window, none for the no-name prospect. Cutaway: plate, picture (Annabelle only) and card; Bo and the no-name prospect see the plate. Greeting tones per prospect at the planned lengths | browser (synthetic) |
| A real face (the closed-mouth, open-eyes choice with the real model on a person), a real device, a real Kokoro or paid greeting, production | **none** |

#### Defects found by the browser run

None in the cover flow. Notes: the export runner needs a single React copy in the build (a version mismatch between two installed copies breaks it; this sandbox needed a scratch build config outside the repo, the product build is unchanged). The stand-in host answers 404 for the studio's Netlify token function; that is not the product.

#### Limits left (after this follow-up)

- A prospect not listed in the campaign (a bare link with no `?c=`) and the editor preview show the campaign-wide window.
- Greeting placed later than 0 s is carried by one constant but not offered anywhere.
- The still is chosen only from the first 2.5 s and only with the face model; a recording where the face is not found keeps the 0.1 s frame. Blendshape thresholds (0.25 mouth, 0.5 eyes) are unverified on real faces.
- The still is not re-chosen for a recording it was already made for.

## VO-09 B (gap B): record the name yourself, per prospect (OpenHiggsBolt)

The presenter records a short "Hi {name}," clip for each prospect, in their own voice and on camera. The clip plays at the greeting position of that prospect's video. It is an alternative to the synthetic greeting voice, never a replacement: the Kokoro greeting and the optional paid MuAPI lip-sync path are unchanged. There is **no lip-sync of any kind and no change to any pixel of a face**; the clip is played as recorded.

### What is reused and what is new
- Reused unchanged: `RecorderModal` (camera mode, teleprompter with the script line, notes, "Read as" prospect, recovery journal with Web Locks), `uploadToStorage` (50 MB limit, retries, the existing storage-quota handling), `persistAudio`, the draft in localStorage, `buildCampaignProject`, the `clip.aiPerContact.variants[contactId]` per-contact video mechanism, `tts.variants[contactId]` for the greeting voice, `timelineToComposition`, `renderContactVideo` (per-prospect MP4) and `generateCampaign` (bulk). No new table, bucket, dependency, endpoint or paid call.
- New: `lib/outreach/nameClips.js` (pure rules, splice), `components/outreach/NameClipPanel.js` (the "Record the name yourself" card in the Voice step), tests, and `scripts/e2e-outreach/name-clips-vo09.cjs`.
- Shared-file edit sites: `lib/outreach/draft.js` (import; four draft fields `nameClips`, `nameClipsPublished`, `nameSilence`, `nameJoin` with `loadDraft` normalising them; `buildCampaignProject(..., nameSilenceUrl)` and one splice line before "Personal additions"); `components/OutreachStudio.js` (imports, panel creation before "Campaign tiers", `voice.appendChild(nameClipPanel.render())`, `voicedContacts()` in `generateCampaign` so clip prospects are not voiced, the silent greeting upload, `nameClipsPublished`, the table "Hears" text). `RecorderModal.jsx` is not changed.

### How it works
- Queue: every prospect with an **approved first name** is listed (a prospect without one is skipped, never guessed from the email or company). Each row shows the line "Hi {firstname},", its state (not recorded / recorded / failed / stale / in video or not yet in video), an optional pronunciation note (passed to the recorder as a note, never shown in the take), and Record / Re-record / Play / Remove. After a take, the recorder opens for the next prospect that still needs one (can be turned off); the arrow keys move between Record buttons.
- Take checks (`judgeTake`): refused over 8 s, under 0.5 s, no audio, or silent; warns over 5 s or when quiet. The length used is the longest of the recorder's count, the decoded sound and the file's own length, so a clip is never cut short. Screen-only and audio-only takes are refused.
- Keys and staleness: a clip is stored under the prospect id and the name text it was recorded for (`id|lowercased name`). If the approved name changes, the clip is `stale`, is never used, and the row asks for a new recording.
- Splice (`spliceNameClips`): the recording's first `slot` seconds are replaced by the prospect's clip as an intro edit part; the rest of the recording follows from `trimIn + slot`. `slot` is the longest clip rounded up to 0.1 s. A shared project has one timeline length, so every prospect's video has the **same length** as before and nothing is added.
- Honest trade-off: for prospects with a clip, the first `slot` seconds of the shared recording are not heard or seen. The panel warns (reusing the lip-sync "opening pause" idea) if the recording speaks in that window. A clip shorter than the slot ends early inside the slot and its last frame is held (measured below).
- Greeting voice: a clip prospect's greeting variant is a 0.1 s silent WAV (uploaded once) so the synthetic greeting never plays over their own voice, and they are skipped when voices are generated (nothing requested or paid for them). A prospect without a clip keeps the campaign greeting, with the campaign's fallback if they have none. If the silent file cannot be stored, publishing stops with an error rather than layering the synthetic greeting.
- Optional join: `nameJoin` `cut` (default) or `fade` (a fade transition at the end of the slot; it also applies to prospects without a clip, and the UI says so).
- Level matching: the recorder's existing "Even out my voice" is advised (a warning if the take is quiet), not forced.
- Exclusions: with lip-sync turned on, clips are not used (the panel says so); `kind: 'same'` or a recording shorter than the slot means no splice.
- Preview and export agree because both read the same published project through `timelineToComposition`. A new or replaced clip reaches the published project on "Publish again" (the panel shows which clips are not yet in the video).

### Evidence
| Item | Level |
|---|---|
| 41 new tests (`nameClips.vitest.test.js` 27, `NameClipPanel.vitest.test.js` 14 incl. real-length rule); scoped run 182 files passed, 1 skipped; 2046 tests passed, 1 skipped (was 180 / 2005) | unit |
| Studio `VITE_SUPABASE_URL=https://sb.test npx vite build`: exit 0 | build |
| `scripts/e2e-outreach/name-clips-vo09.cjs`: 38 of 38 checks (3 prospects recorded with the fake camera and mic, queue states, bulk generate, five per-prospect MP4 exports analysed with ffprobe/ffmpeg: right clip in the right prospect's output at the greeting position, same length for all, audio present, Dan and the no-name prospect fall back to the shared recording with their greeting, re-record replaces only Bob, a renamed prospect's clip goes stale and is not used, a 9.5 s take is refused). Results `docs/video-outreach/evidence/vo-09-name-rerecord.json`, screenshots in `docs/video-outreach/evidence/vo-09-name-rerecord/` | browser (synthetic) |
| A real person, real voices (Kokoro), real Supabase/Storage, GPU, phone, production | **none** |

### Limits left
Everything in the browser run is synthetic: a fake camera and microphone (no real person), seeded tones instead of Kokoro greetings, in-memory stand-ins for Supabase and storage. The clip replaces the opening seconds of the shared recording rather than lengthening the video. A failed take is kept only in memory for the session (a closed tab loses it; the recorder's own journal still recovers an interrupted recording). A new clip needs "Publish again" to reach already-shared links. Name clips and lip-sync are mutually exclusive. Join quality (cut vs fade) on a real recording was not judged.

## VO-09 C (gap C): greeting vs mouth check (OpenHiggsBolt)

Feature page: `docs/features/studio/video-outreach-greeting-mouth-check.md`. Levels: unit / build / browser (synthetic: a still portrait, a tone-burst greeting, no GPU) / **real talking face (none)** / production (**none**).

Wording: it **checks whether the greeting would play over a moving mouth**; it measures and advises. It does not lip-sync, does not change a pixel, and does not touch the optional paid MuAPI lip-sync (shown as information only, never blocked or switched on). Every figure is "estimated".

### Added (new modules; two small edits to shared files)

| File | What it does |
|---|---|
| `src/lib/outreach/mouthCheck.js` | Pure. Mouth activity series, light smoothing, per-take normalisation, "visibly talking" decision, RMS speech envelope (20 ms hop), correlation, verdict, `mouthAdvice(verdict)` returning option ids `['name-card','cover','rerecord-name','paid-lipsync']` for the integrator to wire (empty unless risky) |
| `src/lib/recorder/mouthScan.js` | Reads only the greeting window (10 frames a second, at most 10 s) with the shared Face Landmarker in `eyeLandmarker.js` (reuses `videoSeeker` and `faceFromReading` from `gazeLive.js`); decodes the greeting audio on the device; releases the model and the hidden video |
| `src/components/outreach/MouthCheckSection.js` | The "Greeting vs mouth" section: button, same consent key and question as the gaze scan, verdict, timeline, safe options as text |
| `EyeContactReport.js` (shared) | one import, one optional `mouth` option, one `appendChild` of the section before `return box` |
| `OutreachStudio.js` (shared) | one `mouth: { getGreeting, getVideoSeconds, scan, loadGreeting }` option in the existing `createEyeCheck({...})` call (about line 1441) |

### Formula and thresholds (constants exported from `mouthCheck.js`)
- `raw = jawOpen*(1 - 0.5*mouthClose) + 0.4*max(mouthFunnel, mouthPucker)`; gaps of one frame are filled, then smoothed with weights 0.15/0.7/0.15 (light: at 10 fps a 4 Hz syllable rhythm is only 2.5 frames a cycle).
- `lo`/`hi` = 10th/95th percentile of the scanned window; `range = hi - lo`; normalised `n = clamp((raw - lo) / max(range, 0.03), 0, 1)`. The 0.03 floor is the only absolute value: a still mouth is not stretched into fake movement.
- Visibly talking = `range >= 0.03` and at least 20% of frames with `n >= 0.4` and `flux >= 0.15` (share of steps with `|dn| >= 0.12`).
- Greeting envelope: RMS, 20 ms hop, 40 ms window, averaged over each frame slot, divided by its 95th percentile.
- Agreement = best Pearson correlation of mouth and envelope over lags of -200..+200 ms, floored at 0, from at least 8 paired frames.
- Verdict: **unknown** under 40% face coverage (never scored), no frames or too few; **ok** when not visibly talking, or agreement >= 0.6; **risky** when visibly talking and agreement < 0.6.
- Limits of the score: a lag search lets some chance correlation in; a 10 fps sample cannot see fast closures; it says nothing about what was said.

### Evidence

| Item | Level |
|---|---|
| `mouthCheck.vitest.test.js` (17) and `MouthCheckSection.vitest.test.js` (9): talking correlated, talking uncorrelated, closed mouth, a slow open, no face, 36.7% vs 40% coverage, normalisation across takes and across voice loudness, lag tolerance, consent, advice ids, release | unit (synthetic series) |
| Studio build `VITE_SUPABASE_URL=https://sb.test npx vite build` | build |
| `scripts/e2e-outreach/recorder-vo09-mouth.cjs`: button, consent (accepted and declined), 20-frame window, "ok" verdict on a still portrait, model released (a second run requests the model again), nothing uploaded | browser (synthetic) |
| jawOpen on real talking faces, "risky" on a real mouth, beards, glasses, side-on poses, threshold usability | **none** |
| Production | **none** |

### Limits left
The "risky" display and the advice list were exercised only on synthetic series; the fake camera shows no person who talks. The check uses the one greeting on the Voice step, not each prospect's own. The option buttons (name card, cover, re-record the name) are not wired here: they render only if the studio passes a handler per option id (`options`), which the integrator does when those features exist.

### VO-09 gap C follow-up: each prospect's greeting, a responsive and cancellable scan, advice contract, synthetic mouth signal

This supersedes "Limits left" above where they differ. Levels: unit / build / browser (synthetic) / **real talking face (none)** / production (**none**).

1. **Per-prospect greetings.** `lib/outreach/mouthGreetings.js` `draftGreetings(draft)` finds each prospect's own greeting the way the campaign does: the greeting text with that prospect's details filled in (`resolveLineFor(contactProfile(c))`, after the local-voice respellings when the free local voice is on), looked up with `cachedVoice` in `draft.voiceCache` (where the Voice step and the campaign keep voiced greetings). It never makes a voice request. A prospect with no voiced greeting falls back to the single Voice-step greeting (as the campaign plays it); with neither, it is counted as not checked. Identical audio (same URL) is one greeting. At most **12 distinct greetings** (`MAX_DISTINCT_GREETINGS`, the first ones in prospect order) are decoded; the card says how many were left out. The mouth is scanned **once** over the longest greeting (at most 10 s); each greeting is then judged on the frames inside its own length (`framesWithin`). The summary (`summarizeGreetingChecks`) is the **worst** greeting's verdict (risky, then not sure, then ok), the count ("May look out of sync for 4 of 12 checked greetings (9 prospects)"), the first 5 affected prospects, and the timeline of the worst greeting. Unknown/ok semantics and the 40% coverage floor are unchanged. Draft edits that change greetings (`stamp`) invalidate an old result.
2. **Main-thread scan.** The scan runs on the main thread (the shared Face Landmarker lives there and is reference counted with the live check). It now gives the page a turn after every frame (`scheduler.yield()` when present, else `setTimeout(0)`), shows progress text and a **Cancel** button that aborts at the next frame (and the greeting loads), and releases the model and the hidden video in `finally`. Measured with `scripts/e2e-outreach/vo09/perf.cjs` (`docs/video-outreach/evidence/vo-09-perf.json`), real code, headless Chromium, 4 vCPU sandbox VM, **software rendering, no GPU: an upper bound**; the source is the synthetic portrait video below. Two runs each:

   | Window | Frames | Wall time | of which model load | Longest long task (all) | Longest long task after the model was ready | Longest rAF gap after the model was ready | One face read (median / max) |
   |---|---|---|---|---|---|---|---|
   | 2 s | 20 | 1.81 s, 1.82 s | 0.73 s, 0.74 s | 149 ms, 149 ms | 99 ms, 74 ms | 83 ms, 67 ms | 27 / 96 ms, 27 / 75 ms |
   | 10 s | 100 | 7.76 s, 7.60 s | 0.86 s, 0.77 s | 193 ms, 151 ms | 85 ms, 78 ms | 67 ms, 50 ms | 26 / 85 ms, 26 / 78 ms |

   Reading: about 0.7 to 0.9 s of each scan is building the model (every run builds it again because it is released at the end), a 10 s window costs about 7.7 s of wall time, and between frames the page is free (median rAF gap 16.7 ms). The page is blocked for one face read at a time (median about 27 ms, worst seen about 100 ms) and for about 150 to 190 ms once, while the model is built. On a real device the CPU model runs on different hardware; this is not a device measurement. A Cancel after 5 frames returned in about 1.0 s with the model released (browser spec).
3. **Advice buttons: the contract.** The section renders the advice ids from `mouthAdvice()` (`name-card`, `cover`, `rerecord-name`, `paid-lipsync`; empty unless risky). The studio passes `mouth: { options }` in the `createEyeCheck({...})` call in `OutreachStudio.js` (the comment there marks the spot): `options = buildAdviceOptions({ 'name-card': (ctx) => ..., cover: (ctx) => ..., 'rerecord-name': (ctx) => ... })`. A handler is `(ctx) => void` with `ctx = { affectedIds: string[] }` (ids of the prospects whose greeting looks risky; `[]` for the single-greeting fallback). `buildAdviceOptions` keeps only those three ids and only functions; `paid-lipsync` (and `paid-lip-sync`) can never be wired: it stays information only, is never switched on or blocked. An id with no handler is shown as text only; a handler that throws is contained. `adviceItems()` is the tested helper the section renders from. The sibling branches (name card, name re-record) are not imported here.
4. **Synthetic mouth signal (the honest result).** `scripts/e2e-outreach/vo09/perf.cjs` runs the real Face Landmarker over three 10 s clips made locally with ffmpeg from a public-domain NASA portrait (a real photograph, not a talking person): `talk` (a dark ellipse over the mouth whose height follows a 4 Hz envelope), `held` (a constant half-open ellipse) and `none` (no ellipse). **The model's jawOpen did not respond to the drawn mouth**: jawOpen over the 100 frames was 0.007 to 0.013 for `talk` (median 0.011, range 0.006), 0.011 to 0.014 for `held` and 0.007 to 0.012 for `none`; the correlation of jawOpen with the 4 Hz envelope that was drawn was 0.23 for `talk` against 0.09 and 0.07 for the two controls (not a usable response, and nothing on which to tune). The shipped verdict therefore stayed `ok` / `at-rest` for all three against synthetic greeting envelopes (in step, a quarter cycle late, steady). So the "risky" path through the real face model was **not** exercised; it stays unit-tested on synthetic series only, and how jawOpen behaves on real faces that talk (the model's own notes: it peaks near 0.18) remains **unverified**. No threshold was changed.
5. **Not done / still open.** Real faces, real devices, beards, glasses, side-on poses, production. Per-prospect greetings are only those already voiced (before "Generate", prospects use the fallback greeting or are not checked). The 12-greeting cap means a large campaign is checked on its first 12 different greetings.

## VO-09 integration (A + B + C together)

The three VO-09 branches (A name card and greeting cover, B record the name yourself, C greeting-vs-mouth check) were merged and wired. Nothing here lip-syncs, alters a face or mouth, adds a dependency, model, table, paid API or Beam deployment; `lipsync.js` and pricing are untouched.

### Rules between the three (each has a test in `tests/video-outreach/outreach/vo09Integration.vitest.test.js`)
- **Clip prospect (B) vs cover and card (A).** A prospect whose own clip plays hears their real voice (their greeting entry is a 0.1 s silent file). They get **no held still, no picture cutaway and no "AI-personalized" caption**. The **name card still follows its own toggle** (deliberate: the card is not tied to a synthetic voice) and lasts as long as their clip. Without this wiring a clip prospect fell into the campaign fallback window and was covered; `draft.js` now passes `ownClips` to `greetingCoverTracks`, which gives them an end equal to the start for cover and caption and their clip length for the card (`ownClipEnds`). A greeting under 0.5 s never gets a cover or card from A on its own.
- **Lip-sync on.** The cover steps aside (the card stays) and name clips are not used. The build now treats `draft.voice.lipsync` as "synced" for the cover too, so the build agrees with what both panels say even before a lip-synced intro exists.
- **Mouth check (C) and clip prospects.** They are **not checked** (not ok, not risky, not counted under the fallback greeting): `collectGreetings({ skip })` returns `skipped`; the summary line says "N more prospects were not checked (their own recorded name clip plays)" and a note says why. If every prospect has a clip the check says so instead of comparing nothing. The result is re-made when clips change (the stamp includes them).
- **One face-model consent.** `outreach-vision-consent:face` is read and written by the eye check, the still scan (A) and the mouth scan (C); one question per browser, and each scan releases the model and hidden video in `finally` (tests count the release calls).
- **Track order** is fixed: the camera track (clip slot, then the body of the recording), the greeting voiceover, the optional join (`nameJoin: fade`), the held still or cutaway, the name card and caption, the editor's personal additions, then the pictures. Preview, export and the Video Page all read the one built project (`preparePublishProject` keeps the order and every cover field); a test compares the composition of each prospect from the built and the published project.
- **Publish again.** One Generate (or "Publish again") makes the still (A) and puts the clips in the video (B). A new or replaced clip shows "not published yet" until it is published; a cover change resets the campaign so Generate is needed; neither status is wrong when only one of them changed.

### Advice buttons (C's contract, wired in `OutreachStudio.js`)
`createEyeCheck({ mouth: { options: buildAdviceOptions({...}) } })`: `name-card` turns the name card on and focuses its switch; `cover` sets "hold a still" (their picture when a website background is used) and focuses the choice; `rerecord-name` focuses "Record the name yourself" and marks the affected prospects in its queue (`data-name-clip-affected`). Each moves to the AI intro step first. The paid lip-sync is never given a button. Small public methods were added to the panels: `GreetingCoverPanel.enableNameCard()`, `.chooseCover()`, `NameClipPanel.highlight(ids)`.

### Evidence
| Item | Level |
|---|---|
| `vo09Integration.vitest.test.js`: 22 tests (12 fail without the wiring) | unit |
| Scoped run `npx vitest run apps/video-outreach tests/video-outreach tests/outreach netlify/functions`: 189 files passed, 1 skipped; 2157 tests passed, 1 skipped | unit |
| Studio `VITE_SUPABASE_URL=https://sb.test npx vite build`: exit 0 | build |
| `scripts/e2e-outreach-vo09/integration.cjs`: 34 of 34 checks. One campaign of 5 prospects (Ann has a recorded clip, Bob and Dan ordinary, Cara renamed Cathy so her clip is stale, one without a first name), cover = hold a still, name card and caption on, one Generate, three MP4 exports with the studio's own export runner, analysed with ffprobe and ffmpeg | browser (synthetic) |
| Mouth check run on the synthetic presenter (still portrait): "Looks fine"; Ann counted as not checked; no second face-model question | browser (synthetic) |
| RISKY verdict display and the three advice buttons: the scan result is **injected** (a scratch build swaps `mouthScan.js` for a stub that returns synthetic frames and a synthetic greeting envelope when `window.__ovMouthInject` is set); no real face produced it | browser (injected) |
| A real person, real talking mouth, real device, real voices, real storage, production | **none** |

Numbers from the browser run: each export 12.011 s against a planned 12 s timeline; Ann's slot 2.4 s (her clip, 2.4 s, Cara's stale 2.8 s clip is not used); Ann's picture is the camera clip until 2.4 s, then the recording, with a name card and no caption, and she hears no AI tone; Bob's held still ends at about 2.43 s (his 2.66 s greeting minus the 0.25 s fade-out) and he has the card; the no-name prospect's still ends at about 1.77 s (the 2.0 s fallback greeting minus the fade-out) and has no card; the face model was asked for once in the whole session (at Generate) and not again at the mouth check.

### Limits left
The recording used is a still portrait with a moving marker, so the mouth check sees a mouth that does not move; the displayed risky state is injected. Cutaway ("their picture") with a clip prospect is covered by unit tests only, not exported. The scratch build used for the browser run is made outside the repository (react de-duplicated to one copy, `esbuild.jsx` automatic, the `mouthScan.js` stub).

## VO-09 final repairs (review findings on PR 528)

These are personalized-greeting alternatives. None of this modifies the presenter's mouth, and no lip-sync is claimed. No new dependency, key, model or migration.

| Finding | Repair | Where |
|---|---|---|
| A. A prospect whose clip does not fit the recording was left out of voiceover generation while the splice was rejected, so they heard no greeting at all | One shared rule `clipFits(duration, recordingSeconds)` (at most 8 s, at least 0.5 s of recording after the clip, length rounded up to a tenth). `eligibleClips` / `ineligibleClips` / `hasUsableClip` / `voicedContacts` / `publishedSnapshot` / `spliceNameClips` / `slotSeconds` all use it, and the timeline uses the same `recordingSeconds`. A clip that does not fit never removes a prospect from voicing, and never blocks the clips that do fit (the slot follows the longest eligible clip). The queue row and a panel banner say which clips are not used and offer "Record again" (shorten or replace) or "Use the personalized greeting"; the Generate notice repeats it | `nameClips.js`, `NameClipPanel.js`, `OutreachStudio.js`, `draft.js`, `mouthGreetings.js` |
| B. Removing or replacing a published clip made "Publish again" disappear and implied links had changed | `draft.nameClipsPublished` is the snapshot of what the last publication contained and is changed only by a successful publication (`publishedSnapshot()`, assigned after `publishVideo` returns). `pendingClipChanges()` compares it with what would be published now (added / replaced / removed, including a renamed or no-longer-fitting clip). The row shows "Pending", the Publish again button stays while anything is pending, and the messages say published links keep the previous clip until republished. A failed republication leaves the snapshot and the previous published video untouched | same |
| C. Mouth check stuck on "Checking..." when the recording, greeting or campaign changed mid-check | A run belongs to its recording URL and greeting stamp. `render()`, `run()` and the end of a run drop an outdated run (aborting it, clearing the state), so the button is free for a new check; an old result can never replace a newer one (identity check on the run). Still advisory only | `MouthCheckSection.js` |
| D. Cutaway copy promised a name; presenter bubble stayed over the cutaway | Copy corrected in `GreetingCoverPanel.js`, in the header of `greetingCover.js` and above. The cutaway clips are drawn above the bubble (`coversCamera`, one line in `timelineToComposition.js`, one condition in `multiCam.js`) | see above |

### Evidence (honest labels)

| Check | Result | Kind |
|---|---|---|
| `tests/video-outreach/outreach/vo09Repairs.vitest.test.js` (15): the one rule, mixed eligible and ineligible clips (3 s recording, clips of 3.0 / 2.0 / 2.4 s), voicing keeps the ineligible prospect, splice / voicing / mouth check / snapshot agree, pending removal / replacement / rename / new clip, cutaway above the bubble | pass | unit |
| `components/NameClipPanel.vitest.test.js` (+4: remove keeps the snapshot and the Publish again button, replace, republish success, republish failure, ineligible warning with shorten / replace / use-greeting), `components/MouthCheckSection.vitest.test.js` (+5: recording swapped mid-check, outdated run finishing late, greeting changed, overlapping runs, still advisory; the four that test the repair fail on the code before it), `components/GreetingCoverPanel.vitest.test.js` (+1: cutaway copy) | pass | unit (jsdom) |
| Scoped run `npx vitest run apps/video-outreach tests/video-outreach tests/outreach netlify/functions`: 191 files passed, 1 skipped; 2186 tests passed, 1 skipped | pass | unit |
| `VITE_SUPABASE_URL=https://sb.test npx vite build` in `apps/video-outreach` after merging main (recorder JSX fix, #524): exit 0 | pass | build |
| Real Chromium (headless, the build's own `export-runner.html`, WebCodecs), 13 MP4s, H.264 1280x720 + AAC, measured with ffprobe / ffmpeg (`scripts/e2e-outreach-vo09/repairs-*`). Stand-ins: synthetic colour "presenter", tones for voices, a colour square for the logo; **no real person, voice, face or device** | see below | browser, synthetic |

What the exports show (frame colour of the presenter is blue, a recorded clip is red, a replacement clip is green; tones identify whose audio plays):

- Recorded name clip (10 s recording, Ann, 2.4 s clip): red frames 0 to 2.4 s, then the blue recording; audio 440 Hz (the clip) then 220 Hz (the recording). Bob (no clip) hears his own greeting tone (880 Hz), the prospect without a name hears the fallback greeting (770 Hz). All exports 10.005 s, equal to the planned 10 s timeline of the preview model.
- Name card on and off: Bob's card ("Bob") is drawn on the cutaway frames; the prospect without a first name has none; with the card off there is no name anywhere on the cutaway.
- Greeting cover on a website-style background (presenter in a bubble): the bubble centre is the dark plate (RGB 10,12,16) during the greeting and the presenter again afterwards (25,80,158). The same composition built the way it was before the repair shows the presenter (25,80,158) in the bubble during the greeting. A prospect with no picture sees a plain dark frame (11,11,14) and no name.
- Ineligible clip (3 s recording, Jane's clip 3.0 s): Jane's export is the plain recording with her own greeting tone (1000 Hz); Omar's 2.0 s clip plays (red frames, 440 Hz); Lena (no clip) has her greeting (880 Hz). All 3.008 s, equal to the plan.
- Removed and replaced clips: the project published with Ann's clip plays it (red, 440 Hz); after removal and republication Ann sees the recording and hears her own greeting (1200 Hz); after replacement she sees the green clip and 660 Hz. Until republication the previously published project is unchanged (the snapshot is kept; the failed-republication case is a unit test, not exercised against a real failing network).
- Not covered here: the studio UI itself in Chromium (the panels are tested in jsdom; the earlier integration harness `integration.cjs` was not re-run against these repairs), real storage / publication, real faces and real devices. Screen+camera is one recording file in this studio, so it is the same composition as camera-only. This sandbox's install has two React copies (19.3.0 at the repo root, 19.3.1 in `apps/video-outreach`), so the exports used a scratch build of the same source that aliases React to one copy (as the earlier harnesses did); the plain studio build above is the one that exited 0. Real-face calibration, real-device testing and cross-browser verification are carried forward to VO-11.

**Name card length (review fix).** The name card has its own base window: the longer of the synthetic greeting window and the longest recorded clip that plays (eligible by `clipFits`); each prospect's `endByContact` trims it to exactly their own greeting or clip, never beyond the recording. Cover and caption keep the synthetic window (a long clip does not lengthen them). Before, `endByContact` could only shorten the base, so a 4 s clip with a 1.5 s greeting lost its card after 1.5 s. Measured (real Chromium export through the studio build's export runner, synthetic media): Ann, 4 s clip, 1.5 s fallback greeting: the card "Ann" is on screen at 3.5 s and gone at 4.4 s (clip ends at 4.0 s); Bob (AI greeting 1.6 s) has his card at 0.8 s and not at 3.5 s; all exports 10.005 s against the planned 10 s. Unit tests: `vo09Repairs.vitest.test.js` (4 added).

**Camera below the cutaway even with later scenes (review fix).** `applyMultiCam` now places the camera above every non-covering media layer and puts all `coversCamera` layers (and the name card / caption that followed them) directly above it, wherever they sit in the list; `sceneTracks()` is appended after the cover tracks, so a closing or other scene used to push the camera above the cutaway. Without a covering layer the order is unchanged. Measured (real Chromium export through the studio build's export runner, synthetic media; website-style background, cutaway at the start, name card, closing picture scene): bubble centre RGB (13,15,19), the dark plate, at 0.5 s and 1.2 s (greeting window 1.6 s), presenter (25,80,158) at 2.0 s, 5.0 s and 8.5 s; closing scene visible at 8.5 s; export 10.005 s against the planned 10 s. Layer order of the composition: site, closing scene, camera, cutaway plate, cutaway picture, name card. Unit tests: `vo09Repairs.vitest.test.js` (4 added; the two that cover the scene case fail on the previous code).

**Review round 4.** (1) An unmeasured opening pause (`null` while the silence scan runs, `undefined`, NaN) is now unknown everywhere before any comparison or `toFixed`: `slotWarning` (it threw on `null`) and `lipsync.pauseWarning` (same pattern). (2) The opening pause is measured for every voice source (local, stock, cloned), once per recording and again when the recording changes, with the existing silence scan; the name-clip slot warning therefore works for stock and cloned voices. The Studio wiring is not unit-tested (the panel and warning logic are). (3) The mouth-check stamp now includes `greetingIdentity(draft)`, a hash of who hears which audio (groups with audio, length, prospect ids and names, skipped and unchecked counts, fallback), so a rename drops a finished result and an unrelated edit keeps it. Other `toFixed` / `>= 0` uses in the files touched by this PR were audited: they operate on numbers that are always finite (clip durations, recording seconds).

**Review round 5.** The mouth check now scans the video the campaign publishes (`draft.video`: the applied edit when there is one, else the original) and measures the greeting window from that video's duration; its stamp includes the effective url and duration, so applying or changing an edit drops an old result. The eye-contact check and the sound check still read the original recording (`source()`): they judge the presenter's recording for editing and recording quality, not the published greeting window, so they are not the same mismatch and were left as they are.

## VO-05 review fixes (PR 493)

Review findings on the research card, all in `apps/video-outreach/src/lib/outreach/research/`. No new dependency, key, migration or deployment; the Scrapling worker is not changed or deployed.

| Finding | Repair | Where |
|---|---|---|
| P1. New research controls not in the feature registry | Research feature page lists the controls and code paths; `node scripts/build-feature-index.mjs` re-run | `docs/features/studio/video-outreach-research.md`, feature index |
| P2. Refresh / repeated Look again reused the service cache | `client.start({ cacheReuse })` sends `cacheReuse: false` (the field the discover-assets route and the worker's `cache_reuse` already support); the runner passes it whenever `refresh` is true (an explicit refresh, or any scoped scan) | `client.js`, `runner.js` `runGroup` |
| P2. Quick then products-only Complete scan was stored as full-profile depth | New `install()` in the runner: a scoped reading keeps the stored depth (`prev.depth`) and appends `{ kinds, depth, at }` to `scans`; with nothing earlier it is stored partial | `runner.js` |
| P2. Scoped selection lost on resume | `begin()` saves `scope` (kinds) and `refresh` on the record; `resume()` reads them and goes through the same `install()` (scoped merge, partial handling, change recording) | `state.js`, `runner.js` |

### Evidence (honest labels)

| Check | Result | Kind |
|---|---|---|
| `tests/outreach/research/reviewfix3.vitest.test.ts` (6): cacheReuse sent only on refresh/scoped, depth after Quick then products-only Complete (three requests), scope saved on the record, resume merges only the chosen kinds without erasing, first scoped scan stays partial after resume. All 6 fail on the previous code. | pass | unit |
| Scoped run `npx vitest run apps/video-outreach tests/video-outreach tests/outreach netlify/functions`: 196 files passed, 1 skipped; 2246 tests passed, 1 skipped (includes the 6 new) | pass | unit |
| eslint on the changed files: exit 0; `VITE_SUPABASE_URL=https://sb.test npx vite build` in `apps/video-outreach`: exit 0 | pass | lint / build |
| `python -m pytest services/scrapling-worker`: not runnable here (the `scrapling` package is not installed and no dependency was added); the worker is not changed | not run | n/a |
| Not verified: a live worker or deployed discovery route (no deployment was made) | not verified | n/a |

## Recorder JSX runtime in the studio build

**Status: merged.** OHB pull request 524 into `main` as `34d4bcffa2e1b01f29db7e0ef412112d98552871`. Not production-verified.

The full-screen recorder (`src/features/recorder`, `.tsx`) is written for the automatic JSX runtime, and several files use JSX with no React value import (`RescanDevices.tsx` imports nothing from React as a value; `RecordingView.tsx` has only `import type React`). The studio is built by `apps/video-outreach/vite.config.mjs` (root script `build:video-outreach`), which has no React plugin, and the folder has no `tsconfig.json`, so esbuild emitted bare `React.createElement` and the recorder threw `ReferenceError: React is not defined` as soon as it opened. `vite.config.mjs` now sets `esbuild: { jsx: 'automatic' }`; files that import React are unaffected. `tests/video-outreach/recorder/jsxRuntime.vitest.test.js` transforms every recorder `.tsx` with that config and fails on any unbound `React.*`. Checked in Chromium against the built studio: before, "React is not defined" and no recorder; after, the recorder opens and `recorder-vo08-reopen.cjs` passes 11 of 11 (Chromium fake camera, stand-in host; not production).

## VO-09 known limitations carried forward

**Status: merged** (OHB 528, RNE 673). What follows is not done or not verified as of this ledger.

1. The optional "Short fade" between a recorded name clip and the shared recording does nothing on website-background layouts: the second-camera track is excluded from transition pairing in `timelineToComposition`. It is cosmetic. It was found by review on RNE 673; it probably applies to this repository too, but that has **not been verified here**.
2. Carried forward to VO-11: real-face calibration, real devices, Firefox, Safari and mobile.
3. Carried forward to VO-12: production verification of go.smartvid.app and smartvid.app; legal review of the face-model licence (the model cards say Apache-2.0, but the stated intended use is "AR entertainment"); redeploy of the Beam / Scrapling worker (the deployed worker is older than the source; this needs owner approval and Beam credentials, and has not been done); Freesound API terms.

The open owner decisions (approval stores, thumbnail engines, video-reply storage) are listed in the merge ledger at the top of this file.

## VO-10 slice A: batch reliability

**Status: merged.** OHB pull request 539 into `main` as `ad27e10e0323bfa608c00af5109c77416abb413e`; ported to `develop` with slice B as RNE pull request 694 (`608f9d52dd7480b42406dd443592b1d317655207`). Not production-verified.

Scope: the Generate step of `OutreachStudio.js` for larger campaigns. New pure module `lib/outreach/batchRun.js`; `prospectRetry.js` and `lipsync.js` extended (ported from the RNE design: `retryPlan`, `retryCostMessage`, `mergeRetriedLinks`, `generateCampaign({ only, payLipsync })`, `lipsyncContacts({ only })`).

- **Approved-only rule** (`generationScope`): with no `only`, a campaign that has approved prospects generates only those, each skipped prospect shown with its reason and left with the link it had; with none approved, or no campaign yet, it generates everyone and says so. Never zero. "Generate everyone instead" overrides it. Approvals go stale when a thumbnail is remade (the review fingerprint includes it): the prospect shows "changed since approved" and is approved again by a person.
- **Progress rows**: the run record (ids and step states: site, voice, lip-sync, thumbnail) drives one row per prospect; saved in this browser per owner and campaign like `bulkCampaign.saveRun`.
- **Retry / Regenerate one**: `generateCampaign({ only })` voices, lip-syncs and republishes through the same caches; every other prospect's link is kept (`mergeRetriedLinks`), only the target's thumbnail is remade. A failed greeting voice is now isolated per prospect (`voiceEach`) and listed (`draft.voiceErrors`); a run in which nothing could be voiced still fails as before. Regenerate reuses saved greetings, lip-sync clips and website pictures (it does not force a fresh take), republishes the campaign project and remakes that thumbnail; it re-asks before any paid request (`retryCostMessage`).
- **Pause / Resume**: Pause holds before the next prospect (site capture, voicing, lip-sync job start, thumbnail), so running jobs finish; Resume continues in the same run, or after a reload from the saved record (confirm again, then cached work is skipped, a published campaign is not republished). Stop is unchanged.
- **Not changed**: no new dependency, paid API, Beam deployment, table, migration or entitlement; no lip-sync or eye-contact claim; VO-09 name card, clip, cutaway and mouth check untouched; nothing is sent.

### Evidence (honest labels)

| Check | Result | Kind |
|---|---|---|
| `tests/video-outreach/outreach/batchRun.vitest.test.js` (28): scope rule, run record, pause/resume persistence, failed voice isolation and listing, retry merge, cost messages, `lipsyncContacts` with `only`, no duplicate paid calls, Pause between jobs | pass (they fail on `origin/main`: the module and options do not exist) | unit |
| Built studio in real headless Chromium (`scripts/e2e-outreach-vo10/batch.cjs`, scenarios `five`, `pause`, `reload`, `stop`, `approved`, `big`), stand-in host, Supabase, speech service and test-pattern video; contacts are made-up `*.example` addresses; **nothing real, nothing sent** | see the PR | browser, stand-in |

Not covered by the browser run: lip-sync (needs the WebCodecs cut and a paid request; covered by unit tests of `lipsyncContacts` only), the real speech service, real Supabase, a very large campaign (500). A retry or regenerate that makes a greeting longer than every other greeting changes the lip-sync window; the other prospects' lip-sync clips are then not remade (they are not paid for in a single-prospect run), which is a known edge.

## VO-10 slice B: approved business variables and the approval history

**Status: merged.** OHB pull request 537 into `main` as `06fea344dc47e4e44859ee7aec38321254e49137`; ported to `develop` with slice A as RNE pull request 694. Not production-verified.

Nine business details (price, headline, call-to-action text, booking link, purchase link, phone, email, address, brand colour) are used in scripts, messages and personal page variants only after a person approves or types them; each keeps its page and read time. Pure logic in `apps/video-outreach/src/lib/outreach/research/approvedVars.js` (stored in `rec.approved.vars`, so a new scan keeps it); page side in `prospectPage.js` / `personalPage.js` and the server allow-list `src/lib/landingPages/enhance/variants.js` (`price`, `contact`; headline / subhead / button text now HTML-stripped). The Review card shows a per-prospect "Approval history" (`review/trail.js`; `stamp()` keeps a capped `history`). The Research card has a "Details for pages and messages" block (`ApprovedVarsCard.js`, mounted in `ResearchPanel.js`). No new dependency, table, migration, deployment or entitlement change; `OutreachStudio.js` is not touched.

| Check | Result | Kind |
|---|---|---|
| New tests: `tests/outreach/research/approvedVars.vitest.test.ts`, `approvedVarsPanel.vitest.test.ts`, `tests/outreach/review/trail.vitest.test.ts`, `src/lib/landingPages/__tests__/approvedVariantFields.test.js`, `approvedVariantRender.test.jsx` | pass | unit / jsdom / server-render |
| Headless Chromium (`scripts/e2e-outreach-vo10b/render.cjs`) loads the server-rendered page of a prospect with approved fields and of one with none: approved ones visible, rejected / unapproved ones absent, only https / tel: / mailto: links | pass | browser (rendered markup, not a deployed page) |
| Not verified: a real worker scan feeding the candidates (the fixture is the VO-05 contract fixture), a deployed page, the booking / purchase link swap on a real calendar or checkout button | not verified | n/a |

**VO-10 slice A, review round 4.** A first generation (nothing reviewed yet) now says so on screen. A subset run (retry/regenerate) restores every other prospect's published greeting (`draft.publishedVariants`) even if the cache now holds a different one; a campaign published before greetings were recorded, or a shared lip-sync window/clip that would change, stops before anything is paid or published with a plain message. A paid lip-sync clip is saved with the draft the moment it exists, a thumbnail is recorded done only after a successful save, Pause is honoured during picture-layout thumbnails and page publishing, and the run record keeps the current run's targets so Resume never picks up rows of an earlier run. Evidence: vitest `tests/video-outreach/outreach/batchRun.vitest.test.js`, headless Chromium `scripts/e2e-outreach-vo10/batch.cjs`.

## VO-10 slice D1: Lead Finder follows the free OpenStreetMap services' usage policies

**Status: merged.** OHB pull request 544 into `main` as `992436fd161865c8ce0b832d86e79ca04493a3a1`. Not production-verified; the live services were not called.

Overpass is asked one endpoint at a time with fallback (not five in parallel; maps.mail.ru and the duplicate z. endpoint dropped), with `Retry-After` honoured, a shared 1 s start gate and a bounded in-memory cache; the Lead Finder geocoder, its business-list search and the Outreach site-shot map background now share ONE Nominatim client (`src/server/businessDiscovery/nominatimClient.ts`: one 1 s+ gate, one cache, one generic app User-Agent). "© OpenStreetMap contributors (ODbL)" (link to openstreetmap.org/copyright) is shown under results and added to the CSV export as a separate trailing row; a rate-limited answer says so with the wait. Evidence: **mocked-service** vitest only (`zz-osm-usage-policy.test.ts`, `osmSharedGeocoder.vitest.test.ts`, `osmAttribution.test.tsx`); the live Overpass/Nominatim were not called, so real-service behaviour is not verified. Details: `docs/features/studio/video-outreach-lead-finder-osm-policy.md`.

**Status (slice D2): merged.** OHB pull request 541 into `main` as `ae6cc9ec115f6d81f20329fed2c1260c9dd8b089`. Not production-verified.

**VO-10 slice D2 (analytics honesty).** The engagement report and card keep "not measured" (null, shown as a dash) apart from a real 0; rates show their denominator and never turn 0 or unknown into 0%; per-prospect watch time is shown (plays with no recorded seconds read "not measured"); button clicks are labelled as clicks and the card splits "Clicked to book" from "Booking confirmed" (only a `booking_confirmed` event); a legend explains the dash. `engagementReconcile.js` recomputes the report from raw sessions/events/clicks. Evidence: vitest `tests/outreach/engagementHonesty.vitest.test.js` (13 tests, SYNTHETIC events, not production data), headless Chromium `scripts/e2e-outreach-vo10d2/render.cjs` on the real component's markup (not a deployed page). Not verified: a live database, real viewer traffic. Detail: `docs/features/studio/video-outreach-analytics-honesty.md`.

## VO-10 slice C: thumbnail on each prospect's page, draft pages review and sharing

**Status: merged.** OHB pull request 543 into `main` as `17c8c33844a35e40a495538794e4e1401ba9c5d0`. Not production-verified.

A prospect's own thumbnail is now attached to their page: the variant allow-list (`sanitizeVariant`) carries one more key, `thumbnail` (a plain https still: no credentials, no secret in the address, never an animated GIF, at most 2048 characters, refused rather than cut). `applyVariantToPuck` puts it in the hero's picture slot (the video's poster) and the route `app/p/[slug]/page.tsx` also uses it as that link's `poster_url` and, through `buildMetadata({ personal, personalImage })`, as the `og:image` / `twitter:image` of a personal link. The route reads it for ONE contact through the existing `resolvePublicContact` (one read per request, shared by the metadata and the page): an unknown, malformed, other-page, revoked or unpublished contact gives nothing, so the generic picture stays. Title and description of a personal link stay the page's own (no name or company). The studio picks the thumbnail from THAT prospect's link only (`shareImageFor`: a still, never the GIF).

Bulk draft pages reuse `bulkSteps` / `createPageMaker` (no rebuild): a "Make draft pages for everyone" button starts the existing bulk run with pages on. `lib/outreach/pageShare.js` (pure) keeps `draft.pageReview[id]` (facts used, left out, thumbnail on the page, human approval) and builds the review rows and the share outputs; `PageReview.js` / `PageReviewGlue.js` are the card. Approval is a person's tick and survives only an identical update; a new thumbnail or new facts need a new look. Publish is one button (after a confirm) behind a new host hook `window.__ovPublishPersonalPages(pageId)` (`src/lib/outreach/personalPagePublish.ts`, kept apart from `personalPageHost.ts`, which still has no way to publish), calling the existing `updatePage(id, { published: true })` with its server-side checks. Sharing offers only ticked pages: CSV (prospect, company, personal link, thumbnail URL, status; email only on request), copy one / all links, email text (subject and body with the link, copied by the person, never sent), QR PNG (existing `qrcode` helpers) and a preview link. Re-making a page keeps the same personal link, so links already shared keep working.

| Check | Result | Kind |
|---|---|---|
| `src/lib/landingPages/__tests__/personalThumbnail.test.js` (24), `personalThumbnailRoute.test.tsx` (6), `personalThumbnailRender.test.jsx` (5); `tests/outreach/bulk/pageShare.vitest.test.ts` (13), `pageReview.vitest.test.ts` (14) | pass | unit / jsdom / route with a fake database / server-render |
| Headless Chromium (`scripts/e2e-outreach-vo10c/render.cjs`): server-rendered pages of two prospects and one without a thumbnail, with the preview tags: each page's video poster and `og:image` is its own prospect's thumbnail, never the other's; none keeps the page's own | pass | browser (rendered markup, pictures not fetched, not a deployed page; the `<head>` is built with `previewMetaTags` from `buildMetadata`'s output, Next's own head rendering was not run) |
| Not verified: a real publish against Video Pages, a real link preview in a chat app (apps cache previews), a deployed page, a printed QR scan | not verified | n/a |

**Follow-up (links stay off until ticked; previews are not visits).** Publish (N) first switches off (existing `revokeContactLink`) every personal link on the campaign page whose page is not ticked, and switches ticked ones that were held back on (`restoreContactLink`), then publishes. It is fail-closed: the host hook `window.__ovHoldPersonalLinks` (`holdPersonalLinks` in `src/lib/outreach/personalPagePublish.ts`) revokes first, stops at the first failure, and the studio then publishes nothing. `draft.linksHeld[contactId]` remembers what was switched off so repeats make no needless calls; un-ticking a page of a live campaign page, and making new draft pages on a live one, switch the links off at once (`linkPlan`, `publishConfirmText` in `pageShare.js`). The confirm states exactly how many links go live and how many stay off. Unticked links resolve to nothing on the public route (the existing `linkRevoked` path). "Preview what they see" opens the link with `?preview=1`: `app/p/[slug]/page.tsx` honours it only when the signed-in viewer owns the page (`isPageOwner`) and then passes `previewing` to `PublicPage`, which records no view, click, scroll, heat or tracker event and submits no form; for anyone else the flag does nothing (same page, recorded as usual). Tests: `tests/outreach/bulk/pageLinkHold.vitest.test.ts`, `src/lib/landingPages/__tests__/publicPagePreview.test.jsx`, `personalThumbnailRoute.test.tsx` (preview block).

Limits: an owner who is signed out (or in a browser without the app's session) who opens a preview link is recorded as that prospect; "Preview what they see" cannot be used by someone who is not the owner to skip recording; draft pages made on an already-live campaign page by the per-prospect "Update personal page" button (not the bulk button) stay open until the next Publish, Clear approvals or bulk run switches them off; no new dependency, table, migration, paid request, deployment or entitlement change.

## One approval store (unify-approval-stores)

Two apps on the shared Supabase project (`bzxohkrxcwodllketcpz`) kept the same facts in two pairs of tables. **Survivor: `outreach_research_profiles` + `outreach_research_approvals`** (remix-new-editor's). Video Outreach now reads and writes only those; `outreach_prospect_reviews` and `outreach_business_profiles` are only READ, as a fallback, and are never written or dropped by this change.

| | `outreach_prospect_reviews` + `outreach_business_profiles` (this app) | `outreach_research_approvals` + `outreach_research_profiles` (survivor) |
|---|---|---|
| Live in the database | yes, 0 rows | yes, 0 rows (RLS tested live by the earlier change) |
| Owner / tenant | `clerk_user_id` = JWT `sub` | same |
| RLS | one `for all` policy per table, anon + authenticated | four per-command policies per table, same owner rule; `grant` limited to select/insert/update/delete |
| Revision guard | `rev` must grow (trigger, client-chosen jump allowed) | `revision` must advance by exactly one and the owner cannot change (trigger) |
| Per-prospect record | only the review decisions (`items`) | the whole research record (approved facts, overrides, provenance/sources, review decisions, pictures) plus the prospect's page |
| Business-level data | approved facts per business (`facts`, `seen_in`) | public business profile with each fact's source (`profile`, `depth`, `fetched_at`) |
| Approval history | `items.<kind>.history` | inside `record` (a superset, same JSON) |
| Size / shape checks | jsonb size caps | jsonb size caps, id formats, `created_at` |
| Client code | `review/remote.js`, `sync.js` (device-first, merge) | `research/cloudSync.js` (ported here unchanged) |

Evidence for the pick: the survivor holds a strict superset of what both apps store per prospect (the research record already carries approvals, overrides and sources, so a second table duplicates it), has the stricter revision trigger and per-command policies, and is the pair the other app already writes. Neither pair has data yet, so migration risk is nil today and the choice costs nothing later.

What changed here (additive, backwards compatible):
- `review/approvalContract.js` is the shared contract (identical file in remix-new-editor): table names, deterministic row ids (sha-256), and the two keys this app owns inside `record` (`approvalReview`, `businessApproval`). A writer changes only its own key and keeps the other app's keys.
- `review/unifiedRemote.js` has the same interface as `review/remote.js`; `ReviewPanel.js` uses it. Reads: new store first, rows that exist only in the old tables are added; writes: new store only, revision-checked, a stale write is reported as `stale` so `sync.js` re-reads and merges as before.
- `research/cloudSync.js` is ported from remix-new-editor unchanged (profiles and per-prospect research records in the survivor tables); it is not wired into this studio's UI yet.
- `supabase/migrations/20261229090000_unify_outreach_approval_stores.sql` copies existing rows once (insert only, `on conflict do nothing`, owner kept, skips a missing table). NOT APPLIED.
- Tests: `tests/outreach/review/unified.vitest.test.ts`, `unifyMigration.vitest.test.ts`, `tests/outreach/research/cloudsync.vitest.test.ts`.

Isolation: no policy, grant or trigger changes. The unified path relies on the same owner rule as before (`clerk_user_id = JWT sub`), and every query also filters on the owner. Not claimed: the same prospect shown in both apps. Each app names prospects differently (this app by a person-stable key, remix-new-editor by its draft's local id), so a prospect reviewed in one app is a different row in the other; businesses use their own reserved campaign (`ohb_business`). Not verified: nothing was applied to the live database and no two-app round trip with real sign-ins was run.

Owner actions: (1) apply `20261229090000_unify_outreach_approval_stores.sql` (safe to apply twice); (2) both apps deployed; (3) later, once the old tables are confirmed unused, drop `outreach_prospect_reviews`, `outreach_business_profiles` and `outreach_rev_guard()` (the drop list is in `docs/outreach/ROLLBACK.md` section 3.1), turn the `legacy` fallback off (`createUnifiedRemote(..., { legacy: false })`) and remove the old-table reads. "Confirmed unused" cannot be read from the logs while the fallback is on, because every review pull also queries the old tables as its fallback; use the copy instead: every old row has a copy in `outreach_research_approvals` (the migration's `migratedFrom` marker counts them) and the row counts match. `review/remote.js` still exports `SyncError` and `classifyError`, which `unifiedRemote.js` and `sync.js` import: move those two to a new module and update both imports before deleting `review/remote.js`. A failed (not missing) read of the old tables stops the sync rather than being treated as "no old rows".

## VO-10 known limitations and not-yet-verified

**Status: merged** (OHB 537, 539, 541, 543, 544; RNE 694). What follows is taken from the slice sections above and the pull request descriptions; it is not done or not verified as of this ledger.

1. The booking / purchase link swap on a real calendar or checkout button is not verified (slice B).
2. Finder (slice D1) and analytics (slice D2) were tested with mocked services and synthetic events only. Nothing was verified against the live Overpass or Nominatim services, a live Supabase database, real viewer traffic or a deployed page. Slice B candidates come from the VO-05 contract fixture, not a live worker scan; slice C was not checked against a real Video Pages publish, a real link preview in a chat app or a printed QR scan.
3. In remix-new-editor (RNE 694) the personal-page variant builder and the Review card are not present, so approved variables reach scripts but not personal pages there yet.

Fixed since this list was written (see "VO-10 studio gaps fixed" at the end of this file): the per-prospect "Update personal page" button leaving a link open; a regenerated greeting that changes the shared lip-sync window, and a campaign published before greetings were recorded, ending in a dead-end notice; campaigns whose stats are not loaded being compared as zeros; "Try all the failed ones again" rerunning the whole campaign; the "Short fade" doing nothing on website-background layouts. The slow approval step is covered there too.

## VO-10: research cache limit (a campaign of more than 60 businesses kept only 60 profiles)

**Defect.** `research/store.js` kept only the 60 newest businesses (`MAX_ENTRIES = 60`) in the browser store `outreach-research-cache-v1`, while each prospect's record (`draft.research[id]`) holds only `snapshot.ref` and the profile is read from that store (`runner.profileOf`). After researching more than 60 businesses (campaign tiers are 30 / 100 / 250 / 500; research runs 30 new sites at a time) the oldest prospects still said `complete`, but Details said "Nothing has been researched for this prospect yet." and their facts could not be approved. Found by the controlled 100-contact run below: 100 researched, 60 profiles kept, the first 40 prospects had none.

**Measured.** A profile stored by the runner for the stand-in business used by the campaign run is 2,461 characters as stored (`JSON.stringify` of the entry); 500 of them are 1.23 MB. The code puts no count limit on products, services or pictures (`normalizeBeam` only caps text length), so a real entry can be many times larger (a made-up business with 20 products, 20 services and 60 pictures measured 40,124 characters, 20 MB for 500). localStorage holds about 5 MB per site, shared with the draft, the library and other studios, so the store keeps its existing byte budget of 2,500,000 UTF-8 bytes (`MAX_BYTES`, exported; measured in real bytes, not characters).

**Fix.**
- `MAX_ENTRIES` is 500, the largest campaign tier. The byte budget still decides first when profiles are large: at the stand-in size about 1,200 entries would fit, so the count is the limit; at 6 KB or more per entry 500 do not fit and the budget is.
- Eviction is no longer "newest N by `fetchedAt`". It drops the businesses the current campaign does NOT use first (oldest first), and only if the campaign's own businesses alone exceed the limits, the oldest of those. The studio gives the store the campaign's refs with `store.protect(() => refs of draft.research[*].snapshot.ref)`; callers that pass nothing keep the old behaviour. `store.stats()` reports entries and characters.
- A finished record (`complete` / `partial`) whose profile is not in the store is no longer shown as Done: the Research card shows "Needs research again", the Details panel says the stored result is no longer on this device (what was approved is kept) with a "Research again" button that opens the normal plan and Start (`needsResearchAgain` in `research/state.js`; `planBatch` already treats such a record as not researched, so one new read is planned). The dashboard line counts them.
- The safety plan item "Business profiles kept on this device" (`campaignReview.js`) and the comment in `state.js` now state the real limits.

**Evidence.** `tests/outreach/research/store.vitest.test.ts` (500 kept, oldest dropped beyond; protected keys kept first; byte budget; campaign alone over budget; full or blocked storage) and `panel.vitest.test.ts` (a finished prospect with no stored profile shows "Needs research again", researching it again reads the site once and keeps what was approved) fail on the old code and pass now. Existing store, runner, panel and campaign review tests pass.

**Campaign verification (100 made-up prospects, headless Chromium, stand-ins for every service).** `scripts/e2e-outreach-vo10-campaign/` (`discover.vt.test.ts` makes the contacts with the real OpenStreetMap clients; `campaign.vt.test.ts` + `driver.cjs` + `chain.cjs` drive the BUILT studio through research, approval, generation with a pause and three forced voice failures, review, draft pages, publish, a public page, events and the report, retry, regenerate and republish). Build the studio with `VITE_SUPABASE_URL=https://sb.standin.test VITE_SUPABASE_ANON_KEY=standin npx vite build -c apps/video-outreach/vite.config.mjs --outDir <dir>` (without the stand-in key, uploads never start and the generate step waits forever), serve it with `serve-tls.cjs` on port 3232, then `OUT=<dir with contacts-100.json> CAMPAIGN_N=100 sh scripts/e2e-outreach-vo10-campaign/run-campaign.sh.example 100`.

| Run (this fix, stand-ins) | Result |
|---|---|
| Before the fix | research of 100 finished, cache held 60, the first 40 prospects had no profile, the approval step failed (`CACHEEVIDENCE` `recordsWithProfileInCache` 60, `firstTenWithProfile` 0) |
| After the fix | 82 assertions passed, 0 failed, 628 s wall (after review fixes: stricter capture, review-row, approval and reload assertions); cache held 100 of 100 (`firstTenWithProfile` 10); research 4 batches (30/30/30/10) in 38 s with 100 worker requests, one per website; approvals 272 s; Pause at 52 speech requests held everything, Resume finished: 100 speech requests (97 ok, the 3 forced failures at p7, p41, p83 listed as failed), 100 site captures, 1 publish, 297 uploads; retry of each failed prospect 1 speech request, 3 uploads; peak memory Chromium tree 3.4 GB, test process 0.7 GB; no page errors |

Not verified: real browsers' localStorage quotas (the byte budget is a code limit, not a measured browser one), real worker output sizes (the stand-in profile is small), a deployed studio, and the approval step is slow (272 s for 100 prospects against 54 s for 30: about 1.5 times the time per prospect), which this change does not address.

## VO-10 studio gaps fixed

Six defects from the "known limitations" list above, fixed in code with tests that fail on the previous code. Branch `fix/vo-10-studio-gaps`. No new dependency, paid API, Beam deployment, migration, entitlement, pricing or auth change.

| # | Defect | Reproduced | Fix | Files | Tests (fail on old code) |
|---|---|---|---|---|---|
| 1 | A campaign whose stats were not loaded (still loading, or the stats call failed) was summarized as zeros in "Compare campaigns" | yes (the table printed 0 opened / 0 watched) | `getCampaigns` passes no `summary` unless the stats really loaded; `compareCampaigns` keeps such a campaign as a row with `measured:false` and null numbers (never the leader); the table shows "Not measured" for each cell. A loaded campaign with nothing recorded still shows a real 0. The library cards and the totals above the report were fixed afterwards: see "VO-10 Not measured everywhere" below | `OutreachStudio.js`, `engagementReport.js`, `EngagementReport.js` | `tests/outreach/campaignCompareNotLoaded.vitest.test.js` (3) |
| 2 | "Try all the failed ones again" ran the whole campaign again (every thumbnail remade, every row reset to waiting, every page tick lost) | yes, from the code (`generateCampaign({ only: null })`); the earlier 60-prospect observation matches | New `retryAllPlan` / `retryAllCostMessage` (`prospectRetry.js`) and `retryFailedProspects` in the studio: the failed prospects go through the same subset path as "Try again" on a row (`only: [ids]`, `restartItems` touches only their rows, `mergeRetriedLinks` keeps everyone else's link, only their thumbnails are remade, so only their review fingerprint changes). One cost question for all of them (speech counted only for greetings not saved, lip-sync only for clips not saved). Pause and Resume use the same run record as before | `OutreachStudio.js`, `prospectRetry.js` | `tests/video-outreach/outreach/vo10Gaps.vitest.test.js` (plan, scope, row restart, cost text, wiring) |
| 3 | "Update personal page" on a live campaign page could leave that prospect's new link open until the next Publish | yes (in code and by test: no hold was requested) | After a successful make, `holdIfLive()` (new, in `PageReviewGlue.js`, also used by "Make draft pages") switches off every link whose page is not ticked, when the campaign page is live. The message says the link stays off until the page is ticked, or that it may still be open when the switch-off failed. An update with identical facts and thumbnail keeps its tick (existing rule), so that link is not touched | `BulkAndPages.js`, `PageReviewGlue.js` | `tests/outreach/bulk/updatePageHold.vitest.test.ts` (3) |
| 4 | A regenerated greeting that changes the shared lip-sync window, or a campaign published before greetings were recorded, ended a single-prospect run with a notice only | yes (the stop paths in `generateCampaign`) | Both now say why in plain words and put a "Regenerate everyone" card on screen (`data-outreach-regen-offer`) with the cost from the same caches (`everyoneCostText`). A changed window where every other prospect's published greeting is on record is rebuilt in place with the existing `lipsyncContacts` (`only: null`, one paid request per distinct greeting at the new window, no new speech), asked first (`lipsyncRebuildPlan`); declining stops with the offer. Nothing is published partly. The window is known only after the target's greeting exists: when it is already saved this happens before any paid step; when it must be voiced first, that one speech request has been made (and is saved) before the question | `OutreachStudio.js`, `batchRun.js` | `vo10Gaps.vitest.test.js` (window detection, rebuild text, a real `lipsyncContacts` rebuild at the new window with one paid request per distinct greeting and none on repeat, cost text, wiring) |
| 5 | Approval step slow (272 s for 100 prospects, 54 s for 30) | **super-linear growth not reproduced** (see numbers); per-render work is linear in the number of prospects | Each studio render read every prospect's review context twice (row chip, then the Review card), each time building the script and the email text. `ReviewPanel.beginRender()` (called at the start of the studio render) shares it for that one render only; `safeHttps` in `email.js` remembers its (pure) answers | `ReviewPanel.js`, `OutreachStudio.js`, `email.js` | `tests/outreach/review/renderShare.vitest.test.ts` (email text built once per prospect per render, not twice; nothing shared without `beginRender`; the next render sees a changed prospect) |
| 6 | "Short fade" did nothing on website-background layouts | yes (`transitions[0].outgoingId` and `incomingId` were null) | In `timelineToComposition.js` the second camera's clips are collected separately and a transition that cannot pair main-track clips (the website picture is one long clip) is paired with the second camera's clips: the name clip and the body of the recording, the same two ids the other layouts get. The Remotion composition (preview and export) and the published project read this one model | `timelineToComposition.js` | `tests/video-outreach/outreach/nameJoinWebsite.vitest.test.js` (4: bubble and side-by-side layouts, preview model and published project, a straight cut adds none, the background is never paired) |

**Gap 5, numbers (stand-in services, headless Chromium, the harness's own approval loop: `scripts/e2e-outreach-vo10-campaign/chain.cjs` step 2; this machine, other work running, so treat single runs as +/- 10 %).** Before = `origin/main` studio build, after = this branch.

| Measure | Before | After |
|---|---|---|
| Approval step, 100 prospects, wall | 239.5 s (85 s of it the script's own fixed sleeps) | 233.6 s |
| Approval step, 30 prospects, wall (before only) | 76.6 s (25.5 s sleeps) | not run |
| Seconds per prospect, 30 vs 100 | 2.55 vs 2.40 (flat: not super-linear) | n/a |
| Studio render JavaScript, 12 prospects at N = 100 (CPU profile, unminified build) | 9.08 s (`ctxOf` 2.82 s) | 5.49 s (`ctxOf` 0.69 s) |
| One render pass of the prospect chips plus Review card, jsdom, 30 / 100 / 300 prospects | 15.6 / 39.0 / 106 ms | 10.6 / 25.3 / 72.9 ms |

Reading: the 272 s vs 54 s figure in the earlier run was not reproduced; the step costs about 2.4 s per prospect at both 30 and 100. About 0.85 s of that is the script's fixed `sleep()` calls and most of the rest is the browser-automation round trips of the roughly 13 actions per prospect; the studio's own work per action is a full re-render of the Prospects page (linear in the number of prospects, about 58 ms at 100 before and 35 ms after), so the step is quadratic in principle but the quadratic part is small at these sizes. The change cut the studio's render work by about 40 %; it did not change the harness wall time measurably (239.5 s to 233.6 s). Making the page stop re-rendering every row on each field edit would be the next step and is a larger change that was not made.

**Not verified.** Real speech, real lip-sync (the rebuild and the cost texts are unit-tested with stand-ins; the WebCodecs cut and a real MuAPI lip-sync request were not run), a real Supabase database, production, and the Short fade as pixels in a real browser (the model pairing is tested; the Remotion render of the join on a website layout was not looked at). The Regenerate-everyone card and the retry-failed button are tested through their pure parts and source wiring; the studio itself was not driven through a failed run in the browser for this change.

## VO-10 follow-up: price on the personal page, and three stale tests

- **Approved price on the public page.** `applyVariantToPuck` used to put the price only on an empty hero label; the default template's label holds a greeting, so the price was recorded as a fallback and never shown. Now, with a taken label, the price is added as a "Price: ..." line at the end of the hero's existing bullet list (idempotent; the label, the other bullets and the sender's button text are untouched). Still only for a price the owner approved/typed, and a researched price older than `PRICE_TTL_MS` is dropped before this (`dropExpiredPrice`). The text is plain, HTML-stripped by `sanitizeVariant` and escaped by React. No hero: fallback "price (this page has no hero to put it on)". Tests: `personalPriceRoute.test.tsx` (real `app/p/[slug]/page.tsx`: fresh and typed price, per-link isolation, expired, unapproved, generic and unknown link, markup stripped), `approvedVariantFields.test.js`, `approvedVariantRender.test.jsx` (server render). They fail on the previous code.
- **`serverPublish.test.js`.** Failed on the earlier main because `public/licenses` and `public/vendor` were not reserved link names; main has since reserved them (with a migration), so no change is needed here.
- **`websiteDiscovery.test.ts`.** The client correctly polls `/api/personalization/discover-assets/status?jobId=` (the route exists); the test expected the old URL and was updated.
- **Two more stale tests fixed** (`tests/site-request-headers.vitest.test.ts`: the OpenStreetMap agent string now lives in `osmPolicy.ts` since slice D1; `tests/smartsales/cross-studio.vitest.test.tsx`: the teleprompter store now also writes `position`/`width` defaults). Full `npx vitest run` before these fixes: 14 files failed, all identical on a clean `origin/main` worktree (pre-existing): 9 environment (packages not installed here: antd, react-icons, reactflow, MCP SDK; one JSX parse error in `media-download-ui`), the rest stale tests of other areas (CyberWeek price count, microdrama guide labels and demo page, ClippingFullscreen provider) left alone.

## VO-10 Not measured everywhere (OHB)

Branch `feat/vo-10-ohb-not-measured`, OHB pull request 569 against `main`. One rule for "unloaded or unavailable analytics" on every campaign and prospect surface, ported from the remix-new-editor twin (RNE PR 709, branch `feat/vo-10-rne-analytics-honesty`) and adapted to the OHB code. No new report, dashboard, dependency, migration or paid call.

The rule (`apps/video-outreach/src/lib/outreach/campaignStats.js`): `isMeasured(v)` is true only for a finite number (0 included); null, undefined, "", NaN, text and booleans are not measured. `NOT_MEASURED = 'Not measured'` is the only display text; `measuredText(v)` shows a measured number or that text. `summarizeLoaded(rows)` is null when a campaign's stats did not load (a loaded empty list is a real zero). `combineMeasured(list)` sums only the measured campaigns and says how many (`measuredCampaigns` of `totalCampaigns`); none measured gives null numbers. `ownGet`/`dataMap` read and build maps keyed by data (own keys only). A rate with no denominator keeps its own "— (0 of 0)". CSV: blank cell = not measured, digit 0 = measured zero.

Surfaces checked in the OHB code (not assumed from RNE):

| Surface | Before | After |
|---|---|---|
| Campaign comparison table (`EngagementReport.js`) | "not measured" (lowercase, PR 563), but the note counted the unloaded row as a campaign to compare | "Not measured", row marked "Numbers not loaded", note counts only measured campaigns; `campaignsForReport` builds the rows |
| Library cards (`renderLibrary`) | `summarizeCampaign(undefined)` gave "0 watched . 0 clicks" for an unloaded campaign; "Most watched" sorted it as 0 | "Watched and clicks: Not measured"; sorts below a measured 0 |
| Totals row (`renderCampaigns`) | Sum with unloaded campaigns as 0 | Sum of measured campaigns with "(N of M campaigns measured)"; none measured = "Not measured" |
| "How far prospects watched" card (`renderReach`) | Same sum, "Appears once prospects open their links" for an all-unloaded account | "Not measured: the numbers ... have not loaded"; partial note when only some loaded |
| Results table and drawer | 0 / 0, "Nobody has opened a personal link yet" for an unloaded campaign | "Not measured", "this campaign's numbers did not load" |
| Prospect list watched column and tab (`ProspectTable.js`) | An en dash, and "Watched 0", while stats were not loaded; a loaded prospect with no row also showed the dash | "Not measured" until loaded; a loaded prospect with no row is a measured 0% |
| Engagement card tiles (`CampaignInsights.js`) | A dash with a small "not measured" | "Not measured" in the tile |
| Engagement card when activity did not load | "Activity appears here once prospects open their links" (reads as zero) | "Not measured: ... not the same as nobody opening their link" |
| Engagement card CSV (`engagement.js`) | Visit-event columns and product/service printed 0 even when the events were never read | Blank until read (product/service stay blank: the page's components are not read) |
| Engagement report rows, totals, CSV (`engagementReport.js`) | Mixed: a dash in rows, "not measured" in the summary | "Not measured" in rows, summary and legend; CSV unchanged (blank / 0) |
| Prototype-keyed maps | `buildEngagement` records, `engagementReconcile` events by session id, link stats, campaign stats and name maps were plain objects | Prototype-free maps / own-key reads; a contact or session id `constructor` or `__proto__` no longer breaks reconcile (TypeError) or writes onto `Object.prototype` |

Tests: `tests/outreach/notMeasuredEverywhere.vitest.test.js` (19; the studio is mounted with a mocked database: one loaded, one failed, one loaded-empty campaign) fails on the previous code in 16 tests; `engagementHonesty` and `campaignCompareNotLoaded` were updated to the one wording.

Not verified: a live database, real viewer traffic, a deployed studio, a real browser pass of the changed markup. Not changed: the Landing Pages studio's own contact and heat panels (a different studio, not campaign analytics). A campaign on an older database that returns no progress column still reads 0% progress per prospect (the reach card already says progress is not available for the account).
