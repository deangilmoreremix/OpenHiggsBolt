# Slices final14 to final16 ported from remix-new-editor (commit range de5bcb740..20690e4d8)

Source write-ups (remix-new-editor, docs/remotion-upgrade/): slice-final14.md, slice-final14b.md, slice-final15.md, slice-final16.md.

- final14: shatter fragments drawn on one canvas while exporting (`ShatterCanvasExport.tsx`, `shatterCanvas.ts`, small additive edits in `ShatterReveal.tsx`, new `shatterCanvas.test.ts`, `webExportVariants.test.tsx`). The `ShatterReveal.tsx` pin in `starfieldUpstreamIntegrity.test.tsx` is re-pinned to the hash of the file here.
- final14b: new `renderCompatFinal14.js` and `interTnumDigits.js`, hooks at the end of `applyRenderCompat` and `applyRenderCompatFinal13`, `renderCompatFinal14.test.js`.
- final15: full W1-W7 and N0-N2 resolution and `paragraphRtl` in `OutlineStrokeUnderlay.tsx`, bracket mirroring for captions (`CaptionsLayer.tsx`) and the CTA label (`PersonalizationComposition.tsx`), test updates.
- final16: docs only, nothing ported.
- Library verification data: 653 pass / 12 weak / 0 fail.

Harness scripts, evidence and videos were not ported.
