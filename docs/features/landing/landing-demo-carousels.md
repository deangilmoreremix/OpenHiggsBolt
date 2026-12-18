---
name: Landing demo carousels (reel, libraries, industry rows)
area: landing
status: live
added: 2026-11-14
pr: deangilmoreremix/OpenHiggsBolt#177
route: Landing page (go.smartvid.app) > Made with SmartVideo GO AI, demo libraries, industry rows
code:
  - components/landing/DemoCarousel.tsx
  - components/landing/MadeWithSmartVideo.tsx
  - components/landing/NicheSection.tsx
  - components/landing/AIVideoGallery.tsx
  - components/landing/Seedance1Reel.tsx
  - components/landing/DemoMediaCard.tsx
  - components/landing/SmartVideoShowcase.tsx
  - src/data/nicheDemos.ts
  - src/data/nicheDemoSource.ts
  - src/data/demoLookup.ts
  - scripts/generate-niche-demos.ts
---

## What it does
The landing page shows its demo videos as swipeable carousels:
- the "Made with SmartVideo GO AI" reel at the top;
- the demo libraries (MiniMax, Seedance 2.5, Seedance reel);
- one row for each industry.

On every card, you can:
- open View Prompt;
- start Personalize This Demo;
- click Create This Style to open the studio with that demo;
- click anywhere else on the card to open the demo's own page.

Each row has a "View all" grid that shows 12 more at a time. The gallery filters move the cards smoothly into place.

## Where in the app
Landing page (go.smartvid.app):
- the reel sits below the hero;
- the libraries and industry rows are further down, and IndustryNav jumps to each row;
- the "View all" link at each row's end opens its grid.

The two full-screen video heroes ("Community Seedance Prompts" and the "AI Video Showcase" prompt-feed hero) were removed from the landing page. The galleries around them remain. The "Community-Curated Seedance Prompts" gallery is also hidden; its videos stream from a third-party CDN. `SeedancePromptsHero.tsx` and `PromptFeedHero.tsx` are no longer rendered.

## Logo filtering
Clips with a third-party logo or watermark are kept off the landing page. `src/data/landingBranding.ts` holds the verdicts (by slug for local clips, by URL for CDN clips) and `withoutLogoClips()` is applied in `NicheSection.tsx`, `SmartVideoShowcase.tsx` (Seedance 2.5, Prompt Feed, All demos) and `Seedance1Reel.tsx`. The UGC showcase and the "Made with" reel are exempt: their logo clips show a "Has logo" badge and a "Personalize this clip" button, which opens the normal personalization flow (it does not remove the logo; real removal would use the paid `video-watermark-remover` and is a follow-up). After filtering, `src/data/landingSections.ts` removes clips already shown in an earlier section (and visual copies of them), and the "All demos" gallery is hidden when fewer than 6 clips remain. The verdicts come from the review in `docs/audits/landing-demo-videos.md`; add new clips there before adding them to a landing list.

## Depends on
- **Embla carousels.** Only the cards near the screen are mounted; see `DemoCarousel.tsx`.
- **Swiper coverflow** for the reel. Its slides take clicks because of the `.fx-reel .swiper-wrapper` rule in `app/globals.css`.
- **GSAP Flip** for the filter changes.
- **NearViewport**, which mounts each section as it comes near the screen.
- **Industry demo data.** It is generated from `src/data/nicheDemoSource.ts` into `src/data/nicheDemos.generated.ts`. Regenerate it with `npm run generate:niche-demos`; a test fails while the file is stale.
- **Demo and studio pages for industry demos.** They find these demos through `src/data/demoLookup.ts`, which loads the index on demand.
- **Video playback limit.** At most 3 videos play at once on phones and 6 on desktop; see `components/landing/LazyVideo.tsx`.

## How to test
- Unit tests:
  - `components/landing/__tests__/DemoMediaCard.test.tsx`: card clicks and View Prompt;
  - `src/data/__tests__/nicheDemos.test.ts`: the staleness check;
  - `src/data/__tests__/landingBranding.test.ts`: logo filtering;
  - `src/data/__tests__/demoLookup.niche.test.ts`.
- By hand:
  1. On the landing page, swipe the reel.
  2. Click View Prompt, Personalize This Demo and Create This Style on the centre card.
  3. Open an industry row's "View all", then click a card's body: it opens `/demo/<slug>`, not "Demo not found".
