# Round 19: parity gaps earlier ports skipped (remix-new-editor -> OpenHiggsBolt)

Most of the gap list was already closed by commit ed2642176 ("Close phase-2 parity gaps"). This round re-checked each item against remix-new-editor and ported what was left.

| Item | State | Detail |
|---|---|---|
| (a) contrast helper, scrim floor | already present | remix has no `intelligence/a11y.ts`; the helper is `preview/placement/a11y.ts`, identical here except one unused import. `preview/scrim.ts` (`SCRIM_MIN`) and its tests are byte-identical. Nothing to port. |
| (b) unresolved `{{token}}` warning | render panel already present; approval step ported | `AdvancedRenderPanel` had the gate. Added the same gate to `guided/StepPreviewApprove.tsx` (Approve disabled with a title and a `guided-token-blocked` note; export/extra formats blocked; the "render is blocked" layout message now keys on `quality.report.blocksExport` so it no longer fires for tokens). Uses the local `guided/rawTokens.ts`. New test `guided/__tests__/approveTokenGate.test.tsx` (approval half of remix `tokenGate.test.tsx`). `TokenFixer` (SmartTools) not ported: SmartTools is a large bundle of analysers not present here. |
| (c) still capture | already present | `preview/webStill.ts` + still export in `ExportSettingsPanel`. Remix's extra `applyViewerAdjustments` option depends on (f), so it stays out. |
| (d) `public/hyperframes/thumbs` | ported | 284 missing thumbnails copied (3.5 MB total for 467 files; 183 were already here). |
| (e) caption studio line limit | layout already identical; two gaps ported | `apps/video-outreach/src/lib/captionStudio/layout.js` is identical to remix. Ported `useFitFonts` in `preview/CaptionsLayer.tsx` (delayRender until the fit font is loaded, so a line-limited plain caption is measured with the real font in the export), the `captionFonts.js` face-flush fix and the `ask` option of `ensureModelConsent` in `transcribeClient.js` (copied verbatim). |
| (f) `viewerOverride` | NOT ported | Not self-contained: remix threads it through `PersonalizationComposition` (picture css on the video layer, cover strip, caption overrides), `CaptionsLayer`, `PersonalizationPlayer` (about 600 diff lines: remember-prefs, caption controls, included-in-export), a rewritten `ViewerAdjustPanel` (198 diff lines), `viewerMirror`, `viewerAdjustStore`, `DemoPersonalizeProvider` (export of included adjustments), `webExport`/`gifExport`/`webStill`. Porting only the pure helper would leave unwired dead code. This repo's player has its own CSS-filter Improve Picture panel; a faithful port needs its own slice. |

Also still out (not in the list, reasons): the remix `social` module, the full Caption Studio modal/engines (`modal.js`, `engines.js`, `burn.js`; they need the Whisper download infrastructure), `FocusBackdrop`/`focusTrack`/`subjectDetect` (subject tracking), `imageUpscale`/`logoVectorize` (extra dependencies/AI-adjacent), `intelligence/*` (preflight, ocr, scene detection, smart tools).

## Verification
- Real Chromium (hb harness, case set `r19` in `hb/cases.mjs`): plain caption with `maxLines` 1 and 2, 16:9 and 9:16, Player screenshot vs decoded MP4 frame: hot px 0/0/0/0, libverify mismatch 0/0/0/0; ink differs between 1 and 2 lines (27514 vs 60673 at 16:9), so the limit applies in the export. Evidence in `evidence/round19/`.
- Tests, tsc, eslint: see the commit message / final report.
