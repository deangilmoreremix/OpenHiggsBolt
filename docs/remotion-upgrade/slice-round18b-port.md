# Round 18b: port of remix-new-editor 2fdebc7d8..934d40f0a (src only)

Applied the committed range (final50, final51/52, Phase 11, batch/cancel notes) to `src/shared/personalization` with the path map `src/features/personalization/shared/personalization/ -> src/shared/personalization/`. `apps/video-outreach` personalization copy untouched.

## Ported
- Dotted borders: `dashedBorderCanvas.ts` (pitch = length/count minus 0.01 epsilon, count from integer length, bottom/left in reading order) + test.
- Card covers: `MasonryCardsCanvasExport.tsx`, `roundedCardCanvas.ts`, `pixelAlign.ts` (object-fit cover pictures snapped as Blink does; rotated/shake layer box snapping `underRigidSpace`, `setSpaceSnapEnabled`) + `localSnap`, `roundedCardCanvas` tests.
- Justified gradient word boxes (`PersonalizationComposition.tsx`), Hebrew word-entrance span merging (`mergeWordRuns` in `OutlineStrokeUnderlay.tsx`), caption z-order (`CAPTION_Z = 9000` in `CaptionsLayer.tsx`).
- Shapes: masks, badge, labelled bar/line/donut charts (`shapes.ts`, new `shapeExtras.ts`, `ShapesLayer.tsx`), motion-path union box, `VideoLayersLayer.tsx` / `LottieLayer.tsx` masks, `overlayItems.ts`, `OverlayItemBoxes.tsx`, `ShapesPanel.tsx`.
- Grapheme-aware typewriters and per-character effects (`textUnits.ts` truncateText/cutWord, 8 `_upstream` files, designs `shared.tsx`, `batch3b/shared.tsx`, `batch3g/batch3gShared.tsx`, `batch3a/CommunityChatDesign.tsx`, `LogoMaskWipeDesign`, `LogoRevealDesign`) and all new tests.
- Pins: `starfieldUpstreamIntegrity.test.tsx` re-pinned for the 8 files whose content changed (hashes recomputed here; 7 equal remix's, `PulsingText` differs because this repo's copy has a different base).

## Hand-merged
- `ShapesLayer.tsx`: the earlier padded bar-chart SVG in this repo is replaced by the remix `ChartBody` (padded `shape-chart` svg); `shapesLayer.test.tsx` selector changed `shape-bars` -> `shape-chart`.
- `CaptionsLayer.tsx`: this repo has no `viewerCaptions`, so only the z-index constant was applied.
- `PersonalizationComposition.tsx`: `masks={settings.shapes}` added to the Lottie and video layers (no `viewerOverride` here).
- `shapeExtras.ts`: `getPointAtLength` null guard (this repo's `@remotion/paths` types return null).
- Tests: jsdom pragma added; `Record<string, any>` replaced by a typed shape.

## Skipped
- `src/features/personalization/shared/social/animatedText.ts` and `__tests__/audioText.test.ts`: no `social` module exists in this repo.
- askKb, package.json, personalizer.json, harness scripts, matrix files (per brief).

## Verification
See the final report; evidence in `docs/remotion-upgrade/evidence/round18b/`. Harness additions: `hb/cases.mjs` set `r18b` (Hebrew word entrance, justified gradient, Lottie masked by a shape), `hb-main.tsx` `lottie.maskShape`.
