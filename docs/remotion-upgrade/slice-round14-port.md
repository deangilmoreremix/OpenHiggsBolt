# Round 14 ported from remix-new-editor (commit range e35e8d77b..3b6b688a7)

Ported (src only): low-alpha export fade group (ExportGroupMarker on faded spans, PersonalizationComposition, MotionText); pixelAlign `snapStageTransforms` + stage snap in `useExportLocalSnap`; DesignStage/rve/brito/shared design hooks; lib-lt narrow-frame canvas bottom anchor (`libraryLowerThirds.tsx`); masonry `richCardCanvas.ts` + `MasonryCardsCanvasExport.tsx`; `downloadFileName.ts` used in batch speech / talking-photo panels, `overlayBatchNaming.ts`, `bulkZipExport.ts`; BlockClip `runScriptsAtUnitScale`; `renderCompatFinal23.js` + hook in `renderCompatFinal20.js`; `libraryAnimationVerification.json` (663 verified, 2 weak: camcorder-hud, rui:neon-flicker-text, 0 fail); all new/changed tests.

Path map: personalization -> `src/shared/personalization/`; remotion lib -> `apps/video-outreach/src/lib/editor/remotion/`.

Adapted: `// @vitest-environment jsdom` pragma added to `localSnap.test.ts` and `libraryLowerThirdExport.test.tsx`; `getJobs()` casts in BatchSpeechPanel/BatchTalkingPhotoPanel go via `unknown` (TS2352 against this repo's BatchJob types).

Skipped: harness scripts, evidence, matrix files, askKb, package.json.
