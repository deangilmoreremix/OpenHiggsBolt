# Round 12 ported from remix-new-editor (commit range 4df2222f3..bafa56e53)

- final25: masonry cards on one canvas (`MasonryCardsCanvasExport.tsx`, `roundedCardCanvas.ts`), `localSnap.ts` / `useExportLocalSnap.ts` for social-reel, `pixelAlign.ts` for gradient-text-sweep, premultiplied gradient in `compat.ts`; `MasonryGallery.tsx`, `SocialReel.tsx`, `GradientTextSweep.tsx` re-pinned (hashes match this repo's files).
- final26: `renderCompatFinal21.js` (mask-draw guard, `registerMaskImage` in `setMask`), `renderCompatFinal20.js` change, tests.
- final27: bidi override carry in word/unit entrance (`MotionText.tsx`, `PersonalizationComposition.tsx`), `studioBidi.ts`, `StudioCaptionLine.tsx`, `OutlineStrokeUnderlay.tsx`; WebP `.webp` extension in both batch paths, WebP capability check (`gifExport.ts`, `webpAnim.ts`, `ExportSettingsPanel.tsx`); 2D transition shade zIndex; `officialCaptions.ts` and the "Draw these lines in the Studio look" button in `CaptionsPanel.tsx`.
- Library verification data: 663 verified / 2 weak / 0 fail.

Not ported: package.json, harness scripts, evidence, videos, docs and matrix files, askKb docs, `src/data/askKb`. The `bidiCoverage` test got a jsdom environment header here. The comment-only edit to the PulsingText pin was skipped (the hash differs in this repo and the file did not change).
