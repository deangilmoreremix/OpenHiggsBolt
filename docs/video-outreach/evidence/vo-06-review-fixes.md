# VO-06 final repairs: review fixes, live A/V sync, voiceover continuity, recovery

Levels used: implemented / unit-tested / build-verified / browser-verified (synthetic) / production-verified. Production-verified: NONE.
SYNTHETIC = stand-in `getUserMedia` (canvas flash + 1 kHz burst), generated clap fixtures, stand-in host page, Supabase storage and CDN; the recorder, studio, MediaRecorder, FFmpeg.wasm and WebCodecs/Remotion export are the real built code in headless Chromium 1243 (software encoders). No real camera, microphone or hardware was measured.

## Review defects (PR #499 comments)

| Defect | Fix | Test | Level |
|---|---|---|---|
| Uploaded intro/outro lost when a project is opened/saved before the editor tools load | `lib/outreach/savedEdit.js` `serializeEdit` (no dependency on lazily loaded tools) | `savedEdit.vitest.test.js` (4) | unit + browser (synthetic): editor chunk blocked, open campaign, both clips kept in draft and library |
| Undo/redo after branching; redo ignored the limit | `editHistory.js` | `editHistory.vitest.test.js` (+4) | unit |
| Cached export survived campaign / source / edit-project switch | `exportOwnerKey` / `currentExport`; cleared in adopt/replace/addVideo | `exportPlan.vitest.test.ts` (+2) | unit + browser (synthetic): Download button gone after opening B; B downloads its own 4.0 s video |
| Cancel did not release the job guard | guard released on abort | `exportPlan.vitest.test.ts` (+3) | unit + browser: Stop, then Apply works at once and the retry finishes |
| Partial downloads, write error masked by close() | `saveFile.js` `writeBlobToHandle` aborts the writable, keeps original error | `saveFile.vitest.test.js` (5) | unit only (picker not driven in a browser) |
| MediaInfo given a failed HTTP response | `mediaDetails.js` checks `res.ok` | `mediaDetails.vitest.test.js` (2) | unit |
| micChain `deps.amount` precedence | `settings.reduceNoiseAmount ?? 1` placed after the spread | `gainChain.vitest.test.js` (+1) | unit |
| e2e request URL collection unbounded | redacted to origin+path, capped at 5000 | checked in `review-fixes.cjs` | browser |
| flaky real-timer stopTail test | fake timers | `stopTail.vitest.test.js` | unit |
| `serve.cjs` CORS header | kept; commented as a test stand-in mirroring `netlify.toml` | - | - |

Browser spec: `scripts/e2e-outreach-vo06/review-fixes.cjs`. Run on the build WITHOUT the fixes (base of the review commit): the clip checks and the A-download length check fail (log: `vo-06-review-fixes/review-fixes-original-build.log`; the spec then stops at the next step because the export panel state differs). Run on the fixed build: 17 passed, 0 failed (`vo-06-review-fixes/review-fixes-after.json`).

## Live audio/video offset (was 30 to about 97 ms)

Cause: gain, RNNoise and leveler each ran in their own AudioContext (about 32 ms of I/O hops per extra context plus about 30 ms RNNoise lag), while the picture was not delayed.
Fix: `lib/recorder/liveChain.js` builds one chain in one AudioContext; `lib/recorder/delayVideo.js` delays the picture by the chain's estimated latency (insertable streams, with fallback to the undelayed track); `RecorderModal.startRecording` uses both.
Method: `scripts/e2e-outreach-vo06/livesync.cjs` records through the real RecorderModal and measures flash-to-burst delay on the recorded webm. Values below are audio-late minus the no-chain baseline (the baseline itself reads about 35 ms on this fixture).

| Config | Before (11 s takes, 6 events) | After (16 s takes, 10 events) |
|---|---|---|
| gain | +30.7 ms | +1.0 ms |
| noise | +54.2 ms | -6.7 ms |
| leveler | +18.5 ms | -5.1 ms |
| all | +91.5 ms | +2.2 ms |

Within about 7 ms on this fixture. The latency constant (3.2 x `baseLatency`) is an estimate calibrated on this Chromium; other browsers/devices were NOT measured. Where insertable streams are missing (Firefox, Safari), the picture is not delayed and the old offset remains there. Raw: `vo-06-review-fixes/livesync-results-*.json`.

## Voiceover across part boundaries

Voiceovers are now mixed after the FFmpeg finishing pass (`voiceoverMixGraph`, `finishArgs`) when reorder/freeze/speed is used. Real MP4 export, three windows of the voiceover vs expected position: before 0 / -500 / -500 ms (spliced); after +5 / +5 / +5 ms. Tests: `finishFilters.vitest.test.js` (+9). Browser-verified (synthetic) with `sync.cjs`; the local text-to-speech voice was not run.

## Screen + Camera recovery

`recoveryJournal.groupUnfinished` pairs the camera and screen journals of one take; `RecorderModal.recoverBoth` recovers both and composes the single combined recording the way the live path does, falling back to the camera take with a notice if composing fails. The originals are kept until the take is used or discarded. Tests: `RecorderCompletion.vitest.test.js` (+4, three fail on the old code), `recoveryHardening.vitest.test.js` (+4). Unit-tested; the combined recovery was not re-driven in a browser in this pass.

## Abort and idle release tests

`abortRelease.vitest.test.js` (13): FFmpeg pre-abort, abort during exec, RNNoise abort vs skip, listener removal, supplied FFmpeg not terminated, export-runner idle release (60 s), cancel message, guard release. New coverage of existing behaviour (they pass on the old code by design).

## Draft persistence findings (no table created)

Unpublished drafts: `localStorage` `outreach-draft-v1`, IndexedDB backup (`draftBackup.js`), the Videos library (`outreach-library-v1`), all device-local. Published videos already use the existing Supabase `published_videos` / `content_library` tables. A cross-device unpublished draft needs either a new table or reuse of `content_library`; neither was done. Proposal is optional and not required for this PR.
