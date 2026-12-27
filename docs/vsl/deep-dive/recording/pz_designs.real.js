const { start } = require('./lib.real'); const H = require('./pz_helpers');
(async () => {
  const r = await start('pz_designs', { record: process.env.REC === '1' }); const { page } = r;
  await r.step('open', async () => { await H.open(r, page); });
  await r.step('step4', async () => { await r.click(page.getByRole('button', { name: /Preview and approve/ }).first(), 2500); });
  await r.step('recommended', async () => { await H.scrollBy(r, page, page.getByText('RECOMMENDED DESIGNS', { exact: false }).first(), 650, 2500); await r.wait(1000); await r.shot('recommended'); });
  await r.step('browse_all_146', async () => { await r.click(page.getByRole('button', { name: /Browse all \d+ designs/i }).first(), 2500); await r.shot('browse_all'); });
  await r.step('templates_panel', async () => { await H.scrollBy(r, page, page.getByText('VIDEO TEMPLATES').first(), 250, 1800); await r.wait(1200); await r.shot('panel'); });
  const chip = (n) => page.locator('button, [role=tab], [role=button]').filter({ hasText: new RegExp('^\\s*' + n + '\\s*\\d+\\s*$') }).first();
  const count = async (l) => console.log('COUNT', l, await page.evaluate(() => (document.body.innerText.match(/(All|Showing)[^\n]{0,30}templates\./g) || []).join(' | ')));
  await r.step('filter_headlines', async () => { await r.click(chip('Headlines'), 1800); await count('headlines'); await r.shot('headlines'); });
  await r.step('filter_lower_thirds', async () => { await r.click(chip('Lower thirds'), 1800); await count('lower thirds'); await r.shot('lowerthirds'); });
  await r.step('filter_logo_reveals', async () => { await r.click(chip('Logo reveals'), 1800); await count('logo'); });
  await r.step('all_then_search', async () => { await r.click(chip('All'), 1200); await r.type(page.getByPlaceholder(/Search by name or category/i).first(), 'chart', 2200); await count('search chart'); await r.shot('search'); });
  await r.step('scroll_results', async () => { await H.scrollBy(r, page, page.getByText('SEARCH TEMPLATES').first(), 520, 3000); await r.wait(1500); await r.shot('results'); });
  await r.step('animation_library_tabs', async () => { await H.scrollBy(r, page, page.getByText('SEARCH TEMPLATES').first(), 100, 500); console.log('LIB', await page.evaluate(() => (document.body.innerText.match(/ANIMATION LIBRARY[\s\S]{0,400}/) || [''])[0].replace(/\n+/g, ' | '))); });
  console.log('COUNTS', await page.evaluate(() => (document.body.innerText.match(/.{0,40}\d{2,3}\s+(templates|designs)|Browse all.{0,30}|Showing.{0,40}|SHOW MORE.{0,25}|ALL \(\d+\)/gi) || []).join(' || ')));
  await r.done(); process.exit(0);
})();
