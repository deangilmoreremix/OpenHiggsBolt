---
name: Video Pages saved sections, templates and brand kits follow your account
area: apps
status: beta
added: 2026-12-26
pr: deangilmoreremix/OpenHiggsBolt#none-yet
route: Video Pages studio > editor > Library (saved sections, My templates, My brand kits); Create page > My templates
code:
  - supabase/migrations/20261226000000_landing_page_library.sql
  - src/lib/landingPages/server/library.js
  - app/api/landing-pages/library/route.ts
  - src/lib/landingPages/enhance/librarySync.js
  - src/apps/video-pages/useLibrarySync.ts
  - src/apps/video-pages/LibraryPanel.tsx
  - scripts/e2e-video-pages/features-library-sync.cjs
  - supabase/tests/58_video_pages_owner_data_assertions.sql
---

## What it does
Saved sections, saved templates and brand kits used to live only in the browser that made them. When you are signed in they are now also saved to your own account, so they show up on your other devices, and a delete on one device is not undone by another. Only you can see them. Publish link names, video addresses, contact addresses and credential-like settings are never saved. If the account copy is not available the panel says "kept in this browser only" and everything keeps working from the browser.

## Where in the app
Video Pages editor Library panel; the "My templates" tab of the page picker.

## Depends on
Table `landing_page_library_items` (migration `20261226000000_landing_page_library.sql`, owner-only row security, 100 items per kind). Route `/api/landing-pages/library`. Until the migration is applied the route answers 503 and the app stays browser-only.

## How to test
`node node_modules/vitest/vitest.mjs run src/lib/landingPages/__tests__/serverLibrary.test.js src/lib/landingPages/__tests__/librarySync.test.js src/lib/landingPages/__tests__/libraryRoute.test.ts`; `SPECS=library-sync bash scripts/e2e-video-pages/run.sh` (stand-ins, not production); `bash supabase/tests/run-video-pages-assertions.sh` and `bash supabase/tests/run-video-pages-server-code.sh` (throwaway local Postgres 16).
