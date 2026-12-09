---
name: Public studio guides (/studios)
area: studio
status: beta
added: 2026-12-08
pr: deangilmoreremix/openhiggsbolt#0
route: /studios (hub) and /studios/<studio> (one guide per studio); public, no sign-in
code:
  - app/studios/page.js
  - app/studios/[slug]/page.js
  - src/studioGuides/studioGuides.core.js
  - src/studioGuides/loadGuides.js
  - src/studioGuides/realVideos.json
  - src/studioGuides/renderGuide.js
  - src/data/askKb/image.json
  - middleware.js
  - tests/studio-guides.vitest.test.ts
---

## What it does
A public guide for each of the 31 studios in the app (Caption Studio is covered inside the AI Clipping guide): what the studio does, every feature with a definition, step-by-step use, inputs and outputs, limits, troubleshooting, FAQs and a glossary. The hub at `/studios` groups them by category and links to each guide. Guides are server-rendered, so search engines read the full text.

## Where in the app
Public pages, not in the studio menu: open `/studios`, then pick a studio. Each guide's "Open" button goes to the studio itself (which needs sign-in).

## Depends on
- `src/data/askKb/<studio-id>.json`: one knowledge file per studio. The guide text comes only from these files.
- Each file records `sourceFiles` (the code it was checked against), `verification` (what was read and when) and `notConfirmed` (what the code does not settle: prices, server-side limits, plan access). Re-check a file whenever its studio's UI changes.
- `middleware.js`: the protected-route matcher is `/studio(/.*)?`. The older `/studio(.*)` also matched `/studios` and sent visitors to sign-in.
- Videos: only real, already-generated media is played, listed in `src/studioGuides/realVideos.json` (clips from the local demo library in `public/media/`, the Body Swap example in `public/media/recast-example/` and the Zack D demo in `public/zackd/`). The studio walkthrough recordings in `public/deep-dives/` and `public/demos/` are NOT used, because their generation is mocked; a test fails if a guide plays one. Studios with no real clip (most of them) show no video. Hero images are frames of the recorded UI (`public/deep-dives/*.jpg`, `public/studio-guides/`); there are no per-feature screenshots yet.

## How to test
- `npx vitest run tests/studio-guides.vitest.test.ts`: counts, slugs, SEO limits, rendering, "Open" links, and that every `sourceFiles` path exists.
- Open `/studios` signed out and follow a guide: it must not redirect to sign-in.
