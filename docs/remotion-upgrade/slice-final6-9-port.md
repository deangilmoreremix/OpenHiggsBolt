# Slices final6 to final9 ported from remix-new-editor (commit range 0e5ae22e9..546ad2901)

Source write-ups (remix-new-editor, docs/remotion-upgrade/): slice-final6.md, slice-final7.md, slice-final8.md, slice-final9.md.

- final6: justified mixed-direction SVG stroke, lift on mixed stagger units, end-card cross-dissolve correction.
- final7: mg / rui / tpl library render-compat fixes (`renderCompat.js`, `BlockClip.jsx`).
- final8: HyperFrames compat fixes and the STABLE harness skip.
- final9: blur / travel strokes on mixed stagger units, word-edge punctuation, exact end-card ghost detection (`endCardLogoDelay`, `guided/endCardGhostProbe.tsx`), `breakParts` / `BidiContext` in `OutlineStrokeUnderlay`.
- Library verification data (`src/data/libraryAnimationVerification.json`): 630 pass / 35 weak / 0 fail.

`endCardLogoDelay` is optional on the preview settings (absent = 0, clamped 0 to 12 on load). Harness scripts, evidence and videos were not ported.
