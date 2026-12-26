# OHB real-renderer evidence (14 MP4s, zero paid requests)

Harness: `tools/postmill-render-harness/` (Vite dev server + headless Chromium via Playwright). It adds no rendering code: rows go
`buildFactoryProjects -> createBulkRenderQueue -> exportPersonalizedVideo` (src/shared/personalization/webExport.ts). Assets are
generated locally (`gen-assets.py`) and served same-origin; no app route was added. Run:
`PLAYWRIGHT_PATH=$(npm root -g)/playwright node tools/postmill-render-harness/run.mjs --assets /tmp/rh-assets --out /tmp/rh-ohb --aspect 16:9 --limit 10 --label ohb`.

Layout `product-showcase`. Counts: 10 rows at 16:9 (10 rendered, 0 failed), 2 rows at 9:16 and 2 at 1:1 (all rendered). Each report JSON
has `paidGenerationRequests: 0` (fetches matching muapi|openai.com|api.beam.cloud|/api/timeline-ai|/api/muapi were counted: none).
MP4s are not committed (kept under /tmp/rh-ohb). All files: h264 + aac, mean volume -21.1 dB, max -16.2 dB (the master's audio track).

| file | size | duration | audio | bytes | sha256 |
|---|---|---|---|---|---|
| ohb-16x9-01.mp4 | 1920x1080 h264 | 5.01s | aac | 1873597 | `3d8b119f934bd603dca24918ec4b0168f00d5d9b4e3bfb5addcdc39e5d0d9a9e` |
| ohb-16x9-02.mp4 | 1920x1080 h264 | 5.01s | aac | 1857833 | `5c6c14bdc662d6fc2dd75487d521220010980c18e87a6114d8fc6429809fd252` |
| ohb-16x9-03.mp4 | 1920x1080 h264 | 5.01s | aac | 1850170 | `fdc4d64da73847f7608d189d8f32341e8739cbad299a0e1d3a21387581f33f64` |
| ohb-16x9-04.mp4 | 1920x1080 h264 | 5.01s | aac | 1872093 | `45a548c59b6560815d3044cc5c8d0c50b19f9d49dee7064e2a055ec232f8dcda` |
| ohb-16x9-05.mp4 | 1920x1080 h264 | 5.01s | aac | 1843016 | `7184fce01fad99f030e7089cdbeb1bc6cc821d42e86d867deb4c7f76cf9cccb0` |
| ohb-16x9-06.mp4 | 1920x1080 h264 | 5.01s | aac | 1876673 | `5371c7a21214b5ba95fbd0bce1c5bab12011bf7b8ce00294511cf06dbab6e656` |
| ohb-16x9-07.mp4 | 1920x1080 h264 | 5.01s | aac | 1864144 | `ddec8ab43e5aa66dac393db0fbc1bdc12ace4e79ad4f4ba0affb78b602af1789` |
| ohb-16x9-08.mp4 | 1920x1080 h264 | 5.01s | aac | 1842325 | `b00d31a0956bef4cf5a2072bb7baaebcc4d49df37194a152c81f397e467a6806` |
| ohb-16x9-09.mp4 | 1920x1080 h264 | 5.01s | aac | 1837411 | `8963d13bab103a6bfe89becd5dc0710e691c3617bb281fc9bdf900fe7613cddb` |
| ohb-16x9-10.mp4 | 1920x1080 h264 | 5.01s | aac | 1881920 | `1f4f608c73c362e5a89856b82d80b2b42bcbf05f9d0f99a07c33eac449887bf7` |
| ohb-9x16-01.mp4 | 1080x1920 h264 | 5.01s | aac | 1957977 | `a6716c8403fdd4a9b5a616e62bcd0698ec077605597a0b478f315d605645e54a` |
| ohb-9x16-02.mp4 | 1080x1920 h264 | 5.01s | aac | 1978946 | `9c7f190f4931ddf48e2f343659911b94d0f8d1af22d001603cdc0abef0832f86` |
| ohb-1x1-01.mp4 | 1080x1080 h264 | 5.01s | aac | 1197518 | `c433d94f4ebca9b3d8cc1fd987044fce8b5496b347b178aa498038a2857cb3c9` |
| ohb-1x1-02.mp4 | 1080x1080 h264 | 5.01s | aac | 1220314 | `878564450f656a606d008edb4b2ba3cba6e5d883ee25e1e981f53ebcbef9c40f` |

Contact sheets: `sheet-*-2s.png` (mid frame) and `sheet-*-4.5s.png` (end card), inspected by eye.

## Findings
- Landscape alignment fix (logo y0.14/scale0.14, text column x0.27) from remix was ported to `preview/presets.ts`: at 16:9 no logo/headline/image overlap or clipping in all 10 rows, including the longest headline.
- DEFECT found and fixed: at 9:16 a 3-line headline (Harbor Coffee) ran into the offer text. `9:16` headline anchor moved 0.28 -> 0.22; re-rendered, clear gap (see `sheet-9x16-2s-BEFORE-fix.png` vs `sheet-9x16-2s.png`). Only 2 rows were rendered at 9:16, so longer headlines than these were not exercised.
- Minor, not fixed: 9:16 end card wraps "phone · website" leaving a dangling dot; the end-card logo tile is low contrast on a same-colour background; at 1:1 the headline sits close under the logo.
- Console errors in each report are one blocked Remotion licence ping (remotion.pro, network policy), not a generation call.
- Text on layers comes from the CSV row (applyRowToMaster overwrites seeded layer text and image layers), not from the master.

## Not claimed
This is not PM-17: that needs the original Postmill Bulk Create UI. It proves OHB's renderer produces playable, personalized MP4s headlessly; the "master" videos are synthetic test footage, and playback was checked by ffprobe/ffmpeg decode and frame extraction, not in a media player.
