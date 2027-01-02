// Layers Studio on production: upload a poster, run Layer Decomposition, step through layers, hide one, hover Download All (1920x1080 recording).
// Env: QA_STATE (Playwright storageState of the signed-in QA account, kept outside the repo), POSTER (local png), POSTER_URL (the same png already uploaded to MuAPI), OUT.
const { chromium } = require('playwright'); const { attach, LOG } = require('./prod_bridge');
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox'] });
  const ctx = await b.newContext({ storageState: process.env.QA_STATE, viewport: { width: 1920, height: 1080 }, recordVideo: { dir: (process.env.OUT||'.')+'/layers_rec', size: { width: 1920, height: 1080 } } });
  await ctx.addInitScript(() => { const mk = () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;width:26px;height:26px;border-radius:50%;border:3px solid #22d3ee;box-shadow:0 0 12px #22d3ee;left:-50px;top:-50px;transform:translate(-50%,-50%)'; document.documentElement.appendChild(d); addEventListener('mousemove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true); }; if (document.documentElement) mk(); else addEventListener('DOMContentLoaded', mk); });
  await attach(ctx, { budgetLeft: 0.30, uploads: [process.env.POSTER_URL] });
  const page = await ctx.newPage(); const T0 = Date.now(); const mark = (l) => console.log('MARK', ((Date.now() - T0) / 1000).toFixed(1), l);
  const go = async (loc, ms = 900) => { await loc.scrollIntoViewIfNeeded().catch(() => {}); const bb = await loc.boundingBox(); if (!bb) return false; await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 26 }); await page.waitForTimeout(ms); return true; };
  await page.goto('https://go.smartvid.app/studio/layers', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(9000);
  const ov = page.locator('div.fixed.inset-0.z-\\[200\\]').first(); if (await ov.count()) { await ov.getByRole('button', { name: 'Close' }).click().catch(() => {}); await page.waitForTimeout(800); }
  mark('studio'); await page.waitForTimeout(1500);
  const plus = page.locator('button').filter({ hasText: /^\+$/ }).last(); const fcP = page.waitForEvent('filechooser', { timeout: 8000 }).catch(() => null);
  await go(plus, 500); await plus.click(); const fc = await fcP; if (fc) await fc.setFiles(process.env.POSTER); else await page.locator('input[type=file]').first().setInputFiles(process.env.POSTER);
  await page.waitForTimeout(5000); mark('uploaded');
  const sep = page.getByRole('button', { name: /Separate layers/i }); await go(sep, 1200); mark('click'); await sep.click();
  for (let k = 0; k < 45; k++) { await page.waitForTimeout(4000); const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')); if (/LAYER CAROUSEL/i.test(t)) break; }
  mark('result'); await page.waitForTimeout(1800);
  const btns = await page.evaluate(() => [...document.querySelectorAll('button')].filter(e => e.offsetParent).map(e => ((e.getAttribute('title') || '') + '|' + (e.getAttribute('aria-label') || '') + '|' + (e.innerText || '').trim().replace(/\s+/g, ' ')).slice(0, 50)));
  console.log('BTNS', JSON.stringify(btns.slice(0, 60)));
  const zr = page.locator('button').filter({ hasText: /^\d+%$/ }).first(); if (await zr.count()) { await go(zr, 600); await zr.click(); await page.waitForTimeout(1200); }
  const zo = page.locator('button[aria-label="Zoom out"]').first();
  for (let k = 0; k < 8; k++) { const bb = await page.evaluate(() => { const els = [...document.querySelectorAll('canvas,img')].filter(e => e.offsetParent); let best = null, a = 0; for (const e of els) { const r = e.getBoundingClientRect(); if (r.left < 1000 && r.width * r.height > a && r.top > 20) { a = r.width * r.height; best = r; } } return best ? [Math.round(best.left), Math.round(best.top), Math.round(best.width), Math.round(best.height)] : null; }); console.log('CANVAS', k, JSON.stringify(bb)); if (!bb || (bb[3] <= 900 && bb[2] <= 1300)) break; await go(zo, 300); await zo.click(); await page.waitForTimeout(700); }
  await page.screenshot({ path: (process.env.OUT || '.') + '/lay5_fit.png' }); mark('fit');
  // scroll the side panel so the carousel is fully visible
  const tg = page.locator('button').filter({ hasText: /👁/ }).first(); const tb = await tg.boundingBox().catch(() => null); console.log('TOGGLE', JSON.stringify(tb));
  if (!tb || tb.y + tb.height > 1030) { await page.mouse.move(1700, 650); await page.mouse.wheel(0, 420); await page.waitForTimeout(1500); } mark('scrolled');
  await page.screenshot({ path: (process.env.OUT || '.') + '/lay5_scrolled.png' });
  const next = page.locator('button').filter({ hasText: /^›$/ }).first();
  if (await next.count()) { for (let i = 0; i < 3; i++) { await go(next, 700); await next.click(); await page.waitForTimeout(1300); } mark('stepped'); } else console.log('NO NEXT BTN');
  const tog = page.locator('button').filter({ hasText: /👁/ }).first();
  if (await tog.count()) { await go(tog, 800); await tog.click(); await page.waitForTimeout(1600); mark('hidden'); } else console.log('NO TOGGLE BTN');
  const dl = page.locator('button').filter({ hasText: /Download All/i }).first();
  if (await dl.count()) { await go(dl, 1600); mark('hover download'); } else console.log('NO DOWNLOAD');
  await page.screenshot({ path: (process.env.OUT || '.') + '/lay5_end.png' }); await page.waitForTimeout(1200);
  console.log('BRIDGE', JSON.stringify(LOG.filter((l) => l[0] === 'EST' || l[1] === 'POST').slice(0, 6)));
  await ctx.close(); await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
