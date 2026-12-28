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
Shows a full-length "deep dive" video for each studio and surface (32 after Vibe Motion was removed): a real session that clicks through every control while a voice explains it. Visitors filter by group (Create media, Characters and performance, Edit and finish, Plan and brand, Automate, Publish and grow), watch in a player, and jump to the studio. Each Studio demo card also links to its deep dive.

## Where in the app
Landing page, the "Deep dives" section right under "Studio demos". Links like `/#deep-dive-image` open a specific one.

## Depends on
- Videos and posters in `public/deep-dives/<id>.mp4|.jpg` (720p, encoded from the recordings in `docs/vsl/deep-dive/`; the Playwright and Kokoro build is described in that folder's README). Since 2026-12-17 these are the "lively" cuts: the same recordings with zoom onto the active control, a highlight ring, a lower-third and a "Studio N / 33" counter, and long waits trimmed (about 72 minutes in total). On 2026-12-26 the sections of Design Agent, Layers, Motion Director, Workflows, Edit, Audio, Skills and Agents that ran silent were re-rendered at up to 5x footage speed (dead tails trimmed), so none of the 33 has a silent stretch over 4 seconds; those eight are shorter than before. Known app bugs seen in the recordings are listed in `docs/vsl/deep-dive/app-bugs-found.md`.
- Since 2026-12-27 the deep dives carry a low background music bed (about 18 dB under the narration, ducked a further 5 dB or so while the voice speaks) from four Mixkit free-licence tracks, cat-walk, g-eazy-nba-type, house-vibez and tonight-hiphop (in `public/motion-studio/bgmlib/`, attributed in `.claude/skills/video-shotcraft/assets/audio/ATTRIBUTION.md`); the repo record says that licence needs no on-screen credit, with the licence text recorded in `docs/vsl/deep-dive/mixkit-license-record.md`. The licence text does not require attribution, and the Mixkit User Terms it refers to were not reviewed. Video streams are untouched; `scripts/add-deep-dive-music.py` rebuilds the audio from the pre-music originals (`--ref <commit before the music commit>`).
- `src/data/studioDeepDiveDurations.json` holds each video's length in seconds (regenerate with ffprobe when files change).
- Recordings use mocked generation and sample data, so results shown are placeholders; the section says so.

## How to test
Open the landing page, scroll to Deep dives, filter by a group, click a card and check the player loads on play only (`preload="none"`). Unit test: `components/landing/__tests__/StudioDeepDivesSection.test.tsx`.
