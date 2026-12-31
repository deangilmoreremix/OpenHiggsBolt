# Round 19b: port of remix dfcb8d33b..da8e0c3d9 (src only)

Ported with `git apply` over the path map (src/features/personalization/shared/personalization -> src/shared/personalization): dashedBorderCanvas.ts (thinDashStarts, round dots, snapping), preview/shapes.ts, shapeExtras.ts (charts: series, autoScale, axis, badge), ShapesLayer.tsx, overlayItems.ts, placement/buildInput.ts, PersonalizationComposition.tsx (main-picture mask wrapper), ShapesPanel.tsx, MotionText.tsx (Hebrew digit-unit per-character ltr spans) and the tests (shapesFinal55Charts/Mask/Panel, shapesFinal51Panel, shapesPhase11, exporterParity, dashedBorderCanvas).

Hand-merged: PersonalizationComposition.tsx hunk 3 (`maskMain(renderBackground())`, the surrounding line had moved).

SKIPPED
- `_upstream/social-reel/SocialReel.tsx` (grapheme monogram) and its pin in starfieldUpstreamIntegrity.test.tsx: brief says skip. Its test case in graphemeUnits.test.tsx (and the `Sequence` mock it needed) was dropped with it. No other upstream file changed, so no pin was re-pinned; dashedBorderCanvas.ts is not pinned. The pin test passes.
- Nothing under apps/video-outreach (the older copy), askKb, package.json, harness/evidence of the source branch.

Port-side fix (shared defect, not in the source commit): `ShapesLayer.tsx` chart SVG pad now includes the largest label font, because the axis "0" is centred on the baseline and the web renderer clips an SVG to its box (export cut the lower half of the "0"). Measured hot px 379 -> 0 on `chart-multi`.

## Real Chromium (hb harness, port 5544, preview Player screenshot vs ffmpeg-decoded MP4 frame, 1920x1080)
Cases `r19b` in `harness/hb/cases.mjs`; evidence in `evidence/round19b/`.
| Case | hot px | libverify mismatch |
|---|---|---|
| shapes grid (20 kinds incl. bar/line/donut charts, badge) t60 | 6 | 23 |
| shapes grid t20 | 0 | 0 |
| main-picture mask (star over flat picture) | 0 | 0 |
| multi-series bar + line chart + ribbon badge, axis, legend (after the pad fix) | 0 | 896 |
| Hebrew digit units, slide-up, frame 12 (mid entrance) | 0 | 0 |
| Hebrew digit units, frame 60 | 0 | 0 |
| dotted/dashed masonry cards (`hb/dotted.html`, Player vs `renderStillOnWeb` PNG, 960x540; no template has a dotted border, so cardStyle on rve-masonry-gallery) dot-6 / dot-3 / dash-5 | 45 / 300 / 0 | 1365 / 39 / 0 |

Notes: the chart mismatch is 1-2 px seams between touching grouped bars (fractional x; export blends the seam). The dotted cards match in dot size, spacing and phase along straight sides; some cards' border row sits 1 px lower in the export (card box snap), which is where the hot pixels are. The dotted check is a still, not an MP4 frame. Not fixed.

## Tests
See the commit message / final report for counts. Unhandled error: see the final report.
