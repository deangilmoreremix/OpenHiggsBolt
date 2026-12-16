# NEXT_ACTION — where to resume

Branches: OpenHiggsBolt `claude/focused-dirac-7mj9ta` @ 0142ef40 (pushed); remix-new-editor `claude/focused-dirac-7mj9ta` @ 42081c69c (the Asset-usage fix is in the working tree until the browser run finishes, then committed).

## Done this session, in the directive's numbered order
- Section 5, category 1 (website discovery): worker suite 317 passed locally; quick/deep/complete depth modes proven by `tests/test_depth_modes.py` (each deeper mode returns strictly more). Live JS-site rendering still needs the redeployed worker.
- Section 5, category 8 (assignment): real-browser check now presses "Product" on a layout with no product slot. **Found and fixed a real defect: the button did nothing** (`guided/AssetUsagePanel.tsx`). It now adds the picture as its own layer (existing `addImageLayer`) and Remove takes it off; 2 tests per repo, browser check proves the layer changes.
- Design preview/export parity, Advanced Editing browser run, browser check ported to remix-new-editor (26+ checks, 0 page errors).

## Genuine parity gap found (section 13) — NOT yet closed
The two copies of the modal have drifted in BOTH directions. File lists (excluding tests) are in the lists below.
- remix-new-editor only (69 files): the whole `intelligence/` folder (image/audio/video/text/OCR analysis, safe zones, smart crop, scene detect, preflight, thumbnail compose…), `localAI/engine.ts` + `useLocalAI.ts` (on-device models incl. the photo model, upscale, logo trace), `guided/` SmartTools, FixCenter, DubFromMix, LipSyncFromMix, LocalAINotice, SafeZoneOverlay, `preview/logoVectorize.ts`, `imageUpscale.ts`, `FocusBackdrop`, capture-studio caption bridges, `FinderEnhancements`, `businessProof.ts`.
- OpenHiggsBolt only (36 files): `rail/` (personalize rails, app-specific), `practice/`, `localAI/runtime/*` (audio runtime, whisper words), `localAI/transcribe.ts`, `audio/soundLibrary.ts`, `lazyModal.tsx`, `backgroundRemoval/useCutoutWarmup.ts`, `preview/cutout/maskFile.ts`.
- Consequence: `AssetUsagePanel.tsx` differs (RNE has Trace-logo and Sharpen; OHB does not), and the 90 MB on-device photo model can only be exercised in remix-new-editor.

### Next actionable steps (in this order)
1. DONE: `docs/personalization/PARITY_CLASSIFICATION.md` classifies every group. Next: add `imagetracerjs` to OpenHiggsBolt where a lock-file-updating install works, then port the `intelligence/` library and its three mount points in dependency order.
2. Port the shared RNE-only pieces to OpenHiggsBolt in dependency order: `localAI/engine.ts` + `useLocalAI.ts` → `preview/imageUpscale.ts`, `logoVectorize.ts` → `guided/LocalAINotice.tsx` → `AssetUsagePanel` (Trace/Sharpen) → `intelligence/*` used by `SmartTools` / `FixCenter`. OpenHiggsBolt tests must load these (the sandbox cannot install the repo, but vitest on `src/shared/personalization` runs).
3. Port the shared OHB-only pieces to remix-new-editor (`localAI/runtime/*`, `transcribe.ts`, `soundLibrary.ts`, `useCutoutWarmup.ts`, `maskFile.ts`) if remix-new-editor lacks an equivalent.
4. Re-run both browser checks and both test suites after each port.

## Other remaining (unchanged)
Categories 2–7, 9–16 need the same "prove it in the browser/export" pass the directive describes; most are unit-tested but not browser-proven. Demonstration F (real 90 MB photo model) can run only in remix-new-editor once the model download is reachable. External: Beam redeploy, worker secret, compute approval for 30/100 campaigns, two real accounts, paid dubbing/lip-sync.

## Files only in remix-new-editor
- ./FinderEnhancements.tsx

- ./assignImported.ts

- ./businessProof.ts

- ./captions/capiteStyles.ts

- ./captions/captionStudioBridge.ts

- ./captions/captionTranslate.ts

- ./finderEnhancement.ts

- ./finderPalette.ts

- ./guided/DubFromMix.tsx

- ./guided/FixCenter.tsx

- ./guided/LipSyncFromMix.tsx

- ./guided/LocalAINotice.tsx

- ./guided/SafeZoneOverlay.tsx

- ./guided/SmartTools.tsx

- ./guided/lipSyncMixStyle.ts

- ./guided/lipSyncWindow.ts

- ./guided/useMixSpeech.ts

- ./guided/useSpokenLine.ts

- ./guided/useSubjectFinder.ts

- ./image-editor/freeEditorResult.ts

- ./importDownload.ts

- ./intelligence/analysisStore.ts

- ./intelligence/assetReportStore.ts

- ./intelligence/audioIntel.ts

- ./intelligence/audioProcess.ts

- ./intelligence/builtInAI.ts

- ./intelligence/faceZones.ts

- ./intelligence/fixPlan.ts

- ./intelligence/grade.ts

- ./intelligence/imageIntel.ts

- ./intelligence/keywordIdeas.ts

- ./intelligence/localAvailability.ts

- ./intelligence/ocrIntel.ts

- ./intelligence/ocrStore.ts

- ./intelligence/pixelLoader.ts

- ./intelligence/preflight.ts

- ./intelligence/productCrop.ts

- ./intelligence/safeZoneStore.ts

- ./intelligence/safeZones.ts

- ./intelligence/sceneDetect.ts

- ./intelligence/scriptIntel.ts

- ./intelligence/share.ts

- ./intelligence/silenceIntel.ts

- ./intelligence/smartCrop.ts

- ./intelligence/subjectTrack.ts

- ./intelligence/textCollision.ts

- ./intelligence/textIntel.ts

- ./intelligence/thumbnailCompose.ts

- ./intelligence/thumbnailIntel.ts

- ./intelligence/tokenGate.ts

- ./intelligence/trackDetect.ts

- ./intelligence/trackQuality.ts

- ./intelligence/trackStore.ts

- ./intelligence/transcriptCuts.ts

- ./intelligence/transcriptIntel.ts

- ./intelligence/videoIntel.ts

- ./localAI/engine.ts

- ./localAI/useLocalAI.ts

- ./preview/FocusBackdrop.tsx

- ./preview/focusTrack.ts

- ./preview/imageUpscale.ts

- ./preview/imagetracerjs.d.ts

- ./preview/logoVectorize.ts

- ./preview/placement/a11y.ts

- ./preview/placement/subjectDetect.ts

- ./preview/viewerAdjustStore.ts

- ./preview/viewerOverride.ts

- ./preview/webStill.ts

- ./runNotice.ts


## Files only in OpenHiggsBolt
- ./audio/soundLibrary.ts

- ./backgroundRemoval/useCutoutWarmup.ts

- ./emailProviders.json

- ./lazyModal.tsx

- ./localAI/kv.ts

- ./localAI/runtime/audio-manager.ts

- ./localAI/runtime/audio-runtime.ts

- ./localAI/runtime/capabilities.ts

- ./localAI/runtime/models-audio.ts

- ./localAI/runtime/wav.ts

- ./localAI/runtime/whisper-words.ts

- ./localAI/transcribe.ts

- ./practice/focusTrap.js

- ./practice/focusTrap.test.js

- ./practice/practiceInput.js

- ./practice/practiceInput.test.js

- ./practice/practiceMount.jsx

- ./practice/reelStyle.js

- ./practice/reelStyle.test.js

- ./practice/soundExtras.js

- ./practice/soundExtras.test.js

- ./preview/cutout/maskFile.ts

- ./rail/PersonalizableFrame.tsx

- ./rail/brandDiscovery.js

- ./rail/eligibility.ts

- ./rail/handoff.js

- ./rail/personalizeDraft.js

- ./rail/personalizeOverlayManager.js

- ./rail/personalizeRail.js

- ./rail/personalizeRails.js

- ./rail/personalizeStore.js

- ./rail/railColors.js

- ./rail/recipes.js

- ./rail/usePersonalizableDemo.ts

- ./rail/usePersonalizeRails.ts

- ./registry/tokenSchema.ts

