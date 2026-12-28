// VO-10 slice B browser proof. Loads the pages rendered by src/lib/landingPages/__tests__/approvedVariantRender.test.jsx (the real Puck components, server-rendered)
// into headless Chromium and checks what a visitor sees: approved fields present, unapproved ones absent, the links the visitor can click.
//   E2E_OUT=<dir> npx vitest run src/lib/landingPages/__tests__/approvedVariantRender.test.jsx
//   E2E_OUT=<dir> PW=<path to playwright> node scripts/e2e-outreach-vo10b/render.cjs
// Chromium from /opt/pw-browsers (never `playwright install`). Not a deployed page, no network, no real database.
const fs = require('fs'); const path = require('path');
const { chromium } = require(process.env.PW || 'playwright');
const OUT = process.env.E2E_OUT; if (!OUT) throw new Error('set E2E_OUT');
const css = ['puck-pages.css'].map((f) => { try { return fs.readFileSync(path.join(__dirname, '../../src/styles/landing-pages', f), 'utf8'); } catch { return ''; } }).join('\n');
const results = []; const check = (name, ok, detail = '') => { results.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 300) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${ok ? '' : '  ' + detail}`); };
(async () => {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM || undefined, args: ['--no-sandbox'] });
  const shell = (body) => `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>${css}</style></head><body>${body}</body></html>`;
  const grab = async (name) => {
    const page = await (await browser.newContext({ viewport: { width: 1100, height: 800 } })).newPage();
    const errors = []; page.on('pageerror', (e) => errors.push(String(e)));
    await page.setContent(shell(fs.readFileSync(path.join(OUT, `${name}.html`), 'utf8')), { waitUntil: 'load' });
    const text = await page.evaluate(() => document.body.innerText);
    const links = await page.evaluate(() => [...document.querySelectorAll('a[href]')].map((a) => a.getAttribute('href')));
    const scripts = await page.evaluate(() => document.querySelectorAll('script, iframe, [onerror], [onclick]').length);
    await page.screenshot({ path: path.join(OUT, `${name}.png`), fullPage: true });
    return { text, links, scripts, errors };
  };
  const a = await grab('approved'); const n = await grab('none');
  for (const m of ['$1,200.00', 'Plumbing done right', '+1 813 555 0100', 'info@acme-plumbing.example']) check(`approved page shows "${m}"`, a.text.includes(m), a.text);
  check('approved page links: tel: and mailto: from the validated values', a.links.includes('tel:+18135550100') && a.links.includes('mailto:info@acme-plumbing.example'), a.links.join(' | '));
  check('approved page: no link other than https, tel:, mailto:, #', a.links.every((h) => /^(https:|tel:\+?\d+$|mailto:[^\s]+@[^\s]+$|#)/.test(h)), a.links.join(' | '));
  check('approved page: the rejected address is absent', !/Main St|Tampa/.test(a.text), a.text);
  check('approved page: the sender\'s own phone is replaced, not shown beside it', !a.text.includes('SENDER-PHONE-0000'), a.text);
  check('approved page: no gap marker, no script, no iframe, no inline handler', !/\[add:/.test(a.text) && a.scripts === 0 && a.errors.length === 0, `${a.scripts} ${a.errors}`);
  for (const m of ['$1,200', '555 0100', 'info@acme', 'Plumbing done right']) check(`unapproved page never shows "${m}"`, !n.text.includes(m), n.text);
  check('unapproved page keeps the generic page (sender\'s contact block)', n.text.includes('SENDER-PHONE-0000'), n.text);
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ at: new Date().toISOString(), browser: browser.version(), results }, null, 2));
  await browser.close();
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})();
