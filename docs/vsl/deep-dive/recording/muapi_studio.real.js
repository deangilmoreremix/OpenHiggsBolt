// GO AI Studio ("Muapi Studio"): pick a model from the catalog, read the price chip, type a prompt, Generate for real.
// Spends credits: EST_USD = quoted estimate (flux-schnell-image), MAX_USD above it.
const { start } = require('./lib.real');
(async () => {
  const r = await start(process.env.NAME || 'real_muapi_studio', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/muapi-studio'); await r.wait(4500); });
  await r.step('model', async () => {
    await r.click(page.getByRole('button', { name: /bytedance-seededit-v3/ }).first(), 1500);
    await r.type(page.getByPlaceholder('Search models...'), process.env.MODEL || 'flux-schnell', 400); await r.wait(1500);
    await r.click(page.getByText(/Flux Schnell is a lightning-fast/).first(), 2500);
    await r.shot('model_picked');
  });
  await r.step('prompt', async () => { await r.type(page.getByPlaceholder('Enter your prompt here...'), process.env.PROMPT, 500); await r.shot('prompt'); });
  await r.step('generate', async () => {
    await r.markToasts();
    if (process.env.DRY === '1') return;
    await r.click(page.getByRole('button', { name: /^Generate$/ }).last(), 1500); await r.mark('generate_clicked');
    await r.waitDone(Number(process.env.WAIT_MS || 120000)); await r.mark('result'); await r.wait(4000); await r.shot('result');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
