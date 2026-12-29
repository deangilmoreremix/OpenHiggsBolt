# Port of slices final1, final2 and final3

Source: remix-new-editor, commits ad9cb22c7, b68a6fd8a (final1), 8ee0fec00, 5f3be4e85 (final2), 85b5a3dd0 (final3). Applied as path-rewritten patches (`src/features/personalization/shared/personalization` to `src/shared/personalization`, `src/lib/editor` and `src/cinegen` under `apps/video-outreach/src`).

## Ported
- final1: `preview/audioClock.ts` and the `useAudioLead` hook in `PersonalizationComposition.tsx`; mixed-direction true stroke (`OutlineStrokeUnderlay`, `MotionText`); per-unit gradient for gradient plus character stagger (`unitGradient.ts`); Look > Stylize (RGB split, scanlines, pixelate): `LookSettings.stylize`, `normalizeLook` in `effects.ts`, `LookPanel`, `lookStyleEffects.ts`, preview and export; tests.
- final2: SVG pictures rasterised at 3072 px (`webExport.ts`); `rve-rotating-carousel` export-only paint order (and re-pinned hash in `starfieldUpstreamIntegrity.test.tsx`); `renderCompat.js`, `codeLayer.jsx`, `RemotionUiClip.jsx` fixes; `src/data/libraryAnimationVerification.json`; dangling `mg:` image id placeholder (`mg-templates.ts` plus test).
- final3: `designCollisionFix.ts` (joint moves), `designCollision.ts` (end card occlusion), `layoutQa.ts`, `useDesignCollisions.ts`, `LayoutQualityPanel.tsx`, `data-pz-end-card` in `PersonalizationComposition.tsx`; tests.

## Skipped
- Harness scripts, evidence images and the slice reports (not product code).
- `docs/remotion-upgrade/LIBRARY_ANIMATION_VERIFICATION.*` and `BROWSER_RENDERER_COMPAT.md` (generated evidence, not present here).
- Measurements quoted in the source reports (Chromium parity numbers) were not re-measured here.
