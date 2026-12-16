---
name: Faster /demo, /personalization-demo and /academy
area: landing
status: live
added: 2026-12-09
pr: deangilmoreremix/OpenHiggsBolt#320
route: /demo, /personalization-demo, /academy (Studio Reference tab)
code:
  - src/shared/personalization/backgroundRemoval/useCutoutWarmup.ts
  - src/shared/personalization/DemoPersonalizeProvider.tsx
  - components/academy/AcademyCourse.tsx
---

## What it does
- **/demo and /personalization-demo** open the Personalize window as soon as the page loads. On computers, that used to start the ~187 MB background-removal model download (birefnet-lite-512 from Hugging Face) at once, for every visitor. Now the download starts only when the visitor starts finding their brand's images ("Find My Brand"), which still gives it a head start before the first image needs cutting out.
- **/academy** no longer sends the ~560 KB studio guide file (about 140 KB compressed) with every visit. It loads when the visitor opens the Studio Reference tab, with a short "Loading studio guides…" line and a "Try again" button if it fails. Deep links such as `/academy?view=studio-reference&studio=video` still open that studio.

## Where in the app
- go.smartvid.app/demo and /personalization-demo: the Personalize window, Step 1 Find your business.
- go.smartvid.app/academy: Studio Reference.

## Depends on
- Background removal: `@bg0/browser` and the birefnet-lite-512 model, downloaded once by the browser. Unchanged: phones, data saver and cellular connections still ask before downloading, and turning automatic cutouts off still stops it.
- Academy: `src/data/studioKnowledgeBase.json`, now loaded with a dynamic `import()`.

## How to test
- `npx vitest run src/shared/personalization/__tests__/cutoutWarmup.test.tsx tests/academy-studio-guides.vitest.test.tsx`
- On the deploy preview, open /demo on a desktop browser with DevTools > Network: nothing from huggingface.co or hf.co loads until you search for a business.
- Open /academy: no request for the studio guide chunk until Studio Reference opens.
