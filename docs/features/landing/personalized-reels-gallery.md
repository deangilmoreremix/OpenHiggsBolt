---
name: Personalized for every business (before/after reels)
area: landing
status: live
added: 2026-11-30
pr: deangilmoreremix/OpenHiggsBolt#pending
route: Landing page > "Personalized for every business" (below the trust strip)
code:
  - components/landing/PersonalizedReelsGallery.tsx
  - src/data/personalizedReels.json
  - public/landing/personalized
  - video/personalized-gallery/src/BeforeAfterReel.tsx
  - video/personalized-gallery/src/buildInput.ts
  - video/personalized-gallery/src/reels.ts
  - video/personalized-gallery/src/businesses.json
---

## What it does
A gallery of 32 short videos. Each starts with a demo clip from the SmartVideo GO or SmartVideo landing page; a
slider reveals the same clip personalized for a sample business, then the full personalized video plays: opening
scene, the footage with the business's logo, photos, headline, offer, animated design, colour look and captions,
then a branded end card or closing scene. Each card lists the personalization features its video uses.

## Where in the app
Landing page, directly under the trust strip. Nine cards show at once; "Show all 32 personalized videos" reveals the
rest. Videos load only when scrolled near and LazyVideo caps how many play together; hover (desktop) or tap
(mobile) also plays a card. Reduced-motion visitors see the posters.

## Depends on
Static files only: `public/landing/personalized/<id>.mp4` and `.jpg`. They are rendered offline from
`video/personalized-gallery`, which renders through the app's own `PersonalizationComposition` (layouts, design
registry, image styles, looks, captions, end card) so the videos are real platform output. Sample businesses are
fictional; their photos come from the repos' existing template and gallery thumbnails and logos are drawn by the
build. To re-render: `cd video/personalized-gallery && npm ci && npm run render:all && npm run manifest`, then
encode with `scripts/encode-web.sh`.

## How to test
Open the landing page, scroll to "Personalized for every business": cards play as they come into view, the slider
reveal and full personalized video play in each, "Show all" adds the remaining cards, and the feature chips match
what the video shows.
