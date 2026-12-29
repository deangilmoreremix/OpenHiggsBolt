// VO-10 slice C browser proof. Loads the pages rendered by src/lib/landingPages/__tests__/personalThumbnailRender.test.jsx (the real Puck components, server-rendered, with the
// preview tags the personal link carries) into headless Chromium and checks what a visitor's browser and a link-preview scraper would read: the video poster and og:image of each
// prospect's page are THEIR thumbnail and nobody else's.
//   E2E_OUT=<dir> npx vitest run src/lib/landingPages/__tests__/personalThumbnailRender.test.jsx
//   E2E_OUT=<dir> PW=<path to playwright> node scripts/e2e-outreach-vo10c/render.cjs
// Chromium from /opt/pw-browsers (never `playwright install`). Not a deployed page, no network (pictures are not fetched), no real database. The <head> tags come from
// previewMetaTags fed with buildMetadata's output; Next's own head rendering is not run here.
const fs = require('fs'); const path = require('path');
const { chromium } = require(process.env.PW || 'playwright');
const OUT = process.env.E2E_OUT; if (!OUT) throw new Error('set E2E_OUT');
const css = ['puck-pages.css'].map((f) => { try { return fs.readFileSync(path.join(__dirname, '../../src/styles/landing-pages', f), 'utf8'); } catch { return ''; } }).join('\n');
const want = JSON.parse(fs.readFileSync(path.join(OUT, 'expect.json'), 'utf8'));
const results = []; const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 300) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + detail}`); };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--no-sandbox'] });
  const grab = async (name) => {
    const { html, head } = JSON.parse(fs.readFileSync(path.join(OUT, `${name}.html`), 'utf8'));
    const page = await (await browser.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.route('**/*', (r) => (r.request().url().startsWith('about:') || r.request().url().startsWith('data:') ? r.continue() : r.abort())); // pictures are never fetched
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">${head}<style>${css}</style></head><body>${html}</body></html>`, { waitUntil: 'load' });
    const info = await page.evaluate(() => ({
      posters: [...document.querySelectorAll('video')].map((v) => v.getAttribute('poster')).filter(Boolean),
      imgs: [...document.querySelectorAll('img')].map((i) => i.getAttribute('src')).filter(Boolean),
      og: document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '',
      tw: document.querySelector('meta[property="twitter:image"]')?.getAttribute('content') || '',
      active: document.querySelectorAll('script, iframe, [onerror], [onclick]').length,
    }));
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
    return { ...info, errors };
  };
  const ann = await grab('ann'); const bob = await grab('bob'); const cy = await grab('cy');
  const shows = (x, url) => x.posters.includes(url) || x.imgs.includes(url);
  check('Ann\'s page: the video poster is Ann\'s thumbnail', ann.posters.includes(want.ann), JSON.stringify(ann));
  check('Ann\'s page: og:image is Ann\'s thumbnail', ann.og === want.ann, ann.og);
  check('Bob\'s page: the video poster is Bob\'s thumbnail', bob.posters.includes(want.bob), JSON.stringify(bob));
  check('Bob\'s page: og:image is Bob\'s thumbnail', bob.og === want.bob, bob.og);
  check('Ann\'s page never shows Bob\'s thumbnail, and Bob\'s never shows Ann\'s', !shows(ann, want.bob) && ann.og !== want.bob && !shows(bob, want.ann) && bob.og !== want.ann, JSON.stringify({ ann, bob }));
  check('a prospect with no thumbnail keeps the page\'s own picture and preview', cy.posters.includes(want.generic) && cy.og === want.generic && !shows(cy, want.ann) && !shows(cy, want.bob), JSON.stringify(cy));
  check('no script, iframe or inline handler on any page, and no page error', [ann, bob, cy].every((x) => x.active === 0 && x.errors.length === 0), JSON.stringify([ann.active, bob.active, cy.active, ann.errors]));
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ at: new Date().toISOString(), browser: browser.version(), results }, null, 2));
  await browser.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
