# Port of slices final4 and final5 (from remix-new-editor)

Source branch claude/remotion-upgrade-phase2-179740952425031, commits 3a7568a48 (final4) and 05c639d31 (final5). Paths mapped: `src/features/personalization/shared/personalization` to `src/shared/personalization`, `src/lib/editor/remotion` to `apps/video-outreach/src/lib/editor/remotion`.

## Ported
- final4: mixed-direction stagger stroke (OutlineStrokeUnderlay, MotionText, PersonalizationComposition), gradient descender overflow (textTypography, unitGradient), end-card fade-window detector (designCollision), SevereExportWarning shared by Step 4 and AdvancedRenderPanel, plus their tests.
- final5: renderCompat.js and BlockClip.jsx (foreignObject, svg style inlining, box-shadow spread, sized tiles, swarm picture, per-frame hf compat, visibility fix), shatter-reveal text-shadow change with pinned hash, src/data/libraryAnimationVerification.json (603/62/0).

## Skipped
- Docs, harness and evidence files of both slices.
- AdvancedRenderPanel.tsx: one import hunk did not apply (import lines differ); the import was added by hand.
- renderCompat.test.js svg-style test: last assertion relaxed (jsdom 29 inlines the default fill; source used jsdom 27).
