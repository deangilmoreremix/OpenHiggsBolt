// FFmpeg.wasm finishing pass (the product's finishVideo) on a real export: small / high / louder, cancel, retry, core-load failure, worker cleanup.
const L = require('./lib.cjs'); const A = require('./an.cjs'); const fs = require('fs');
(async () => {
  const b = await L.launch(); const { ctx, page, logs } = await L.open(b);
  const cdp = await ctx.newCDPSession(page);
  const workers = async () => (await cdp.send('Target.getTargets')).targetInfos.filter((t) => /worker/.test(t.type)).length;
  const heap = () => page.evaluate(() => Math.round(performance.memory.usedJSHeapSize / 1e6));
  console.log('workers before anything:', await workers(), 'heap MB', await heap());
  // Make the input: a real 6 s export of the motion clip.
  await page.evaluate(async () => {
    window.__blobs = {}; const H = window.H; const base = 'http://127.0.0.1:3611/media/';
    const edit = H.normalizeEdit({ trimEnd: 6 });
    const { project, aspect } = H.editProject({ main: { src: base + 'src_motion.mp4', duration: 12, width: 1280, height: 720 }, edit: { ...edit, overlays: [H.newOverlay('text', { start: 0, end: 5, text: 'Hello', left: 10, top: 10, width: 50, height: 14 })] } });
    window.__blobs.in = await H.exportModel(H.timelineToComposition(project, { quality: '720p', aspect }), { container: 'mp4', quality: '720p' });
  });
  await L.save(page, 'in', L.OUT + '/fin-in.mp4'); const base = A.probe(L.OUT + '/fin-in.mp4');
  console.log('input', JSON.stringify({ size: base.size, dur: base.dur, lufs: A.lufs(L.OUT + '/fin-in.mp4') }));
  const run = async (name, opts) => {
    const r = await page.evaluate(async ({ name, opts }) => { const t = performance.now(); const notes = []; let prog = 0;
      try { const out = await window.H.finishVideo(window.__blobs.in, { ...opts, duration: 6, hasAudio: true, onProgress: () => { prog++; }, onNotice: (m) => notes.push(m) }); window.__blobs[name] = out; return { ms: Math.round(performance.now() - t), size: out.size, type: out.type, prog, notes }; }
      catch (e) { return { ms: Math.round(performance.now() - t), error: e.message }; } }, { name, opts });
    if (r.error) { console.log(name, 'ERROR', r.error, r.ms + 'ms'); return r; }
    const f = `${L.OUT}/fin-${name}.mp4`; await L.save(page, name, f); const p = A.probe(f);
    console.log(name, JSON.stringify({ ...r, vcodec: p.v.codec, acodec: p.a.codec, dur: p.dur, w: p.v.w, h: p.v.h, clap: A.clapAudio(f), flash: A.flashVideo(f, 30, 215), lufs: A.lufs(f) })); fs.unlinkSync(f); return r;
  };
  await run('small', { quality: 'small' });
  console.log('workers after small (ffmpeg worker should be terminated):', await workers(), 'heap MB', await heap());
  await run('high', { quality: 'high' });
  await run('louder', { louder: true, quality: 'standard' });
  await run('second-core-load', { quality: 'small' });
  // Cancel during the pass, then retry.
  const c = await page.evaluate(async () => { const ac = new AbortController(); const t = performance.now(); setTimeout(() => ac.abort(), 2500);
    try { await window.H.finishVideo(window.__blobs.in, { quality: 'high', duration: 6, signal: ac.signal }); return { finished: true, ms: Math.round(performance.now() - t) }; } catch (e) { return { ms: Math.round(performance.now() - t), error: e.name + ': ' + e.message }; } });
  console.log('cancel at 2.5s ->', JSON.stringify(c), 'workers right after cancel:', await workers()); await page.waitForTimeout(1000); console.log('workers 1s later:', await workers());
  // cancel while the 30 MB core is still loading (before it is ready)
  const c2 = await page.evaluate(async () => { const ac = new AbortController(); const t = performance.now(); setTimeout(() => ac.abort(), 150); try { await window.H.finishVideo(window.__blobs.in, { quality: 'small', duration: 6, signal: ac.signal }); return { finished: true, ms: Math.round(performance.now() - t) }; } catch (e) { return { ms: Math.round(performance.now() - t), error: e.name + ': ' + e.message }; } });
  await page.waitForTimeout(1000); console.log('cancel at 0.15s (core loading) ->', JSON.stringify(c2), 'workers:', await workers());
  await run('retry-after-cancel', { quality: 'small' });
  // Core cannot be fetched (offline / blocked): the error the studio shows.
  await ctx.route('https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/*', (r) => r.abort());
  const f = await page.evaluate(async () => { const t = performance.now(); try { await window.H.finishVideo(window.__blobs.in, { quality: 'small', duration: 6 }); return { ok: true }; } catch (e) { return { ms: Math.round(performance.now() - t), error: e.message }; } });
  console.log('core blocked ->', JSON.stringify(f), 'workers:', await workers());
  console.log(logs.filter((l) => /error/i.test(l) && !/usage event|ERR_NAME|Failed to load/.test(l)).slice(0, 5).join('\n')); await b.close();
})().catch((e) => { console.error(e.message.slice(0, 800)); process.exit(1); });
