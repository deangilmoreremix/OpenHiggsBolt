---
name: Landing VSL v3.7 (standalone video)
area: landing
status: beta
added: 2026-12-29
route: not placed on any page yet; use <VslPlayer vsl={VSL_V37} sectionId="vsl-v37" /> on any page
code:
  - src/data/vsl.ts
  - src/data/vslV37Chapters.json
  - components/landing/VslPlayer.tsx
  - public/vsl/smartvideo-go-vsl-v3.7.mp4
---

## What it does
The 16:25 sales video with three b-roll swaps on top of v3.6: a person scrolling a phone under the opening words (dissolving into the original STOP SCROLLING card at 3.6 s), a handshake under "You land a client, great" (44.0 to 48.2 s), and a tired man at a late-night desk under "three clients, five clients, ten" (102.7 to 106.7 s). The audio, length, chapter chips and every other scene are identical to v3.6. The new clips are existing completed AI-generated clips from the GO AI Studio history, picked after an OpenMontage footage review and a duplicate check against the whole video.

## Where in the app
Not placed anywhere. The landing hero still plays v3.6 (`VSL_V36`), and `/demo` and the How-to-create card still play the main video (`VSL`). To use v3.7: `import { VSL_V37 } from '@/data/vsl'` and render `<VslPlayer vsl={VSL_V37} sectionId="vsl-v37" />`. To make it the hero video, change `VSL_V36` to `VSL_V37` in `components/landing/HeroSection.js`.

## Depends on
`public/vsl/smartvideo-go-vsl-v3.7.mp4` (46.1 MB) and the `.jpg` poster; chapters in `src/data/vslV37Chapters.json` (0, 41, 123, 177, 403, 871, 958 s, the same as v3.6). No API calls, no env vars.

## How to test
Unit test: `components/landing/__tests__/VslPlayer.test.tsx` (the v3.7 case). Which clips were swapped, which proposed swaps were dropped and why: `docs/vsl/v2/broll-shortlist.md`. OpenMontage review of v3.6 (status revise): `docs/vsl/v2/openmontage-final-review-v36.json`.
