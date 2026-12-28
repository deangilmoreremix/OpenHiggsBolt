---
name: Motion Studio and Vibe Motion removed
area: studio
status: live
added: 2026-12-03
route: /studio (side menu)
code:
  - components/StandaloneShell.js
  - packages/studio/src/index.js
  - src/shared/personalization/DemoPersonalizeProvider.tsx
  - src/shared/personalization/guided/TemplateBrowser.tsx
  - src/data/studioDeepDives.ts
  - src/data/studioDemos.ts
---

## What it does
The "Motion Studio" tab (the ShotCraft-based editor in `src/apps/motion-studio/`) and the "Vibe Motion" tab (a duplicate of Motion Control) are gone. The studio menu now has Motion Control and Motion Director.

## What changed
- Old links keep working: `/studio/motion-studio` opens Motion Director and `/studio/vibe-motion` opens Motion Control (`SLUG_TO_TAB` in `StandaloneShell.js`).
- Vibe Motion's component, translations, landing feature card, studio demo, deep dive video, assistant suggestions, Academy guide and help index entries were removed.
- The Personalization wizard's recipe library is labelled "Motion Director", and its "open in the studio" handoff goes to `/studio/motion-director`.
- Motion Director is untouched. It still uses the `/api/motion-studio/*` routes and `public/motion-studio/*` files, which only keep their historical names.

## Not changed
- The rendered tour and overview videos still show Vibe Motion, since they are baked video files.
- The MCP catalog's "motion graphics" tools (`scripts/build-mcp-catalog.mjs`) still exist as an API surface.
