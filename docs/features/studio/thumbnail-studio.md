---
name: Thumbnail Studio
area: studio
status: live
added: 2026-06-06
pr: TBD
route: /studio/thumbnail-studio
code:
  - src/apps/thumbnail-studio/ThumbnailStudio.tsx
---

## What it does
Generate thumbnails from a prompt with model choice (including GPT Image 1 and 2), style presets (for example Cinematic, Bold Text, Face Focus, Gaming, Education) and category presets, with a result gallery and sharing.

## Where in the app
Studio tab "Thumbnail Studio" at `/studio/thumbnail-studio`.

## Depends on
`/api/thumbnail`, `/api/proxy/thumbnail-generate`; MuAPI image models.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
