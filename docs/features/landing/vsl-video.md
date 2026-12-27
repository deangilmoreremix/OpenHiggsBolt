---
name: Main overview video (landing page)
area: landing
status: live
added: 2026-12-03
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: Landing page > Hero, directly under the headline copy (above the looping animation), deep link /#vsl
code:
  - src/data/vsl.ts
  - src/data/vslChapters.json
  - components/landing/VslPlayer.tsx
  - components/landing/HeroSection.js
  - components/landing/landingData.js
  - docs/vsl/script.md
---

## What it does
Shows the 13-minute overview video with a play-arrow overlay and chapter chips (hook, problem, reveal, free personalization, studio highlights, recap, next step). Chapters seek and play. The video has no price; the offer lives elsewhere on the page.

## Where in the app
Landing page hero: headline copy, then this video, then the looping animation, then the 'Enter a website' text. Nav item "Watch" links to `#vsl`.

## Depends on
- `public/vsl/smartvideo-go-vsl.mp4` and `.jpg` (720p). `preload="none"`, so nothing downloads until play.
- To swap in a re-render: replace the mp4 and poster, then update `seconds` and chapter `startSec` values in `src/data/vslChapters.json`.
- v2.1 (Dec 16, 2026): the thumbnail, lip sync, motion control, body swap and VFX scenes now show their studio and the finished run in GO AI Studio's history instead of a full-screen clip; joined with OpenMontage's `video_stitch`.
- v2 (Dec 2026): Parts 1 and 2 (image, video, audio, cinema, thumbnail, lip sync, motion control, body swap, AI influencer, VFX) show real MuAPI output (live recordings plus finished runs from the account history); Vibe Motion, Marketing, Zack D and several mocked result segments were cut; two history clips (throne, Apple logo) are used as b-roll and four short app recordings sit under the "tools/tabs" lines (b-roll audit, Dec 16). Parts 3 to 6 are unchanged and still use sample results, and the section says so. Build notes and spend ledger: `docs/vsl/v2/`.
- v2.3 (Dec 2026): every studio scene that says something is made in the app now shows that real result. Lip Sync, Motion Control, VFX, AI Influencer and Thumbnail were generated for this video on MuAPI (portrait + voice, robot performing a reference move, 360 Rotation effect, a friendly freckled character, a Gaming/Neon thumbnail) and are shown being built in the studio and then as finished runs in GO AI Studio's history; the GO AI Studio tab shows a real flux-schnell generation. Still sample content: AI Clipping, Layers, Media Hub, Storyboard, Photo Studio, Workflows, Agents. Details: `docs/vsl/v2/scene-audit.md`, `docs/vsl/v2/spend.md`.

- v2.4 (Dec 2026): the last sample-content scenes were made real or cut. Real MuAPI runs recorded in the app: AI Clipping (clip gallery plus a Coordinates Only timeline), Layers (layer carousel, then client-side color grading), Photo Studio (Beauty / Water splash), Workflows (template duplicated in the app, then Run workflow: vision + nano-banana-2-edit + Kling 5 s), Video Pages (design editor with a real clip) and Social Publishing (destinations step, never published). Cut with their narration: Caption Studio, Media Hub (the download worker is switched off on production too), Storyboard and Agents (cannot run in the local rig). Length 813 s; the chapter chips for the recap and call to action moved to 699 s and 785 s. The player note now says studio results are real and the personalization walkthrough uses a sample business. Ledger: `docs/vsl/v2/spend.md`.

- v2.5 (Dec 2026): SmartDownloader is back, as a real scene recorded on production go.smartvid.app (QA account, dark mode): paste a link, Fetch shows the title, length and every format with its size, download audio and watch the queue, then a finished download's transcript page (speaker bar, search, TXT/MD/SRT/VTT export). The AI summary, Chat and Translate tabs are not shown (they need the viewer's own OpenAI key and could not be recorded on production). The clip is a free CC-BY Blender film. New narration (same Kokoro am_michael voice) was added after the Edit Studio line; a leftover half-second flash of the old Media Hub sample frame in v2.4 was removed. The inserted scene is 34.4 s; length 848 s; the chapter chips for the recap and call to action moved to 733 s and 819 s. Record: `docs/vsl/v2/verification.md`.

## Where the video appears
- Landing page hero (`components/landing/HeroSection.js`).
- Free demo page `/demo`, under the Find My Brand demo ("Watch the overview", same `VslPlayer`, so the same chapters and note).
- Ask GO AI: `src/data/askKb/smartdownloader.json` and `src/data/studioKnowledgeBase.json` tell the assistant the video exists and what its SmartDownloader scene shows (help index rebuilt with `npm run build:help-index`).

## How to test
Open the landing page, press play, click chapters. Unit test: `components/landing/__tests__/VslPlayer.test.tsx`.

- v3 (Dec 2026): rebuilt with OpenMontage's Hybrid pipeline (HyperFrames render, `video_stitch` join, $0 spend). The 11 silent gaps (70.2 s) and the replay of the personalized result video (master 326-346 s) are gone, and no footage plays twice. Hook, problem and reveal (0-177 s) and the recap and call to action were re-composed so each narrated line shows the matching real app footage with a tool label; the middle was cut to the narration. Length 765 s (12:45), pauses tightened to about half a second and static walkthrough screens given a slow push-in; chapter chips are at 0, 41, 123, 178, 289, 647 and 733 s. The narration seams were re-placed after finding the narration wav drifts against the video's audio (see `docs/vsl/v3/README.md`). The narration is unchanged. Notes, plan and verification: `docs/vsl/v3/`.
- v3 update (2026-12-27): one narration sentence re-voiced ("over 140 templates", true for the recorded 142 and the live 151); narration is tempo-matched to the picture so no audio timestamps are squeezed; a blank Recipes page and four wrong b-roll screens (voice-over, marketing, lip sync, VFX) were replaced with held footage. Details: `docs/vsl/v3/README.md`, `docs/vsl/v3/openmontage-writeup.md`, `docs/vsl/v3/line-review.md`.
