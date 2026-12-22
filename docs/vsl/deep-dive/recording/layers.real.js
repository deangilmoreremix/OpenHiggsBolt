// Layers Studio: add the user's own picture, press Separate layers (real MuAPI layer decomposition). EST_USD/MAX_USD for the run.
const { start } = require('./lib.real');
(async () => {
  const r = await start(process.env.NAME || 'real_layers', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/layers'); await r.wait(6500); });
  await r.step('add_image', async () => { await r.move?.(page.locator('button.rounded-full').first()).catch?.(() => {}); await r.upload(page.locator('input[type=file]').first(), process.env.IMG, 4500); await r.shot('added'); });
  await r.step('describe', async () => { await r.type(page.getByPlaceholder(/Describe how to edit image or split layers/i), process.env.PROMPT || 'Split into background, perfume bottle and shadow layers', 400); });
  await r.step('generate', async () => {
    await r.markToasts();
    await r.click(page.getByRole('button', { name: /Separate layers/i }).first(), 1500); await r.mark('generate_clicked');
    if (process.env.DRY === '1') { await r.wait(5000); await r.shot('dry'); return; }
    await r.waitDone(Number(process.env.WAIT_MS || 240000)); await r.mark('result'); await r.wait(5000); await r.shot('result');
  });
  await r.step('explore', async () => {
    const tryDo = async (fn) => { try { await fn(); } catch (e) { console.log('explore step skipped:', e.message.slice(0, 80)); } };
    await tryDo(async () => { await r.click(page.getByTitle('Next Layer').first(), 2200); await r.click(page.getByTitle('Next Layer').first(), 2200); });
    await tryDo(async () => { await r.click(page.getByTitle('Toggle Visibility').first(), 2200); await r.click(page.getByTitle('Toggle Visibility').first(), 1500); });
    await r.mark('layers_stepped');
  });
  await r.step('grade', async () => {
    const tryDo = async (fn) => { try { await fn(); } catch (e) { console.log('grade step skipped:', e.message.slice(0, 80)); } };
    await tryDo(async () => { const h = page.getByText(/^Bloom$/).first(); await h.scrollIntoViewIfNeeded(); await r.click(h, 1500); });
    await tryDo(async () => { const sl = page.locator('input[type=range]:visible').first(); await sl.scrollIntoViewIfNeeded(); await sl.focus(); for (let i = 0; i < 14; i++) { await page.keyboard.press('ArrowRight'); await r.wait(180); } });
    await r.mark('graded'); await r.wait(2500); await r.shot('graded');
  });
  await r.done(); process.exit(process.exitCode || 0);
})();
