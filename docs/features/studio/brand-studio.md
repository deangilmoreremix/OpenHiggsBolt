---
name: Brand Studio
area: studio
status: live
added: 2026-12-03
pr: deangilmoreremix/openhiggsbolt#0
route: Studio > Brand Studio
code:
  - src/apps/brand-studio/BrandStudio.tsx
  - src/apps/brand-studio/views
  - src/apps/brand-studio/components/PopoverSelect.tsx
  - src/lib/brandStudio/client.ts
  - components/studio-tooltips/studioHelp.js
---

## What it does
Paste a website and Brand Studio extracts its Brand DNA (colors, fonts, voice, imagery), drafts four campaign concepts for a goal, generates platform-sized assets you can edit, runs product photoshoots and animates stills. It is built like the other studios: a hero empty state and one floating prompt bar with mode switch (Brand, Campaign, Photo, Animate) and brand picker.

Every control has a hover tooltip from the shared studio tooltip layer. Copy lives in the "Brand Studio" section of `studioHelp.js`; controls opt in with `data-help` (popover controls via `PopoverSelect`'s `help` prop).

## Where in the app
Studio > Brand Studio (`/studio/brand-studio`).

## Depends on
`/api/brand-studio` and `/api/brand-studio/store`, Supabase `brand_*` tables, the MuAPI key, and the `smartvideo_go` entitlement.

## How to test
`AUDIT_ONLY=BrandStudio AUDIT_VERBOSE=1 npm run audit:tooltips`, `npx vitest run components/studio-tooltips tests/brand-studio`, then hover each control in the studio.
