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

## How close a clip is
Clips are ranked by how close they are to the business, and each says which tier it is: made for the exact kind of business (a plumber gets a plumbing clip), a related niche, the same group of trades (home services), the broader category (local services), or a general-purpose business video. Closer tiers always outrank looser ones, a similar-looking word never counts as a match (a rooftop duel is not a roofing video), and a business that lists services or a live offer is offered the matching general-purpose promotion or introduction clip. A general-purpose clip says it was not made for this kind of business. Nothing is shown for a business that has said nothing about itself.

## Video shape
A "Video shape" choice (Any, 16:9, 9:16, 1:1, 4:5) sits above the list. It starts on Any and is never set for you. Once chosen, a clip with that shape ranks a little higher and says so, and a clip with another shape says which shape it has. A clip that states no shape is left alone.

## Limits
Keyword and industry-list based over the demo library. Both Simple and Advanced mode have the picker, over one shared choice.

Status: built and unit-tested (17 + 55 tests, the second set against the real library), not live-verified.
