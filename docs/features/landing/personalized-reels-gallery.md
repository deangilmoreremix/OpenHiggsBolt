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
  - components/landing/__tests__/PersonalizedReelsGallery.test.tsx
  - video/personalized-gallery/src/captionTiming.ts
  - video/personalized-gallery/src/voiceWords.json
  - video/personalized-gallery/src/cutouts.json
  - video/personalized-gallery/src/useInjectedMasks.ts
  - video/personalized-gallery/scripts/transcribe-voiceovers.mjs
  - video/personalized-gallery/scripts/measure-masks.cjs
  - src/shared/personalization/preview/cutout/maskFile.ts
---

## What it does
A gallery of 32 short videos. Each starts with a logo-free demo clip from the template video library (clips
marked `branding: "none"` in `src/data/templateVideoLibrary.js`: no logo, watermark, credit or app screen); a
slider reveals the same clip personalized for a sample business, then the full personalized video plays. Every
video stacks the platform's personalization features on a timeline: an opening title scene or a photo scene built
from the business's pictures, a brand transition, a logo animation, a lower third, an animated headline with
captions, the business photo in an image style with a promo/CTA design, a background effect and colour look, and
the branded end screen (logo, name, phone, website, CTA). Each card has a closed "What made this video (N features)" dropdown that lists the features its video uses; across the
set they cover all 8 image styles, 6 looks, 4 lower thirds, 11 logo animations, 13 headline designs, 16
transitions, 22 opening and photo scenes, 6 promo designs, 10 effects and 18 caption styles.

## Sound
Every video has a spoken line (the headline, the offer, the business name and the call to action) over a quiet music bed. Videos
start muted, because browsers only autoplay muted; each card has a speaker button that turns that one video's sound on
(`LazyVideo` `sound` prop). Captions say what the voiceover says and are spread across its time (by word length, not transcribed),
and sit above the lower third. The voiceovers were generated once with ElevenLabs (one general-purpose voice) and are saved as
`video/personalized-gallery/public/voice/<id>.mp3`; their lengths are in `src/voiceSeconds.json` (`python3 scripts/voice-seconds.py`). They are narration for these
samples, not the product's voice personalization (a paid feature that is not shown on the landing page). The music is six CC0
tracks from OpenGameArt in `public/music`, loudness-normalized, each with its license page and date checked in
`public/music/LICENSES.txt`. Check ElevenLabs' current terms for commercial use of the free-tier voiceovers before publishing.

## Shapes, cutout and industries
- **Shapes.** Each sample business also has 9:16 (Reels & TikTok), 1:1 and 4:5 versions, rendered from the same clip (centre-cropped)
  with the app's own layer geometry; the gallery's shape chips switch every card. A few designs that break in a narrow frame (found with the
  `DesignSheet-<shape>` compositions) are swapped for one that works (`forShape` in `reels.ts`). The slider part works at any size.
- **Presenter cutout.** Three clips with a person in view for the whole clip (PitchPerfect Video, Retouch Lab, Lash Loft) use the modal's
  free in-browser background removal over a darkened brand-colour backdrop, in 16:9 only. Masks are measured once with the app's own
  MediaPipe model in a real Chromium (`measure-masks.cjs`) and loaded by the render (`useInjectedMasks`), because a render uses many browser
  tabs and would otherwise segment the clip in each one. Clips where the person leaves the frame are not cut out.
- **Industries.** The "By industry" tab shows 13 sample businesses, one per landing-page industry, each built on a landing-page industry
  demo clip. Those clips are AI-generated and not marked logo-free, so each was checked frame by frame (watermarks, brand logos, brand
  text, recognisable people were rejected) and `source.start` skips to the clean part. Ecommerce has no example yet: every candidate had a
  watermark or a brand, or was portrait only. They are 16:9 only.
- **Captions** are the written line with each word timed from a Whisper transcript of the voiceover (the Caption Studio's model, run in
  Node: `npm run transcribe`; `npm run check-captions` verifies all reels). A misheard name does not change the words on screen.

## Photos
The sample businesses' photos come from the repo's existing thumbnails (`video/personalized-gallery/public/biz`). Ten of them show another
company's name, a title overlay or a car badge, so no reel uses them: `facial` (Rejuvenate Aesthetics), `influencer` (Fashion Forward), `meeting`
(Prestige Realty Group), `strength` ("Strength in Motion"), `studio-set` (Generis Innovations), `mechanic` (a Mercedes badge), `car-showroom`
(Luxus Auto), `spa-treatment` (The Rejuvenation Clinic), `plated-dish` ("Culinary Stories" caption) and `perfume-gold` (Lumière Noire on the
bottle). Check a new photo for visible names before using it. A few more have small generic text or a brand-like detail and are used on
purpose or tolerated: `car-interior`, `heels`, `cafe-coffee`, `cafe-window`.

## Where in the app
Landing page, directly under the trust strip. Nine cards show at once; "Show all 32 personalized videos" reveals the
rest. Videos load only when scrolled near and LazyVideo caps how many play together; hover (desktop) or tap
(mobile) also plays a card. Reduced-motion visitors see the posters.

## Depends on
Static files only: `public/landing/personalized/<id>.mp4` and `.jpg`. They are rendered offline from
`video/personalized-gallery`, which renders through the app's own `PersonalizationComposition` (layouts, design
registry, image styles, looks, captions, end card) so the videos are real platform output. Sample businesses are
fictional and each records its library clip title (`clip`); their photos come from the repos' existing template and gallery thumbnails and logos are drawn by the
build. To re-render: `cd video/personalized-gallery && npm ci && node scripts/fetch-sources.mjs && SCALE=0.5 SHAPES=16x9,9x16,1x1,4x5 npm run render:all && npm run manifest`, then
encode with `scripts/encode-web.sh` (keeps the audio). Presenter clips also need `node scripts/measure-masks.cjs` first (needs Playwright's Chromium).
Industry examples are 16:9 only: render them with `SHAPES=16x9`.

## How to test
`npx vitest run components/landing/__tests__/PersonalizedReelsGallery.test.tsx` (nine cards at first, shape switching, the industry tab, and a video and poster on disk for every shape each reel lists). In the video folder: `npm run check-assets`, `npm run check-captions`.
Open the landing page, scroll to "Personalized for every business": cards play as they come into view, the slider
reveal and full personalized video play in each, "Show all" adds the remaining cards, and the feature chips match
what the video shows.
