---
name: AI Micro Drama
area: studio
status: beta
added: 2026-12-22
pr: 593
route: Studio > AI Micro Drama
code:
  - components/SmartDramaStudio.jsx
  - scripts/build-smartdrama-app.mjs
  - apps/smartdrama/frontend/web/config/embed.ts
  - apps/smartdrama/deploy/beam-pod/beam_app.py
---

## What it does

SmartDrama (built from AID Studio): turns an idea or script into a film or series with characters, storyboards, video, voices and export, or works freely on a canvas. Generation runs on the user's own MuAPI key and is never charged in the studio's credits, so its balance and top-up entries are hidden here.

## Where in the app

Studio menu, Ready-Made Formats: `/studio/microdrama`. The studio is a same-origin frame at `/smartdrama-app`, signed in with the app's Clerk session. smartvid.app proxies the same build.

## Depends on

The shared Beam backend (`apps/smartdrama/deploy/beam-pod/`) with both sites' origins in `AID_CLERK_INSTANCES`. The old gateway studio and proxy are kept for rollback.

## Limits

The backend sleeps when idle, so the first visit can take a few minutes. Projects made in the old studio are not listed. Server video export, if an administrator turns media processing on, charges the studio's own credits.

## How to test

`npx vitest run tests/smartdrama-studio.vitest.test.ts`
