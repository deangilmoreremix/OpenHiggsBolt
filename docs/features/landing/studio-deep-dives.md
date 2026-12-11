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
- Videos and posters in `public/deep-dives/<id>.mp4|.jpg` (720p, encoded from the recordings in `docs/vsl/deep-dive/`; the Playwright and Kokoro build is described in that folder's README).
- `src/data/studioDeepDiveDurations.json` holds each video's length in seconds (regenerate with ffprobe when files change).
- Recordings use mocked generation and sample data, so results shown are placeholders; the section says so.

## How to test
Open the landing page, scroll to Deep dives, filter by a group, click a card and check the player loads on play only (`preload="none"`). Unit test: `components/landing/__tests__/StudioDeepDivesSection.test.tsx`.
