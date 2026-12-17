// Real Lip Sync: upload a portrait + a short voice line, press Sync Lip, wait for the real result. Spends credits (see MAX_USD).
// PORTRAIT and AUDIO are absolute paths to files you own. DRY=1 blocks the generation POST.
const { start } = require('./lib.real');
(async () => {
  const r = await start('real_lipsync', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/image'); await r.wait(3500); });
  await r.step('tab', async () => { await r.click(page.getByRole('button', { name: /^Lip Sync/i }).first(), 2500); });
  await r.step('upload', async () => {
    // several studios mount hidden inputs; use the one whose container is actually on screen
    const idx = await page.locator('input[type=file][accept="image/*"]').evaluateAll((es) => es.findIndex((e) => { let n = e.parentElement; for (let i = 0; i < 4 && n; i++, n = n.parentElement) { const b = n.getBoundingClientRect(); if (b.width > 0 && b.height > 0 && b.top > 300) return true; } return false; }));
    const img = page.locator('input[type=file][accept="image/*"]').nth(Math.max(idx, 0));
    const aud = page.locator('input[type=file][accept="audio/*"]').first();
    await r.upload(img, process.env.PORTRAIT, 3500); await r.mark('portrait_in');
    await r.upload(aud, process.env.AUDIO, 3500); await r.mark('audio_in'); await r.shot('inputs');
  });
  await r.step('generate', async () => {
    await r.markToasts();
    await r.click(page.getByRole('button', { name: /Sync Lip/i }).first(), 1500); await r.mark('generate_clicked');
    if (process.env.DRY === '1') { await r.wait(3000); await r.shot('dry'); return; } await r.waitDone(300000); await r.mark('result'); await r.wait(4000); await r.shot('result');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
