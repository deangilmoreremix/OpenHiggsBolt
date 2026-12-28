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
  - scripts/e2e-outreach-vo09/export.cjs
  - docs/video-outreach/IMPLEMENTATION.md
---

## What it does
Covers the mouth while the personalised greeting plays, so no lip-sync is needed. The greeting is a synthetic voice. Each prospect's video can show their name on a lower-third strap while the greeting plays, and the presenter can be replaced for those seconds by a held still of the recording or by the prospect's own approved picture (logo, product, service or location), with the greeting voice over it. A small caption "AI-personalized greeting" can be added. All of it is off by default: a campaign that chooses nothing is built exactly as before.

## Where in the app
Video Outreach > Voice step, under "Lip sync": Name card (company, style, position), "While the greeting plays" (nothing / hold a still of the presenter / show their picture), and the disclosure caption.

## Rules
- A prospect without a first name gets no card. A name is never invented.
- Only the pictures already chosen for each prospect on the research card are used; a prospect without one sees a plain card.
- The recording is never changed; the cover and the card are extra clips, so the preview, the export and the Video Page show the same.
- The cover lasts as long as the longest greeting (its real duration), never past the recording or past the moment the presenter starts talking.
- With the paid lip-sync switched on the cover is not used (the mouth already matches); the card still is.
- No lip-sync, no change to the mouth or face, no new dependency, table, key, credit use or Beam deployment.

## Depends on
The existing lower-third, text and image clips of the editor, the per-prospect voiceover (Kokoro or the paid voice), the scenes picture tokens. A one-frame JPEG is uploaded with the existing upload helper when "hold a still" is chosen.

## How to test
`npx vitest run tests/video-outreach/outreach/greetingCover.vitest.test.js tests/video-outreach/components/GreetingCoverPanel.vitest.test.js`. Export check: `scripts/e2e-outreach-vo09/` (synthetic presenter, tone greeting; see IMPLEMENTATION.md, VO-09). Not verified with a real person, a real greeting or in production.
