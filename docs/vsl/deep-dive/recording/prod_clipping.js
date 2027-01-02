// AI Clipping on production (COORDS=1 for Coordinates Only): upload a long video, type the prompt, Generate, hover the gallery or click the timeline highlights.
// Env: QA_STATE, SRC (local mp4), SRC_URL (same mp4 already uploaded to MuAPI), OUT, COORDS.
const { chromium } = require('playwright'); const { attach, LOG } = require('./prod_bridge'); const fs = require('fs');
const URL = process.env.SRC_URL; const COORDS = process.env.COORDS === '1'; const D = COORDS ? 'cliprec4' : 'cliprec3'; const P = COORDS ? 'clip4_' : 'clip3_';
(async () => {
  const b = await chromium.launch({ executablePath: '/usr/bin/google-chrome', args: ['--no-sandbox', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ storageState: process.env.QA_STATE, viewport: { width: 1920, height: 1080 }, recordVideo: { dir: (process.env.OUT || '.') + '/' + D, size: { width: 1920, height: 1080 } } });
  await ctx.addInitScript(() => { const mk = () => { const d = document.createElement('div'); d.style.cssText = 'position:fixed;z-index:2147483647;pointer-events:none;width:26px;height:26px;border-radius:50%;border:3px solid #22d3ee;box-shadow:0 0 12px #22d3ee;left:-50px;top:-50px;transform:translate(-50%,-50%)'; document.documentElement.appendChild(d); addEventListener('mousemove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true); }; if (document.documentElement) mk(); else addEventListener('DOMContentLoaded', mk); });
  await attach(ctx, { budgetLeft: 0.3, uploads: [URL] });
  const page = await ctx.newPage(); const T0 = Date.now(); const mark = (l) => console.log('MARK', ((Date.now() - T0) / 1000).toFixed(2), l);
  const mv = async (loc, steps = 14) => { await loc.scrollIntoViewIfNeeded().catch(() => {}); const bb = await loc.boundingBox(); if (!bb) return false; await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps }); return true; };
  await page.goto('https://go.smartvid.app/studio/clipping', { waitUntil: 'domcontentloaded' }); await page.waitForTimeout(8000);
  const ov = page.locator('div.fixed.inset-0.z-\\[200\\]').first(); if (await ov.count()) { await ov.getByRole('button', { name: 'Close' }).click().catch(() => {}); await page.waitForTimeout(800); }
  await page.mouse.move(960, 300); mark('hero'); await page.waitForTimeout(1900);
  mark('up_start'); await page.mouse.move(489, 899, { steps: 16 }); await page.locator('input[type=file][accept="video/*"]').first().setInputFiles(process.env.SRC); await page.waitForTimeout(1700); mark('up_end');
  const ta = page.getByPlaceholder(/Describe prompt/i); await mv(ta, 10); await ta.click(); mark('type_start'); await page.keyboard.type('the most shareable, energetic moments that make someone want to try the product', { delay: 24 }); await page.waitForTimeout(400); mark('type_end');
  if (COORDS) { const co = page.getByText(/Coordinates Only/i).first(); await mv(co, 16); await page.waitForTimeout(350); mark('coords_start'); await co.click(); await page.waitForTimeout(700); mark('coords_end'); }
  const gen = page.getByRole('button', { name: /^Generate$/ }).first(); await mv(gen, 16); await page.waitForTimeout(300); mark('gen_click'); await gen.click();
  let done = false; for (let k = 0; k < 110; k++) { await page.waitForTimeout(3000); const t = await page.evaluate(() => document.body.innerText.replace(/\s+/g, ' ')); if (/EXTRACTED VIDEO CLIPS|HIGHLIGHTS TIMELINE/i.test(t)) { done = true; break; } }
  mark(done ? 'result' : 'TIMEOUT');
  if (!COORDS) {
    await page.waitForTimeout(900); mark('reveal_end');
    const vids = page.locator('video'); const n = await vids.count(); let h = 0;
    for (let i = 0; i < n && h < 3; i++) { const v = vids.nth(i); if (!(await v.isVisible().catch(() => false))) continue; const bb = await v.boundingBox(); if (!bb || bb.width > 600) continue; mark('hov' + h + '_start'); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2 - 60, { steps: 10 }); await page.waitForTimeout(1000); h++; }
    mark('hov_end');
  } else {
    await page.waitForTimeout(1400); mark('tl_end');
    for (const n of [2, 3]) { const hl = page.getByText('Highlight #' + n, { exact: true }).first(); if (await hl.count()) { await mv(hl, 14); await page.waitForTimeout(250); mark('j' + n + '_click'); await hl.click(); await page.waitForTimeout(1400); mark('j' + n + '_end'); } else console.log('NO HL', n); }
  }
  await page.screenshot({ path: (process.env.OUT || '.') + '/' + P + 'final.png' }); await page.waitForTimeout(800);
  console.log('BRIDGE', JSON.stringify(LOG.filter((l) => l[0] === 'EST' || l[1] === 'POST' || l[1] === 'UPLOAD').slice(0, 8)));
  await ctx.close(); await b.close();
})().catch((e) => { console.error('ERR', e.message); process.exit(1); });
