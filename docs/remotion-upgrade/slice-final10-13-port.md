# Slices final10 to final13 ported from remix-new-editor (commit range 546ad2901..4ec43ef8d)

Source write-ups (remix-new-editor, docs/remotion-upgrade/): slice-final10.md to slice-final13.md.

- final10: exporter blur fold (`foldBlurPx`, `BlurGroupMark`, no block filter on stagger text), BD16 bracket pairing and N0-N2 mirroring for exported RTL text, digit letter-spacing and calt hyphen fixes, `exporterParity.test.tsx`.
- final11: docs only, nothing ported.
- final12: `renderCompat.js` (SVG clip-path url bake, calc() gradient stops, linear mask bake, viewBox-only svg masks, tabular-nums cells).
- final13: new `renderCompatFinal13.js`, one-line hook in `BlockClip.jsx`, small hunks in `renderCompat.js`.
- Library verification data (`src/data/libraryAnimationVerification.json`): 650 pass / 15 weak / 0 fail.

All product hunks applied without conflicts. Harness scripts, evidence and videos were not ported.
