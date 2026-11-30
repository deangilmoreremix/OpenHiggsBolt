---
name: Asset Library
area: platform
status: live
added: 2026-11-06
pr: TBD
route: Asset library button in studios
code:
  - packages/studio/src/components/AssetLibraryButton.jsx
  - app/api/assets/library
---

## What it does
Saves and reuses uploaded assets across studios through an Asset Library button and the library and upload API routes. TBD: confirm the browse UI.

## Where in the app
Asset library button in studios.

## Depends on
`/api/assets/library`, `/api/assets/library/upload`; Supabase storage.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
