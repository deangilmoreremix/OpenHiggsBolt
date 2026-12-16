// Measures presenter masks once, in a real Chromium, with the app's own segmentation, and saves them to public/masks/<video>.json (not committed) for the
// render to load (see src/useInjectedMasks.ts). A render uses many browser tabs; without this each tab would segment the clip again.
// Usage: node scripts/measure-masks.cjs [video ...]     (video = source name such as s05; default: the clips in src/cutouts.json)
//   BROWSER=/path/to/chromium  FORCE=1
const { execFileSync } = require('node:child_process');
const { createServer } = require('node:http');
const { existsSync, mkdirSync, readFileSync, statSync, writeFileSync } = require('node:fs');
const { extname, join, resolve } = require('node:path');
const { chromium } = require('playwright');

const root = resolve(__dirname, '..');
const repoPublic = resolve(root, '../../public');
mkdirSync(join(root, 'public/masks'), { recursive: true });
execFileSync('npx', ['esbuild', 'scripts/measure-masks-page.ts', '--bundle', '--format=iife', '--jsx=automatic', '--alias:@=../../src',
  '--define:process.env.NODE_ENV="production"', '--loader:.woff2=empty', '--loader:.ttf=empty', '--loader:.png=empty', '--loader:.svg=empty', '--loader:.css=empty',
  '--outfile=out/measure-masks-page.js', '--log-level=error'], { cwd: root, stdio: 'inherit', env: { ...process.env, NODE_PATH: join(root, 'node_modules') } });

const videos = process.argv.slice(2).length ? process.argv.slice(2) : Object.values(JSON.parse(readFileSync(join(root, 'src/cutouts.json'), 'utf8')));
const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.mjs': 'text/javascript', '.wasm': 'application/wasm', '.tflite': 'application/octet-stream', '.mp4': 'video/mp4', '.json': 'application/json' };
const map = (p) => (p === '/' ? join(root, 'out/measure-masks.html')
  : p === '/page.js' ? join(root, 'out/measure-masks-page.js')
  : p.startsWith('/mediapipe/') ? join(repoPublic, p)
  : p.startsWith('/sources/') ? join(root, 'public', p)
  : null);
writeFileSync(join(root, 'out/measure-masks.html'), '<!doctype html><meta charset="utf-8"><body><script src="/page.js"></script></body>');

const server = createServer((req, res) => {
  const file = map(decodeURIComponent(new URL(req.url, 'http://x').pathname));
  if (!file || !existsSync(file)) { res.writeHead(404).end(); return; }
  const size = statSync(file).size;
  const type = TYPES[extname(file)] ?? 'application/octet-stream';
  const range = /bytes=(\d*)-(\d*)/.exec(req.headers.range ?? '');
  if (range) { // video seeking needs byte ranges
    const start = range[1] ? +range[1] : 0;
    const end = range[2] ? Math.min(+range[2], size - 1) : size - 1;
    res.writeHead(206, { 'Content-Type': type, 'Content-Range': `bytes ${start}-${end}/${size}`, 'Accept-Ranges': 'bytes', 'Content-Length': end - start + 1 });
    require('node:fs').createReadStream(file, { start, end }).pipe(res);
  } else {
    res.writeHead(200, { 'Content-Type': type, 'Content-Length': size, 'Accept-Ranges': 'bytes' });
    require('node:fs').createReadStream(file).pipe(res);
  }
});

(async () => {
  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const base = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ executablePath: process.env.BROWSER || undefined });
  try {
    for (const video of videos) {
      const out = join(root, `public/masks/${video}.json`);
      if (existsSync(out) && !process.env.FORCE) { console.log('skip', video); continue; }
      const page = await browser.newPage();
      page.on('pageerror', (e) => console.log('pageerror', e.message));
      await page.goto(`${base}/`);
      const t = Date.now();
      const file = await page.evaluate((u) => window.measure(u), `/sources/${video}.mp4`);
      writeFileSync(out, JSON.stringify(file));
      console.log('measured', video, file.masks.length, 'masks', `${file.w}x${file.h}`, Math.round((Date.now() - t) / 1000) + 's', Math.round(statSync(out).size / 1e6) + ' MB');
      await page.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => { console.error(e); process.exit(1); });
