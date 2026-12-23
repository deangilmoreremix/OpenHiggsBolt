---
name: Demo detail page
area: landing
status: live
added: 2026-12-13
pr: deangilmoreremix/OpenHiggsBolt#374
route: /demo/[slug]
code:
  - app/demo/[slug]/page.tsx
  - app/demo/[slug]/relatedDemos.ts
  - tests/demo-detail.vitest.test.tsx
---

## What it does
Shows one demo full size with its tags, model, duration, aspect ratio and full generation prompt, plus Copy Prompt, Create This Style and Personalize This Demo. A "Related demos" panel lists up to six similar demos with a real frame of each clip. The page scrolls normally.

## Where in the app
Open any demo from the landing page or the demo carousels; the address is /demo/<slug>.

## Depends on
The demo catalogs in `src/data` (MiniMax H3, Seedance 1 and 2.5, PromptFeed) and the personalization window for "Personalize This Demo".

## How to test
`npx vitest run tests/demo-detail.vitest.test.tsx`. In a browser, open /demo/hydrating-serum-hand-shot, scroll to the prompt and buttons, and check that the related cards show video frames, not blank gradients.
