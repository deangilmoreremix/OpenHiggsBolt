// VO-10 slice D2 browser proof: the real EngagementReport markup (written by tests/outreach/engagementHonesty.vitest.test.js) in headless Chromium,
// checking what a person SEES for null (not measured) vs 0. Synthetic data, no network, no database.
//   E2E_OUT=<dir> npx vitest run tests/outreach/engagementHonesty.vitest.test.js
//   E2E_OUT=<dir> PW=<path to playwright> CHROMIUM=<chromium binary> node scripts/e2e-outreach-vo10d2/render.cjs
const fs = require('fs'); const path = require('path');
const { chromium } = require(process.env.PW || 'playwright');
const OUT = process.env.E2E_OUT; if (!OUT) throw new Error('set E2E_OUT');
let bad = 0; const check = (n, ok, d = '') => { if (!ok) bad++; console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${ok ? '' : '  ' + String(d).slice(0, 300)}`); };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--no-sandbox'] });
  const open = async (name) => { const p = await browser.newPage({ viewport: { width: 1400, height: 900 } }); await p.setContent(`<!doctype html><body style="font-family:sans-serif">${fs.readFileSync(path.join(OUT, `${name}.html`), 'utf8')}</body>`); return p; };
  let p = await open('mixed'); const t = await p.evaluate(() => document.body.innerText);
  const row = await p.evaluate(() => { const tr = [...document.querySelectorAll('[data-report-table] tbody tr')].find((r) => r.innerText.includes('Ann')); const h = [...document.querySelectorAll('[data-report-table] th')].map((x) => x.innerText); return Object.fromEntries([...tr.children].map((c, i) => [h[i], c.innerText])); });
  check('null pauses shows a dash', row.Pauses === '—', JSON.stringify(row));
  check('real 0 replays shows 0', row.Replays === '0');
  check('watch time shown per prospect', row['Watch time'] === '37s');
  check('button clicks labelled not bookings', /3 button clicks \(not bookings\)/.test(t) && !/Booked/.test(t));
  check('rates carry denominators', /\(2 of 4\)/.test(t));
  check('legend visible', /not measured/.test(await p.innerText('[data-report-legend]')));
  await p.screenshot({ path: path.join(OUT, 'report-mixed.png'), fullPage: true });
  p = await open('empty'); check('empty report: rate is a dash with 0 of 0, not 0%', /— \(0 of 0\) of opened/.test(await p.evaluate(() => document.body.innerText)));
  p = await open('notinstalled'); const th = await p.innerText('[data-report-thumbnails]'); check('thumbnails not installed: not measured, not "no clicks"', /not measured/.test(th) && !/No thumbnail clicks recorded/.test(th));
  await browser.close(); process.exit(bad ? 1 : 0);
})();
