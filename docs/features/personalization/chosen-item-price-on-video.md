---
name: The chosen product or service shows its own price on the video
area: personalization
status: beta
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalization window > Personalize > Prepare from the website
code:
  - src/shared/personalization/personalizationPlan.ts
  - src/shared/personalization/guided/PrepareFromWebsite.tsx
  - scripts/check-product-export.mts
---

## What it does
When a product or service is chosen, the plan puts that item's own published price on the video, in a place the video actually has. A product showcase has no supporting line, so the price goes on the promotional-message line ("Walnut desk from USD 420.00") and the business's own offer is offered as the first alternative. A service promotion has a supporting line, so that line carries the service's description and price ("We assemble it for you. From USD 60"). If the website published no price for the item, nothing is added and no price is invented. Another item's price is never used.

## How it was checked
`scripts/check-product-export.mts` carries a saved crawl of a furniture shop through the app's own plan, apply, preview and export code, exports a real MP4 for the Walnut desk, the Oak shelf and the Furniture assembly service, and reads the frames back with OCR and pixel counts: each shows its own name, price, photo and demonstration footage, with none of the others'. The service's only video is a YouTube embed, so general business footage is used and labelled. Saved frames and a JSON record are in `docs/personalization/evidence/`.

Status: built, unit-tested and exported in headless Chromium (component level: a fixture business and generated pictures and clips, no speech). Not run in the live app with a customer session.
