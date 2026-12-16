# NEXT_ACTION — where to resume

Branches: OpenHiggsBolt `claude/focused-dirac-7mj9ta` @ 0142ef40 (pushed); remix-new-editor `claude/focused-dirac-7mj9ta` @ 42081c69c (the Asset-usage fix is in the working tree until the browser run finishes, then committed).

## Done this session, in the directive's numbered order
- Section 5, category 1 (website discovery): worker suite 317 passed locally; quick/deep/complete depth modes proven by `tests/test_depth_modes.py` (each deeper mode returns strictly more). Live JS-site rendering still needs the redeployed worker.
- Section 5, category 8 (assignment): real-browser check now presses "Product" on a layout with no product slot. **Found and fixed a real defect: the button did nothing** (`guided/AssetUsagePanel.tsx`). It now adds the picture as its own layer (existing `addImageLayer`) and Remove takes it off; 2 tests per repo, browser check proves the layer changes.
- Design preview/export parity, Advanced Editing browser run, browser check ported to remix-new-editor (26+ checks, 0 page errors).

## Parity status (measured with `node scripts/personalization-drift.mjs`, identical in both repos)
- Identical files: 555. Differing: 123. Lines only in remix-new-editor 2,639; only in OpenHiggsBolt 1,660. Hunks: 213 pure additions from remix, 61 from OpenHiggsBolt, 630 where both edited the same place. Whole files only in remix-new-editor 23, only in OpenHiggsBolt 43.
- DONE (both repos, pushed): on-device engine behind one adapter (`localAI/mlModules.ts`), Sharpen 2x, Trace to SVG (`imagetracerjs`), the analysis library (`intelligence/`, `tesseract.js` added with a frozen lockfile), audio DSP adapter, layout-quality panel and its helpers, video timing/cutout fixes merged both ways. OpenHiggsBolt: `tsc --noEmit` exit 0; modal suite 391 files, 4,361 passed, 2 skipped (need an upstream clone). remix-new-editor: matching engine run in real Chromium.
- Real runs: CLIP photo model 13/13 (`evidence/photo-model-real-run.json`); on-device engine in both repos (`evidence/local-ai-engine-run.json`).

## NOT done, and why (do not mark these complete)
1. Mechanical merge of the three big files is unsafe: applying remix-new-editor's pure additions to `DemoPersonalizeProvider.tsx` gave 164 type errors, and to `PersonalizationModal.tsx` broke its JSX. The additions depend on declarations in the 630 both-edited hunks. These three files (`DemoPersonalizeProvider.tsx`, `PersonalizationModal.tsx`, `preview/PersonalizationPlayer.tsx`) need a hunk-by-hunk hand merge, with a type-check after each hunk. Nothing from that attempt is committed.
2. 15 remix-only files are not ported because nothing in OpenHiggsBolt would call them yet (Google Maps/CSV finder tools, import-download, captions bridge, focus backdrop). Porting them unwired would only lower the drift number. Three also fail to compile here (`captions/captionTranslate.ts` needs caption variants, `preview/webStill.ts` needs library overlays and a render slot, `guided/FixCenter.tsx` needs video focus settings), so they follow the merge in item 1.
3. The speech-mix chain (`useSpokenLine`, `useMixSpeech`, `DubFromMix`, `LipSyncFromMix`, `runNotice`) depends on remix-new-editor app code that OpenHiggsBolt does not have (`lib/editor/agent/audioGen`, `smartSpeechModal`, `apiKeyManager`, `lib/notifications`). OpenHiggsBolt's own local-speech panel and Dub/Lip-sync panels cover the same job; a port needs a decision, not a copy.
4. Smart Tools (`guided/SmartTools.tsx`, 1,367 lines) additionally needs the Silero voice detector and several provider/modal fields. Not started.
5. OpenHiggsBolt-only pieces for remix-new-editor (`localAI/runtime/*`, `transcribe.ts`, `soundLibrary.ts`, `useCutoutWarmup.ts`, `maskFile.ts`) not ported yet.

### Merged feature by feature into the shared provider (each type-checked and tested before commit)
- Business facts: address, opening hours and rating from the finder reach the form, the video prompt and a details card (`businessProof`, `FinderEnhancements`, `finderPalette`; 22 tests).
- Finder: optional Google Maps details, CSV import, all social links and hours from the server route, newer opening-hours and site-signal logic (`finderEnhancement`; 10 tests; server suites 377 passed).
- Import: signed-out visitors keep downloaded images in the tab with no sign-in error; the best new product picture lands on an empty product layer (`importDownload`, `assignImported`; 14 tests).
- Saved client library: fixed a data-loss bug. OpenHiggsBolt wrote the whole job over the selected client's saved library, so opening the modal emptied saved logos and picking another client copied assets between clients. The new test fails on the old code and passes now.
- Method that works: take one feature at a time, copy its standalone files, port its provider hunks by hand, run `tsc` (about 2 minutes) and the related tests, then commit.

### Finding from the first hand-merge attempt (viewer cluster)
- The remix-new-editor player (`preview/PersonalizationPlayer.tsx`, `ViewerAdjustPanel.tsx`, `webStill.ts`, `viewerAdjustStore.ts`, `libraryAnimations.ts` additions) is a different viewer from OpenHiggsBolt's, not a superset. OpenHiggsBolt keeps its picture/zoom panel behind a toggle and portals it into a host element (`panelHost` in `viewerMirror.tsx`, used by `BeforeAfterPreview.tsx`). remix-new-editor builds the panel into an advanced transport bar (frame stepping, section loop, capture frame, GIF, pop-out, mini player).
- The capture and GIF features call `renderStill` in the editor's `exportClient.js`. OpenHiggsBolt reaches the editor only through `apps/video-outreach/src/lib/editor/...` (alias `@vo`), whose `exportClient.js` has no `renderStill`. Porting capture/GIF means changing code under `apps/video-outreach`, which this work was told not to touch. Merging only the pure additions made 11 modal test files fail to load, so I reverted them; nothing was committed.
- You asked that the old design be enhanced, not replaced. Replacing OpenHiggsBolt's viewer with remix-new-editor's would swap its panel layout. Decision needed: (a) keep OpenHiggsBolt's viewer and port only the features that need no renderer change (frame stepping, section loop, media keys, mini player), or (b) leave the viewers different and record that as an intended difference.

### Next actionable steps (in this order)
1. Hand-merge the three big files, hunk by hunk, running `npx tsc --noEmit` (about 2 minutes) after each group.
2. Then wire and port the remix-only finder, import and focus files that the merge makes callable; delete any that stay unused.
3. Smart Tools, only after item 1 and a decision on the voice detector.
4. Re-run both browser checks, both suites, `next build`/`npm run build`.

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

