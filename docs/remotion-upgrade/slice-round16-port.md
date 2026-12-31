# Round 16 ported from remix-new-editor (commit range d5beda843..949b1fd89)

Ported (src only): renderCompatFinal25/26 plus hooks in renderCompatFinal13/20 and tests; text-shadow zero-blur and gradient-text-sweep glow fix (`textShadowAlpha.ts`, `GradientTextSweep.tsx` with its hash re-pinned in the starfield integrity test); masonry tiled gradient pattern (`blinkGradientLine`, `MasonryCardsCanvasExport.tsx`, `richCardCanvas.ts`); bidi and kerning fixes (`OutlineStrokeUnderlay` run merging, `textLayout` zero-width tokens and kinsoku, `captionFit`, `CaptionsLayer` unspaced-script lines); new tests (final43, blinkGradientLine, renderCompatFinal25/26).

`src/data/libraryAnimationVerification.json` copied from the remix file: 664 verified, 1 weak (mg:ss-step-list), 0 fail.

Hand-merged: `CaptionsLayer.tsx` hunk 2 (`cutAtBreaks` inserted before `CaptionsLayerLine`, since the local file lacks `useFitFonts`).

Path map: personalization -> `src/shared/personalization/`; remotion -> `apps/video-outreach/src/lib/editor/remotion/`.
