// VO-09 gap C follow-up: time the greeting-vs-mouth scan in headless Chromium and run the REAL Face Landmarker on a SYNTHETIC "talking" video.
//   OV_MODEL=<face_landmarker.task> OV_VIDEOS=<dir with talk.webm held.webm none.webm> NODE_PATH=<node_modules with playwright> node scripts/e2e-outreach/vo09/perf.cjs
// STAND-INS: the videos are a public-domain NASA portrait (a real photograph) with a dark ellipse drawn over the mouth whose height follows a 4 Hz envelope (talk),
// a constant half-open ellipse (held), or no ellipse (none): NOT a talking person. Headless Chromium has no GPU (software rendering), so times are an UPPER BOUND.
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const MODEL = process.env.OV_MODEL; const VIDEOS = process.env.OV_VIDEOS; const OUT = process.env.OV_OUT || '/tmp/claude-0/vo09-perf-out';
const DIST = process.env.OV_DIST || '/tmp/claude-0/vo09-perf-dist';
if (!MODEL || !VIDEOS) { console.error('set OV_MODEL and OV_VIDEOS'); process.exit(2); }
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
(async () => {
  const { build } = require(require.resolve('vite', { paths: [ROOT, path.join(ROOT, 'apps/video-outreach')] }));
  await build({
    root: __dirname, configFile: false, logLevel: 'error',
    resolve: { alias: [{ find: /^react$/, replacement: path.join(ROOT, 'node_modules/react/index.js') }] },
    build: { outDir: DIST, emptyOutDir: true, assetsInlineLimit: 0, lib: { entry: path.join(__dirname, 'perf-entry.js'), formats: ['es'], fileName: 'entry' }, rollupOptions: { output: { entryFileNames: 'entry.js', chunkFileNames: 'c-[name].js', assetFileNames: 'a-[name][extname]' } } },
  });
  const TYPES = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html', '.webm': 'video/webm' };
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname;
    if (p === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><meta charset=utf-8><body><script type="module" src="/entry.js"></script>'); }
    const f = p.startsWith('/v/') ? path.join(VIDEOS, path.basename(p)) : path.join(DIST, path.basename(p));
    fs.stat(f, (e, st) => {
      if (e) { res.writeHead(404); return res.end(); }
      const type = TYPES[path.extname(f)] || 'application/octet-stream'; const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range || '');
      if (range) { const a = range[1] ? +range[1] : 0; const b = range[2] ? +range[2] : st.size - 1; res.writeHead(206, { 'content-type': type, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${st.size}`, 'content-length': b - a + 1 }); return fs.createReadStream(f, { start: a, end: b }).pipe(res); }
      res.writeHead(200, { 'content-type': type, 'accept-ranges': 'bytes', 'content-length': st.size }); fs.createReadStream(f).pipe(res);
    });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server'] });
  const ctx = await browser.newContext();
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
  await ctx.route(MODEL_URL, (route) => route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(MODEL) }));
  const page = await ctx.newPage(); const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(base); await page.waitForFunction(() => !!window.vo09, null, { timeout: 30000 });
  const results = { ranAt: new Date().toISOString(), conditions: 'headless Chromium, software rendering (no GPU, sandboxed VM): an UPPER BOUND on timing; SYNTHETIC mouth videos (portrait + drawn ellipse), NOT a talking person', cpus: require('os').cpus().length, runs: {}, mouthSignal: {}, cancel: null };
  // warm-up: the first run loads the model and the wasm; reported separately
  results.warmup = await page.evaluate((u) => window.vo09.measure(u, 1), `${base}v/none.webm`);
  delete results.warmup.mouth;
  for (const secs of [2, 10]) {
    for (const rep of [1, 2]) {
      const r = await page.evaluate(([u, s]) => window.vo09.measure(u, s), [`${base}v/talk.webm`, secs]);
      const { mouth, ...rest } = r; results.runs[`${secs}s#${rep}`] = rest; if (rep === 1) results.mouthSignal[`talk_${secs}s`] = mouth;
      console.log(`${secs}s #${rep}`, JSON.stringify(rest));
    }
  }
  // the signal: jawOpen etc. for each synthetic video over 10 s, and the shipped verdict against synthetic greetings
  const sig = {};
  for (const name of ['talk', 'held', 'none']) {
    const r = await page.evaluate((u) => window.vo09.measure(u, 10), `${base}v/${name}.webm`);
    const jaw = r.mouth.filter(Boolean).map((m) => m.jawOpen); const act = r.mouth.filter(Boolean).map((m) => m.act);
    const q = (xs, p) => { const s = [...xs].sort((a, b) => a - b); return s.length ? +s[Math.min(s.length - 1, Math.floor(p * s.length))].toFixed(4) : null; };
    sig[name] = { frames: r.frames, withFace: jaw.length, jawOpen: { min: q(jaw, 0), p10: q(jaw, 0.1), median: q(jaw, 0.5), p95: q(jaw, 0.95), max: q(jaw, 1) }, activity: { min: q(act, 0), p95: q(act, 0.95), max: q(act, 1) }, jawSeries: r.mouth.map((m) => (m ? +m.jawOpen.toFixed(3) : null)) };
    sig[name].verdicts = []; for (const kind of ['follow', 'offbeat', 'steady']) sig[name].verdicts.push(await page.evaluate(([s, k]) => window.vo09.verdictFor(s, k), [{ seconds: 10, mouth: r.mouth }, kind]));
    // 4 Hz content of jawOpen: correlation of jawOpen with the true drawn-ellipse envelope (sin 2pi 4t) at the frame times
    const xs = r.mouth.map((m, i) => (m ? [Math.sin(2 * Math.PI * 4 * ((i + 0.5) / 10)), m.jawOpen] : null)).filter(Boolean);
    const mean = (a) => a.reduce((s, v) => s + v, 0) / a.length; const ma = mean(xs.map((x) => x[0])); const mb = mean(xs.map((x) => x[1]));
    let sab = 0; let saa = 0; let sbb = 0; for (const [a, b] of xs) { sab += (a - ma) * (b - mb); saa += (a - ma) ** 2; sbb += (b - mb) ** 2; }
    sig[name].corrWithDrawnEnvelope = saa > 0 && sbb > 0 ? +(sab / Math.sqrt(saa * sbb)).toFixed(3) : null;
    console.log(name, JSON.stringify({ ...sig[name], jawSeries: undefined }));
  }
  results.signal = sig;
  // Cancel: stop after 5 of 100 frames; the model is released (a following run builds it again: 2 model requests in total across the cancel pair is checked by the e2e spec)
  const c = await page.evaluate((u) => window.vo09.measure(u, 10, { cancelAfterFrames: 5 }), `${base}v/talk.webm`); delete c.mouth; results.cancel = c; console.log('cancel', JSON.stringify(c));
  results.errors = errors;
  fs.mkdirSync(OUT, { recursive: true }); fs.writeFileSync(path.join(OUT, 'vo-09-perf.json'), JSON.stringify(results, null, 2));
  await browser.close(); server.close();
})().catch((e) => { console.error(e); process.exit(1); });
