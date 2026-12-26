// Edit Studio app: open /studio/edit/app-<APP>, add an input image by URL, optional style chip and extra text, Generate for real.
// Usage: APP=ai-stylist IMG=<url> [PRESET=Streetwear] [EXTRA=text] EST_USD=0.045 MAX_USD=0.1 REC=1 node app.real.js   (DRY=1 stops before Generate)
const { start } = require('./lib.real');
(async () => {
  const r = await start(process.env.NAME || 'real_app_' + process.env.APP, { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/edit/app-' + process.env.APP); await page.getByText(/Your result will appear here|RESULT/i).first().waitFor({ timeout: 150000 }); await r.wait(2500); await r.mark('app_open'); await r.shot('open'); });
  await r.step('input', async () => {
    const f = page.getByPlaceholder(/paste an? (image|video) URL/i).first();
    await r.type(f, process.env.IMG, 200); await r.wait(400); await r.click(page.getByRole('button', { name: 'Add', exact: true }).first(), 2500); await r.mark('input_added'); await r.shot('input');
  });
  if (process.env.PRESET) await r.step('preset', async () => { await r.click(page.locator('button', { hasText: new RegExp('^' + process.env.PRESET + '$') }).first(), 1200); await r.shot('preset'); });
  if (process.env.EXTRA) await r.step('extra', async () => { await r.type(page.getByPlaceholder(/Describe/i).first(), process.env.EXTRA, 300); await r.wait(600); await r.shot('extra'); });
  await r.step('generate', async () => {
    await r.markToasts();
    if (process.env.DRY === '1') { await r.shot('dry'); return; }
    await r.click(page.getByRole('button', { name: /^Generate$/ }).last(), 1500); await r.mark('generate_clicked');
    await page.getByRole('button', { name: 'Use as input' }).first().waitFor({ timeout: Number(process.env.WAIT_MS || 150000) }); await r.mark('result'); await r.wait(5500); await r.shot('result');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
