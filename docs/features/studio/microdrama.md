---
name: AI Micro Drama
area: studio
status: beta
added: 2026-12-22
pr: none
route: Studio > AI Micro Drama
code:
  - src/apps/microdrama/MicroDramaStudio.jsx
  - app/api/microdrama/[[...path]]/route.ts
  - apps/microdrama/gateway/app.py
  - packages/studio/src/microdramaModels.js
  - packages/studio/src/microdramaUploads.js
---

## What it does

Turns a story idea, or your own scene script, into a short drama. It writes the script, designs the storyboard, generates frames and clips with the user's MuAPI key, and joins them. The pipeline is the unmodified upstream Open AI Micro Drama Generator.

Users can upload up to 3 character photos and up to 3 product, place or object pictures (JPG, PNG or WebP, 10 MB), each with a name. A photo replaces that character's generated portrait and the character is always in the cast; a picture is the reference in shots that name it. The browser uploads with the user's MuAPI key (`uploadFile`); only `{name, url}` reaches the server, which accepts only MuAPI upload hosts and never downloads them. Upload links are not saved with the drama.

## Where it lives

Studio menu, Video & Audio, Ready-made formats: `/studio/microdrama`. Needs sign-in, a saved MuAPI key and the deployed gateway.

## Key code paths

- `src/apps/microdrama/MicroDramaStudio.jsx`
- `app/api/microdrama/[[...path]]/route.ts`
- `apps/microdrama/gateway/` (runs one upstream job per process; `models.json` is the model allowlist, regenerate with `node apps/microdrama/gateway/gen_models.mjs`)
- `packages/studio/src/microdramaModels.js` (which models qualify)
- `packages/studio/src/microdramaUploads.js` (upload rules shared by the screen and the route)
- `apps/microdrama/upstream/` (one approved edit, see `apps/microdrama/UPSTREAM.md`)

## Set-up

Deploy `apps/microdrama/beam_app.py`, then set `MICRODRAMA_GATEWAY_URL` and `MICRODRAMA_GATEWAY_TOKEN` in Netlify.

## Limits

The video model is chosen in the same model picker as Video Studio, limited to image-to-video models that need only the frame and a prompt (LTX 2 19B at 720p by default, no fallback to another model). A drama is at most 6 shots (6 video clips; up to 3 scenes of 2 shots from an idea, one scene from a script) and at most 3 character portraits; `gateway/runner.py` enforces this. Portraits use Z-Image Turbo and frames FLUX.2 Klein (`PORTRAIT_MODEL`, `FRAME_MODEL`). Shape and clip length follow the chosen model. A frame references at most 4 pictures (what FLUX.2 Klein takes), uploads first. An uploaded name the storyboard leaves out is added to a shot of the last scene. If MuAPI cannot draw a frame from an upload, the whole job fails. No voiceover, captions or editing. Jobs and finished videos are kept on the gateway's disk, so download them.
