---
name: Made free in your browser (counts, captions, scenes, transitions, designs, looks, photo styles, layouts, shapes, sound effects)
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
  - src/data/styleClips.json
  - src/data/soundClips.json
  - src/data/designLooks.json
  - src/data/designClips.json
  - src/data/libraryDesigns.json
  - public/landing/design-clips
  - public/landing/library-clips
  - public/hyperframes/thumbs
  - public/occ-templates/thumbs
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
looks, transitions, headlines, logo reveals, photo styles, colour looks, layouts and video shapes. Below it, a row of pills switches between the galleries (Captions, Scenes, Transitions, Animated designs, Animated headlines, Logo reveals, Colour looks, Photo styles, Layouts, Video shapes and Sound effects). Every count tile opens the pill of the same name; tiles rest plain with a "See what's inside" cue and only the tile of the open pill is outlined, and only once the visitor has clicked something; the Animated headlines and Logo reveals tiles have a pill of their own as well as a filter inside Animated designs.
Captions plays
all 32 caption looks over the same clip and sentence so they can be compared, with a group filter (Your brand, Trending, Pop,
Film, Clean). Scenes and Transitions each play one design over the same sample clip and sample brand. An Animated designs tab lists every design (headlines, logo reveals, lower thirds, callouts, social pop-ups, talking-head overlays, effects, charts, code, app mock-ups and more) with a group filter; the Animated designs, Animated headlines and Logo reveals tiles open it. Besides the app's own designs, these galleries also show the animation library, each card badged with its category (for example "Lower thirds"). Items made to sit over a video play a short clip over the sample footage; full-frame items (and any that could not be rendered) show their still poster, and the ones that play by themselves say "plays on its own". Each tile number is the size of the gallery it opens. The paid actions (Remove branding (AI), Generate with AI) are not counted.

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

- `src/data/libraryDesigns.json` and `src/data/designClips.json`, with the media under `public/landing/library-clips` and `public/landing/design-clips`, are generated in the remix-new-editor repo (`scripts/generate-library-designs.mjs`, `scripts/generate-library-design-clips.mjs`) and copied here, because the Timeline Editor library is not part of this repo. The poster stills are the library's own thumbnails (`public/hyperframes/thumbs`, `public/occ-templates/thumbs`).

## How to test
`npx vitest run components/landing/__tests__/FreeStylesShowcase.test.tsx` (counts show, "show all" and group filter work, every
look has its video and poster, the Scenes and Transitions tabs, tile links, and scene and transition counts equal the tiles). By hand: open the landing page, scroll to "Made free in your browser", filter the groups, hover a card.

## Colour looks, photo styles, layouts, video shapes and sound effects

Every count tile is now a button. Colour looks (17), Photo styles (8), Layouts (5) and Video shapes (4) open galleries of short clips from `src/data/styleClips.json` (media in `public/landing/style-clips/`). Sound effects (39) opens audio cards from `src/data/soundClips.json` (mp3s in `public/sound-effects/`) with Play and Stop; only one sound plays at a time, and switching tab or group stops it. The same 39 sounds and 17 looks are in the Personalization modal (Audio mix and Look presets).
