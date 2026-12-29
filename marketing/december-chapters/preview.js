// Screenshots the chapter on a live copy of the sale page without publishing anything.
// node preview.js <patched index.html> <out dir> [https://site]
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const [, , html, out, site = 'https://smartvideo-go-december.netlify.app'] = process.argv;
const types = { '.css': 'text/css', '.js': 'text/javascript', '.webp': 'image/webp' };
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
    const s = p.locator('#personalization-modal');
    await s.scrollIntoViewIfNeeded();
    await p.waitForTimeout(1500);
    const selected = () => s.locator('[aria-selected=true]').getAttribute('id');
    await s.locator('.gc-win').scrollIntoViewIfNeeded();
    const before = await selected();
    await p.waitForTimeout(4600);
    const after = await selected();
    await s.locator('#gc-t3').click();
    const clicked = await selected();
    const overflow = await p.evaluate(() => document.documentElement.scrollWidth - innerWidth);
    for (const img of await s.locator('img').all()) await img.evaluate((i) => i.decode().catch(() => {}));
    await s.screenshot({ path: path.join(out, `chapter-${name}.png`) });
    console.log(name, { before, after, clicked, overflow, errors });
    await p.close();
  }
  await b.close();
})();
