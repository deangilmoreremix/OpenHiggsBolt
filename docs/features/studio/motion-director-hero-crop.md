---
name: Motion Director 4x hero crop
area: studio
status: live
added: 2026-12-11
pr: deangilmoreremix/OpenHiggsBolt#PRNUM
route: Studio > Motion Director (site capture for any film made from a URL)
code:
  - src/server/browserDiscovery.ts
---

## What it does
Upstream aesthetic rule Q2: the page is captured at 2x, and the hero element on its own at 4x, so a push-in or crash zoom on it keeps sharp text. When the site is captured, the first card near the top of the home page (200–~1400×1000 CSS px) is shot at 4x through Chromium's `Page.captureScreenshot` with a clip scale of 4; the page and every other crop stay 2x. If the browser refuses, the 2x crop is kept. One per capture.

Also in this change: the unused `applyHoldBudget` was removed. The opener and closer floors are granted by `fitNativeLengths` and reported by `holdViolations` (the storyboard gate).

## Where in the app
Studio > Motion Director: make a film from a site URL. The first crop of the capture (the hero card) is the 4x one.

## Depends on
- `shootAtScale` / `isHeroRect` in src/server/browserDiscovery.ts, used by `capturePageScreenshots`.

## How to test
`npx vitest run tests/motion-studio-hero-crop.vitest.test.ts`
