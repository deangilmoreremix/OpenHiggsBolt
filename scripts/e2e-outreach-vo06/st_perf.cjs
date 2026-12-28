// Performance and safety checks in the studio (real Chromium, stand-in storage): lazy loading, memory and storage warnings, heavy model on request only.
const S = require('./studio-lib.cjs'); const A = require('./an.cjs'); const fs = require('fs');
const OUT = '/tmp/claude-0/vo06c/out'; const results = [];
const check = (n, ok, d = '') => { results.push({ n, ok: !!ok, d }); console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  [' + d + ']')); };
const heavy = /ffmpeg-core|rnnoise\.wasm|mediapipe|selfie|segmenter|kokoro|\.onnx|ort-wasm|whisper|tasks-vision|vision_wasm|\.tflite|smollm|transformers/i;
const hv = (s) => [...new Set(s.state.requests)].filter((x) => heavy.test(x));
const openEdit = async (s, tab) => { const f = s.frame(); await f.locator('button:has(span:text-is("Record"))').first().click().catch(() => {}); await s.page.waitForTimeout(600); await f.evaluate(() => [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Edit').click()); await s.page.waitForTimeout(1500); await f.locator(`[data-tools-tab="${tab}"]`).click(); await s.page.waitForTimeout(600); return f; };
const bodyText = (f) => f.evaluate(() => document.body.innerText);
(async () => {
  const b = await S.launch();
  // 1) Opening the studio and walking through every editor tab downloads none of the heavy things.
  let s = await S.open(b); check('studio open: no FFmpeg, RNNoise, MediaPipe, Whisper, Kokoro or model files requested', hv(s).length === 0, JSON.stringify(hv(s)));
  const reqOpen = new Set(s.state.requests).size;
  let f = await openEdit(s, 'cut');
  for (const t of ['look', 'background', 'audio', 'captions', 'add', 'broll', 'chapters', 'export']) { await f.locator(`[data-tools-tab="${t}"]`).click(); await s.page.waitForTimeout(500); }
  check('editor open and every tab visited: still none of them', hv(s).length === 0, JSON.stringify(hv(s)));
  console.log('requests at open:', reqOpen, 'after all tabs:', new Set(s.state.requests).size);
  check('no page errors', s.state.errors.length === 0, JSON.stringify(s.state.errors));
  await s.page.close();

  // 2) Memory warning (device reports 2 GB) and a storage blocker (almost no browser storage left).
  const openStub = async (script, draft) => { const orig = b.newContext.bind(b); b.newContext = async (o) => { const c = await orig(o); await c.addInitScript(script); return c; }; try { return await S.open(b, { draft }); } finally { b.newContext = orig; } };
  s = await openStub(() => { Object.defineProperty(Navigator.prototype, 'deviceMemory', { get: () => 2 }); }, S.baseDraft({ edit: { output: { format: 'mp4', resolution: '1080p', fps: 30 }, overlays: [{ id: 'ov-1', kind: 'text', start: 0.5, end: 4, text: 'Hi', color: '#FFFFFF', size: 5, background: true, left: 10, top: 10, width: 50, height: 14 }] } }));
  f = await openEdit(s, 'export');
  const w1 = await f.locator('[data-export-warning]').allInnerTexts();
  check('a device reporting 2 GB is warned about a Full HD export (nothing is blocked)', w1.some((t) => /about 2 GB of memory/.test(t)) && (await f.locator('[data-edit-apply]').isEnabled()), JSON.stringify(w1));
  await f.locator('[data-export-resolution="720p"]').click(); await s.page.waitForTimeout(500);
  const w2 = await f.locator('[data-export-warning]').allInnerTexts();
  check('choosing 720p removes that warning for a 6 s video', w2.length === 0, JSON.stringify(w2));
  await s.page.close();

  s = await openStub(() => { const real = navigator.storage.estimate.bind(navigator.storage); navigator.storage.estimate = async () => ({ quota: 2e6, usage: 1.9e6 }); }, S.baseDraft({ edit: { output: { format: 'mp4', resolution: '1080p', fps: 30 }, overlays: [{ id: 'ov-1', kind: 'text', start: 0.5, end: 4, text: 'Hi', color: '#FFFFFF', size: 5, background: true, left: 10, top: 10, width: 50, height: 14 }] } }));
  f = await openEdit(s, 'export');
  const w3 = await f.locator('[data-export-warning]').allInnerTexts();
  check('almost no browser storage left: the Export tab says so', w3.some((t) => /browser storage left/.test(t)), JSON.stringify(w3));
  await f.locator('[data-edit-apply]').click(); await s.page.waitForTimeout(4000);
  const txt = await bodyText(f);
  check('Apply refuses to start the render (no upload, no render) and explains why', /browser storage left/.test(txt.split('Export')[txt.split('Export').length - 1]) && s.state.uploads === 0 && !/Rendering your edits/.test(txt), String(s.state.uploads));
  check('the failed start offers Try again', (await f.locator('[data-outreach-upload-retry]').count()) >= 1);
  await s.page.close();

  // 3) RNNoise on request: nothing until Apply, then the 150 KB model and FFmpeg, once.
  const NOISY = { url: `${S.CDN}/noisy.mp4`, duration: 8, hasAudio: true, type: 'upload', width: 1280, height: 720 };
  s = await S.open(b, { draft: S.baseDraft({ video: NOISY, sourceVideo: NOISY, edit: { finish: { rnnoise: 1 } } }) });
  await s.frame().evaluate(() => localStorage.setItem('remix-rnnoise-consent', '1'));
  f = await openEdit(s, 'audio');
  check('RNNoise switched on in the draft but the model is not downloaded until Apply', hv(s).length === 0, JSON.stringify(hv(s)));
  await f.locator('[data-edit-apply]').click(); const t0 = Date.now(); let last = '';
  while (Date.now() - t0 < 120000) { last = (await bodyText(f)).match(/(Edits applied[^\n]*|Could not[^\n]*|Background noise removal was skipped[^\n]*|The finishing[^\n]*)/)?.[1] || ''; if (last) break; await s.page.waitForTimeout(500); }
  console.log('rnnoise apply ->', last, '| heavy loaded:', JSON.stringify(hv(s)), 'seconds', (Date.now() - t0) / 1000);
  check('after Apply the RNNoise model and FFmpeg were requested (on request only)', hv(s).some((x) => /rnnoise\.wasm/.test(x)) && hv(s).some((x) => /ffmpeg-core\.wasm/.test(x)), JSON.stringify(hv(s)));
  check('Apply finished', /Edits applied/.test(last), last);
  check('no "skipped" notice: noise removal really ran', !/skipped/.test(last), last);
  await f.locator('[data-tools-tab="export"]').click().catch(() => {}); await s.page.waitForTimeout(400);
  await f.evaluate(() => { window.showSaveFilePicker = undefined; });
  const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 20000 }), f.locator('[data-edit-download]').click()]); const file = OUT + '/st-rnnoise.mp4'; await dl.saveAs(file);
  const p = A.probe(file); console.log('rnnoise output', JSON.stringify(p));
  check('the enhanced-audio export is a playable H.264/AAC MP4 of the original length', p.v.codec === 'h264' && p.a.codec === 'aac' && Math.abs(p.dur - 8) < 0.15, JSON.stringify(p));
  const src = A.volume('/tmp/claude-0/vo06c/media/noisy.mp4'), out = A.volume(file); console.log('mean volume source/out (dB):', JSON.stringify(src), JSON.stringify(out));
  await s.page.close();
  fs.writeFileSync(OUT + '/st_perf.json', JSON.stringify(results, null, 1));
  console.log(`\n${results.filter((r) => r.ok).length} passed, ${results.filter((r) => !r.ok).length} failed`); await b.close();
})().catch((e) => { console.error(e.stack.slice(0, 900)); process.exit(1); });
