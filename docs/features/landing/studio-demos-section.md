---
name: Landing page studio demos
area: landing
status: beta
added: 2026-11-30
pr: deangilmoreremix/OpenHiggsBolt#0
route: / (landing page, "Demos" in the top nav, section #studio-demos)
code:
  - components/landing/StudioDemosSection.tsx
  - components/landing/LandingPage.js
  - components/landing/landingData.js
  - components/landing/__tests__/StudioDemosSection.test.tsx
  - src/data/studioDemos.ts
  - src/data/studioDemoDurations.json
  - tests/studio-demos.vitest.test.ts
  - video/studio-demos/scripts/publish-demos.mjs
---

## What it does
A section on the landing page with a short screen-recorded walkthrough for each studio, plus a plain-language explanation of what the studio does and the three steps you take in it. Visitors filter by category (Create, Edit & transform, Automate, Grow & publish), pick any studio from the grid to load its video, and open that studio from a button next to the video.

## Where in the app
Landing page `/`, between the studio showcase and the live studio. The top nav has a "Demos" link that scrolls to it.

## Depends on
- Videos and posters in `public/demos/<id>.mp4` and `<id>.jpg` (720p H.264, produced from the promos in `video/studio-demos` by `node scripts/publish-demos.mjs`).
- `src/data/studioDemoDurations.json`, written by that same script, for the length badges.
- The copy lives in `src/data/studioDemos.ts`; add or reword an entry there and add its video to `public/demos`.
- Walkthroughs use sample prompts and placeholder results, and the section says so. Smartvid Downloader is left out because its walkthrough used a stand-in page, and the landing page tour is left out because it is this page.

## How to test
- `npx vitest run components/landing/__tests__/StudioDemosSection.test.tsx tests/studio-demos.vitest.test.ts`
- Open `/`, scroll to Studio demos (or use the Demos link), change category, pick a card, press play.
