# VO-09 export check (synthetic)

Real export of the name card and the greeting cover, analysed with ffprobe and ffmpeg. The presenter is a moving test pattern, the greeting a 1 kHz
tone, the logo an orange square: nothing here is a person or a real voice.

1. `bash make-media.sh` (needs ffmpeg)
2. Build the studio into `$VO09_WORK/vo09a-dist` (dedupe `react` in a scratch vite config if your sandbox needs it), serve with `node serve.cjs`
3. Build the models: copy `make-models.mjs` into a throw-away `*.vitest.test.js` that wraps the loop in `it()` (the studio modules need vitest's transforms), run it once
4. `node export.cjs [name,name]` writes `vo09a-out/*.mp4` with the studio's own export runner (Chromium, WebCodecs); then `python3 analyse.py` after producing the `*.tbl.txt` frame-difference files:
   `ffmpeg -i X.mp4 -vf "tblend=all_mode=difference,signalstats,metadata=print:key=lavfi.signalstats.YAVG:file=X.tbl.txt" -an -f null -`

## Generate flow (follow-up, synthetic)

`generate-flow.cjs` drives the built studio (AI intro step, name card, cover, Generate for 3 prospects), `make-models-flow.mjs` builds each prospect's composition from the project the studio published (wrap it in a throw-away `*.vitest.test.js`), `export-flow.cjs` exports them with the export runner of the build. Needs the studio served by `scripts/e2e-outreach/serve.cjs` (`OV_BUILD`, `OV_ASSETS`, `PORT`, `BASE`), `NODE_PATH` pointing at a Playwright install, and a build whose `react` is deduped (scratch vite config). Assets: a test-pattern webm with 3 s of silence then a 220 Hz tone, tone files for the greetings (`greet-annabelle.wav` 3.6 s, `greet-bo.wav` 1.4 s, `greet-there.wav`), `fallback.mp3` (2 s tone), `logo.png`. No person, no real voice.
