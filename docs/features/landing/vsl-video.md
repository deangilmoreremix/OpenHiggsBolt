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
Shows the 14-minute overview video with a play-arrow overlay and chapter chips (hook, problem, reveal, free personalization, studio highlights, recap, next step). Chapters seek and play. The video has no price; the offer lives elsewhere on the page.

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
- v2.6 (Dec 2026): the b-roll that did not match its line is replaced. Twenty cutaway clips were generated on MuAPI (Seedance Lite, 5 s, 720p, about $0.18 each, $3.60 in total) from `docs/vsl/v2/broll-brief.md`, each checked against its narration line in a frame sheet, then overlaid on the v2.5 picture with the narration track untouched (the audio stream is byte-identical to v2.5). Windows: hook, new-client scramble, tools and bills, tabs and files, restaurant and realtor, client frowning, late nights, bag of tools, personalized video on a tablet, door one and two, next client. The glossy throne, the Apple logo, the tab-switching insert and the studio gallery insert are kept because their lines are about the product. Video length is unchanged at 847.7 s, so the chapter times are unchanged.
- v2.7 (Dec 2026): a line-by-line check of narration against screen (`docs/vsl/v2/scene-audit-v26.md`). Four scenes were corrected from existing real footage: the "real software" opening, the "pulls in their logo, colors, photos" scene (real asset results instead of the Apple logo), the "branded content out" scene (real branded preview), and seven black gaps. Audio is byte-identical; length and chapters unchanged. The open items are listed in the audit.
- v2.8 (Dec 2026): the remaining narration/screen mismatches that could be fixed were fixed. The "darker cityscape" line now shows a real image edit recorded in GO AI Studio (nano-banana-edit, $0.03). Three narration sentences were re-voiced in Kokoro am_michael so they match what is on screen (Product Photoshoot and Video; pick your destinations; real software and real runs), and the "SAMPLE RESULTS" card now reads "REAL RUNS". Length and chapters unchanged. Open items: `docs/vsl/v2/scene-audit-v26.md`.
- v2.9 (Dec 2026): the "generic output, the same glossy look" scene now shows a generated glossy stock-style product ad instead of the fantasy throne clip. Audio, length and chapters unchanged.
- v3.0 (Dec 2026): silence and navigation pass. Six narration lines were added where the finished personalized video and the Step 2 to Step 4 screens played in silence, wrong-studio flashes (Thumbnail, Lip Sync, Motion Control, FX Studio) were replaced with the correct studio's frame, Lip Sync now shows the real switch to Video mode, and two black frames were covered. Audio length and chapters are unchanged. Details in `docs/vsl/v2/scene-audit-v26.md`.
- v3.1 (Dec 2026): full narration-against-screen pass on v3.0. The firm name and "Thumbnail studio" lines were corrected in the voice-over, the approve-and-render and Part 4 card scenes were re-timed, the closing card says "DEMOS", Lip Sync shows its result on time, the generic-output bottle clip has no label, and the Layers built-in sample card is blurred. Length and chapters unchanged. Details in `docs/vsl/v2/scene-audit-v26.md`.
- v3.1 follow-up: chapter chips re-checked against the narration transcript. "Studio highlights" now starts at 352 s (where "Part one" is spoken) and "What to do next" at 820 s (where the card and "Door one" begin). The other chapters already matched.
- v3.2 (Dec 2026): the Edit Studio scene is now a real tour of the current app (21 tools, the filter chips, 72 apps in 7 groups, the AI Stylist page) with new narration and a "21 tools and 72 apps" label; the GO AI Studio line no longer says "Muapi". Length 880 s; the recap and call-to-action chips moved to 765 s and 852 s. Recorder: `docs/vsl/deep-dive/recording/edit_tour.real.js` (no generation).
- v3.3 (Dec 2026): the Edit Studio scene now shows real app results. After the app tour it runs AI Stylist (Streetwear), Plushies, Poster, Headshot Generator (LinkedIn), Color Grading (Cinematic) and Shots (Close-up) inside the studio, each from a real MuAPI run on the account (about $0.045 each), then Comic Book, a real 5 s Seedance clip, shown full-screen because the recording of the studio was cut off by a worker restart while it was still generating. New narration lines in the same Kokoro voice name each app. The block grew by 34.2 s, so the length is 913.9 s (15:14) and the chapter chips moved: recap 799 s, what to do next 886 s. ClipCut was planned and not run. Spend and prices are in `docs/vsl/v2/spend.md`; the recorder is `docs/vsl/deep-dive/recording/app.real.js`.
- v3.4 (Dec 2026): pauses and black frames pass on v3.3, no new footage and no spend. Five silent stretches of 1.56 to 2.14 s (the Personalize modal opening at 184 s, the images loading at 206 s, the finished personalized video playing at 320 s and 339 s, the Photo Studio page at 663 s) were each compressed to about 1.1 s by speeding up the picture over the quiet window and dropping the same time from the audio. Five 0.12 to 0.2 s black dips at the card and cut transitions (0 s, 87.8 s, 135 s and the two between the closing cards) now hold the neighbouring frame. The longest silence is now 1.38 s and no black frames remain at 0.1 s. The video is 909.96 s (15:10); chapters moved to 348 s, 795 s and 882 s. Frame cuts are snapped to the 25 fps grid so the picture and sound stay in step.
