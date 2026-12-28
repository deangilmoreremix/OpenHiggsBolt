// VO-08: measure the experimental eye adjustment in headless Chromium (software rendering, NO GPU, fake camera).
//   OV_MODEL=<face_landmarker.task> OV_FIX=<dir with p640.y4m and p720.y4m> NODE_PATH=<node_modules with playwright> node scripts/e2e-outreach/vo08/perf.cjs
// The shipped modules are bundled with Vite (so `?url` wasm imports resolve like the studio build) and driven from window.vo08.
// STAND-INS: the camera is a Chromium fake device playing a looped still (an AI-generated portrait, NOT a real person's recording);
// the model file is served from disk to the URL the app uses (the real face_landmarker.task, fetched once from Google); nothing else is reached.
const fs = require('fs'); const path = require('path'); const http = require('http');
const { chromium } = require('playwright');
const ROOT = path.resolve(__dirname, '../../..');
const MODEL = process.env.OV_MODEL; const FIX = process.env.OV_FIX; const OUT = process.env.OV_OUT || path.join(ROOT, 'docs/video-outreach/evidence');
const DIST = process.env.OV_DIST || '/tmp/claude-0/vo08-perf-dist';
if (!MODEL || !FIX) { console.error('set OV_MODEL and OV_FIX'); process.exit(2); }
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';

(async () => {
  const { build } = require(require.resolve('vite', { paths: [ROOT, path.join(ROOT, 'apps/video-outreach')] }));
  await build({
    root: __dirname, configFile: false, logLevel: 'error',
    resolve: { alias: [{ find: /^react$/, replacement: path.join(ROOT, 'node_modules/react/index.js') }] },
    build: { outDir: DIST, emptyOutDir: true, assetsInlineLimit: 0, lib: { entry: path.join(__dirname, 'perf-entry.js'), formats: ['es'], fileName: 'entry' }, rollupOptions: { output: { entryFileNames: 'entry.js', chunkFileNames: 'c-[name].js', assetFileNames: 'a-[name][extname]' } } },
  });
  const TYPES = { '.js': 'text/javascript', '.wasm': 'application/wasm', '.html': 'text/html' };
  const server = http.createServer((req, res) => {
    const p = new URL(req.url, 'http://x').pathname;
    if (p === '/') { res.writeHead(200, { 'content-type': 'text/html' }); return res.end('<!doctype html><meta charset=utf-8><body><script type="module" src="/entry.js"></script>'); }
    const f = path.join(DIST, path.basename(p));
    fs.readFile(f, (e, b) => { if (e) { res.writeHead(404); return res.end(); } res.writeHead(200, { 'content-type': TYPES[path.extname(f)] || 'application/octet-stream' }); res.end(b); });
  }).listen(0, '127.0.0.1');
  await new Promise((r) => server.once('listening', r));
  const base = `http://127.0.0.1:${server.address().port}/`;
  const results = { ranAt: new Date().toISOString(), conditions: 'headless Chromium, software rendering (no GPU), Chromium fake camera looping an AI-generated portrait still, MediaPipe Face Landmarker on CPU/WebAssembly' };
  for (const [label, file, w, h] of [['640x480', 'p640.y4m', 640, 480], ['1280x720', 'p720.y4m', 1280, 720]]) {
    const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${path.join(FIX, file)}`] });
    const ctx = await browser.newContext({ permissions: ['camera'] });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort()); // everything else is refused (routes registered later win)
    await ctx.route(MODEL_URL, (route) => route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(MODEL) }));
    const page = await ctx.newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e))); page.on('console', (m) => { if (m.type() === 'error' && !/^INFO:/.test(m.text())) errors.push(m.text().slice(0, 200)); });
    await page.goto(base); await page.waitForFunction(() => !!window.vo08, null, { timeout: 30000 });
    const r = {};
    r.inference = await page.evaluate(([w, h]) => window.vo08.inference(w, h, 60), [w, h]);
    r.stepCost = await page.evaluate(([w, h]) => window.vo08.stepCost(w, h, 600), [w, h]);
    r.pipelineOff = await page.evaluate(([w, h]) => window.vo08.pipeline(w, h, 6, { touchUp: 0.2 }), [w, h]); // an effect that needs no model: the baseline loop
    r.pipelineOn = await page.evaluate(([w, h]) => window.vo08.pipeline(w, h, 8, { touchUp: 0.2, eyeCorrect: true, eyeStrength: 1 }), [w, h]);
    r.canvasIdentity = await page.evaluate(([w, h]) => window.vo08.canvasIdentity(w, h), [w, h]);
    r.errors = errors;
    results[label] = r;
    console.log(label, JSON.stringify(r, null, 1).slice(0, 3000));
    await browser.close();
  }
  // Gaze before and after: a "looking away" version of the 640x480 still (irises slid sideways by the same warp, a synthetic gaze change),
  // played through the real pipeline; the Face Landmarker measures the raw frames and the pipeline's output frames, one after the other.
  {
    const launch = (file) => chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-video-capture=${file}`] });
    const open = async (browser) => {
      const ctx = await browser.newContext({ permissions: ['camera'] });
      await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, (route) => route.abort());
      await ctx.route(MODEL_URL, (route) => route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(MODEL) }));
      const page = await ctx.newPage(); await page.goto(base); await page.waitForFunction(() => !!window.vo08, null, { timeout: 30000 }); return page;
    };
    let browser = await launch(path.join(FIX, 'p640.y4m')); let page = await open(browser);
    const la = await page.evaluate(() => window.vo08.lookAway(640, 480, 0.10)); await browser.close();
    const away = path.join(DIST, 'away640.png'); fs.writeFileSync(away, Buffer.from(la.png.split(',')[1], 'base64'));
    require('child_process').spawnSync('ffmpeg', ['-v', 'error', '-y', '-loop', '1', '-i', away, '-t', '2', '-r', '30', '-pix_fmt', 'yuv420p', path.join(DIST, 'away640.y4m')]);
    browser = await launch(path.join(DIST, 'away640.y4m')); page = await open(browser);
    const runs = [];
    for (const strength of [0.4, 1]) { const { png, ...rest } = await page.evaluate((st) => window.vo08.gazeBeforeAfter(640, 480, st), strength); runs.push(rest); }
    await browser.close();
    results.gazeBeforeAfter = { fixture: 'p640 still with both irises slid right by 10 % of the eye width (a synthetic look-away); gaze units are shares of the eye width, + = toward the right of the picture', lookAway: { before: la.before, after: la.after }, runs };
    console.log('gazeBeforeAfter', JSON.stringify(results.gazeBeforeAfter));
  }
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(path.join(OUT, 'vo-08-perf.json'), JSON.stringify(results, null, 2));
  server.close();
})().catch((e) => { console.error(e); process.exit(1); });
