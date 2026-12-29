// Exports each model of $VO09F/models.json with the studio's own export runner (Chromium, WebCodecs) to $VO09F/out/<key>.mp4.
// Usage: VO09F=<dir> PLAYWRIGHT_NODE_MODULES=... node repairs-export.cjs [key,key]   (server: repairs-serve.cjs on PORT, default 3398)
const { chromium } = require('playwright'); const fs = require('fs');
const W = process.env.VO09F, PORT = process.env.PORT || 3398;
(async () => {
  const models = JSON.parse(fs.readFileSync(W + '/models.json'));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  for (const key of (process.argv[2] ? process.argv[2].split(',') : Object.keys(models))) {
    const page = await browser.newPage(); const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
    await page.goto(`http://127.0.0.1:${PORT}/harness.html`); const t0 = Date.now();
    try {
      const r = await Promise.race([page.evaluate((model) => window.run(model), models[key].model), new Promise((_, rej) => setTimeout(() => rej(new Error('timeout')), 240000))]);
      fs.writeFileSync(`${W}/out/${key}.mp4`, Buffer.from(r.b64, 'base64'));
      console.log(key, 'ok', r.mime, Math.round((Date.now() - t0) / 1000) + 's', 'hf', JSON.stringify(r.hf), errs.slice(0, 2));
    } catch (e) { console.log(key, 'FAIL', String(e).slice(0, 300), errs.slice(0, 3)); }
    await page.close();
  }
  await browser.close();
})();
