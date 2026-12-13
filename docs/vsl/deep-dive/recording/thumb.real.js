const { start } = require('./lib.real');
const REC = process.env.REC === '1';
(async () => {
  const r = await start('real_thumb', { record: REC }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/image'); await r.wait(2500); await r.click(page.getByRole('button', { name: 'Thumbnail Studio' }).first(), 2500); await r.shot('open'); });
  await r.step('template_style', async () => { await r.click(page.getByRole('button', { name: 'Tutorial', exact: true }), 1500); await r.click(page.getByRole('button', { name: 'Bold Text', exact: true }), 1500); await r.shot('picked'); });
  if (process.env.DRY === '1') { await r.done(); process.exit(process.exitCode || 0); }
  await r.step('generate', async () => { const imgs0 = await page.locator('img').count(); await r.click(page.getByRole('button', { name: /generate thumbnail/i }), 1500); await page.getByText(/generating/i).first().waitFor({ state: 'visible', timeout: 30000 }); await page.getByText(/generating/i).first().waitFor({ state: 'detached', timeout: 170000 }); await r.wait(3000); if (await page.getByText(/failed|error|try again/i).first().isVisible().catch(() => false)) throw new Error('thumbnail generation reported an error'); if ((await page.locator('img').count()) <= imgs0) throw new Error('no new thumbnail image appeared'); await r.shot('result'); });
  await r.done(); process.exit(process.exitCode || 0);
})();
