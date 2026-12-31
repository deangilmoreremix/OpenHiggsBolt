# Round 11 ported from remix-new-editor (commit range f7480b889..4df2222f3)

- final20: new `renderCompatFinal20.js` (hooked from `renderCompatFinal14.js`, plus two `setMask` call sites in `renderCompat.js`) and its jsdom test.
- final21: `OutlineStrokeUnderlay.tsx` forced-direction runs in on-screen order, LRO joining chain, `open` carry across wrapped lines, `realRuns` carry, `openAtLines`; `CaptionsLayer.tsx` and `PersonalizationComposition.tsx` call sites (the old `neutralizeBidiOverrides` step in `CaptionsLayer.tsx` is dropped); bidi tests.
- final22: social-reel and rve-title-split wide-frame export fixes; `TitleSplit.tsx` re-pinned in `starfieldUpstreamIntegrity.test.tsx`.
- final24: animated WebP export (`webpAnim.ts`, `exportPrefs.ts`, `gifExport.ts`, `webExport.ts`, `ExportSettingsPanel.tsx`, `DemoPersonalizeProvider.tsx`).
- parity3: 2D transitions `flip-2d` and `cube-2d` (`sceneTransition.ts`, `SceneTransition.tsx`) and tests.
- Library verification data: 661 verified / 4 weak / 0 fail.

Not ported: package.json, harness scripts, evidence, videos, docs and matrix files, askKb docs.
