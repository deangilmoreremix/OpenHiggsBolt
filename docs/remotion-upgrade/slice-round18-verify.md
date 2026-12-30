# Round 18: first real-Chromium verification of the OpenHiggsBolt port

Before this round every port in this repo (rounds 14 to 17) was checked only by unit tests and tsc. Now measured in real Chromium (playwright, `/opt/pw-browsers/chromium`), production source `src/shared/personalization` (the path the app imports; `apps/video-outreach/src/features/personalization/shared/personalization` is an older partial copy with 11 preview files and is NOT what the app uses), production `PersonalizationComposition` in the Remotion `Player` (preview) and production `exportPersonalizedVideo` / `overlayVideoProcessor` (export). Remotion 4.0.540.

Harness (`docs/remotion-upgrade/harness/`): `vite.hb.config.mjs` (aliases `@vo`, `@cinegen`, `@/`, `process.env.NEXT_PUBLIC_*` define, sandbox pages from `apps/video-outreach`), `hb/hb-main.tsx` + `hb.html` (cases, mount, export, GIF/WebP, batch), `hb/cases.mjs`, `hb/run1.mjs` (Player screenshot at native size vs ffmpeg-decoded MP4 frame), `hb/cmp.py` (hot px = blur 1 and max-channel diff > 90; libverify-style mismatch = 5x5 box blur, best +-1 px shift, sum > 90), `hb/run2.mjs` (transparent WebM, GIF/WebP, batch, network, blob URLs), `hb/ml-main.tsx` / `hb/libprev.tsx` / `hb/libverify.mjs` / `hb/ids.mjs` / `hb/lvcompare.mjs` (library verification), `vite.hb-remix.config.mjs` (the same pages against remix-new-editor, read only, as reference). This repo has no `preview/webStill`, so the preview side is an element screenshot of the Player, not a still capture. Flat backdrop, no dim, frame 60 of a 90 frame project, scale 1.

## 1. Preview vs decoded exported MP4 frame (native size, hot px / libverify mismatch)
| Check | Cases | Result |
|---|---|---|
| Long business name overlay (127 char name, layout business-introduction, logo/product/service images, reflow) | 16:9, 9:16, 1:1, 4:5, 4:3, 21:9 | hot 0/0/0/0/0 and 1 (9:16); mismatch 0 everywhere |
| 17 shape kinds + path draw (wave, drawIn 30) + motion path (circle on a wave) | 16:9 frame 20 and 60, 9:16, 1:1 | BEFORE fix hot 485 to 924 (bar-chart outline clipped, see defect); AFTER fix 0, 0, 0 and 8 (mismatch 0/0/0/30) |
| Lottie samples pulse, spinner, dots, each with and without recolour | 16:9 | hot 0, mismatch 0 (6 cases) |
| Text background boxes (1/3/5 lines x opacity 100/85/50 x radius 0/16/full = 27, left/centre/right/justify, Hebrew, Arabic, Hebrew right) | 16:9 | 34 cases, hot 0, mismatch 0 |
| RTL, justify with and without paragraph spacing (+ background, + outline), Hebrew justify, outline, italic, outline+italic, italic+background | 16:9 | 12 cases, hot 0, mismatch 0 |
| Captions Arabic, Hebrew, Japanese, Korean (plain cues; Studio pages Hebrew and Korean; 9:16 Arabic and Japanese) | 16:9, 9:16 | 8 cases, hot 0, mismatch 0 (glyphs seen shaped, no tofu) |

## 2. Export formats, batch, network
- Transparent WebM (`transparent: true`): `video/webm`, VP9, `alpha_mode=1`; decoded with libvpx-vp9: corner alpha 0/0, 94.3 % of pixels alpha 0, 46049 opaque red text px, 0 px of the blue backdrop leaked.
- GIF: 480x270, 19 frames (ffprobe), decodes as `<img>` (480x270), `downloadWebExportBlob` fired a real download `personalized.gif`. WebP: 480x270 `<img>` decode OK, 19 ANMF frames, download `personalized.webp`.
- Batch of 10 (production `BatchPersonalizationQueue` + `overlayVideoProcessor`, default render, Export settings = 720p): 10 done / 0 failed, sample file 1280x720 (project 1920x1080), 20 object URLs created and 29 revoked, 0 leaked; `BatchObjectUrls` opened 10 and revoked all. Three single exports: 3 created / 5 revoked / 0 leaked.
- Network: every non-localhost request was intercepted (aborted) and logged: 0 AI / MuAPI / other API requests. The only external request is Remotion's licence telemetry (`www.remotion.pro/api/track/register-usage-point`), made by the renderer itself on every export; the sandbox proxy refuses it and exports still finish.

## 3. Library animation verification (libverify, production LibraryAnimationsLayer vs export second pass)
Stratified sample of 120 ids (seed 18, proportional to the file: 42 mg, 30 rui, 21 tpl, 27 hf, includes the one WEAK id), STABLE=1, BATCH=8, 3 times each, then 22 more component demos and 2 re-checks: 142 ids measured. Result against `src/data/libraryAnimationVerification.json`: 139 PASS, `mg:ss-step-list` WEAK (the file lists it as weak with the same reason), `tpl:free:lower-third-glass-card` strict WEAK (parity 0.117, as in remix) and PASS under the reference codec round-trip rule (mismatch 0/0/0, parity 0.94) which is how the file counts it; `mg:dde936b2-bdc0-411d-800e-9fbfc34e3827` FAIL by timeout (300 s, twice here; the same id also times out with remix-new-editor's own source in this sandbox, cause not isolated, so unverified here, not a port difference).
- DEFECT FOUND (port, fixed): 4 sampled hf ids (`spring-pop`, `stagger-lattice`, `svg-line-draw-loader`, `skeleton-reveal`) failed export with "source does not match the pinned sha256". `public/hyperframes/component-demos/` (26 component demos, 380 KB) was never copied to this repo, so the pinned demo source 404s. Copied from remix-new-editor. All 26 component demos then measured PASS (0 mismatch px). Not copied: `public/hyperframes/thumbs` (284 thumbnails missing here, UI only) and the blocks/assets JPEGs, which differ on purpose (this repo uses stand-in pictures, commit b1343972).
- No id measured differently from the file apart from the above.

## Defects
1. Bar-chart shape outline clipped in the export (the SVG was not padded; the web renderer clips an SVG to its box, so `overflow: visible` does nothing). Identical result in remix-new-editor (`compare-shapes-remix-BEFORE-fix.json`: 485/480/923/803 hot px), so it is a shared defect, not a port difference. Fixed in `ShapesLayer.tsx` (padded like the path SVG), test added in `shapesLayer.test.tsx`; should be back-ported to remix-new-editor.
2. Missing `public/hyperframes/component-demos` (above).

## Still skipped (named) and not verified
`viewerOverride`, intelligence helpers, still capture (`webStill`) remain skipped. Not verified here: the step-4 UI itself (GIF/WebP shown through the real `StepPreviewApprove` component; only the export blob, `<img>` decode and download helper were exercised), Firefox/Safari, footage (video) backgrounds with codec noise, library animations other than the 142 measured (the other ~520 ids rely on the file), `mg:dde936b2`, thumbnails.

## Tests
`vitest src/shared/personalization apps/video-outreach/src`: 518 files, 5478 passed first run under heavy load; the 7 files that failed were timeouts (hooks 10 s, tests 30 to 100 s) and all passed when re-run alone with the machine quiet or longer timeouts. tsc: only the 2 baseline errors (`mediaPersistence.test.ts(57,89)`, `firecrawlDiscovery.ts(251,81)`). eslint --quiet clean on the touched source and test file.
Evidence: `docs/remotion-upgrade/evidence/round18/` (compare-*.json, libverify-sample.json, export-formats-batch-report.json, small crops).
