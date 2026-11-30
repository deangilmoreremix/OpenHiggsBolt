---
name: Found Data in the Video
area: personalization
status: live
added: 2026-11-15
pr: deangilmoreremix/OpenHiggsBolt#180
route: Personalization modal > Personalize / Preview
code:
  - src/shared/personalization/logoScoring.ts
  - src/shared/personalization/guided/StepPersonalize.tsx
  - src/shared/personalization/preview
---

## What it does
Uses what the finder found in the video itself: call-to-action suggestions built from the business's real contact details and a scored best-logo pick. The end card avoids repeating an email or @handle the CTA already shows.

## Where in the app
Inside the Personalization modal, Personalize and Preview steps.

## Depends on
Related PRs: #180 (found data into the video), #182 (end card fix).

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
