// Workflows: open the real template, Builder graph, Duplicate (the app's own flow), Play, own picture, Run workflow (real vision -> nano-banana-2-edit -> kling i2v).
// The execute call is the only paid POST: it needs EST_USD <= MAX_USD, is spent once, and is blocked in DRY mode.
const { start } = require('./lib.real');
(async () => {
  const r = await start(process.env.NAME || 'real_workflows', { record: process.env.REC === '1' }); const { page } = r;
  let spent = false;
  await page.route(/\/api\/workflow\/[^/]+\/api-execute/, async (route) => {
    if (route.request().method() !== 'POST') return route.fallback();
    const est = parseFloat(process.env.EST_USD || ''); const max = parseFloat(process.env.MAX_USD || '0.5');
    if (process.env.DRY === '1') { console.log('DRY: workflow execute blocked', (route.request().postData() || '').slice(0, 300)); return route.abort(); }
    if (!(Number.isFinite(est) && est <= max) || spent) { console.log('COST GUARD blocked workflow execute', est, max, spent); return route.abort(); }
    spent = true; return route.fallback();
  });
  page.on('response', (x) => { if (/\/api\/workflow\/create/.test(x.url()) && x.request().method() === 'POST') x.json().then((j) => console.log('DUPLICATE', j.workflow_id)).catch(() => {}); });
  await r.step('open', async () => { await r.goto('/studio/workflows'); await r.wait(7000); });
  await r.step('template', async () => { await r.click(page.getByText(/Product Photoshoot and Video/i).first(), 1500); await r.wait(9000); await r.mark('playground'); });
  await r.step('builder', async () => { await r.click(page.getByText(/^BUILDER$/i).first(), 1500); await r.wait(5500); await r.mark('builder'); });
  await r.step('duplicate', async () => { await r.click(page.getByRole('button', { name: /^Duplicate$/i }).first(), 1500); await page.waitForURL(/\/workflow\/(?!cf0ccf45)[0-9a-f-]{36}/, { timeout: 60000 }); await r.wait(9000); await r.mark('duplicated'); });
  await r.step('play', async () => { await r.click(page.getByText(/^PLAY$/i).first(), 1500); await r.wait(2500); });
  await r.step('input', async () => {
    const box = page.locator('textarea, input[type=text]').first();
    await box.click(); await page.keyboard.press('Control+A'); await page.keyboard.type(process.env.IMG_URL, { delay: 4 }); await r.wait(1500);
  });
  await r.step('run', async () => {
    await r.click(page.getByRole('button', { name: /Run workflow/i }).first(), 1500); await r.mark('run_clicked');
    if (process.env.DRY === '1') { await r.wait(6000); await r.shot('dry'); return; }
    const t0 = Date.now(); while (Date.now() - t0 < Number(process.env.WAIT_MS || 480000)) { if (await page.locator('video').count() > 0) break; await r.wait(5000); }
    await r.mark('result'); await r.wait(6000); await r.shot('result');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
