# VSL screen recordings

Playwright scripts that drive the live landing-page Personalize modal on go.smartvid.app, signed out, using only free actions (no credits).

- `lib.js`: browser launcher with a visible cursor, human-paced typing, and a route that serves a VP9 copy of demo `.mp4` files, because Playwright's bundled Chromium cannot decode H.264. Recording is 1440x810, upscaled to 1080p in the edit.
- `personalization-walkthrough.js`: records steps 1 to 4 (asset finder, demo pick, layout and captions, before/after, design library, approve). Stops before render.
- `personalization-render.js`: unrecorded run that renders the branded video in the browser and downloads it.

Run from this folder with `node personalization-walkthrough.js` (needs `playwright`). The business URL used is the one the owner supplied.

Known limits seen while recording:
- If the site's images finish auto-importing before step 3, the remote SVG logo is placed in the video and "Render branded video" fails with `Error loading image with src: ...svg`. Rendering succeeds when step 3 is reached before the import completes.
- Playwright's Chromium needs the VP9 route in `lib.js` for previews and render to work.
