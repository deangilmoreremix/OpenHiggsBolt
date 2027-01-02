---
name: Video Pages on the studio demo page and the free demo
area: landing
status: beta
added: 2026-12-25
pr: deangilmoreremix/OpenHiggsBolt#pending
route: /demos/video-pages and /demo
code:
  - src/data/askKb/video-pages.json
  - src/studioGuides/shots.json
  - public/studio-guides/shots/video-pages/
  - src/components/FreeDemoDetails.tsx
  - src/components/__tests__/FreeDemoDetails.test.tsx
  - tests/studio-demo-pages.vitest.test.ts
---

## What it does
Shows the new Video Pages features on both public demo surfaces, only what exists in the code.

- **Studio demo `/demos/video-pages`** (built from the Video Pages guide): steps, four example workflows, tips and FAQs for website-to-page with approved profile review, the featured item and video picker, automatic branding, personal links and bulk personalized pages (retry, cancel, resume), lead form after-submit rules, booking versus purchase clicks, analytics headline numbers, the share card and QR, and save conflict handling. Four screenshots come from the browser tests on stand-in data and say so in their captions.
- **Free demo `/demo`**: a "From a found brand to a Video Page" section explains approval, branding and personalization and ends with a link that says "Open the studio and press Video page". Video Pages has no page of its own: it opens as a window from the **Video page** button in the studio, so the link goes to the studio (`/studio/image`) and the button there opens it. It calls no paid service and generates nothing.

## Where in the app
Public pages `/demos/video-pages/` and `/demo`.

## Depends on
No new routes or tables. Features that need a deploy or a migration (server drafts and versions, per-visit analytics, discovery worker changes) are marked as such in the guide's limits.

## How to test
`npx vitest run tests/studio-demo-pages.vitest.test.ts tests/studio-guides.vitest.test.ts src/components/__tests__/FreeDemoDetails.test.tsx`
