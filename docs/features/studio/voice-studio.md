---
name: Voice Studio
area: studio
status: beta
added: 2027-01-02
pr: 602
route: Studio > Voice Studio
code:
  - components/VoiceStudio.jsx
  - app/api/voice/[...path]/route.ts
  - src/lib/voiceStudio/core.mjs
  - scripts/update-voice-studio.mjs
  - supabase/migrations/20270102180000_voice_studio_hosted.sql
---

## What it does
Clone your own voice from a short recording, or design a new one by describing it, and have it read any script in 30 languages. Voices and takes are saved to the account. No API key and no generation credits.

## Where in the app
Studio menu, Voice & Audio: `/studio/voice` (`/studio/voice-studio` also works). The screens are VoiceStudio's own, framed from `/voice-studio/`. smartvid.app shows the same build at `#/voice`.

## Depends on
- The Beam queue `smartvideo-voicestudio`, in our VoiceStudio fork: branch `smartvideo/hosted`, `deploy/beam/README.md`.
- `VOICESTUDIO_BEAM_URL`, `VOICESTUDIO_BEAM_TOKEN`, `VOICESTUDIO_WORKER_SECRET` on both sites. Without them everything but Generate works.
- Tables `voice_profiles`, `voice_generations`, `voice_jobs`; private buckets `voice-reference-audio`, `voice-generated-speech`.
- `src/lib/voiceStudio/core.mjs` is the same file as `netlify/functions/_shared/voiceStudio.mjs` in remix-new-editor. Change both.

## Cost and limits
Only Generate reaches Beam. Progress is read from the database, so an open tab does not keep the GPU awake. Defaults, each changeable with an environment variable: 10,000 characters a script (`VOICE_LIMIT_CHARACTERS`), 2 jobs at once (`VOICE_LIMIT_ACTIVE`), 60,000 characters a day (`VOICE_LIMIT_DAILY`), 40 queued jobs in all (`VOICE_LIMIT_QUEUE`), 200 saved voices (`VOICE_LIMIT_VOICES`). `voice_jobs.gpu_seconds` records what each job used. A job that reached the GPU counts towards the day even when it is cancelled or fails.

Recordings that were uploaded but never saved are deleted after a day, at that customer's next upload.

On this site every signed-in account has base access, so those limits are what stands between a free account and the GPU bill.

## Not in this release
Voice conversion, transcription, the preset gallery, dubbing, translation, batch, stories and audiobooks. Takes are not yet offered inside the Timeline, Lip Sync or other studios. Voice photos are not stored.

## How to test
`npm run test:voice-studio`
