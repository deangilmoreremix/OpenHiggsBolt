// Layers Studio color grading (client-side, free): own picture on the canvas, open the Color Grading tab, drag Bloom / Halation / Film Grain sliders. No generation.
const { start } = require('./lib.real');
(async () => {
  const r = await start(process.env.NAME || 'real_colorgrade', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await r.goto('/studio/layers'); await r.wait(6500); });
  await r.step('add_image', async () => { await r.upload(page.locator('input[type=file]').first(), process.env.IMG, 4500); });
  await r.step('tab', async () => {
    await page.mouse.move(1097, 92, { steps: 12 }); await r.wait(600); await page.mouse.click(1097, 92); await r.wait(1500);
    const tab = page.getByText(/color grad/i).first(); await tab.waitFor({ timeout: 8000 }); await r.click(tab, 2000); await r.mark('grading_open'); await r.shot('tab');
  });
  const drag = async (label, steps, dir) => {
    try {
      const h = page.getByText(new RegExp('^' + label + '$')).first(); await h.scrollIntoViewIfNeeded({ timeout: 6000 }); await r.wait(900);
      const box = await h.evaluateHandle((el) => { let n = el; for (let i = 0; i < 6 && n; i++) { const s = n.querySelector && n.querySelector('input[type=range]'); if (s) return s; n = n.parentElement; } return null; });
      const el = box.asElement(); if (!el) { console.log('no slider for', label); return; }
      await el.scrollIntoViewIfNeeded(); await el.focus();
      for (let i = 0; i < steps; i++) { await page.keyboard.press(dir > 0 ? 'ArrowRight' : 'ArrowLeft'); await r.wait(140); }
      await r.mark('dragged_' + label);
    } catch (e) { console.log('drag skipped', label, e.message.slice(0, 80)); }
  };
  await r.step('bloom', async () => { await drag('Bloom', 18, 1); await r.wait(1500); });
  await r.step('halation', async () => { await drag('Halation', 18, 1); await r.wait(1500); });
  await r.step('grain', async () => { await drag('Film Grain', 18, 1); await r.wait(2500); await r.shot('graded'); });
  await r.done(); process.exit(process.exitCode || 0);
})();
