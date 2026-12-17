// Real AI Influencer run with explicit, friendly picks (the earlier take left hair unset and came out bald). Spends ~$0.12.
const { start } = require('./lib.real');
(async () => {
  const r = await start('real_influencer2', { record: process.env.REC === '1' }); const { page } = r;
  const chip = (n) => page.getByText(new RegExp('^' + n + '$')).first();
  // the builder's selected defaults (small horns, heterochromia, small mouth, tattoos) are toggled off on their tiles (img alt), not the summary chips below
  const tile = (n) => page.locator('img[alt="' + n + '"]').first();
  await r.step('open', async () => { await r.goto('/studio/ai-influencer'); await r.wait(2500); });
  await r.step('face', async () => {
    await r.click(chip('European'), 500); await r.click(chip('Brown'), 700); await r.shot('face');
  });
  await r.step('style', async () => {
    await r.click(page.getByRole('button', { name: /^Style$/ }).first(), 900);
    await r.click(chip('Long Hair'), 500); await r.shot('style');
  });
  await r.step('details', async () => { await r.type(page.getByPlaceholder(/Add extra details/), 'friendly smiling young woman with freckles, soft pastel studio lighting, warm approachable look, natural skin, no horns, no tattoos, smooth forehead', 700); await r.shot('details'); });
  if (process.env.DRY === '1') { await r.done(); process.exit(process.exitCode || 0); }
  await r.step('generate', async () => {
    const gal = () => page.locator('[role="button"] img[alt^="Character "]'); const gal0 = await gal().count();
    await r.click(page.getByRole('button', { name: /generate character/i }), 1200);
    await page.getByText('Generating your AI influencer').waitFor({ state: 'visible', timeout: 30000 });
    await page.getByText('Generating your AI influencer').waitFor({ state: 'detached', timeout: 170000 }); await r.wait(2500);
    if ((await page.locator('div.bg-red-500\\/10').count()) > 0) throw new Error('character generation reported an error');
    if ((await gal().count()) <= gal0) throw new Error('gallery did not gain a new character'); await r.shot('result');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
