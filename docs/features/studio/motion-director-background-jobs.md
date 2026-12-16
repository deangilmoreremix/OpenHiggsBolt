---
name: Motion Director background AI steps
area: studio
status: live
added: 2026-12-10
pr: deangilmoreremix/OpenHiggsBolt#344
route: Studio > Motion Director (any film made with your OpenAI key)
code:
  - app/api/motion-studio/director/route.ts
  - app/api/motion-studio/director/status/route.ts
  - app/api/motion-studio/lib/directorModes.ts
  - src/server/motionDirectorJobs.ts
  - src/server/motionDirectorWorker.ts
  - netlify/functions/motion-studio-director-background.js
  - src/apps/motion-director/lib/directorClient.ts
---

## What it does
The slow AI steps of a Motion Director film (the brief, directions, feature map, storyboard, shot adaptation and the reviews) take 25–46 s with a real key. On go.smartvid.app a web request is cut off after about 30 s, so these steps run as a background job and the app waits for the answer. The quick steps (chat, edit, rewording) still answer directly.

## Where in the app
Studio > Motion Director: send a prompt with a site URL, pick "Let the director pick shots (with AI)" or "Choose shot cards…", approve the storyboard and build. Nothing changes on screen; the steps simply no longer time out.

## Depends on
- `POST /api/motion-studio/director` answers `202 { jobId }` for slow modes on the host (`NETLIFY` or production, with `INTERNAL_FUNCTION_SECRET`).
- `GET /api/motion-studio/director/status?jobId=` returns the job record.
- The `motion-studio-director-background` Netlify function runs `netlify/lib/motion-director.cjs`, built by `scripts/build-motion-capture.mjs` in `prebuild`.
- Job records and the request body live in the Supabase `motion-capture` bucket under `<user>/motion-director-jobs/`. The request body is deleted as soon as the worker reads it, and the user's OpenAI key is never stored.

## How to test
`npx vitest run tests/motion-studio-director-background.vitest.test.ts src/apps/motion-director/__tests__/directorPost.test.ts`
