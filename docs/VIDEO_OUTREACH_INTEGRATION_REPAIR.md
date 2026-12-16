# Video Outreach integration repair

## Executive summary
Video Outreach runs as a separate Vite bundle (`apps/video-outreach`) in a same-origin iframe. Three things the main app already has were not reachable from it. This work connects them instead of rebuilding them.

- **Pages:** "Choose landing page" / "Edit page" now ask the host to open its own Video Pages window (every Puck template, the Puck editor, saved pages). The page is saved as a draft; nothing is published.
- **Personalized Images:** a new "Images" tool opens the host's Personalization window for one prospect, using only that prospect's approved facts, and keeps the returned https pictures per prospect.
- **Thumbnails:** the bundle's copy of the 30-style engine is synced with the authoritative one, all 30 styles are offered (the QR style once links exist) with a picture of each, load failures are shown instead of silently disabling the control, and a parity check stops the copies drifting.

**What is proven, and what is not.** In real Chromium: the built bundle against a stand-in host (`videopages`, `styles`, `thumbnails`, ...), and the built bundle inside the **real** `VideoOutreachFrame` with the host's real Video Pages / Puck editor and Personalization window (`host.cjs`; stand-ins only for Supabase, the signed-in user, the purchase and the page API). Not proven: anything on go.smartvid.app or smartvid.app (nothing here is deployed), and a real export from the Personalization window. See `VIDEO_OUTREACH_INTEGRATION_TRACKER.md`.

## Original issues and confirmed root causes
| Issue | Root cause | How confirmed |
|---|---|---|
| Pages shows one blank design | The bundle's `lib/landingPages/editor/designs.js` loads designs with `import.meta.glob('./designs/*.js')`, but the `designs/` folder (76 files in remix-new-editor) was never copied into the bundle, so only the single starter design exists. The embedded picker also says "Nothing is saved in Video Pages". The host's 77 Puck templates were never reachable: the host exposed only `__ovCreatePersonalPage` and `__ovPageInteractions`. | Chromium on the production-built bundle: the chooser showed "Editable landing page" with a blank preview plus "Plain video page"; screenshot `/tmp` run, no console errors. |
| Personalized Images not the full experience | The studio's "Personalize" tool is `PersonalizedPanel.js` (text overlay fields). The host's `PersonalizationModal` had no entry from the iframe. | Source plus runtime: the tool opens the overlay panel only. |
| Thumbnail templates incomplete | (a) The bundle's engine copy was stale: 3 shared files differed (`data.ts` missing `brandToThumbData` and a template-name fix, `quality.ts`, `savedDesigns.ts`). (b) `outreachTemplates()` deliberately left out the QR style, so 29 showed. (c) Only names, no previews. (d) `.catch(() => { lookSel.disabled = true })` hid load failures. (e) Font 404s seen in the test were the test server not serving `/thumbnail-fonts/` (harness gap, not production). | Diff of the two copies; 30 `<option>`s (Classic + 29) in the running bundle; font responses. |

## Authoritative sources
| Feature | Authoritative location |
|---|---|
| 30-style thumbnail engine | `components/social-publishing/thumbnail/designer/personalized/` (OpenHiggsBolt). Bundle copy: `apps/video-outreach/src/features/personalization/components/social-publishing/thumbnail/designer/personalized/`. |
| Video Pages + Puck | `src/apps/video-pages/` (host). |
| Personalization window | `src/shared/personalization/` (host). |
| Bridge | `src/lib/outreach/hostModals.ts` (host side), `apps/video-outreach/src/lib/outreach/hostBridge.js` (bundle side). |

## Integration architecture
`VideoOutreachFrame` (host) installs `window.__ovOpenVideoPages`, `__ovOpenPersonalization`, `__ovOpenMyPages` through `installOutreachModalHooks`. Inputs are validated (https media only, id patterns, bounded lists, known keys only); outputs are reduced to ids/links and https media; no credentials or tokens cross the bridge. `createModalGate` allows one window per kind, rejects a second open, and settles with null on cancel or when the studio unmounts; listeners are removed on cleanup. The personalization window is opened through the existing `useStudioPersonalize().open`, which keeps the purchase check. The bundle finds the hooks (own window or parent) and falls back to the embedded flow only when they are missing.

## Files changed (OpenHiggsBolt)
- Host: `src/lib/outreach/hostModals.ts` (new), `src/apps/video-outreach/VideoOutreachStudio.tsx`, `src/shared/personalization/studioEntry.ts` (adds the `'video-outreach'` origin).
- Bundle: `apps/video-outreach/src/lib/outreach/hostBridge.js`, `components/OutreachStudio.js`, `components/outreach/ThumbnailDesigner.js`, `lib/outreach/thumbnail.js`, plus synced engine files.
- Engine: `components/social-publishing/thumbnail/designer/personalized/outreachBridge.ts` (QR option, `templateNeedsQr`).
- Parity: `scripts/outreach-engine-parity.mjs`, `package.json` (`check:outreach-engine`, run first by `build:video-outreach`).
- Tests: `tests/outreach/bulk/hostModals.vitest.test.ts`, `tests/outreach/engineParity.vitest.test.ts`, `tests/outreach/studio-access.vitest.test.tsx` (mocks the Personalization hook), `scripts/e2e-outreach/{videopages,styles}.cjs`, `harness.html`, `serve.cjs`, `run.sh`.
- Feature page: `docs/features/studio/video-outreach-host-windows.md`.

## Features restored
- Video Pages window from Video Outreach (draft only), campaign video and prospects passed, page remembered across refresh, failures shown.
- Personalized Images window per prospect; pictures kept per prospect.
- 30 thumbnail styles (29 before links, 30 after), previews of all of them, QR style drawn with the prospect's own link, still and GIF export.

## Counts
- Landing page templates in the host: **77** (Puck). The embedded bundle had 1.
- Thumbnail styles: **30**, same ids in the same order in OpenHiggsBolt (host and bundle) and remix-new-editor (checked by `REMIX_NEW_EDITOR=... node scripts/outreach-engine-parity.mjs`).
- Personalized image templates: **no separate catalog exists to count.** The host's Personalization window is an image editor over one prospect's approved assets, and it now opens from Video Outreach (real host, desktop and phone).

## The parity strategy
`node scripts/outreach-engine-parity.mjs` fails when any shared file in the bundle copy differs from the authoritative copy (after the bundle's own import lines), when a file in either folder is not classified, or when the 30 style ids differ (also in remix-new-editor when `REMIX_NEW_EDITOR` is set). `--sync` copies the shared files. Adapter files differ on purpose (the bundle has no MediaPipe model, its own GIF encoder and URL sanitizer, no account sync) and are listed in the script. **To change the engine:** edit the authoritative copy, run `--sync`, rebuild the bundle, run the `styles` spec.

## Results
- Vitest: `tests/outreach` + `components/social-publishing/thumbnail`: 71 files, 730 tests, all pass. `tsc --noEmit` shows no errors for the touched files.
- Chromium (stand-in host, production-mode bundle): `videopages` 56/56, `styles` 50/50, `thumbnails` 62/62, `recorder` 24/24, `prospects` 80/80, `insights` 98/98.
- Bundle build: Vite production build succeeds (warnings about "use client" directives are pre-existing).
- Host `next build` (the earlier failure): `Can't resolve 'ai-agent'` came from a `file:./packages/Open-Poe-AI/packages/agents` dependency that was missing in this container. After cloning the public agents package into that path and building it (environment only, not committed), `next build` exits 0. The Netlify build has the package, so this was never a product bug.
- Real host (`host.cjs`, 38 checks, desktop and phone): the studio's Pages button opens the host's Video Pages window; 77 designs listed with previews and search; the Puck editor opens; save keeps the page id on the campaign; "Edit page" reopens that same page (no second page); the Personalization window opens once, closes cleanly and saves nothing when closed without a result.
- Bulk (`bulk.cjs`, 37 checks): 1, 10, 30 and 100 prospects each get their own thumbnail (all files differ by whole-file hash); 100 prospects take 5 s as stills with about 11 MB heap; stop part-way keeps what was made, "Make the missing" finishes without redoing any, and the result survives a refresh.
- Host `next build`: exit 0 once `ai-agent` was built locally (see Known limitations).
- Screenshots: `docs/outreach/screenshots/vo-pages-host-chosen-*`, `vo-images-host-result-*`, `vo-styles-gallery-*`, `vo-host-*`. Recordings of the real-host run: `docs/outreach/recordings/vo-host-desktop.webm` and `vo-host-phone.webm`.
- Fix found by the bulk run: the full-screen editor showed bulk progress with no way to stop it; a Stop button now appears beside the progress text.

## Known limitations
- No production run: nothing here is deployed, and signed-in QA on the live sites needs a deploy that was not authorized.
- A real export from the Personalization window was not run (it needs real media and possibly credits).
- A personalized picture becomes the prospect's page hero image; the thumbnail is an email asset and has no slot on the page.
- remix-new-editor not changed. It runs the studio natively with the full `designs/` folder, so its Pages button is not affected by the missing-designs cause. The studio files in the two repos have **diverged in both directions** (bundle `OutreachStudio.js` / `ThumbnailDesigner.js` / `thumbnail.js` differ from remix's by about 600 / 220 / 130 lines): remix has its own older-style Layouts code (`thumbnailLayouts.js`, `linkFor` for QR) and newer commits from 2026-12-13; the bundle has the newer `ThumbnailLayoutsPane`. Only the 30 style ids and `templates.ts` are confirmed identical. A safe port needs a deliberate merge of the two, which was not attempted.
- The migration `20261215000000_reserve_white_label_slug.sql` from the Video Pages work is written but not applied.
- The repo has no ESLint flat config, so lint cannot run (pre-existing).

## Deployment
Nothing deployed. No production configuration changed.
