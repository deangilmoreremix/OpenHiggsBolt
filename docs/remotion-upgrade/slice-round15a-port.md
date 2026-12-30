# Round 15a ported from remix-new-editor (commit range 3b6b688a7..e28103895)

Ported (src only): bidi/audio fixes (`businessLayout.ts`, `OutlineStrokeUnderlay.tsx`, `MotionText.tsx`, `webStill.ts`); masonry rich cards and `roundedCardCanvas.ts`; matrix-rain glow; stage text snap and rotated stage snap (`pixelAlign.ts`, `useExportLocalSnap.ts`); blinds flat bands (`BlindsTransitionExport.tsx`); `textShadowAlpha.ts` wrapped around `renderMediaOnWeb` in `webExport.ts`; bgTileBlink (`blinkSingleTile`, `positionFractions`); `renderCompatFinal24.js` (camcorder-hud and neon-flicker fixes) hooked in `renderCompat.js` / `renderCompatFinal20.js`; all new and changed tests.

`src/data/libraryAnimationVerification.json`: 660 verified, 5 weak (hw-path-text, instagram-follow, tiktok-follow, mg:ss-step-list, stop-motion-cadence), 0 fail. camcorder-hud and rui:neon-flicker-text moved to verified. The weak reasons for the five are generic placeholders written here, not measured.

Path map: personalization -> `src/shared/personalization/`; remotion lib -> `apps/video-outreach/src/lib/editor/remotion/`.

Skipped: harness scripts, evidence, matrix files, askKb, package.json.
