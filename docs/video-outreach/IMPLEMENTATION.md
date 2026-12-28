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


## VO-06: recording, audio, editing and export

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
