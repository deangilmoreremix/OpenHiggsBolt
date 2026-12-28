# Round 13 ported from remix-new-editor (commit range bafa56e53..e35e8d77b)

- final28-30: `unitKerning.ts` (per-unit kerning margins, ltr digit units in rtl spans, closing-bracket script-run, DIGIT_JOINER calt) with `OutlineStrokeUnderlay.tsx`, `StudioCaptionLine.tsx`, `MotionText.tsx`, `PersonalizationComposition.tsx`; design export fixes (social-reel stage left/top snap, gradient-text-sweep group snap, masonry canvas in scaled stages and object-fit/object-position); `GradientTextSweep.tsx` pin matches this repo's file; `renderCompatFinal22.js` plus one call in `renderCompatFinal20.js` and tests; `typeof document` guard in `useDesignCollisions.ts`.
- Library verification data: 665 verified / 0 weak / 0 fail.

Not ported: package.json, harness scripts, evidence, videos, docs and matrix files, askKb docs. Comment-only edits to the other integrity-pin comments were skipped (hashes unchanged).
