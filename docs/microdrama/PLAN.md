# MicroDrama Studio: upstream audit and plan (Phase 1)

Status: **superseded in part.** The owner chose to use the upstream code itself, not a rewrite (see `apps/microdrama/UPSTREAM.md`). Sections 3-5 no longer apply.
At the time of the audit: Nothing has been built, run, migrated or generated.
Method: static reading of source. No tests, live database or paid MuAPI calls.

## 1. Upstream

Source: https://github.com/Anil-matcha/Open-AI-Micro-Drama-Generator
Commit: `6861d7ac19a7c90d840b5d544468ef47d66a67fc` (2026-11-30). Server is about 1,300 lines of Python; client is Next.js.

**Licence: blocker for copying.** The README says MIT and links `LICENSE`, but no such file is in the repository.
Recommendation: write our own implementation in TypeScript and take only the pipeline shape (story, characters, scenes, shots, frames, clips, join). Do not copy code or prompt text unless the author adds the licence file. We would rewrite it anyway: our apps cannot host its Python server as it stands.

### What the code really does

| Feature | In the code |
|---|---|
| Story, scene scripts, characters, storyboard | Yes: four LLM prompts, JSON parsed without validation |
| Script import | Yes: treated as one scene |
| Character references | Yes, but regenerated for every scene, so faces can drift between scenes |
| Frames with references | Only the first character named in a shot is used |
| Aspect ratio | Frames and clips fixed at 16:9. **No vertical video** |
| Dialogue, voiceover, music, SFX, captions, lip sync | None. An `audio_desc` string is appended to the video prompt |
| Job state | In memory; lost on restart. No resume, retry or duplicate protection |
| Errors | Failed shots and scenes are dropped silently. 401/403 returns placeholder media that looks like success |
| Editing, approvals, episodes, series | None |
| Assembly | MoviePy join on the server |
| Auth | None; CORS open to all origins |

### MuAPI calls upstream makes

Base `https://api.muapi.ai/api/v1`, header `x-api-key`. Submit `POST /<endpoint>`, take `request_id` or `id`, poll `GET /predictions/<id>/result` every 3 s until `completed`, `failed` or `cancelled`. Upload: `POST /upload_file`.

| Use | Endpoint | Payload sent | In our `packages/studio/src/models.js` |
|---|---|---|---|
| Text | `claude-sonnet-4-6` | prompt, system_prompt | Not listed. **Needs verification** |
| Portrait | `bytedance-seedream-v4.5` | prompt, aspect_ratio, quality=high | Yes; 9:16 and 2:3 supported |
| Frame | `nano-banana-2-edit` | prompt, images_list, aspect_ratio, resolution=2k | Yes; 9:16 supported |
| Clip | `seedance-2-vip-image-to-video` | prompt, images_list, duration, aspect_ratio | Yes; 4-15 s, 9:16; 1-2 images (start and end frame) |
| Clip fallback | `kling-v2.1-master-i2v` | prompt, image_url, duration 5 or 10, aspect_ratio | Yes; 5-10 s, 9:16 |

The README's FLUX Dev and FLUX Kontext are not what the code calls. Both exist in our registry (`flux-dev-image`, `flux-kontext-*`) if wanted. Upstream says nothing about model audio output; verify per model before relying on it.

## 2. What we reuse (OpenHiggsBolt)

| Need | Reuse |
|---|---|
| Registration | `components/StandaloneShell.js`, `components/studioMenuGroups.js`, new `src/apps/microdrama/` |
| Route | Existing `app/studio/[[...slug]]`, so `/studio/microdrama-studio`. A top-level `/microdrama-studio` would be a redirect |
| Auth | `app/api/motion-studio/lib/auth.ts` pattern, `src/access/apiRequireEntitlement.ts` |
| Server key | `app/api/design-agent/lib/auth.ts`, `src/lib/muapiKeyCrypto.ts` |
| MuAPI client | `src/lib/brandStudio/muapiServer.ts` (`submit`, `pollOnce`) |
| Uploads and keeping files | `src/lib/muapiUpload.ts` (`persistMuAPIAssetOriginal`); MuAPI URLs are treated as expiring in 1 h |
| Script to final cut | `src/apps/zackd/` (closest working pipeline), `finalCut.js`, `finalCutPlan.js` |
| Planning and frames ideas | `src/lib/storyboardEngine.js`, `storyboardCloud.js` |
| Speech, music, SFX, lip sync, captions | Registry models (MiniMax/ElevenLabs, Suno, `mmaudio-v2`, `sync-lipsync`, `ai-captions`) |

Gaps: no server-side generation job table, no duplicate-request protection, and no character library wired to the app (the legacy `characters` table is not Clerk-keyed and no app queries were found).

### remix-new-editor

Vite app with Netlify functions, so the port needs its own adapters: `src/lib/router.js`, `src/lib/studioRoutes.js`, `src/data/askKb/`, `netlify/functions/_shared/{clerkAuth,paidAccess,byok}.js`, `netlify/functions/cinegenProviders.js`, `src/lib/muapiUpload.js`, `uploadService.js`, `src/lib/captionStudio/`, `netlify/functions/agent-audio.js`. Its new guide also needs screenshots, a thumbnail and SEO data to pass `src/test/studioGuides.test.js`.

## 3. Design

Shared logic goes in plain modules with no framework imports (schemas, prompts, pipeline state, cost estimate, assembly plan). Each repo adds thin adapters for auth, storage, API and UI.

### Tables (Supabase, Clerk-keyed RLS)

`md_series`, `md_episodes`, `md_characters` (series-level, approved reference URLs), `md_shots` (order, scene, description, camera, duration, dialogue, frame and clip URLs, approval), `md_jobs`.

`md_jobs`: owner, target, kind, endpoint, input hash, MuAPI request id, status, error, attempts, estimated cost, timestamps. A unique index on (owner, target, kind, input hash) stops duplicate paid requests.

Before writing migrations, check whether both apps use the same Supabase project, so the tables are created once.

### Jobs

1. The server inserts the job row, then submits to MuAPI and stores the request id.
2. The browser asks the server for status; the server polls MuAPI once per request and records the result, copying output to our storage.
3. After a refresh, unfinished rows are polled again. No worker or queue.
4. A row left in `submitting` without a request id is shown as "unknown" and is never resubmitted automatically.
5. Concurrency is capped per user. A batch needs approval of its estimated cost.

Limit: results are collected only when the user comes back. If MuAPI results expire before then, add a scheduled function or a signed webhook.

### Assembly and hosting

Join, captions and audio mix run in the browser with `@remotion/web-renderer`, as Zack D does. No new hosting cost. Limit: output may be WebM where the browser cannot encode MP4, and long episodes may be slow. Milestone 7 tests this; Beam on demand is the fallback, proposed only if the test fails.

## 4. Milestones and acceptance tests (mocked MuAPI)

1. **Shell and projects.** Signed-out calls get 401; users cannot read each other's series; the menu entry opens the studio.
2. **Story.** Idea and script import give validated episodes, scenes and dialogue; invalid model JSON shows an error and saves nothing.
3. **Characters.** Approved references persist and are reused in a second episode without regeneration.
4. **Storyboard.** Edit, reorder, add and delete survive a reload.
5. **Frames and clips.** All characters in a shot are passed as references; 9:16 is honoured; a double click makes one job; a failed shot retries alone; a reload resumes.
6. **Audio and captions.** Each dialogue line has audio and timed captions; lip sync only for supported models.
7. **Assembly and export.** Export plays in 9:16 and 16:9 (1:1 where the model allows); a missing shot blocks export with a message.
8. **Port.** The same tests pass in remix-new-editor, with a manifest of shared and adapted files.

No silent placeholder media and no silently dropped shots at any step.

## 5. Questions before building

1. Independent implementation (recommended), or ask the author for the licence first?
2. Access: normal paid access (recommended), or a separate paid add-on?
3. Is browser export acceptable for the first release (recommended)?
4. Which text model? `claude-sonnet-4-6` on MuAPI needs one paid test call; `gpt-5-nano` is already used by `muapiServer.ts`.
5. Default clip model: a cheaper Kling 2.1 Standard (recommended for drafts) or Seedance 2 VIP as upstream does?

## Noticed, outside this work

`GET /api/auth/muapi-key` returns the user's decrypted key to their own browser. The new studio will not rely on that; changing it affects other studios.
