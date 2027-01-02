---
name: Studio deep dives (landing page)
area: landing
status: live
added: 2026-12-03
pr: deangilmoreremix/OpenHiggsBolt#TBD
route: Landing page > Deep dives (below Studio demos), deep link /#deep-dive-<studio id>
code:
  - src/data/studioDeepDives.ts
  - src/data/studioDeepDiveDurations.json
  - components/landing/StudioDeepDivesSection.tsx
  - components/landing/SmartVideoShowcase.tsx
  - components/landing/StudioDemosSection.tsx
  - docs/vsl/deep-dive/README.md
---

## What it does
Shows a full-length "deep dive" video for each studio and surface (38: the original 33 plus AI Micro Drama, SmartChat, SmartReports, Personalization and SmartSales AI): a real session that clicks through every control while a voice explains it. Visitors filter by group (Create media, Characters and performance, Edit and finish, Plan and brand, Automate, Publish and grow), watch in a player, and jump to the studio. Each Studio demo card also links to its deep dive.

## Where in the app
Landing page, the "Deep dives" section right under "Studio demos". Links like `/#deep-dive-image` open a specific one.

## Depends on
- Videos and posters in `public/deep-dives/<id>.mp4|.jpg` (720p, encoded from the recordings in `docs/vsl/deep-dive/`; the Playwright and Kokoro build is described in that folder's README). Since 2026-12-17 these are the "lively" cuts: the same recordings with zoom onto the active control, a highlight ring, a lower-third and a "Studio N / 33" counter, and long waits trimmed (about 72 minutes in total). On 2026-12-26 the sections of Design Agent, Layers, Motion Director, Workflows, Edit, Audio, Skills and Agents that ran silent were re-rendered at up to 5x footage speed (dead tails trimmed), so none of the 33 has a silent stretch over 4 seconds; those eight are shorter than before. Known app bugs seen in the recordings are listed in `docs/vsl/deep-dive/app-bugs-found.md`.
- Since 2026-12-27 the deep dives carry a low background music bed (about 18 dB under the narration, ducked a further 5 dB or so while the voice speaks) from four Mixkit free-licence tracks, cat-walk, g-eazy-nba-type, house-vibez and tonight-hiphop (in `public/motion-studio/bgmlib/`, attributed in `.claude/skills/video-shotcraft/assets/audio/ATTRIBUTION.md`); the repo record says that licence needs no on-screen credit, with the licence text recorded in `docs/vsl/deep-dive/mixkit-license-record.md`. The licence text does not require attribution, and the Mixkit User Terms it refers to were not reviewed. Video streams are untouched; `scripts/add-deep-dive-music.py` rebuilds the audio from the pre-music originals (`--ref <commit before the music commit>`). The five videos added on 2026-12-29 have no unmixed original in git, so a rebuild with `--ref` fails at `git show` on `microdrama.mp4` and can leave the folder part-updated: pass `--only` with the original 33 ids, or re-encode the five from their recordings first.
- 2027-01-02: the AI Micro Drama deep dive and short demo were replaced with a 99-second recording of SmartDrama on go.smartvid.app (captions, no narration or music), because the earlier videos showed the previous studio.
- AI Micro Drama, SmartChat, SmartReports, Personalization and SmartSales AI were added on 2026-12-29. They were recorded against standalone local copies of the real components with mocked services and sample data (the shared dev server ran out of memory on the studio shell), so the studio chrome is missing, the counter pill is hidden in the footage, and pod-backed or key-backed parts (hosted SmartSales coaching, real model replies, real exports, real audits) are shown as controls and described as needing the viewer's own key or the live service. The SmartChat video is the first take (its last section still shows the light skin and the export is not rendered); a re-record is planned. Narration scripts are in `docs/vsl/deep-dive/narration-<id>.json`.
- The SmartChat deep dive was re-recorded on 2026-12-31 (9:34, dark skin apart from a brief Latte light-skin try in section 13). Transcribe and Export now run against the scripted sample model and an in-browser render; semantic search (178 MB model download) and saving a voiceover take are shown but not run, and the narration says so.
- `src/data/studioDeepDiveDurations.json` holds each video's length in seconds (regenerate with ffprobe when files change).
- Recordings use mocked generation and sample data, so results shown are placeholders; the section says so.

## How to test
Open the landing page, scroll to Deep dives, filter by a group, click a card and check the player loads on play only (`preload="none"`). Unit test: `components/landing/__tests__/StudioDeepDivesSection.test.tsx`.
