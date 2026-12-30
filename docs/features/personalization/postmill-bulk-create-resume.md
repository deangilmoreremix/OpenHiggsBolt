---
name: Postmill Bulk Create videos that survive a reload
area: personalization
status: beta
added: 2026-12-16
pr: pending
route: Postmill tool window > File > Bulk Create > Output: Personalized video (SmartVideo)
code:
  - src/shared/personalization/postmillBatchBridge.ts
  - src/shared/personalization/PostmillBulkBridgeHost.tsx
  - src/shared/personalization/bulkBatchStore.ts
  - tools/postmill-render-harness/pm17-run.mjs
tests:
  - src/shared/personalization/__tests__/postmillBatchBridge.test.ts
  - src/shared/personalization/__tests__/PostmillBulkBridgeHost.test.tsx
---

## What it does
When you make personalized videos from the Postmill Bulk Create dialog, each finished video is now kept in this browser as it is made. If you cancel and start again, or reload the page part way through, the videos that are already done are handed back straight away and only the remaining rows are rendered. Starting the same CSV with the same template again does not render finished rows twice.

## Where in the app
Postmill tool window > File > Bulk Create > Output: Personalized video (SmartVideo) > Free mode.

## Depends on
The browser's IndexedDB (`bulkBatchStore`), the existing in-browser renderer (`exportPersonalizedVideo`) and its render-slot guard, and the Postmill render token route. If IndexedDB is unavailable the batch still renders, just without resume.

## How to test
Unit tests above. Real-browser run and evidence: `docs/postmill/evidence/pm17-ohb/README.md`, driven with `tools/postmill-render-harness/pm17-run.mjs`.

## Editable projects per row (2026-12-30)
In video mode each row is also saved as its own SmartVideo project before any video renders (`bulkProjects.ts`, through the existing saved-project route; no new table). The dialog says "N projects created" apart from "M videos rendered", lets you render all, the first few, or none now, and links "Open project" (opens the project in the editor on `/social`). The strip under the SmartSocial title shows the batch history from this browser's store. Unit-tested only in this repository; the same dialog was run in a real browser in remix-new-editor (`docs/postmill/evidence/bulk-fix-ohb/README.md`).
