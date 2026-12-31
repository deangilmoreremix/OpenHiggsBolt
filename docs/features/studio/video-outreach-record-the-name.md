---
name: Video Outreach - record the name yourself (per-prospect name clip)
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt (VO-09 gap B, number pending)
route: Video Outreach > Voice step > Record the name yourself
code:
  - apps/video-outreach/src/lib/outreach/nameClips.js
  - apps/video-outreach/src/components/outreach/NameClipPanel.js
  - apps/video-outreach/src/lib/outreach/draft.js
  - apps/video-outreach/src/components/OutreachStudio.js
  - tests/video-outreach/outreach/nameClips.vitest.test.js
  - tests/video-outreach/components/NameClipPanel.vitest.test.js
  - scripts/e2e-outreach/name-clips-vo09.cjs
  - docs/video-outreach/IMPLEMENTATION.md
  - docs/video-outreach/evidence/vo-09-name-rerecord.md
---

## What it does
Instead of a synthetic voice saying the prospect's name, you record the name yourself: a short "Hi Jane," clip per prospect, in your own voice and on camera, up to 8 seconds. Each clip plays at the start of that prospect's video, followed by the shared video. Nothing is generated, no face is altered and nothing is lip-synced.

## Where in the app
Video Outreach > Voice step > "Record the name yourself". The list shows every prospect with an approved first name (a prospect without one is skipped, never guessed). Each row shows the line to read, its state (not recorded, recorded, failed, needs a new recording, in the video or not yet), an optional pronunciation note, and Record / Re-record / Play / Remove. It uses the studio's normal recorder with its teleprompter, and moves on to the next prospect by itself (can be turned off). After recording, "Publish again" puts the clips into the shared links. A prospect without a clip hears the campaign's greeting as before.

## Things to know
- The clip replaces the first few seconds of the shared recording for that prospect (as long as your longest clip), so the video is the same length for everybody. The studio warns if the recording speaks during that window.
- A clip belongs to one prospect and the exact name it was recorded for. If the approved name changes, it is marked out of date and is not used until you record it again.
- One rule decides who gets a clip: it must be at most 8 s and the shared recording must keep at least 0.5 s after it. A clip that does not fit is marked "too long for the recording" with a warning, and is not used: that prospect still gets the personalized greeting (their voiceover is still generated), and the other clips still play. Shorten or replace the clip, lengthen the recording, or choose "Use the personalized greeting".
- Removing or replacing a clip you already published is a pending change: the links you sent keep playing the previously published video until you press "Publish again", and the button stays visible until then. If republishing fails, the previous published video is unchanged.
- **Short fade** (optional, Straight cut by default): a 0.5 s fade where the clip ends. It now works on every layout including a website, map, picture or profile-card background (the recording is the second camera there); before, it was a hard cut on those layouts. The model pairs the clip and the rest of the recording the same way in preview, export and the published project. Not checked as pixels in a real browser.
- Not used when lip-sync is turned on. The optional paid lip-sync and the Kokoro voiceover are unchanged.

## Depends on
The existing recorder, storage upload and publish. No server, key, credit, model, table or new dependency.

## How to test
`npx vitest run tests/video-outreach/outreach/nameClips.vitest.test.js tests/video-outreach/outreach/vo09Repairs.vitest.test.js tests/video-outreach/components/NameClipPanel.vitest.test.js`. Browser (synthetic, fake camera): `scripts/e2e-outreach/name-clips-vo09.cjs`, see `docs/video-outreach/evidence/vo-09-name-rerecord.md`. Real people, real voices and production are **not verified**.

## Used together (VO-09 integration)
The cover and the "AI-personalized" caption are not drawn for a clip prospect; the name card follows its own toggle. The mouth check does not check clip prospects (it counts them as not checked). The advice button "record the name yourself" opens this card and marks the prospects whose greeting looked out of sync.
See `docs/video-outreach/IMPLEMENTATION.md`, section "VO-09 integration (A + B + C together)"; tests in `tests/video-outreach/outreach/vo09Integration.vitest.test.js`, browser proof `scripts/e2e-outreach-vo09/integration.cjs` (synthetic).
