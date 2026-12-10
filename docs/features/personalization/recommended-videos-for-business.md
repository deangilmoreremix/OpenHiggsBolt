---
name: Recommended videos for this business
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Your video
code:
  - src/shared/personalization/guided/templateMatch.ts
  - src/shared/personalization/guided/RecommendedForBusiness.tsx
  - src/shared/personalization/guided/StepChooseVideo.tsx
---

## What it does
Ranks the existing demo-video library for the discovered business and shows a short list with the reason, what it can carry (logo, offer, products), what is still missing and any limits. A "suited to this business" filter narrows the gallery. Matching is deterministic (niche, sub-category, product and service names, live offer, tone, branding). When nothing is close it says so rather than showing weak matches. It never changes the video a person already chose.

## Limits
Keyword and niche based over the demo library; businesses outside the niche list (for example a plumber) often return "no close match". Only Simple mode has a video picker.

Status: built and unit-tested (26+17 tests), not live-verified.
