---
name: Postmill Bulk Create videos that survive a reload
area: personalization
status: beta
added: 2026-12-16
pr: pending
route: Postmill tool window > File > Bulk Create > Output: Personalized video (SmartVideo)
code:
  - src/shared/personalization/postmillHostEngine.ts
  - src/shared/personalization/postmillDurableBridge.ts
  - src/shared/personalization/PostmillBulkBridgeHost.tsx
  - src/shared/personalization/SocialBridge.tsx
  - src/shared/personalization/BulkBatchPanel.tsx
  - src/shared/personalization/bulkBatchStore.ts
  - src/shared/personalization/postmillBatchBridge.ts
  - src/shared/personalization/postmillMasters.ts
  - src/shared/personalization/preview/textColumn.ts
  - tools/postmill-render-harness/pm17-run.mjs
tests:
  - src/shared/personalization/__tests__/postmillHostEngine.test.ts
  - src/shared/personalization/__tests__/postmillBatchBridge.test.ts
  - src/shared/personalization/__tests__/PostmillBulkBridgeHost.test.tsx
  - src/shared/personalization/__tests__/SocialBridge.test.tsx
  - src/shared/personalization/__tests__/BulkBatchPanel.test.tsx
  - src/shared/personalization/__tests__/postmillMasters.test.ts
  - src/shared/personalization/preview/__tests__/textColumn.test.ts
---

## What it does
When you make personalized videos from the Postmill Bulk Create dialog, each finished video is kept in this browser as it is made. If you reload the page part way through a batch, the batch is still listed under the SmartSocial title, the finished rows stay finished, and the rows you had approved for rendering carry on by themselves, one at a time, with no dialog needed. A finished row is never rendered or uploaded twice. Cancelled and failed rows stay as they are until you press Retry. Rows that only have a project (you chose to render some now) keep waiting until you press Render.

## Where in the app
Postmill tool window > File > Bulk Create > Output: Personalized video (SmartVideo) > Free mode.

## Depends on
The browser's IndexedDB (`bulkBatchStore`), the existing in-browser renderer (`exportPersonalizedVideo`, one render at a time through its render-slot guard; a busy slot is waited out by the queue, never run beside another render) and the Postmill render token route. `/social` mounts the bridge `durable` (`SocialBridge`), which uses the same durable host engine as remix-new-editor: the batch is keyed by the bridge's own batch id and stores which Postmill origin and shapes opened it, so a reloaded page can pick it up. If IndexedDB is unavailable the batch still renders, just without resume.

Batches written by the earlier hash-keyed bridge (`postmillBatchBridge.ts`, ids `pm-<hash>`) are still read: the engine fills in the missing origin and shapes in memory and resumes them like any other batch. Nothing is migrated up front or deleted; a stored record is rewritten only when that batch is actually resumed. `postmillBatchBridge.ts` is no longer used by the app (only by the QA harnesses under `tools/postmill-render-harness/`).

Free mode stays free: nothing here calls MuAPI, OpenAI or Beam. A resumed batch never generates anything.

## How to test
Unit tests above. Real-browser run and evidence (local rig, not live): `docs/postmill/evidence/bulk-fix-ohb/README.md`. The earlier start-again design was browser-proven in `docs/postmill/evidence/pm17-ohb/README.md`.

## Editable projects per row (2026-12-30)
In video mode each row is also saved as its own SmartVideo project before any video renders (`bulkProjects.ts`, through the existing saved-project route; no new table). The dialog says "N projects created" apart from "M videos rendered", lets you render all, the first few, or none now, and links "Open project" (opens the project in the editor on `/social`). The strip under the SmartSocial title shows the batch history from this browser's store. Run in a real browser on a local rig in this repository too (`docs/postmill/evidence/bulk-fix-ohb/README.md`). The strip's batch history now has working Open project, Open video, Retry, Render and Cancel buttons, also after a reload.

## Big batches and long text (2026-12-31)
A batch of more than 50 rows now resumes after a reload: the saved video it was made from is looked up by its id instead of being searched for among the 50 newest projects (`postmillMasters.ts`, `postmillHostEngine.ts`). If that saved video has been deleted, the strip says so in plain words and shows "N cannot continue" instead of "N rendering or waiting". In the personalized video, a long headline, offer or call to action that sits beside a product picture now wraps inside its own column and shrinks (never below 0.55 of its size) rather than running over the picture (`preview/textColumn.ts`, `preview/presets.ts`); layouts without a picture beside the text are unchanged. Evidence: `docs/postmill/evidence/fix-bigbatch-layout/README.md`.
