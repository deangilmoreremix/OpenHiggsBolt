---
name: Made free in your browser (style counts, caption looks, scenes and transitions)
area: landing
status: beta
added: 2026-12-02
pr: pending
route: Landing page > "Made free in your browser" (directly under "Personalized for every business")
code:
  - components/landing/FreeStylesShowcase.tsx
  - components/landing/__tests__/FreeStylesShowcase.test.tsx
  - src/data/freeStyleCounts.json
  - src/data/captionLooks.json
  - src/data/designLooks.json
  - public/landing/design-looks
  - video/personalized-gallery/src/DesignLook.tsx
  - video/personalized-gallery/scripts/build-design-looks.ts
  - video/personalized-gallery/scripts/render-design-looks.mjs
  - video/personalized-gallery/scripts/encode-design-looks.sh
  - video/personalized-gallery/scripts/pick-design-posters.py
  - public/landing/caption-looks
  - video/personalized-gallery/src/CaptionLook.tsx
  - video/personalized-gallery/scripts/count-catalog.ts
  - video/personalized-gallery/scripts/build-caption-looks.ts
  - video/personalized-gallery/scripts/render-caption-looks.mjs
  - video/personalized-gallery/scripts/encode-caption-looks.sh
  - video/personalized-gallery/scripts/pick-caption-posters.py
---

## What it does
Shows how many different styles one video can get from the Personalization modal, all rendered free in the visitor's browser
(no account, no server render, no credits). A count strip lists the number of animated designs, full-screen scenes, caption
looks, transitions, headlines, logo reveals, photo styles, colour looks, layouts and video shapes. Below it, tabs switch between three galleries; the Captions, Scenes and Transitions count tiles open their tab.
Captions plays
all 32 caption looks over the same clip and sentence so they can be compared, with a group filter (Your brand, Trending, Pop,
Film, Clean). Scenes (29) and Transitions (20) each play one design over the same sample clip and sample brand. The paid actions (Remove branding (AI), Generate with AI) are not counted.

## Where in the app
Landing page, directly under "Personalized for every business".

## Depends on
Static files only: `public/landing/caption-looks/<id>.mp4` and `.jpg`, plus two generated data files. Nothing is hand-counted:
- `npm run count-catalog` (in `video/personalized-gallery`) reads the app's design registry and presets and writes
  `src/data/freeStyleCounts.json`. It fails if any design is not browser-exportable, because then it would not be free.
- `npm run caption-manifest` writes `src/data/captionLooks.json` from the app's caption presets.
- `npm run render:captions` renders every look (the `caption-<id>` compositions, drawn by the app's own caption layer), then
  `scripts/encode-caption-looks.sh` writes the web files and rotates each clip to open on the frame where its caption is most visible, which is also its poster (`scripts/pick-caption-posters.py`, needs numpy and Pillow). Without this a paused card shows a first frame with no caption. Re-run all of these when a design or caption look is added.
- Scenes and transitions: `npm run design-manifest` writes `src/data/designLooks.json` from the design registry (29 full-scene and 20 transition designs), `npm run render:designs` renders the `design-<id>` compositions (`DesignLook.tsx`, sample brand Han River Kitchen), and `scripts/encode-design-looks.sh` writes `public/landing/design-looks/<id>.mp4|jpg`, opening each clip on the frame where the design is most visible (`scripts/pick-design-posters.py`).

## How to test
`npx vitest run components/landing/__tests__/FreeStylesShowcase.test.tsx` (counts show, "show all" and group filter work, every
look has its video and poster, the Scenes and Transitions tabs, tile links, and scene and transition counts equal the tiles). By hand: open the landing page, scroll to "Made free in your browser", filter the groups, hover a card.
