---
name: Landing page studio demos
area: landing
status: beta
added: 2026-11-30
pr: deangilmoreremix/OpenHiggsBolt#268
route: / (component kept, no longer shown on the landing page; the "Demos" nav link now goes to #deep-dives)
code:
  - components/landing/StudioDemosSection.tsx
  - components/landing/InteractiveStudioSection.tsx
  - components/landing/SmartVideoShowcase.tsx
  - components/landing/__tests__/InteractiveStudioSection.test.tsx
  - components/landing/LandingPage.js
  - components/landing/landingData.js
  - components/landing/__tests__/StudioDemosSection.test.tsx
  - src/data/studioDemos.ts
  - src/data/studioDemoDurations.json
  - src/data/studioTour.json
  - video/studio-demos/src/Tour.tsx
  - video/studio-demos/scripts/build-tour.mjs
  - tests/studio-demos.vitest.test.ts
  - video/studio-demos/scripts/publish-demos.mjs
---

## What it does
> Removed from the landing page: `SmartVideoShowcase` no longer renders this section (the "One studio at a time" picker). The Deep dives section covers every studio, and the top nav "Demos" link now scrolls to it. The component and its test remain for reuse.

A section on the landing page (opening, on the landing page, at "Pick a studio to watch it in full") that offers a short screen-recorded walkthrough for each studio, plus a plain-language explanation of what the studio does and the three steps you take in it. Visitors filter by category (Create, Edit & transform, Automate, Grow & publish), pick any studio from the grid to load its video, and open that studio from a button next to the video.

The Full tour (one video of about 2.5 minutes with a highlight of every studio, split into four chapters) plays in the "One Creative Platform. Every AI Workflow." section directly above (`InteractiveStudioSection`, using `STUDIO_TOUR`). Four chips on that player, one per tour chapter (Create, Edit & transform, Automate, Grow & publish), jump the video to that chapter and play it; a small caption under them shows the studio count and length. On the landing page this section hides its own tour block (`<StudioDemosSection tour={null} />` in `SmartVideoShowcase`) and its "Watch every studio in action" intro (`showIntro={false}`) so the tour is not shown twice; the component still renders the tour, with chapter buttons, when `tour` is left at its default.

## Where in the app
Landing page `/`, directly under the "One Creative Platform" video (rendered by `SmartVideoShowcase`, right after `InteractiveStudioSection`). The top nav has a "Demos" link that scrolls to it.

## Depends on
- Videos and posters in `public/demos/<id>.mp4` and `<id>.jpg` (720p H.264, produced from the promos in `video/studio-demos` by `node scripts/publish-demos.mjs`).
- `src/data/studioDemoDurations.json`, written by that same script, for the length badges.
- The tour: `public/demos/tour.mp4` and `tour.jpg`, plus `src/data/studioTour.json` (length and chapter start times). Rebuild with `node scripts/build-tour.mjs`, render the `tour` composition, then `node scripts/publish-demos.mjs --tour` in `video/studio-demos`.
- The copy lives in `src/data/studioDemos.ts`; add or reword an entry there and add its video to `public/demos`.
- Every walkthrough and the Full tour have an AI-generated voiceover (ElevenLabs). Landing-page players start muted (browsers block sound autoplay); the Full tour player in `InteractiveStudioSection` has a "Sound off / Sound on" button and its caption says "AI-generated voiceover". The `StudioDemosSection` footnote also says so, but that component is not currently rendered on the landing page. See `docs/features/studio/studio-demo-videos.md` for how the narration is made and replaced.
- The Image, Video, Cinema and Audio quick demos (`public/demos/image|video|cinema|audio.mp4`) were replaced with ~25 second clips that show real MuAPI results (a perfume image, a 5-second perfume clip, a Cinema Studio still and a 39-second instrumental). Generation was real, but the clips were recorded with the studio's Generate click mocked and the result files served in its place, and the waiting time is sped up; the narration is the free Kokoro voice (`am_michael`), not ElevenLabs. These four clips do not come from the `video/studio-demos` render pipeline, so don't re-run `publish-demos.mjs` without ids (it would overwrite them with older `out/<id>.mp4` renders and reset their length badges). Pass explicit ids for the other studios instead, running it from `video/studio-demos`, for example `cd video/studio-demos && node scripts/publish-demos.mjs <id> <id>`; only re-publish these four if replacing them is intentional.
- The other walkthroughs use sample prompts, sample names and data and placeholder results, and the section says so. The agent, workflow, recipe-result, brand and prompt-library content shown in the recordings is mock data chosen for the demo, not the product's real templates. Smartvid Downloader is left out because its walkthrough used a stand-in page, and the landing page tour is left out because it is this page.

- Each studio's own demo page (`/demos/<id>/`, built by `src/studioGuides/renderDemo.js`) also has a "Full deep dive" section and a hero button linking to it. `src/studioGuides/loadDemoPages.js` attaches the matching entry from `src/data/studioDeepDives.ts` (using `DEMO_TO_DEEP_DIVE` where ids differ), so it plays the same `public/deep-dives/<id>.mp4` files as the landing page's Deep dives section, and adds a second VideoObject to the page's structured data. A demo with no deep dive shows no section.

## How to test
- `npx vitest run components/landing/__tests__/StudioDemosSection.test.tsx tests/studio-demos.vitest.test.ts`
- Open `/`, scroll to Studio demos (or use the Demos link), press play on the Full tour, click a chapter (it should seek and play), then change category, pick a card and press play.
