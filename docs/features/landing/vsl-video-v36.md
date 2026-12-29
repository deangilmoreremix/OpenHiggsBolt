---
name: Landing VSL v3.6 (standalone video)
area: landing
status: live
added: 2026-12-29
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: any landing page, via <VslPlayer vsl={VSL_V36} sectionId="vsl-v36" />
code:
  - src/data/vsl.ts
  - src/data/vslV36Chapters.json
  - components/landing/VslPlayer.tsx
  - public/vsl/smartvideo-go-vsl-v3.6.mp4
---

## What it does
A second, separate sales video (16:25) that can be dropped onto any landing page. It has generated cutaway b-roll matched to the narration (a cafe owner at the start, a family-run restaurant and a realtor on "it doesn't know the restaurant is family run"), plus real studio results. It does not replace the main VSL (`public/vsl/smartvideo-go-vsl.mp4`), which is unchanged.

## Where in the app
Not placed on any page yet. To add it: `import { VSL_V36 } from '@/data/vsl'` and render `<VslPlayer vsl={VSL_V36} sectionId="vsl-v36" />`. Its footnote says the cutaway scenes are AI-generated.

## Depends on
`public/vsl/smartvideo-go-vsl-v3.6.mp4` (45.5 MB) and the `.jpg` poster; chapters in `src/data/vslV36Chapters.json` (0, 41, 123, 177, 403, 871, 958 s, checked against the video's cards).

## How to test
Unit test: `components/landing/__tests__/VslPlayer.test.tsx`. Build notes, the b-roll brief and the spend ledger for this version are in `docs/vsl/v3.6/`. The video comes from branch `claude/vsl-studio-scenes-179740276120838`, commit `a553e020a`.
