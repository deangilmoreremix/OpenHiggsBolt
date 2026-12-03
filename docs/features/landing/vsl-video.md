---
name: Main overview video (landing page)
area: landing
status: live
added: 2026-12-03
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: Landing page > "Watch first" section right under the hero, deep link /#vsl
code:
  - src/data/vsl.ts
  - src/data/vslChapters.json
  - components/landing/VslSection.tsx
  - components/landing/LandingPage.js
  - components/landing/landingData.js
  - docs/vsl/script.md
---

## What it does
Shows the 16-minute overview video with a chapter list (hook, problem, reveal, free personalization, studio highlights, recap, next step). Chapters seek and play. The video has no price; the offer lives elsewhere on the page.

## Where in the app
Landing page, directly under the hero. Nav item "Watch" links to `#vsl`.

## Depends on
- `public/vsl/smartvideo-go-vsl.mp4` and `.jpg` (720p). `preload="none"`, so nothing downloads until play.
- To swap in a re-render: replace the mp4 and poster, then update `seconds` and chapter `startSec` values in `src/data/vslChapters.json`.
- The video uses mocked sample results; the section says so.

## How to test
Open the landing page, press play, click chapters. Unit test: `components/landing/__tests__/VslSection.test.tsx`.
