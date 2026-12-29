# Round 15b ported from remix-new-editor (commit range e28103895..d5beda843)

Ported (src only): dashed and dotted borders (`dashedBorderCanvas.ts`), clip-path canvas (`clipPathCanvas.ts`), tiled and layered gradients, child blend, card-space and stage snapping in `MasonryCardsCanvasExport.tsx`, `richCardCanvas.ts`, `shatterCanvas.ts` (px gradient stops), `MasonryGallery.tsx` optional `cardStyle` (starfield upstream integrity hash re-pinned as in the remix test), and the new and changed tests.

`src/data/libraryAnimationVerification.json`: copied from the remix file, so the five weak ids carry the real measured notes. 660 verified, 5 weak, 0 fail.

Hand-merged: `shatterCanvas.ts` (the `s` regex flag replaced with `[\s\S]`).

Path map: personalization -> `src/shared/personalization/`.
