const { chromium } = require('/tmp/claude-0/ohb-vo06-c/node_modules/playwright-core');
const fs = require('fs');
const OUT = '/tmp/claude-0/vo06c/out'; fs.mkdirSync(OUT, { recursive: true });
exports.OUT = OUT;
exports.launch = () => chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server'] });
exports.openWith = null;
exports.open = async (b, url = 'http://127.0.0.1:3611/h/export-harness.html') => {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 720 } });
  // FFmpeg core is fetched from unpkg by the product; serve the same 0.12.6 files from disk (no network).
  await ctx.route('https://unpkg.com/@ffmpeg/core@0.12.6/dist/esm/*', (r) => { const f = r.request().url().split('/').pop(); r.fulfill({ path: '/tmp/claude-0/-home-user-remix-new-editor/911e57da-78f2-5483-bae8-d3c20b2ee752/scratchpad/core/' + f, headers: { 'access-control-allow-origin': '*', 'content-type': f.endsWith('.wasm') ? 'application/wasm' : 'text/javascript' } }); });
  // https://standin.test/media/* stands for the https media addresses the product expects; served from disk with CORS (no network).
  await ctx.route('https://standin.test/media/*', (r) => { const f = r.request().url().split('/').pop(); r.fulfill({ path: '/tmp/claude-0/vo06c/media/' + f, headers: { 'access-control-allow-origin': '*', 'content-type': f.endsWith('.png') ? 'image/png' : f.endsWith('.wav') ? 'audio/wav' : f.endsWith('.webm') ? 'video/webm' : 'video/mp4' } }); });
  const page = await ctx.newPage(); const logs = [];
  page.on('console', (m) => logs.push(m.type() + ': ' + m.text())); page.on('pageerror', (e) => logs.push('pageerror: ' + e.message));
  await page.goto(url); await page.waitForFunction(() => window.__ready, null, { timeout: 30000 });
  return { ctx, page, logs };
};
// Save a Blob held by the page (window.__blobs[name]) to disk.
exports.save = async (page, name, file) => {
  const b64 = await page.evaluate(async (n) => { const buf = new Uint8Array(await window.__blobs[n].arrayBuffer()); let s = ''; for (let i = 0; i < buf.length; i += 0x8000) s += String.fromCharCode.apply(null, buf.subarray(i, i + 0x8000)); return btoa(s); }, name);
  fs.writeFileSync(file, Buffer.from(b64, 'base64')); return file;
};
