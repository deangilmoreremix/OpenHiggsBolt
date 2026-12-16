const { start } = require('./lib.real');
const REC = process.env.REC === '1';
(async () => {
  const r = await start('real_thumb', { record: REC }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/image'); await r.wait(2500); await r.click(page.getByRole('button', { name: 'Thumbnail Studio' }).first(), 2500); await r.shot('open'); });
  await r.step('template_style', async () => { await r.click(page.getByRole('button', { name: 'Tutorial', exact: true }), 1500); await r.click(page.getByRole('button', { name: 'Bold Text', exact: true }), 1500); await r.shot('picked'); });
  if (process.env.DRY === '1') { await r.done(); process.exit(process.exitCode || 0); }
  await r.step('generate', async () => { const mine = async () => { const m = ((await page.locator('button[data-help="thumbnail view"]').allInnerTexts()).join(' ').match(/mine\s*\((\d+)\)/i)); return m ? Number(m[1]) : 0; }; const mine0 = await mine(); await r.click(page.getByRole('button', { name: /generate thumbnail/i }), 1500); await page.getByText(/generating/i).first().waitFor({ state: 'visible', timeout: 30000 }); await page.getByText(/generating/i).first().waitFor({ state: 'detached', timeout: 170000 }); await r.wait(3000); if ((await page.locator('div[style*="239, 68, 68"], div[style*="239,68,68"]').count()) > 0) throw new Error('thumbnail generation reported an error'); const t0 = Date.now(); while ((await mine()) <= mine0) { if (Date.now() - t0 > 60000) throw new Error('Mine gallery did not gain a new thumbnail'); await r.wait(1000); } await r.click(page.locator('button[data-help="thumbnail view"]').filter({ hasText: /mine/i }).first(), 1500); const newest = page.locator('div.grid.grid-cols-2 img').first(); await newest.waitFor({ state: 'visible', timeout: 30000 }); await newest.scrollIntoViewIfNeeded(); await r.shot('result'); });
  await r.done(); process.exit(process.exitCode || 0);
})();
