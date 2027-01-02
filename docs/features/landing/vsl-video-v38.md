---
name: Landing VSL v3.8 (standalone video)
area: landing
status: beta
added: 2026-12-31
route: not placed on any page yet; use <VslPlayer vsl={VSL_V38} sectionId="vsl-v38" /> on any page
code:
  - src/data/vsl.ts
  - src/data/vslV38Chapters.json
  - components/landing/VslPlayer.tsx
  - public/vsl/smartvideo-go-vsl-v3.8.mp4
  - public/vsl/smartvideo-go-vsl-v3.8.vtt
---

## What it does
The 16:26 sales video after the first full watch-through review of v3.6 and v3.7 (three reviewers each watched every minute through OpenMontage's frame sampler, scene detector and transcriber). v3.8 fixes account balances are masked everywhere they showed (header pills at 12:22 to 12:33, 13:09 to 13:29 and 14:08 to 14:29, the BALANCE row at 8:38 to 8:44 and 11:19 to 11:33, and a "$18.42" label), the white page-load flashes at 2:57, 8:10, 8:48 and 9:07 are held on the next frame, the visible `&amp;` at 2:30 and 3:30 is replaced by a plain "&", the handshake (0:44) and late-night desk (1:42) b-roll are replaced because their AI artifacts were flagged (merged hands, warped clock and garbled monitor), and the closing line is complete. The old audio stopped after "Click the" at 16:24; v3.8 re-voices only "Click the button on this page." in the same Kokoro voice and holds the end card for the extra 1.4 s. The line "A different business, a different logo, different footage" (6:27), which played over the same Kreindler clip, is re-voiced as "Each one gets its own logo, its own pictures and its own details." Apart from those two lines the audio is the same as v3.7, except a 3 dB dip at 2:43 that removes an encoding overshoot. It also ships English captions (`public/vsl/smartvideo-go-vsl-v3.8.vtt`, off by default) through the new optional `captionsSrc` field on `VslVideo`, which `VslPlayer` renders as a `<track>`; videos without the field are unchanged. Later rebuilds of the same file re-recorded several studio scenes: Full Body Recast source player, Personalize Step 3, Video Pages, Layers Studio and AI Clipping. The last two were recorded on go.smartvid.app with the QA account, with real runs (`bytedance-seedream-5.0-pro-layer`, `ai-clipping`) whose upload, run and polling requests were answered by `docs/vsl/deep-dive/recording/prod_bridge.js` because the QA account has no MuAPI key; the history the site saved to the account was deleted afterwards. Details and what is still open: `docs/vsl/v2/v38-fixes.md`.

## Where in the app
Not placed anywhere. The landing hero still plays v3.6 (`VSL_V36`), and `/demo` and the How-to-create card still play the main video (`VSL`). To use v3.8: `import { VSL_V38 } from '@/data/vsl'` and render `<VslPlayer vsl={VSL_V38} sectionId="vsl-v38" />`; to switch the hero, change `VSL_V36` to `VSL_V38` in `components/landing/HeroSection.js`.

## Depends on
`public/vsl/smartvideo-go-vsl-v3.8.mp4` (43.0 MB), the `.jpg` poster and the `.vtt` captions; chapters in `src/data/vslV38Chapters.json` (0, 41, 123, 177, 403, 871, 958 s, as in v3.6 and v3.7). No API calls, no env vars.

## How to test
Unit test: `components/landing/__tests__/VslPlayer.test.tsx` (the v3.8 case). What was fixed, what was not, and why: `docs/vsl/v2/v38-fixes.md`. OpenMontage final review: `docs/vsl/v2/openmontage-final-review-v38.json`; pipeline artifacts (edit, decisions, render, publish) in `docs/vsl/v2/openmontage/`.
