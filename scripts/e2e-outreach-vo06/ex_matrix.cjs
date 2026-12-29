// Real exports: format x resolution x fps, from the harness (the product's exportModel + runner), analysed with ffprobe/ffmpeg.
const L = require('./lib.cjs'); const A = require('./an.cjs'); const fs = require('fs');
const only = process.argv[2] ? new RegExp(process.argv[2]) : null;
const rows = [];
(async () => {
  const b = await L.launch(); const { page, logs } = await L.open(b);
  const cases = [];
  for (const container of ['mp4', 'webm']) for (const res of ['720p', '1080p']) for (const fps of [24, 30, 60]) cases.push({ container, res, fps });
  for (const c of cases) {
    const name = `${c.container}-${c.res}-${c.fps}`; if (only && !only.test(name)) continue;
    for (const srcName of ['src_clap', 'src_motion']) {
      const r = await page.evaluate(async ({ c, srcName }) => {
        window.__blobs = {}; const H = window.H; const base = 'http://127.0.0.1:3611/media/';
        const edit = H.normalizeEdit({ trimEnd: 6, output: { format: c.container, resolution: c.res, fps: c.fps }, overlays: [
          H.newOverlay('logo', { start: 0, end: 6, src: base + 'logo.png', left: 80, top: 5, width: 14, height: 14 }),
          H.newOverlay('text', { start: 0.5, end: 4, text: 'Hello Acme', left: 10, top: 10, width: 50, height: 14 })] });
        const main = { src: base + srcName + '.mp4', duration: srcName === 'src_clap' ? 6 : 12, width: 1280, height: 720 };
        const { project, seconds, aspect } = H.editProject({ main, edit, lines: [] });
        const model = H.timelineToComposition(project, { quality: c.res, aspect, fps: c.fps });
        const out = H.plan.normalizeOutput(edit.output);
        const sup = await H.plan.detectExportSupport({ width: model.width, height: model.height, fps: c.fps });
        let prog = 0; const t = performance.now();
        const blob = await H.exportModel(model, { container: c.container, quality: c.res, onProgress: () => { prog++; } });
        window.__blobs.x = blob;
        const est = H.plan.estimateOutput({ seconds, width: model.width, height: model.height, fps: c.fps, quality: 'standard', format: c.container });
        return { ms: Math.round(performance.now() - t), size: blob.size, type: blob.type, seconds, w: model.width, h: model.height, prog, est: est.bytes, supported: sup.formats[c.container].ok };
      }, { c, srcName }).catch((e) => ({ error: e.message.split('\n')[0] }));
      if (r.error) { rows.push({ name, srcName, error: r.error }); console.log(name, srcName, 'ERROR', r.error); continue; }
      const f = `${L.OUT}/m-${name}-${srcName}.${c.container}`; await L.save(page, 'x', f);
      const p = A.probe(f); const fpsReal = p.v.fps;
      const clap = A.clapAudio(f); const flash = A.flashVideo(f, c.fps, srcName === 'src_clap' ? 150 : 215);
      let logo = null; if (srcName === 'src_clap') { const W = 320, Hh = Math.round(320 * r.h / r.w); logo = A.bbox(A.frame(f, 1, W, Hh), W, Hh, (R, G, B) => R > 200 && G < 110 && B > 60 && B < 170); }
      const row = { name, src: srcName, ms: r.ms, bytes: r.size, estBytes: r.est, ratio: +(r.size / r.est).toFixed(2), w: p.v.w, h: p.v.h, fps: fpsReal, dur: p.dur, vcodec: p.v.codec, acodec: p.a && p.a.codec, clap, flash, avDelta: clap != null && flash != null ? +(clap - flash).toFixed(3) : null, logo: logo && { l: +logo.left.toFixed(1), t: +logo.top.toFixed(1), r: +logo.right.toFixed(1), b: +logo.bottom.toFixed(1) } };
      rows.push(row); console.log(JSON.stringify(row)); fs.unlinkSync(f);
    }
  }
  fs.writeFileSync(L.OUT + '/matrix.json', JSON.stringify(rows, null, 1)); console.log(logs.filter((l) => /error/i.test(l) && !/usage event|ERR_NAME|Failed to load/.test(l)).slice(0, 5).join('\n')); await b.close();
})().catch((e) => { console.error(e); process.exit(1); });
