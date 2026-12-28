---
name: Video Outreach - name card and greeting cover (no lip-sync)
area: studio
status: beta
added: 2026-12-28
pr: deangilmoreremix/OpenHiggsBolt (VO-09 gap A, number pending)
route: Video Outreach > Voice step > Name card and greeting cover
code:
  - apps/video-outreach/src/lib/outreach/greetingCover.js
  - apps/video-outreach/src/lib/outreach/greetingCoverRun.js
  - apps/video-outreach/src/components/outreach/GreetingCoverPanel.js
  - apps/video-outreach/src/lib/editor/addons/requiredValues.js
  - apps/video-outreach/src/lib/outreach/draft.js
  - apps/video-outreach/src/components/OutreachStudio.js
  - apps/video-outreach/src/lib/editor/remotion/timelineToComposition.js
  - apps/video-outreach/src/lib/editor/addons/overlayRender.js
  - tests/video-outreach/outreach/greetingCover.vitest.test.js
  - tests/video-outreach/components/GreetingCoverPanel.vitest.test.js
  - apps/video-outreach/src/lib/outreach/stillScore.js
  - tests/video-outreach/outreach/greetingCoverFollowup.vitest.test.js
  - scripts/e2e-outreach-vo09/export.cjs
  - scripts/e2e-outreach-vo09/generate-flow.cjs
  - scripts/e2e-outreach-vo09/export-flow.cjs
  - docs/video-outreach/IMPLEMENTATION.md
---

## What it does
Covers the mouth while the personalised greeting plays, so no lip-sync is needed. The greeting is a synthetic voice. Each prospect's video can show their name on a lower-third strap while the greeting plays, and the presenter can be replaced for those seconds by a held still of the recording or by the prospect's own approved picture (logo, product, service or location), with the greeting voice over it. A small caption "AI-personalized greeting" can be added. All of it is off by default: a campaign that chooses nothing is built exactly as before.

## Where in the app
Video Outreach > Voice step, under "Lip sync": Name card (company, style, position), "While the greeting plays" (nothing / hold a still of the presenter / show their picture), and the disclosure caption.

## Rules
- A prospect without a first name gets no card. A name is never invented.
- Only the pictures already chosen for each prospect on the research card are used; a prospect without one sees a plain dark screen. The picture cutaway shows no name by itself: the first name appears only when the separate Name card toggle is on. The cutaway is drawn above the presenter's bubble, so the presenter is not left speaking over it.
- The recording is never changed; the cover and the card are extra clips, so the preview, the export and the Video Page show the same.
- The cover and the card last as long as that prospect's own greeting (its real duration; the fallback greeting's length for a prospect with no greeting of their own), never past the recording or past the moment the presenter starts talking. They start where the greeting audio starts (the very start today).
- For "hold a still", the still is the best frame of the first 2.5 s (a face, closed mouth, open eyes) when the person agrees to download the face model once (same question as the eye-contact check, runs on this computer, nothing extra is uploaded). Otherwise, or with no face found, it is the frame at 0.1 s.
- With the paid lip-sync switched on the cover is not used (the mouth already matches); the card still is.
- No lip-sync, no change to the mouth or face, no new dependency, table, key, credit use or Beam deployment.

## Depends on
The existing lower-third, text and image clips of the editor, the per-prospect voiceover (Kokoro or the paid voice), the scenes picture tokens. A one-frame JPEG is uploaded with the existing upload helper when "hold a still" is chosen.

## How to test
`npx vitest run tests/video-outreach/outreach/greetingCover.vitest.test.js tests/video-outreach/outreach/greetingCoverFollowup.vitest.test.js tests/video-outreach/components/GreetingCoverPanel.vitest.test.js`. Browser checks: `scripts/e2e-outreach-vo09/` (`generate-flow.cjs` drives the real Generate in the built studio, `export-flow.cjs` exports each prospect; synthetic presenter and tone greetings; see IMPLEMENTATION.md, VO-09). Not verified with a real face, a real person, a real greeting or in production.

## Used together (VO-09 integration)
A prospect whose own recorded name clip plays gets no held still, cutaway or caption (their voice is real); the name card still follows its own toggle and lasts as long as their clip. With lip-sync on, the cover steps aside and the card stays. The mouth-check advice buttons "name card" and "cover" open this card and turn those choices on.
See `docs/video-outreach/IMPLEMENTATION.md`, section "VO-09 integration (A + B + C together)"; tests in `tests/video-outreach/outreach/vo09Integration.vitest.test.js`, browser proof `scripts/e2e-outreach-vo09/integration.cjs` (synthetic).
