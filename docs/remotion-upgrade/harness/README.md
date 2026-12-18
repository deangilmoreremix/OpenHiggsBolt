# Remotion upgrade harness (OpenHiggsBolt notes)

These scripts were written against the remix-new-editor checkout. Their relative imports now point at `src/shared/personalization/` of this repo.

Works here: the `exp.*` / `exportvideo.mjs` export cases (vite on `PORT`, `CHROMIUM_PATH` for the browser).

Does not run here as-is: `main.tsx`, `audit.tsx`, `batch.tsx`, `fx-main.tsx`, `motion.tsx` import `preview/webStill` (still capture), which this repo does not have;
`batch.tsx` also needs the `localAI/batch` and `registry` modules; the library-animation second pass needs the sandboxed `export-runner.html`, which this repo does not have
(the vite config skips it when missing). Run those in remix-new-editor.

`biz/biz-main.tsx` (17-industry business layout harness) also imports `preview/webStill`, so like `main.tsx` it does not run here; run it in remix-new-editor. Its import paths point at `src/shared/personalization/`.

Phase-2 additions (media, tplfix, journey): `ml/` (media + multilingual cases) and `fx-probes.tsx` import `preview/webStill`, `journey/` and `journey-main.js` mount the production modal through `src/features/personalization/mount.jsx` (remix-new-editor only); none of them run here, run them in remix-new-editor. Their `preview/` and `templates/` import paths point at `src/shared/personalization/`.
Evidence files of 300 KB or more (journey MP4s and large frames, `ml/sheet-*.png`, `tplfix/audit-reclassified/*-export.png`) were not copied; the JSON reports and small frames were.
