# Slices final17 to final19 ported from remix-new-editor (commit range 20690e4d8..f7480b889)

- final17: new `renderCompatFinal17.js` (hooked from `renderCompatFinal14.js`) and its jsdom test: frosted backdrop clip fix, goo bake, object-position, mask+overflow bake, tabular cell punctuation.
- final18: full UAX #9 `resolveLevels`, `neutralizeBidiOverrides` and math mirrors in `OutlineStrokeUnderlay.tsx`; `calt 0` on bracket-touching-capital words in `StudioCaptionLine.tsx`; `CaptionsLayer.tsx` and `PersonalizationComposition.tsx` changes; new `bidiLevels.test.ts`.
- final19: per-line runs and fragment window snapping in `shatterCanvas.ts`, `ShatterCanvasExport.tsx`, `ShatterReveal.tsx` edits (pin in `starfieldUpstreamIntegrity.test.tsx` matches this repo's file), `CreditsRoll.tsx` edge-fade DOM order, tests.
- Library verification data: 659 pass / 6 weak / 0 fail.

Not ported: package.json, harness scripts, evidence, videos, docs and matrix files.
