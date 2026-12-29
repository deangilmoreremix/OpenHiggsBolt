---
name: Landing VSL v3.6 (standalone video)
area: landing
status: live
added: 2026-12-29
pr: deangilmoreremix/OpenHiggsBolt#549
route: landing page hero (/), or any page via <VslPlayer vsl={VSL_V36} />
code:
  - components/landing/HeroSection.js
  - src/data/vsl.ts
  - src/data/vslV36Chapters.json
  - components/landing/VslPlayer.tsx
  - public/vsl/smartvideo-go-vsl-v3.6.mp4
---

## What it does
The 16:25 sales video, shown in the landing page hero on smartvideo-go-december.netlify.app. It can also be dropped onto any other page. It has generated cutaway b-roll matched to the narration (a cafe owner at the start, a family-run restaurant and a realtor on "it doesn't know the restaurant is family run"), plus real studio results. The earlier 12:44 VSL file (`public/vsl/smartvideo-go-vsl.mp4`) and its chapters are unchanged and still used by the `/demo` page and the How-to-create card.

## Where in the app
Landing page hero (`components/landing/HeroSection.js` renders `<VslPlayer vsl={VSL_V36} />`). To use it elsewhere: `import { VSL_V36 } from '@/data/vsl'`. To put the earlier video back in the hero, remove the `vsl` prop. Its footnote says the cutaway scenes are AI-generated.

## Depends on
`public/vsl/smartvideo-go-vsl-v3.6.mp4` (45.5 MB) and the `.jpg` poster; chapters in `src/data/vslV36Chapters.json` (0, 41, 123, 177, 403, 871, 958 s, checked against the video's cards).

## How to test
Unit test: `components/landing/__tests__/VslPlayer.test.tsx`. Build notes, the b-roll brief and the spend ledger for this version are in `docs/vsl/v3.6/`. The video comes from branch `claude/vsl-studio-scenes-179740276120838`, commit `a553e020a`.
