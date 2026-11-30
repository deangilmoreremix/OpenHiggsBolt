---
name: MuAPI Client and Upload Proxy
area: platform
status: live
added: 2026-06-21
pr: TBD
route: Used by every generation studio
code:
  - lib/muapi.js
  - src/lib/muapi.js
  - src/lib/muapiUpload.ts
  - lib/muapiAuthMessage.js
  - app/api/v1
  - app/api/upload-binary
---

## What it does
Browser and server helpers that call MuAPI with the user's key, upload files (upload URL, file and binary upload routes) and turn auth failures into readable messages. TBD: describe the difference between `lib/muapi.js` and `src/lib/muapi.js`.

## Where in the app
No UI.

## Depends on
MuAPI; `/api/v1/*`, `/api/v1/get_upload_url`, `/api/v1/upload_file`, `/api/upload-binary`.

## How to test
Open the route above and run one generation or action end to end. TBD: add the e2e spec path if one exists.
