---
name: Personalized for every business (before/after reels)
area: landing
status: live
added: 2026-11-30
pr: deangilmoreremix/OpenHiggsBolt#269
route: Landing page > "Personalized for every business" (below the trust strip)
code:
  - components/landing/PersonalizedReelsGallery.tsx
  - src/data/personalizedReels.json
  - public/landing/personalized
  - video/personalized-gallery/src/BeforeAfterReel.tsx
  - video/personalized-gallery/src/buildInput.ts
  - video/personalized-gallery/src/reels.ts
  - video/personalized-gallery/src/businesses.json
  - video/personalized-gallery/src/DesignSheet.tsx
  - video/personalized-gallery/scripts/draw-logos.py
  - video/personalized-gallery/public/music/LICENSES.txt
  - video/personalized-gallery/src/voiceSeconds.json
  - components/landing/LazyVideo.tsx
---

## What it does
A gallery of 32 short videos. Each starts with a logo-free demo clip from the template video library (clips
marked `branding: "none"` in `src/data/templateVideoLibrary.js`: no logo, watermark, credit or app screen); a
slider reveals the same clip personalized for a sample business, then the full personalized video plays. Every
video stacks the platform's personalization features on a timeline: an opening title scene or a photo scene built
from the business's pictures, a brand transition, a logo animation, a lower third, an animated headline with
captions, the business photo in an image style with a promo/CTA design, a background effect and colour look, and
the branded end screen (logo, name, phone, website, CTA). Each card lists the features its video uses; across the
set they cover all 8 image styles, 6 looks, 4 lower thirds, 11 logo animations, 13 headline designs, 16
transitions, 22 opening and photo scenes, 6 promo designs, 10 effects and 18 caption styles.

## Sound
Every video has a spoken line (the headline, the offer, the business name and the call to action) over a quiet music bed. Videos
start muted, because browsers only autoplay muted; each card has a speaker button that turns that one video's sound on
(`LazyVideo` `sound` prop). Captions say what the voiceover says and are spread across its time (by word length, not transcribed),
and sit above the lower third. The voiceovers were generated once with ElevenLabs (one general-purpose voice) and are saved as
`video/personalized-gallery/public/voice/<id>.mp3`; their lengths are in `src/voiceSeconds.json`. They are narration for these
samples, not the product's voice personalization (a paid feature that is not shown on the landing page). The music is six CC0
tracks from OpenGameArt in `public/music`, loudness-normalized, each with its license page and date checked in
`public/music/LICENSES.txt`. Check ElevenLabs' current terms for commercial use of the free-tier voiceovers before publishing.

## Where in the app
Landing page, directly under the trust strip. Nine cards show at once; "Show all 32 personalized videos" reveals the
rest. Videos load only when scrolled near and LazyVideo caps how many play together; hover (desktop) or tap
(mobile) also plays a card. Reduced-motion visitors see the posters.

## Depends on
Static files only: `public/landing/personalized/<id>.mp4` and `.jpg`. They are rendered offline from
`video/personalized-gallery`, which renders through the app's own `PersonalizationComposition` (layouts, design
registry, image styles, looks, captions, end card) so the videos are real platform output. Sample businesses are
fictional and each records its library clip title (`clip`); their photos come from the repos' existing template and gallery thumbnails and logos are drawn by the
build. To re-render: `cd video/personalized-gallery && npm ci && node scripts/fetch-sources.mjs && SCALE=0.5 npm run render:all && npm run manifest`, then
encode with `scripts/encode-web.sh` (keeps the audio).

## How to test
Open the landing page, scroll to "Personalized for every business": cards play as they come into view, the slider
reveal and full personalized video play in each, "Show all" adds the remaining cards, and the feature chips match
what the video shows.
