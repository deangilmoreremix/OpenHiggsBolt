---
name: AI Micro Drama
area: studio
status: beta
added: 2026-12-22
pr: none
route: Studio > AI Micro Drama
code:
  - src/apps/microdrama/MicroDramaStudio.jsx
  - src/apps/microdrama/ProjectView.jsx
  - app/api/microdrama/[[...path]]/route.ts
  - apps/microdrama/gateway/app.py
---

## What it does

Turns a story idea, or your own scene script, into a short drama on the user's MuAPI key. "Make my drama" does it in one click (the unmodified upstream Open AI Micro Drama Generator). "Step by step" saves a project with seven steps: Settings, Script (with AI rewrite), Assets (reusable characters, locations, props), Storyboard, Video, Voice (voices and lip sync) and Export (MP4 plus SRT). Each paid button shows the cost estimate first and runs only after Confirm.

## Where in the app

Studio menu, Ready-Made Formats: `/studio/microdrama`. Projects and earlier one-click dramas are listed on the same page. When `NEXT_PUBLIC_SMARTDRAMA_URL` holds an https address, the menu entry and that route open the standalone SmartDrama app instead (`lib/smartdramaUrl.js`).

Needs sign-in, a saved MuAPI key and the deployed gateway.

## Depends on

Sign-in, a saved MuAPI key and the deployed gateway (`apps/microdrama/gateway/`, contract in `apps/microdrama/STUDIO_API.md`). Proxy: `app/api/microdrama/[[...path]]/route.ts`. Deploy `apps/microdrama/beam_app.py`, then set `MICRODRAMA_GATEWAY_URL` and `MICRODRAMA_GATEWAY_TOKEN` in Netlify.

## Limits

Clips are 5 or 10 seconds; shape is 16:9, 9:16 or 1:1. One running action per user. One-click jobs have no estimate or editing and are kept only briefly. Scenes, assets and shots can be edited or removed, not added by hand.

## How to test

`npx vitest run tests/microdrama-studio.vitest.test.tsx tests/microdrama-route.vitest.test.ts`
