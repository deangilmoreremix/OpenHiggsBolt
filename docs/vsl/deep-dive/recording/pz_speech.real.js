const { start } = require('./lib.real'); const H = require('./pz_helpers');
(async () => {
  const r = await start('pz_speech', { record: process.env.REC === '1' }); const { page } = r;
  const note = async (l) => console.log('STATE', l, (await page.evaluate(() => { const p = document.querySelector('[data-testid=spoken-panel]'); return p ? p.innerText.replace(/\n+/g, ' | ').slice(0, 700) : 'no panel'; })));
  await r.step('open', async () => { await H.open(r, page); });
  await r.step('step3', async () => { await r.click(page.getByRole('button', { name: /Personalize/ }).first(), 1500); });
  await r.step('what_to_personalize', async () => { await r.click(page.getByText('WHAT TO PERSONALIZE').first(), 1500); });
  await r.step('tick_spoken', async () => { await r.click(page.getByText('Spoken variables').first(), 2000); await H.scrollBy(r, page, page.getByTestId('spoken-panel'), 450, 1500); await r.shot('panel'); await note('panel'); });
  await r.step('type_script', async () => { const ta = page.getByTestId('spoken-script'); await r.click(ta, 300); await ta.fill(''); await ta.pressSequentially('Welcome to SmartVideo GO. This voice is made on your own computer.', { delay: 40 }); await r.wait(800); });
  await r.step('download_model', async () => { await r.click(page.getByTestId('spoken-download-btn'), 500); await r.wait(3000); await note('after_download_click'); await r.shot('downloading');
    for (let i = 0; i < 60; i++) { const dl = await page.getByTestId('spoken-download-btn').count(); const err = await page.getByTestId('spoken-error').count(); if (!dl || err) break; await r.wait(3000); } await note('after_download'); });
  await r.step('preview', async () => { await r.click(page.getByTestId('spoken-preview-btn'), 500); for (let i = 0; i < 40; i++) { if (await page.getByTestId('spoken-result').count() || await page.getByTestId('spoken-error').count()) break; await r.wait(2000); } await r.wait(1500); await note('after_preview'); await r.shot('preview'); });
  await r.step('add', async () => { if (await page.getByTestId('spoken-add-btn').isEnabled()) { await r.click(page.getByTestId('spoken-add-btn'), 3000); } await note('after_add'); await r.shot('added'); });
  await r.done(); process.exit(0);
})();
