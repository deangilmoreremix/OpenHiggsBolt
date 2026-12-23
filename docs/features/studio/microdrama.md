---
name: MicroDrama Studio
area: studio
status: beta
added: 2026-12-22
pr: none
route: Studio > MicroDrama Studio
code:
  - src/apps/microdrama/MicroDramaStudio.jsx
  - app/api/microdrama/[[...path]]/route.ts
  - apps/microdrama/gateway/app.py
---

## What it does

Turns a story idea, or your own scene script, into a short drama. It writes the script, designs the storyboard, generates frames and clips with the user's MuAPI key, and joins them. The pipeline is the unmodified upstream Open AI Micro Drama Generator.

## Where it lives

Studio menu, Video & Audio, Ready-made formats: `/studio/microdrama`. Needs sign-in, a saved MuAPI key and the deployed gateway.

## Key code paths

- `src/apps/microdrama/MicroDramaStudio.jsx`
- `app/api/microdrama/[[...path]]/route.ts`
- `apps/microdrama/gateway/` (runs one upstream job per process)
- `apps/microdrama/upstream/` (one approved edit, see `apps/microdrama/UPSTREAM.md`)

## Set-up

Deploy `apps/microdrama/beam_app.py`, then set `MICRODRAMA_GATEWAY_URL` and `MICRODRAMA_GATEWAY_TOKEN` in Netlify.

## Limits

Shape (16:9, 9:16, 1:1), clip length (5 or 10s) and video model are selectable; no voiceover, captions or editing. Jobs and finished videos are kept on the gateway's disk, so download them.
