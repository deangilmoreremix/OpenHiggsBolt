// AI Clipping: upload the user's own long video, describe the highlights, Generate (real ai-clipping run). EST_USD/MAX_USD.
const { start } = require('./lib.real');
(async () => {
  const r = await start(process.env.NAME || 'real_clipping', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/clipping'); await r.wait(6500); });
  await r.step('upload', async () => { await r.upload(page.locator('input[type=file][accept="video/*"]').first(), process.env.SRC, 7000); await r.shot('uploaded'); });
  await r.step('prompt', async () => { await r.type(page.getByPlaceholder(/Describe prompt/i), process.env.PROMPT || 'the most shareable, energetic moments that make someone want to try the product', 400); });
  await r.step('coords', async () => { if (process.env.COORDS === '1') await r.click(page.getByText(/Coordinates Only/i).first(), 1500); });
  await r.step('generate', async () => {
    await r.markToasts();
    await r.click(page.getByRole('button', { name: /^Generate$/ }).first(), 1500); await r.mark('generate_clicked');
    if (process.env.DRY === '1') { await r.wait(5000); await r.shot('dry'); return; }
    await r.waitDone(Number(process.env.WAIT_MS || 420000)); await r.mark('result'); await r.wait(4000); await r.shot('result');
    if (process.env.COORDS !== '1') { try { const v = page.locator('video').first(); await v.scrollIntoViewIfNeeded(); await r.move?.(v); await v.hover(); await r.wait(5000); await r.mark('hover'); } catch (e) { console.log('hover skipped', e.message.slice(0, 80)); } }
    else { await r.wait(3000); try { await r.click(page.locator('[class*=timeline] button, [class*=highlight] button').first(), 3000); await r.mark('jumped'); } catch (e) { console.log('jump skipped', e.message.slice(0, 80)); } }
    await r.wait(3000); await r.shot('final');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
