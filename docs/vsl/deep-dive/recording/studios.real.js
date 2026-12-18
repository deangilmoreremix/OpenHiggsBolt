// Real recordings for Cinema and AI Influencer studios (local app + sandbox MuAPI access). Usage: STUDIO=cinema|influencer REC=1 node studios.real.js
const { start } = require('./lib.real');
const STUDIO = process.env.STUDIO || 'cinema';
const REC = process.env.REC === '1';
const CINEMA_PROMPT = process.env.CINEMA_PROMPT || 'A violinist playing alone on a city rooftop at golden hour, long shadows, shallow depth of field';
(async () => {
  const r = await start('real_' + STUDIO, { record: REC }); const { page } = r;
  if (STUDIO === 'cinema') {
    await r.step('open', async () => { await r.goto('/studio/cinema'); await r.wait(2500); });
    await r.step('prompt', async () => { await r.type(page.locator('textarea').first(), CINEMA_PROMPT, 800); await r.shot('typed'); });
    if (process.env.DRY === '1') { await r.done(); process.exit(process.exitCode || 0); }
    await r.step('shoot', async () => { await r.markToasts(); if (process.env.DRY === '1') return; await r.click(page.getByRole('button', { name: /^shoot$/i }), 1200); await r.waitDone(170000); await r.wait(2500); await r.shot('result'); });
  } else {
    await r.step('open', async () => { await r.goto('/studio/ai-influencer'); await r.wait(2500); await r.shot('builder'); if (process.env.CUTE === '1') { await r.click(page.getByText('Reset', { exact: true }).first(), 900); await r.type(page.getByPlaceholder(/Add extra details/), 'cute, friendly smiling young woman with freckles, soft pastel studio lighting, warm approachable look, natural skin, no tattoos, no horns', 700); await r.shot('cute_details'); } });
    if (process.env.DRY === '1') { await r.done(); process.exit(process.exitCode || 0); }
    await r.step('generate', async () => { const gal = () => page.locator('[role="button"] img[alt^="Character "]'); const gal0 = await gal().count(); await r.click(page.getByRole('button', { name: /generate character/i }), 1200); await page.getByText('Generating your AI influencer').waitFor({ state: 'visible', timeout: 30000 }); await page.getByText('Generating your AI influencer').waitFor({ state: 'detached', timeout: 170000 }); await r.wait(2500); if ((await page.locator('div.bg-red-500\\/10').count()) > 0) throw new Error('character generation reported an error'); if ((await gal().count()) <= gal0) throw new Error('gallery did not gain a new character (a failed run shows only a toast, so no gain means failure)'); await r.shot('result'); });
  }
  await r.done(); process.exit(process.exitCode || 0);
})();
