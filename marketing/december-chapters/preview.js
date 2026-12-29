// Screenshots the chapter on a live copy of the sale page without publishing anything.
// node preview.js <patched index.html> <out dir> [https://site]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [, , html, out, site = 'https://smartvideo-go-december.netlify.app'] = process.argv;
const types = { '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp', '.webm': 'video/webm', '.mp4': 'video/mp4' };
(async () => {
  const b = await chromium.launch();
  for (const [name, width, height, reducedMotion] of [['desktop', 1440, 900, 'no-preference'], ['phone', 390, 844, 'no-preference'], ['still', 1440, 900, 'reduce']]) {
    const p = await b.newPage({ viewport: { width, height }, reducedMotion });
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.route(site + '/', (r) => r.fulfill({ contentType: 'text/html', body: fs.readFileSync(html) }));
    await p.route(site + '/chapters/**', (r) => {
      const f = path.basename(new URL(r.request().url()).pathname);
      const local = fs.existsSync(path.join(__dirname, f)) ? path.join(__dirname, f) : path.join(__dirname, 'media', f);
      r.fulfill({ contentType: types[path.extname(f)], body: fs.readFileSync(local) });
    });
    await p.goto(site + '/', { waitUntil: 'domcontentloaded' });
    for (const id of ['personalization-modal', 'free-on-your-computer', 'personalized-thumbnails', 'video-pages']) {
      const s = p.locator('#' + id);
      await s.locator('.gc-win').scrollIntoViewIfNeeded();
      await p.waitForTimeout(800);
      const selected = () => s.locator('[aria-selected=true]').getAttribute('id');
      const before = await selected();
      const playing = await s.locator('video').evaluateAll((v) => v.map((x) => !x.paused));
      await p.waitForTimeout(4600);
      const after = await selected();
      await s.locator('[role=tab]').first().click();
      const broken = [];
      for (const img of await s.locator('img').all()) {
        if (!(await img.evaluate((i) => { i.loading = 'eager'; return i.decode().then(() => true, () => false); }))) broken.push(await img.getAttribute('src'));
      }
      await s.screenshot({ path: path.join(out, `${id}-${name}.png`), style: 'header,.hdr,dialog{visibility:hidden!important}' });
      console.log(name, id, before, '->', after, 'video playing:', playing.join(), 'broken:', broken.join() || 'none');
    }
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    console.log(name, { overflow, errors });
    await p.close();
  }
  await b.close();
})();
