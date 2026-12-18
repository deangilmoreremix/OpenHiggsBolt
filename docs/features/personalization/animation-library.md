---
name: Animation library (Personalization Step 4)
area: personalization
status: beta
added: 2026-12-10
pr: pending
route: Personalize a video > Step 4 (Preview and approve) > Add designs > Animation library
code:
  - src/shared/personalization/guided/LibraryAnimationsPanel.tsx
  - src/shared/personalization/guided/AddDesignsPanel.tsx
  - src/shared/personalization/preview/libraryAnimations.ts
  - src/shared/personalization/preview/LibraryAnimationsLayer.tsx
  - src/shared/personalization/preview/PersonalizationPlayer.tsx
  - src/shared/personalization/webExport.ts
  - src/data/libraryDesigns.json
  - src/data/libraryGroupLabels.json
  - apps/video-outreach/export-runner.html
  - apps/video-outreach/code-preview.html
  - apps/video-outreach/src/export-runner/main.jsx
  - apps/video-outreach/src/code-preview/main.jsx
  - apps/video-outreach/src/lib/editor/remotion/exportClient.js
  - apps/video-outreach/src/lib/editor/remotion/codePreviewClient.js
  - apps/video-outreach/src/cinegen/lib/hyperframes/overlay.ts
  - apps/video-outreach/src/cinegen/lib/occ/mg-templates.ts
  - apps/video-outreach/vite.config.mjs
  - netlify.toml
---

## What it does
Adds the whole studio animation library (546 animations: lower thirds, headlines, callouts, social pop-ups, charts, code screens,
backgrounds, scenes and more) to a personalized video, free and in the browser. Items made to sit over a video are drawn over it, with the
customer's text filled in and a start time. Full-frame items (charts, code screens, scenes, backgrounds) would cover the video, so they are
added as an **intro** (plays before the video) or **outro** (plays after it). A video can hold up to 8 library animations. Cards are
labelled with a category only (Lower thirds, Charts, Code...), never with an engine or editor name.

## Where in the app
Personalize a video > Step 4 > Add designs > "Animation library". Search, pick a category pill, then "+ Add" (over the video) or
"+ Intro" / "+ Outro" (full-frame). Added items list their text fields; full-frame ones can be switched between intro and outro.
The preview shows the over-the-video animations; intros and outros appear in the exported file.

## Depends on
No server and no endpoint. The animations run in two sandboxed pages that the studio build (`npm run build:video-outreach`) now emits next
to the studio, in `public/video-outreach-app/`: `export-runner.html` (renders the final MP4) and `code-preview.html` (the live preview
frame). `netlify.toml` gives them their own CSP and CORS headers (the site-wide CSP has no `blob:` script source), and gives
`/hyperframes/*` and `/occ-templates/*` CORS because the pages have an opaque origin. The block files live in `public/hyperframes/` and
the motion-graphics packs in `public/occ-templates/`. Export is two passes: the personalized video first, then the animations laid over
it and around it (intro frames shift the video later; sound stays on the video part).
The `@vo/*` and `@cinegen/*` path aliases (tsconfig.json, vitest.config.ts) let the modal import the studio's catalog and engine clients.

## How to test
Unit: `npx vitest run src/shared/personalization/preview/__tests__/libraryAnimations.test.ts src/shared/personalization/guided/__tests__/libraryAnimationsPanel.test.tsx`.
Manual: add an over-the-video animation, an intro and an outro in Step 4, press play (the over-the-video one shows in the preview), then
render: the file should be the video plus the intro and outro lengths, with sound only during the video. After a deploy preview, open
`/video-outreach-app/export-runner.html` and check the response carries the page's own Content-Security-Policy (not the site-wide one).
