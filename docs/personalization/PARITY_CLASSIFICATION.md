# Parity classification — what is shared product and what is app-specific

Checked against both trees (non-test files under `src/shared/personalization` and `src/features/personalization/shared/personalization`). 69 files exist only in remix-new-editor (6,039 lines), 36 only in OpenHiggsBolt.

## remix-new-editor only — why each group has not been copied
| Group | Files | What it depends on | Status |
|---|---|---|---|
| On-device models: `localAI/engine.ts`, `useLocalAI.ts`, `preview/imageUpscale.ts`, `guided/LocalAINotice.tsx` | 4 | `src/lib/editor/ml/*` and `src/lib/editor/remotion/*` (the Timeline Editor's own modules; OpenHiggsBolt has no `src/lib/editor`) | Needs those editor modules ported first, or an engine written over OpenHiggsBolt's own `localAI/runtime`. Not a file copy. |
| Logo trace: `preview/logoVectorize.ts`, `imagetracerjs.d.ts` | 2 | npm package `imagetracerjs`, in remix-new-editor's `package.json` only | Dependency blocker: adding it to OpenHiggsBolt's `package.json` without updating its lock file would break the frozen install; needs `pnpm add imagetracerjs` where installs work. |
| Analysis library: `intelligence/*` (35 files: image/audio/video/text/OCR analysis, safe zones, smart crop, scene detect, preflight, thumbnails) | 35 | Mostly pure; a few use `lib/editor`. Wired through `guided/SmartTools.tsx` and `FixCenter.tsx`, which `StepPersonalize`, `StepChooseVideo` and `OverlayEditor` mount | Port is a merge into three step files plus provider fields, with their tests; not started. |
| Mix dubbing / lip-sync: `DubFromMix`, `LipSyncFromMix`, `lipSync*`, `useMixSpeech`, `useSpokenLine` | 6 | `useSpokenLine` uses `lib/editor` | Same. |
| Finder / capture: `FinderEnhancements`, `finderEnhancement`, `finderPalette`, `businessProof`, `captions/capite*`, `captionStudioBridge`, `captionTranslate`, `assignImported`, `importDownload`, `runNotice` | 12 | Capture-studio and Finder code that lives in remix-new-editor | Needs a per-file decision. |
| Preview extras: `FocusBackdrop`, `focusTrack`, `viewerOverride`, `viewerAdjustStore`, `webStill`, `placement/a11y`, `placement/subjectDetect` | 7 | Pure or editor-based | Merge into `PersonalizationComposition`; not started. |

## OpenHiggsBolt only
`rail/*`, `practice/*`, `lazyModal.tsx`, `emailProviders.json`, `registry/tokenSchema.ts` are Go-app specific (rail, practice mode, lazy mount): keep. `localAI/runtime/*`, `localAI/transcribe.ts`, `localAI/kv.ts`, `audio/soundLibrary.ts`, `backgroundRemoval/useCutoutWarmup.ts`, `preview/cutout/maskFile.ts` are shared-product candidates for remix-new-editor, which has its own audio route; not compared yet.

## Already shared and now identical in behaviour
`AssetUsagePanel` Product/Service fix (both repos, each keeping its own version of the file), design `InlinePerspective`, translation quality check, the browser check.
