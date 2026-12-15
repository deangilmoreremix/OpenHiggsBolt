# Video Outreach integration repair

Branch `claude/intelligent-turing-izy8sw` (OpenHiggsBolt). remix-new-editor needed no change (see "Files changed").

## Summary

The Video Outreach studio runs in an iframe from `apps/video-outreach` (a copy of remix-new-editor sources). On production its
**Pages** list showed one plain design with blank previews, **Thumbnail** opened a simplified "Edit Thumbnail" panel and **Personalize**
opened a text-overlay panel. The finished Video Pages window, Personalization window and Thumbnail Designer (30 templates) existed in the host
app but the iframe had no way to open them, and the copied sources were missing most of the page-design files.

Both are fixed: the copy is complete and guarded by a sync check, and the toolbar buttons now open the host's finished windows through the host bridge.

## Issues, root causes, fixes

| # | Issue (reproduced in Chromium on go.smartvid.app) | Root cause | Fix | Status |
|---|---|---|---|---|
| 1 | Pages: 1 design, blank previews | `apps/video-outreach` lacked `editor/designs/*` (76), `editor/extensions/*`, `siteDesigns/*` and the root `styles/page-editor`, `styles/site` trees. The five `import.meta.glob`s matched nothing. Several `landingPages` files were older than remix. | Mirrored the missing/outdated files from remix, plus the imports they pull in (`lib/notifications/*`, 11 files). | Verified |
| 2 | "Thumbnail" opened the simplified designer, "Personalize" a basic text-overlay panel | No bridge from the iframe to the host's finished modals | `hostBridge.js` + `__ovOpenVideoPages / __ovOpenMyPages / __ovOpenPersonalization / __ovOpenThumbnailDesigner` installed by the host (`VideoOutreachHostModals.tsx`, `hostModalHooks.ts`); new toolbar buttons Pages, Personalized images, Personalized thumbnails (`OutreachStudio.js`, `HostWindows.js`). The old panels stay: "Text overlays" and a "quick designer" link. | Verified |
| 3 | A designer thumbnail would be lost when Generate rebuilt the links, or overwritten by the bulk run | Links were rebuilt without the designer's results | `applyHostThumbs` on rebuild; the bulk run skips `thumbVariant:'host-designer'` links unless that prospect is remade | Verified (unit test + browser) |
| 4 | An animated GIF made in the designer could not reach the prospect | The designer only returned the still | `ThumbnailDesigner` keeps the GIF made for exactly the current design and returns it as `result.gif`; the studio uploads GIF + still JPEG and attaches both | Verified |
| 5 | Copy drifts from remix again | No mechanism | `scripts/sync-video-outreach.mjs` (`npm run check:video-outreach-sync`, `sync:video-outreach`), `apps/video-outreach/sync.config.json` and `sync.lock.json`. Mirror trees must match remix; the 76 host-owned differing files are locked to remix hash + reviewed hash. Without a remix checkout (Netlify) it checks the lock only | Working |
| 6 | Host windows crash the studio if the app's providers are missing | Hooks throw outside providers (seen in `studio-access` tests) | Error boundary around `VideoOutreachHostModals` | Verified (13/13) |

Observed but not caused by this work: production `GET /api/personalization/business-profiles` → 401 and Supabase `user_onboarding` upsert → 400 were seen once as a fresh QA account. They come from the host's own personalization modal / onboarding, not the iframe, and are unchanged. Not investigated further.

## Files changed

New: `scripts/sync-video-outreach.mjs`, `apps/video-outreach/sync.{config,lock}.json`, `src/apps/video-outreach/VideoOutreachHostModals.tsx`,
`src/lib/outreach/hostModalHooks.ts`, `apps/video-outreach/src/components/outreach/HostWindows.js`,
`tests/outreach/bulk/hostModalHooks.vitest.test.ts`, `docs/features/studio/video-outreach-host-windows.md`, this file.
Mirrored from remix (new/updated): `apps/video-outreach/src/lib/landingPages/**`, `lib/notifications/*`, `optin/pointerDesigns.js`, `apps/video-outreach/styles/{page-editor,site}/*`.
Changed: `OutreachStudio.js`, `lib/outreach/hostBridge.js`, `VideoOutreachStudio.tsx`, `components/social-publishing/thumbnail/designer/ThumbnailDesigner.tsx` (optional GIF in the result), `package.json` (two scripts), `apps/video-outreach/README.md`, `docs/features/README.md`.
remix-new-editor: unchanged (its `develop` is the source of the mirrored files).

No new paid APIs. Rendering, GIF encoding, template compiler and quality checks are the designer's existing browser code. Authentication and user data isolation are untouched: the windows run in the host with the host's session; the iframe only receives plain results.

## Browser evidence

Environment: Chromium (Playwright). Studio built for production (`vite build`, served from `/video-outreach-app/` by the Next host, the same files Netlify serves). Host: real `next dev` with the repo's e2e demo-access mode (entitlement `video_outreach`), a stand-in Supabase REST server and dummy Clerk keys. A fully signed-in local host is impossible without a Clerk secret key; **production could not show these changes before deploy.** Draft seeded in `localStorage` (2 prospects).

| Workflow | Result |
|---|---|
| 1. Pages → design → Puck | Pages button opens the host Video Pages window: campaign video, both prospects, search ("red" → 4), category chips (Local business → 36 images), ~31 designs with real previews. "Neon lead-gen" opens the Puck editor with the campaign video in the hero and "Ada, here's a smarter way…". Desktop / tablet / mobile viewport buttons work (mobile checked). **Save → reopen → publish: not proven** (see blockers). |
| 2. Personalized images | Opens the host Personalization window ("Personalize this demo": business search, website, saved profiles, 4 steps). Business search / profile loading needs the authenticated API: not run. |
| 3. 30 designs | Designer opens from the prospect chooser with Ada's name/company filled in; "All 30 templates" (30 template buttons counted), suggested set, categories (Animated = 4), search ("linkedin" → #17). |
| 4. Static + GIF | Template applied (Product showcase); **PNG** (949 KB), **JPEG** (87 KB) exported and uploaded. "Create GIF" made a GIF preview; "Use this thumbnail" uploaded **GIF (837 KB) + still JPEG** and attached both. |
| 5. Multiple prospects | Ada (GIF + still), Grace (PNG) saved separately under `draft.email.hostThumbs[contactId]`. |
| 6. Reopen | After a page reload both are still stored (type, URL, still, layered project). "Edit design" reopens Ada's design with all layers ("Ada, press play", Layers tab). |
| 7. Buyer access | `tests/outreach/studio-access.vitest.test.tsx` 13/13 (no purchase = sample + upgrade prompt, buyer = working studio). Local runs used demo entitlements. A real purchased account was only checked on production before the change (iframe loads). |
| 8. Production-built iframe | All of the above ran against the `vite build` output. 0 failed requests for `/video-outreach-app/*` chunks, assets, fonts, CSS across Pages, Images and Thumbnails (a 404 scan). `base` is `/video-outreach-app/`; Netlify headers for that path are unchanged. |
| 9. Regressions | `vitest run tests/outreach components/social-publishing/thumbnail`: 71 files; the one failure (`studio-access`) was caused by this change and fixed (issue 6). `tsc` shows no errors in the touched files. |

Storage note: finished thumbnails go to Supabase Storage (`uploads`) through the studio's existing upload code. The stand-in server has no storage endpoint, so **only that POST was stubbed in Playwright** (the request body, content type and size were recorded above). Everything before it (canvas render, GIF encoding) is real.

## Remaining blockers / not proven

- **Save / reopen / publish of a Puck page, "Generate individual prospect links", and "return to the campaign without losing changes"**: need the authenticated Video Pages API. The local host returns 401 for `/api/*` (dummy Clerk). Code path used is the existing, unchanged `LandingPagePicker`; the studio stores the returned page id as `draft.videoPage` and `draft.personalPages.masterPageId`. Needs a check on a deploy preview / production with the QA account after merge.
- **Personalized images completing** (business profile load, bulk): same reason. Only the window opening was proven.
- **Generate campaign with a designer thumbnail** was not run (it spends voice credit). Verified by unit test (`applyHostThumbs`) and by the data in `draft`, not by a full generate.
- `next build` / full `next lint` were not run (the repo's `lint` is `next lint` and no ESLint 9 config exists here); `vite build` of the studio, `tsc` on the changed files and vitest were run.
- Studio "Layouts" tab (the older 30-template pane in `ThumbnailLayoutsPane.js`) was left as is.
- The next-dev overlay showed hydration warnings (`<button>` inside `<button>`) from the host's Video Pages picker; they predate this work.
