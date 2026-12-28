// Exports the prospects of a Generate run with the studio's OWN export runner (export-runner.html of the build, Chromium WebCodecs).
// Media is served from what generate-flow.cjs kept (the studio's uploads) and the synthetic assets. Usage: MODE=freeze node export-flow.cjs [id,id]
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const OUT = process.env.VO09_OUT; const MODE = process.env.MODE || 'freeze'; const ASSETS = process.env.OV_ASSETS; const BASE = process.env.BASE || 'http://127.0.0.1:3244';
(async () => {
  const models = JSON.parse(fs.readFileSync(`${OUT}/${MODE}-models.json`)); const idx = JSON.parse(fs.readFileSync(`${OUT}/${MODE}-store/index.json`));
  const only = process.argv[2] ? process.argv[2].split(',') : Object.keys(models);
  const b = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  for (const key of only) {
    const ctx = await b.newContext(); const page = await ctx.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); page.on('console', (m) => { if (process.env.DBG) console.log('  console', m.type(), m.text().slice(0, 200)); if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 160)); });
    const cors = { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin', 'accept-ranges': 'bytes' };
    const send = (route, body, type) => { const r = /bytes=(\d*)-(\d*)/.exec(route.request().headers().range || ''); if (r) { const a = +r[1] || 0, z = r[2] ? +r[2] : body.length - 1; return route.fulfill({ status: 206, headers: { ...cors, 'content-type': type, 'content-range': `bytes ${a}-${z}/${body.length}` }, body: body.subarray(a, z + 1) }); } return route.fulfill({ status: 200, headers: { ...cors, 'content-type': type }, body }); };
    await ctx.route('https://cdn.standin.test/**', (route) => { const f = path.join(ASSETS, new URL(route.request().url()).pathname.slice(1)); return fs.existsSync(f) ? send(route, fs.readFileSync(f), /webm/.test(f) ? 'video/webm' : /png/.test(f) ? 'image/png' : /wav/.test(f) ? 'audio/wav' : 'audio/mpeg') : route.fulfill({ status: 404, headers: cors, body: '' }); });
    await ctx.route('https://sb.standin.test/storage/v1/object/public/**', (route) => { const k = decodeURIComponent(new URL(route.request().url()).pathname.split('/storage/v1/object/public/')[1]); const e = idx[k]; return e ? send(route, fs.readFileSync(path.join(OUT, `${MODE}-store`, e.file)), e.type) : route.fulfill({ status: 404, headers: cors, body: '' }); });
    await ctx.route(/^http:\/\/127\.0\.0\.1:3244\/export-harness\.html/, (route) => route.fulfill({ status: 200, contentType: 'text/html', body: fs.readFileSync(path.join(__dirname, 'harness.html')) }));
    await page.goto(`${BASE}/export-harness.html`); const t0 = Date.now();
    try {
      const r = await Promise.race([page.evaluate((model) => window.run(model), models[key].model), new Promise((_, rej) => setTimeout(() => rej(new Error('export took longer than ' + (process.env.EXPORT_S || 240) + ' s')), (process.env.EXPORT_S || 240) * 1000))]);
      fs.writeFileSync(`${OUT}/${key}.mp4`, Buffer.from(r.b64, 'base64'));
      console.log(key, 'ok', r.mime, Math.round((Date.now() - t0) / 1000) + 's', 'hf', JSON.stringify(r.hf), models[key].layers.join(' '), errs.slice(0, 3));
    } catch (e) { console.log(key, 'FAIL', String(e).slice(0, 300), errs.slice(0, 3)); }
    await ctx.close();
  }
  await b.close();
})();
