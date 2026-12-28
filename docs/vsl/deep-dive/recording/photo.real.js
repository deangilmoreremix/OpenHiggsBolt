// Photo Studio (/photo-studio): pick a category and style, paste the product picture URL, press Generate photoshoot. PHOTO_SHIM=1, EST_USD.
const { start } = require('./lib.real');
(async () => {
  const r = await start(process.env.NAME || 'real_photo', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/photo-studio'); await r.wait(5000); });
  await r.step('category', async () => { await r.click(page.getByRole('button', { name: process.env.CATEGORY || 'Beauty' }).first(), 1500); });
  await r.step('style', async () => { await r.click(page.getByRole('button', { name: new RegExp(process.env.STYLE || 'Studio white') }).first(), 1500); });
  await r.step('product', async () => { await r.type(page.getByPlaceholder('Product image URL'), process.env.PRODUCT_URL, 300); await r.wait(2500); await r.shot('product'); });
  await r.step('direction', async () => { if (process.env.DIRECTION) await r.type(page.getByPlaceholder('Extra direction (optional)'), process.env.DIRECTION, 300); });
  await r.step('generate', async () => {
    await r.click(page.getByRole('button', { name: /Generate photoshoot/i }).first(), 1500); await r.mark('generate_clicked');
    if (process.env.DRY === '1') { await r.wait(3000); await r.shot('dry'); return; }
    const img = page.locator('img[src*="muapi"]').last(); await img.waitFor({ timeout: 240000 }); await r.mark('result'); await r.wait(1500); await img.evaluate((el) => el.scrollIntoView({ block: 'center', behavior: 'smooth' })); await r.wait(7000); await r.shot('result'); await r.shot('result');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
