# Round 17 port (remix-new-editor 949b1fd89..2fdebc7d8, src only)

Ported: shapes (heart, pie/ring, callout, path, bar chart, motionPath), Lottie recolour + lottieSamples + LottiePanel, typography (weight/italic/paragraph spacing, match widths, layoutChangeReview, rotation input), OutlineStrokeUnderlay italic fix, text-background paint order, justified rows/paragraph blocks, batch uses Export settings, workerBlobCleanup, 4:3/21:9 extra formats, transparent WebM, GIF/WebP preview+download in step 4, and all new tests.

Hand-merged: LayoutQualityPanel useMoveConfirm (kept target's `applyIssueFix?.`), OverlayEditor justified paragraph rows, PersonalizationComposition (transparent prop, paragraphGapBefore import), types.ts (transparent), webExport.ts (transparent option, withWorkerBlobCleanup wrapper, codec checks), two tsc casts (lottie.ts, shapes.ts motion null guard).

Skipped (named):
- `viewerOverride` branches (`stripViewerOverride`/`keepViewerAdjustments`, `coverRect` skipped when transparent): this repo has no viewerOverride; transparent hunk ported without it.
- askKb, personalizer.json, package.json, harness/evidence/matrix files: out of scope per brief.
