const { chromium } = require('playwright');
const fs = require('fs'); const S = process.env.VO09_WORK || __dirname;
(async () => {
  const models = JSON.parse(fs.readFileSync(S + '/vo09a-models.json'));
  const browser = await chromium.launch({ executablePath: process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  for (const key of (process.argv[2] ? process.argv[2].split(',') : Object.keys(models))) {
    const page = await browser.newPage();
    const errs = []; page.on('pageerror', (e) => errs.push(String(e).slice(0, 200))); page.on('console', (m) => { if (m.type() === 'error') errs.push('console: ' + m.text().slice(0, 200)); });
    await page.goto('http://127.0.0.1:3399/harness.html');
    const t0 = Date.now();
    try {
      const r = await page.evaluate((model) => window.run(model), models[key].model);
      fs.writeFileSync(`${S}/vo09a-out/${key}.mp4`, Buffer.from(r.b64, 'base64'));
      console.log(key, 'ok', r.mime, Math.round((Date.now() - t0) / 1000) + 's', 'hf', JSON.stringify(r.hf), errs.slice(0, 3));
    } catch (e) { console.log(key, 'FAIL', String(e).slice(0, 300), errs.slice(0, 3)); }
    await page.close();
  }
  await browser.close();
})();
