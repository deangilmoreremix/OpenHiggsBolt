---
name: Personalization Image Editor
area: personalization
status: live
added: 2026-09-21
pr: TBD
route: Personalization modal > image editing
code:
  - src/shared/personalization/image-editor
  - app/api/personalization/image-edit
  - app/api/personalization/image-smart-edit
  - app/api/personalization/image-analyze
---

## What it does
Edit discovered or uploaded brand images inside the Personalization modal, including smart edits and image analysis, and save the edited asset.

## Where in the app
Inside the Personalization modal.

## Depends on
`/api/personalization/image-edit`, `image-smart-edit`, `image-analyze`, `persist-edited-asset`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
