---
name: Personalized for every business (before/after reels)
area: landing
status: live
added: 2026-11-30
pr: deangilmoreremix/OpenHiggsBolt#282
route: Landing page > "Personalized for every business" (below the trust strip), and a before/after section ahead of each industry's templates
code:
  - components/landing/PersonalizedReelsGallery.tsx
  - components/landing/PersonalizedForNiche.tsx
  - components/landing/SmartVideoShowcase.tsx
  - src/data/personalizedReels.json
  - public/landing/personalized
  - video/personalized-gallery/src/BeforeAfterReel.tsx
  - video/personalized-gallery/src/buildInput.ts
  - video/personalized-gallery/src/reels.ts
  - video/personalized-gallery/src/businesses.json
  - video/personalized-gallery/src/DesignSheet.tsx
  - video/personalized-gallery/scripts/draw-logos.py
---

## What it does
A gallery of 50 short videos for sample businesses in different niches. Each starts with a logo-free demo clip from the template video library (clips
marked `branding: "none"` in `src/data/templateVideoLibrary.js`: no logo, watermark, credit or app screen); a
slider reveals the same clip personalized for a sample business, then the full personalized video plays. Every
video stacks the platform's personalization features on a timeline: an opening title scene or a photo scene built
from the business's pictures, a brand transition, a logo animation, a lower third, an animated headline with
captions, the business photo in an image style with a promo/CTA design, a background effect and colour look, and
the branded end screen (logo, name, phone, website, CTA). Each card lists the features its video uses; across the
set they cover all 8 image styles, 6 looks, 4 lower thirds, 11 logo animations, 14 headline designs, 16
transitions, 22 opening and photo scenes, 6 promo designs, 10 effects and 18 caption styles.

## Where in the app
Landing page, directly under the trust strip. Industry chips (All plus every industry that has reels, with counts)
filter the gallery; with All, nine cards show and "Show all 50 personalized videos" reveals the rest. Each industry
with reels (Restaurants & Food, Beauty, Fitness and so on) also gets its own before/after section, kept apart from
its template demos: "<Industry> · Before & after", three cards and "Show N more", placed just before that industry's
template section and inside its jump-bar anchor, so jumping to an industry lands on its before/after videos first. Each
business's industry is the `niche` field in `video/personalized-gallery/src/businesses.json`, matching the ids in
`src/data/nicheContent.ts`. Videos load only when scrolled near and LazyVideo caps how many play together; hover
(desktop), tap or Enter/Space plays a card. Reduced-motion visitors see the posters.

## Depends on
Static files only: `public/landing/personalized/<id>.mp4` and `.jpg`. They are rendered offline from
`video/personalized-gallery`, which renders through the app's own `PersonalizationComposition` (layouts, design
registry, image styles, looks, captions, end card) so the videos are real platform output. Sample businesses are
fictional and each records its library clip title (`clip`); their photos come from the repos' existing template and gallery thumbnails and logos are drawn by the
build. To re-render: `cd video/personalized-gallery && npm ci && node scripts/fetch-sources.mjs && npm run render:all && npm run manifest`, then
encode with `scripts/encode-web.sh`.

## How to test
Click an industry chip: only that industry's cards show and the Show all button goes away. Use the industry jump
bar: each industry with reels opens on its "Before & after" section (only before/after videos), then its templates.
Open the landing page, scroll to "Personalized for every business": cards play as they come into view, the slider
reveal and full personalized video play in each, "Show all" adds the remaining cards, and the feature chips match
what the video shows.
