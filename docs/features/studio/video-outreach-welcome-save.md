---
name: Video Outreach welcome answers save for every step
area: studio
status: live
added: 2026-12-31
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Studio > Video Outreach (first visit welcome)
code:
  - apps/video-outreach/src/lib/outreach/onboarding.js
  - tests/video-outreach/outreach/onboardingStep.vitest.test.js
---

## What it does
The welcome has six steps, but the table that stores the answers only accepts step numbers 1 to 5, so saving at step 6 failed with HTTP 400. The saved step is now capped at 5. A finished welcome is still recorded by its completed time, so it does not show again.

## Where in the app
Studio > Video Outreach, the first time it opens.

## Depends on
Table `public.user_onboarding` (CHECK `step between 1 and 5`).

## How to test
`npx vitest run tests/video-outreach/outreach/onboardingStep.vitest.test.js`.
