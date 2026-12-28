// Cancel and retry of the real export (runner iframe + WebCodecs), then idle release of the runner.
const L = require('./lib.cjs'); const A = require('./an.cjs');
(async () => {
  const b = await L.launch(); const { ctx, page, logs } = await L.open(b);
  const heap = () => page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6));
  const frames = async () => (await page.evaluate(() => document.querySelectorAll('iframe').length));
  const mk = `window.mk = (res, fps, secs) => { const H = window.H; const base = 'http://127.0.0.1:3611/media/'; const edit = H.normalizeEdit({ trimEnd: secs, overlays: [H.newOverlay('text', { start: 0, end: secs, text: 'Hi', left: 10, top: 10, width: 50, height: 14 })] });
    const { project, aspect } = H.editProject({ main: { src: base + 'src_motion.mp4', duration: 12, width: 1280, height: 720 }, edit }); return H.timelineToComposition(project, { quality: res, aspect, fps }); };`;
  await page.evaluate(mk);
  console.log('before: iframes', await frames(), 'heap MB', await heap(), 'runner', JSON.stringify(await page.evaluate(() => window.H.client.exportRunnerState())));
  // 1) pre-aborted signal: must not start.
  console.log('pre-aborted ->', JSON.stringify(await page.evaluate(async () => { const ac = new AbortController(); ac.abort(); const t = performance.now(); try { await window.H.exportModel(window.mk('720p', 30, 6), { signal: ac.signal }); return { ok: true }; } catch (e) { return { ms: Math.round(performance.now() - t), error: e.message }; } })));
  // 2) cancel mid-render of a long job (12 s at 1080p60), measure time-to-cancel; then RETRY the same job to completion.
  const cancelAt = 4000;
  const c = await page.evaluate(async (cancelAt) => { const ac = new AbortController(); const model = window.mk('1080p', 60, 12); let first = null; const t0 = performance.now();
    const p = window.H.exportModel(model, { container: 'mp4', quality: '1080p', signal: ac.signal, onProgress: (p) => { if (first == null) first = performance.now() - t0; window.__p = p; } });
    await new Promise((r) => setTimeout(r, cancelAt)); const progress = window.__p; const ta = performance.now(); ac.abort();
    try { await p; return { finished: true }; } catch (e) { return { progressAtCancel: progress, cancelAfterMs: Math.round(performance.now() - ta), error: e.message, firstProgressMs: Math.round(first) }; } }, cancelAt);
  console.log('cancel ->', JSON.stringify(c), 'iframes', await frames(), 'heap MB', await heap());
  const r1 = await page.evaluate(async () => { const t = performance.now(); const blob = await window.H.exportModel(window.mk('1080p', 60, 12), { container: 'mp4', quality: '1080p' }); window.__blobs = { x: blob }; return { ms: Math.round(performance.now() - t), size: blob.size }; });
  await L.save(page, 'x', L.OUT + '/retry.mp4'); const p = A.probe(L.OUT + '/retry.mp4');
  console.log('retry ->', JSON.stringify({ ...r1, w: p.v.w, h: p.v.h, fps: p.v.fps, dur: p.dur, vcodec: p.v.codec, clap: A.clapAudio(L.OUT + '/retry.mp4'), flash: A.flashVideo(L.OUT + '/retry.mp4', 60, 215) }), 'iframes', await frames(), 'heap MB', await heap());
  // 3) cancel then retry 3 times: no frames, no heap growth.
  for (let i = 0; i < 3; i++) { await page.evaluate(async () => { const ac = new AbortController(); const pr = window.H.exportModel(window.mk('720p', 30, 12), { signal: ac.signal }).catch(() => {}); await new Promise((r) => setTimeout(r, 1500)); ac.abort(); await pr; }); }
  console.log('after 3 more cancels: iframes', await frames(), 'heap MB', await heap(), 'runner', JSON.stringify(await page.evaluate(() => window.H.client.exportRunnerState())));
  // 4) idle release: nothing running -> frame removed; a running job blocks it.
  const rel = await page.evaluate(async () => { const H = window.H; const pr = H.exportModel(window.mk('720p', 30, 6)); await new Promise((r) => setTimeout(r, 800)); const during = H.client.releaseExportRunner(); await pr; const after = H.client.exportRunnerState(); const released = H.client.releaseExportRunner(); return { releasedWhileRunning: during, stateAfter: after, releasedWhenIdle: released, state: H.client.exportRunnerState() }; });
  console.log('release ->', JSON.stringify(rel), 'iframes', await frames());
  // a new export after release recreates the runner
  const again = await page.evaluate(async () => { const t = performance.now(); const blob = await window.H.exportModel(window.mk('720p', 30, 3)); return { ms: Math.round(performance.now() - t), size: blob.size }; });
  console.log('export after release ->', JSON.stringify(again), 'iframes', await frames());
  console.log(logs.filter((l) => /error/i.test(l) && !/usage event|ERR_NAME|Failed to load/.test(l)).slice(0, 5).join('\n')); await b.close();
})().catch((e) => { console.error(e.message.slice(0, 800)); process.exit(1); });
