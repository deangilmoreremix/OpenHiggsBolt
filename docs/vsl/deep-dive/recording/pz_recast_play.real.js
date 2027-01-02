const { start } = require('./lib.real'); const H = require('./pz_helpers');
(async () => {
  const r = await start('pz_recast_play', { record: process.env.REC === '1' }); const { page } = r;
  const play = () => page.evaluate(() => { document.querySelectorAll('video').forEach((v) => { try { v.muted = true; if (v.readyState >= 1 && v.currentTime < 4) v.currentTime = Math.min(5, Math.max(0, (v.duration || 7) - 1)); v.play().catch(() => {}); } catch (e) {} }); });

  await r.step('open', async () => { await H.open(r, page); });
  await r.step('advanced_mode', async () => { await r.click(page.getByRole('button', { name: /ADVANCED EDITING/i }).first(), 2000); });
  await r.step('recast_tab', async () => { await r.click(page.getByText('Put a person in a video').first(), 2000); await play(); await r.wait(800); await play(); await r.shot('tab'); });
  await r.step('example_and_inputs', async () => { await H.scrollBy(r, page, page.getByText(/See an example result/i).first(), 350, 2500); await play(); await r.wait(2000); await r.shot('example'); });
  await r.step('inputs', async () => { await H.scrollBy(r, page, page.getByText(/Tips for a great result/i).first(), 600, 2500); await r.wait(1000); await r.click(page.getByText(/Tips for a great result/i).first(), 2500); await r.shot('tips'); });
  await r.step('hover_inputs', async () => { await r.hover(page.getByText(/Add a photo of the person/i).first(), 1500); await r.hover(page.getByText(/I have permission/i).first(), 1500); await play(); await r.wait(1500); await r.shot('end'); });
  console.log('TEXT', await page.evaluate(() => { const t = document.body.innerText; const i = t.indexOf('Full Body Recast', 400); return t.slice(i, i + 2500); }));
  console.log('PRICE', await page.evaluate(() => (document.body.innerText.match(/.{0,80}(\$\s?\d|credit).{0,80}/gi) || []).join(' || ')));
  await r.done(); process.exit(0);
})();
