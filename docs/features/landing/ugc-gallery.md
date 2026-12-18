---
name: UGC gallery (landing page)
area: landing
status: live
added: 2026-12-02
pr: deangilmoreremix/OpenHiggsBolt#286
route: / (landing page, industry sections: "UGC & Creator Ads")
code:
  - src/data/nicheContent.ts
  - src/data/nicheDemoSource.ts
  - src/data/nicheDemos.generated.ts
  - src/data/__tests__/ugcGallery.test.ts
  - components/landing/NicheSection.tsx
---

## What it does
A 30-clip gallery of creator-style videos (vlogs, get-ready-with-me, product reviews, UGC ads) built the same way as the other industry sections: heading and copy, a swipeable carousel, "View all" grid, and the Personalize button on each card.

## Where in the app
Landing page, in the industry sections after Ecommerce. It also has its own pill in the industry jump bar. The older four-clip "UGC at scale" row is unchanged.

## Depends on
- Clips from the Seedance 2.0 prompt catalog, hotlinked from cdn.seedance2prompt.com (not hosted by us; no licence on file yet).
- `npm run generate:niche-demos` regenerates `nicheDemos.generated.ts` after the slug list in `nicheDemoSource.ts` changes.

## How to test
`npx vitest run src/data/__tests__/ugcGallery.test.ts src/data/__tests__/nicheDemos.test.ts`. The first fails if the gallery repeats a clip or reuses one from another industry section, the UGC row or the galleries.
