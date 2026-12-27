const { start } = require('./lib.real'); const H = require('./pz_helpers');
(async () => {
  const r = await start('pz_recast_simple', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await H.open(r, page); });
  await r.step('your_video_step', async () => { await r.click(page.getByRole('button', { name: /Your video/ }).first(), 1500); });
  await r.step('open_replace_person', async () => { await r.click(page.getByText(/Replace the person in this video/i).first(), 1500); await H.scrollBy(r, page, page.getByText(/Full body recast/i).first(), 260, 1500); await r.wait(1500); await r.shot('credit_note'); });
  await r.step('example_result', async () => { await H.scrollBy(r, page, page.getByText(/See an example result/i).first(), 300, 2000); await r.wait(2500); await r.shot('example'); });
  await r.step('inputs', async () => { await H.scrollBy(r, page, page.getByText(/Tips for a great result/i).first(), 700, 2500); await r.wait(1500); await r.shot('inputs'); });
  await r.step('inputs_hover', async () => { await r.hover(page.getByText(/Add a photo of the person/i).first(), 1500); await r.hover(page.getByText(/I have permission/i).first(), 1500); await r.shot('end'); });
  console.log('PRICETEXT', await page.evaluate(() => (document.body.innerText.match(/.{0,60}(\$\s?\d|credit).{0,60}/gi) || []).join(' || ')));
  await r.done(); process.exit(0);
})();
