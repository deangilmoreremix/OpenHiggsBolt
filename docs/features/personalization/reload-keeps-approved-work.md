---
name: Reload keeps approved work
area: personalization
status: live
added: 2026-12-16
pr: deangilmoreremix/OpenHiggsBolt#339
route: Personalize > "Continue with …" after reopening the modal
code:
  - src/shared/personalization/DemoPersonalizeProvider.tsx
  - src/shared/personalization/supabaseProjectPersistence.ts
  - src/shared/personalization/planUiStore.ts
  - scripts/check-reload-persistence.mts
---

## What it does
When a signed-in person reloads the page and opens the Personalization modal again, it offers "Continue with …" for their last project. Pressing it brings back what they approved: the picture and text on the video (including a product's price), the brand fonts and colours, the pictures in the library, the approved business footage, the headline and call to action, the business details (name, website, phone, featured product) and which products and services the video is about.

Two things were missing before and are now saved with the project: the business details of the form (they came back only if the business had been saved as a client) and the chosen products and services (they were kept in memory only). A third bug is fixed too: the modal clears its chosen mode each time it opens, and that counted as an edit, so on the first open after a page load the "Continue with …" offer vanished at once.

## Where in the app
Personalize (the modal). Reload the page, open it from the same video, press "Continue with …". Found content (photos, services and so on) is not saved unless the business is saved with "Save this business"; run the search again and the chosen product is still ticked.

## Depends on
`POST/GET /api/personalization/project` (the two new fields travel inside the existing `client` and `generation` JSON columns, so there is no database change), the browser's localStorage preview copy, and the saved-project row. Footage is saved as a reference to the published video, not the file: after a reload it is listed as approved and is brought in again with one press.

## How to test
`npx vitest run src/shared/personalization/__tests__/DemoPersonalizePersistence.test.tsx src/shared/personalization/__tests__/projectReloadFields.test.ts`, and the browser check: `bash scripts/build-modal-browser-check.sh && npx tsx scripts/check-reload-persistence.mts`. The browser check runs the real modal in headless Chromium against a saved crawl of a furniture shop, with a stateful stand-in for the project route (component-level evidence, not the live app).
