# NEXT_ACTION — where to resume

Branches: OpenHiggsBolt `claude/focused-dirac-7mj9ta` @ 0142ef40 (pushed); remix-new-editor `claude/focused-dirac-7mj9ta` @ 42081c69c (the Asset-usage fix is in the working tree until the browser run finishes, then committed).

## Latest round (footage inside the video, preview-vs-export, build)
- Discovered business footage can be placed as a picture-in-picture, a window or a full-frame cut-in (`preview/clipLayers.ts`, `ClipLayers.tsx`, `guided/ClipsPanel.tsx`), with a Background footage filter and a Media Capabilities decode note. Proven by `scripts/check-footage-export.mts`: real MP4 exports in headless Chromium, 17 checks, 0 failed, in both repos (PM-02-20 is now export-verified).
- `scripts/check-preview-vs-export.mts` compares the browser preview with the exported frame. It found a real mismatch (a cut-in dimmed in the export only: grey difference 23), fixed by giving a cut-in no z-index of its own; four frames now differ by under 2.1 grey levels and at most 0.02% of pixels, in both repos (PM-15-19 evidence extended).
- Checks: OpenHiggsBolt `tsc --noEmit` exit 0 and `next build` exit 0; remix-new-editor eslint 0 errors, `npm run build` exit 0, `npm run check:docs` up to date, personalization suite 546 files / 5,631 passed / 10 skipped.

## Done this session, in the directive's numbered order
- Section 5, category 1 (website discovery): worker suite 317 passed locally; quick/deep/complete depth modes proven by `tests/test_depth_modes.py` (each deeper mode returns strictly more). Live JS-site rendering still needs the redeployed worker.
- Section 5, category 8 (assignment): real-browser check now presses "Product" on a layout with no product slot. **Found and fixed a real defect: the button did nothing** (`guided/AssetUsagePanel.tsx`). It now adds the picture as its own layer (existing `addImageLayer`) and Remove takes it off; 2 tests per repo, browser check proves the layer changes.
- Design preview/export parity, Advanced Editing browser run, browser check ported to remix-new-editor (26+ checks, 0 page errors).

## Parity status (measured with `node scripts/personalization-drift.mjs`, identical in both repos)
- Identical files: 555. Differing: 123. Lines only in remix-new-editor 2,639; only in OpenHiggsBolt 1,660. Hunks: 213 pure additions from remix, 61 from OpenHiggsBolt, 630 where both edited the same place. Whole files only in remix-new-editor 23, only in OpenHiggsBolt 43.
- DONE (both repos, pushed): on-device engine behind one adapter (`localAI/mlModules.ts`), Sharpen 2x, Trace to SVG (`imagetracerjs`), the analysis library (`intelligence/`, `tesseract.js` added with a frozen lockfile), audio DSP adapter, layout-quality panel and its helpers, video timing/cutout fixes merged both ways. OpenHiggsBolt: `tsc --noEmit` exit 0; modal suite 391 files, 4,361 passed, 2 skipped (need an upstream clone). remix-new-editor: matching engine run in real Chromium.
- Real runs: CLIP photo model 13/13 (`evidence/photo-model-real-run.json`); on-device engine in both repos (`evidence/local-ai-engine-run.json`).

## Slices 1-4 of the parity plan are done (OpenHiggsBolt, pushed; `tsc` exit 0, full modal suite 406 files, 4,488 passed at the last run)
- Slice 1 (provider): audio-track limit and session epoch, focus-track retarget when the shape changes.
- Slice 2 (`PersonalizationModal.tsx`): the feature hunks (finder filters, CSV import, business details card, enhancement note), the stale-lookup guard on selecting a business.
- Slice 3 (viewer, option a): OpenHiggsBolt's player keeps its layout and picture/zoom toggle and gains a Frame tools toggle (frame stepping, loop section) plus keyboard and media keys. Capture frame, GIF and pop-out are NOT ported: they need `renderStill` in the video-outreach export client, which is not to be edited.
- Slice 4 (remix-only files): FixCenter (one-click fixes), the raw-`{{placeholder}}` approval gate, caption translation (with variants in saved caption settings), FocusBackdrop (the renderer now draws the subject-following crop, trim and speed aware; before this, Fix cropping wrote a focus track nothing drew), and SmartTools with its panels mounted in Find business, Your video, Personalize, Preview and approve and Advanced Editing, plus the safe-zone overlay.

## Intentional differences and not ported (do not mark these complete)
Ported since the last ledger (OpenHiggsBolt, pushed, tsc exit 0, next build exit 0, real-browser check 54 ok / 0 page errors): "Speak this script" (puts the text into the spoken-line box; nothing is spoken until Preview speech), "Send to social publishing" (hands the finished video to the existing publisher), the Silero speech check on pauses (model downloaded only after consent), the speech-in-the-mix dubbing and lip-sync panels (`useMixSpeech`, `DubFromMix`, `LipSyncFromMix`, `lipSyncMixStyle`, `lipSyncWindow`), viewer Capture frame / Copy frame / Make GIF / Pop out / Mini player, and the Free Photo Editor (`components/photo-editor`, `lib/freeImageEdit`, plus `ag-psd`, `exifr`, `utif`).
Still different on purpose:
1. Capture frame refuses a frame that has library-animation overlays (OpenHiggsBolt's editor client has no `renderStill`; adding it means changing `apps/video-outreach`, which is out of scope).
2. `useSpokenLine`, `runNotice` and RNE's Smart Speech pop-up are not ported; OpenHiggsBolt keeps its own spoken-line box and panel.
3. `captions/capiteStyles.ts` and `captions/captionStudioBridge.ts` are not used by anything in remix-new-editor either.
4. The transcript-editor A/B compare tests are not ported.
5. Hunks of `PersonalizationModal.tsx` / `DemoPersonalizeProvider.tsx` left unmerged on purpose: branding, theme colours, run notices, share link, the brand-box collapse design change.
6. Slice 5 needed no port: each OpenHiggsBolt-only file (`audio/soundLibrary.ts`, `localAI/transcribe.ts`, `backgroundRemoval/useCutoutWarmup.ts`, `localAI/runtime/*`) is OpenHiggsBolt's stand-in for something remix-new-editor already gets from its own app code, and `maskFile.ts` is only mentioned in comments.

## Slice 6 and 7 results (measured this session)
- Both base branches were merged into both work branches with no conflicts (OpenHiggsBolt `main`, remix-new-editor `develop`); the earlier PRs (OpenHiggsBolt #339, remix-new-editor #502) are merged. No new PR has been opened.
- OpenHiggsBolt: `tsc --noEmit` exit 0; full modal suite 406 files, 4,488 passed and 1 failed at that run (a "no Frames tab" test that my viewer button's label collided with; fixed by labelling it "Frame tools", re-run green); `next build` exit 0 after fixing a real regression (below).
- remix-new-editor: `npm run lint` exit 0 (0 errors, 185 warnings, `check:docs` and `docs:studios` up to date), `npm run build` exit 0.
- Real browser (headless Chromium, fixture business, generated clip): OpenHiggsBolt 39 checks, 0 page errors (new: fixes panel, final checks, frame tools stepping, video check, follow-the-subject, free content); remix-new-editor 30 checks, 0 page errors. The OpenHiggsBolt page had been stale (its built folder predates the port), so the first run of the new checks failed for that reason, not the code; `bash scripts/build-modal-browser-check.sh` rebuilds it.
- Real export: `scripts/check-personalized-export.mjs` now also exports a 9:16 video from a 4:3 clip with the crop anchored left, right and moving; same-instant frames differ by 76/255 between anchors and the moving crop follows its track. Brand font, accent colour and speech audio checks still pass. Fixture business, not a customer export.
- Regression found and fixed: `localAI/ml/kokoro.worker.js` (copied in the on-device engine port) imported the ONNX runtime by a nested npm path with Vite-only `?url` imports, so `next build` failed under pnpm/webpack. It now uses `new URL(..., import.meta.url)` on the repo's own `@huggingface/transformers`; both runtime files are emitted into `.next/static/media`. This was on the unmerged branch only.
- Docs: `docs/features/personalization/review-tools-and-viewer-extras.md`, one manifest entry (unit-tested, with the exact limits), matrix row, regenerated indexes; tracker unchanged and valid (the ported extras are not among its 431 rows).

## Still open (needs you, or not done)
- Beam redeploy of the worker, then the live checks, the 30- and 100-business campaigns, two real accounts for cross-device and cross-account checks, and live dubbing/lip-sync (paid). All unchanged from before.
- Not run: caption translation in a real browser; any customer video; the live app.
- Not ported: see "Intentional differences and not ported" above (the five on-purpose differences only).
- The skipped tests (OpenHiggsBolt 2, remix-new-editor 10) are unchanged from the earlier review.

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

