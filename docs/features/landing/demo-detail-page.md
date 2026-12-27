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
  - tests/aspect-label.vitest.test.ts
---

## What it does
Shows one demo full size with its tags, model, duration, aspect ratio and full generation prompt, plus Copy Prompt, Create This Style and Personalize This Demo. A "Related demos" panel lists up to six similar demos with a real frame of each clip. The page scrolls normally.

The aspect shows as a common shape, not the clip's raw pixel ratio: a ratio within 5% of 16:9, 9:16, 1:1, 4:5, 5:4, 4:3, 3:4, 3:2, 2:3 or 21:9 is shown as that shape (for example 40:17 shows as 21:9), and anything further away keeps its raw ratio. The same label is used when the related list is topped up with demos of the same shape.

## Where in the app
Open any demo from the landing page or the demo carousels; the address is /demo/<slug>.

## Depends on
The demo catalogs in `src/data` (MiniMax H3, Seedance 1 and 2.5, PromptFeed) and the personalization window for "Personalize This Demo".

## How to test
`npx vitest run tests/demo-detail.vitest.test.tsx tests/aspect-label.vitest.test.ts`. In a browser, open /demo/hydrating-serum-hand-shot, scroll to the prompt and buttons, and check that the related cards show video frames, not blank gradients. Check that a clip with a raw ratio such as 40:17 shows as 21:9.
