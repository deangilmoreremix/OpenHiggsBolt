---
name: Spoken lines from the website's facts
area: personalization
status: beta
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Personalize > Speech
code:
  - src/shared/personalization/speechScripts.ts
  - src/shared/personalization/guided/SpokenPersonalizationPanel.tsx
---

## What it does
Reviewable lines (opening, product or service, offer, closing, call to action) are written from the business's published facts in the approved tone, with new spoken variables for product, service, location, offer and call to action. A fit check compares the line's spoken length with the video segment and says when it will not fit. Lines go into the existing speech panel; they can be edited. Nothing is spoken until the person presses Preview speech, and the panel states what costs credits before anything is generated.

## Lip sync and dubbing
Lip sync and dubbing are connected below the speech preview: "Match lips to this speech" and "Dub this video into another language". Each uses credits on your MuAPI account and starts only after you read the cost note, tick the confirmation and press Start.

Status: built and unit-tested, not live-verified; no audio was generated or played in testing.
