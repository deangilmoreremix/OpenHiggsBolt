# Slice hbverify: the four remaining-limit fixes, run in real Chromium against OpenHiggsBolt's own source

Chromium 158 (`/opt/pw-browsers/chromium`, software raster), vite on :5181 (`harness/vite.hbv.config.mjs`, serves `src/shared/personalization` of this repo; the real `DemoPersonalizeProvider` needs next/navigation, auth and the API, so `harness/hbv/DemoStub.tsx` stands in for it; everything else is production code). Non-local requests aborted. No source file was changed: every check passed, no defect was found in the ported code. Evidence: `evidence/hbverify/`.

## 1. Stage vs Step 4 vs export headline (`hbv/stage.mjs`)
Project: 3-line headline ("Fast, friendly repairs / Call us today / Book this week"), weight 900, italic, paragraph spacing 0.8, y 0.88. Stage = production `OverlayEditor` (poster stage); Step 4 = production `Player` + `PersonalizationComposition`; export = `exportPersonalizedVideo` MP4, frame 30 decoded with ffmpeg, line pitch from the ink of the first letters (F, C, B).
| aspect | stage font (comp px) | Step 4 font | stage line pitch | Step 4 pitch | export pitch (ink tops / bottoms) |
|---|---|---|---|---|---|
| 16:9 (1920x1080) | 26.95 | 26.95 | 50.65 | 50.66 | 51, 50 / 51, 50 |
| 9:16 (1080x1920) | 47.60 | 47.60 | 89.45 | 89.47 | 88, 91 / 89, 90 |
| 1:1 (1080x1080) | 26.95 | 26.95 | 50.63 | 50.66 | 51, 50 / 51, 50 |
Before the fix (same harness with the pre-31ed1bc7c `overlayGeometry.ts`, `OverlayEditor.tsx`, `useLayoutQuality.ts` swapped in, then restored): stage 29.70 / 52.80 / 29.70, pitch 55.75 / 99.25 / 55.79 (`evidence/hbverify/stage-before/`). The export pitch is integer ink rows (+-1 px).
Measurement note: the stage has a 1 px border; the editor's factor is `clientWidth / comp width`. Measured against the border box the stage showed 26.84 (the same 0.1 px "unexplained" gap as in the remix report); measured against the content box it is exactly 26.95. That gap was a measurement artefact, not a defect, so the same line in remix `slice-stage.md` can be dropped.

## 2. Volume duck stall test (`hbv/duck.mjs`, AudioWorklet tap on the audio thread, 440 Hz music, silent voiceover at 4 s for 2 s, `audioDuck {level 0.3, attack 0.5, release 0.8}`)
| case | stall | worst drop per 50 ms | bins on ramp (smooth 10) | time held low (smooth 2.0 s) |
|---|---|---|---|---|
| legacy (`__PZ_LEGACY_LIVE_AUDIO__`) | 0 ms | -0.090 | 10 | 2.08 s |
| legacy | 600 ms | -0.207 | 18 | 1.65 s |
| legacy | 1500 ms | -0.275 | 33 | 0.80 s |
| envelope (default) | 0 ms | -0.075 | 9 | 2.02 s |
| envelope | 600 ms | -0.075 | 9 | 2.02 s |
| envelope | 1500 ms | -0.075 | 9 | 2.02 s |
Transport (envelope, 600 ms stall): paused max RMS 0.0000, resumed mean RMS 0.0442 (= steady level), no silent 10 ms bin after a seek while playing.

## 3. Codecs from saved prefs (`hbv/prefsmatrix.mjs`, `probefiles.py`, `alphacheck.py`; normalize -> `resolveExportOptions` -> `exportPersonalizedVideo`)
Capability detection (`capability-matrix.json`, `support-probe.json`): MP4 h264/vp8/vp9/av1; WebM vp8/vp9/av1; MKV and MOV h264/vp8/vp9/av1; no h265 anywhere (`probeWebExportSupport().codecs.h265.ok=false`, reason text shown).
| prefs | file | codec / pix_fmt | size | full ffmpeg decode |
|---|---|---|---|---|
| auto | mp4 | h264 / yuvj420p | 1920x1080 5.01 s | clean |
| mp4 | mp4 | h264 / yuvj420p | 1920x1080 | clean |
| mkv + av1 | mkv | av1 / yuv420p | 1920x1080 5.02 s | clean |
| webm + transparent | webm | vp9 / yuv420p, alpha_mode=1 | 1920x1080 | clean; over magenta: 80% transparent, alpha_max 255 |
| mkv + transparent | mkv | vp9 / yuv420p, alpha_mode=1 | 1920x1080 | clean; same alpha result |
| mov | mov | h264 | 1920x1080 | clean |
| mp4 720p 2500 kbps | mp4 | h264 | 1280x720 | clean (123 kbps on a near-static project) |
HEVC pref stops with the compatibility message (no file). Transparent with MP4 is ignored by `resolveExportOptions` (opaque H.264 MP4, by design, same as remix); a stored H.264+WebM pair normalizes to MP4.

## 4. Masonry `url()` card sweep (`hbv/q33-cmp.mjs` via `hbv/six.sh`, frames 12-60 every 3rd, worst frame mismatch %, preview DOM vs `captureCompositionFrame`)
| ratio | after (probe on) | before (`noprobe nopic snaptile`) |
|---|---|---|
| 16:9 | 0.20 | 0.55 |
| 9:16 | 0.17 | 0.48 |
| 1:1 | 0.35 | 1.43 |
| 4:5 | 0.26 | 0.71 |
| 4:3 | 0.21 | 1.34 |
| 21:9 | 0.16 | 0.42 |
No masonry fallback was reported (`fallbacks=[]`). These equal the remix numbers (0.20/0.17/0.35/0.27/0.21/0.16).

## Not done
- Step 4 here is the Player stage, not the full guided modal (the modal's providers need the Next app); stage/export use the same project through the same components. 4:5 not run for item 1.
- Footage-sound ducking (`VIDEO=1`) and real MP4/WebM export of the masonry design (`mp4design`) were not run in this repo.
- HEVC cannot be encoded in this Chromium; not run beyond the refusal.
