// GO AI Studio: edit an existing image with a text instruction (default edit model), real run.
// Usage: IMG=<image url> PROMPT=<edit instruction> EST_USD=0.03 MAX_USD=0.1 REC=1 node edit.real.js   (DRY=1 stops before Generate)
const { start } = require('./lib.real');
(async () => {
  const r = await start(process.env.NAME || 'real_edit', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/muapi-studio'); await page.getByRole('button', { name: /bytedance-seededit-v3/ }).first().waitFor({ timeout: 120000 }); await r.wait(1500);
    for (let i = 0; i < 4; i++) { const rt = page.getByRole('button', { name: 'Retry' }); if (await rt.count()) { await rt.first().click(); await r.wait(4000); } else break; }
    await page.getByText(/Image URL/).first().waitFor({ timeout: 60000 }); });
  await r.step('tidy', async () => {
    const failed = page.locator('div:has(> div:has-text("FAILED"))').filter({ hasText: 'The generation failed' }).first();
    if (await failed.count()) { const bin = failed.locator('button:has-text("🗑")').first(); if (await bin.count()) { await bin.click(); await r.wait(1500); } }
  });
  if (process.env.MODEL) await r.step('model', async () => {
    await r.click(page.getByRole('button', { name: /bytedance-seededit-v3/ }).first(), 1500);
    await r.type(page.getByPlaceholder('Search models...'), process.env.MODEL, 400); await r.wait(1500); await r.shot('model_search');
    await r.click(page.getByText(new RegExp(process.env.MODEL_MATCH || process.env.MODEL, 'i')).first(), 2500);
    for (let i = 0; i < 4; i++) { const rt = page.getByRole('button', { name: 'Retry' }); if (await rt.count()) { await rt.first().click(); await r.wait(4000); } else break; }
    await page.getByText(/Image URL/).first().waitFor({ timeout: 60000 }); await r.shot('model_picked');
  });
  await r.step('url', async () => {
    await r.click(page.getByText(/^URL$/).first(), 800);
    const f = page.locator('input[placeholder*="http" i], input[placeholder*="url" i], input[type="url"]').first();
    await r.type(f, process.env.IMG, 300); await r.wait(500); await r.click(page.getByRole('button', { name: 'Add URL' }).first(), 1500); await r.shot('url');
  });
  await r.step('prompt', async () => { await r.type(page.getByPlaceholder('Enter your prompt here...'), process.env.PROMPT, 500); await r.shot('prompt'); });
  await r.step('generate', async () => {
    await r.markToasts();
    if (process.env.DRY === '1') return;
    await r.click(page.getByRole('button', { name: /^Generate$/ }).last(), 1500); await r.mark('generate_clicked');
    await r.waitDone(Number(process.env.WAIT_MS || 120000)); await r.mark('result'); await r.wait(5000); await r.shot('result');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
