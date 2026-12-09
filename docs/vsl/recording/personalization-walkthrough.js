const { start } = require('./lib');
(async () => {
  const r = await start('parte', true); const { page } = r;
  const T0 = Date.now(); const marks = [];
  const mark = (l) => { marks.push([((Date.now() - T0) / 1000).toFixed(1), l]); console.log('MARK', marks[marks.length - 1].join(' ')); };
  const step = async (name, fn) => { try { mark(name); await fn(); } catch (e) { console.log('FAIL', name, e.message.split('\n')[0].slice(0, 120)); await r.shot('fail_' + name); } };
  const scrollModal = async (px) => { await page.mouse.move(960, 600); await page.mouse.wheel(0, px); await r.wait(1200); };
  await step('landing', async () => { await page.goto('https://go.smartvid.app/', { waitUntil: 'networkidle', timeout: 60000 }); await r.wait(2500); await page.mouse.wheel(0, 1000); await r.wait(2500); });
  await step('open_modal', async () => { await r.click(page.getByRole('button', { name: /Personalize This Demo/i }).first()); await r.wait(3000); });
  await step('step1_type', async () => {
    await r.type(page.getByPlaceholder('Your business name'), 'Kreindler & Kreindler LLP');
    await r.type(page.getByPlaceholder('https://yourbusiness.com'), 'https://www.kreindler.com/practices/inflight-personal-injury');
  });
  await step('find_assets', async () => { await r.click(page.getByRole('button', { name: /Find business assets/i })); await page.getByText(/Logo found/i).first().waitFor({ timeout: 90000 }); await r.wait(3000); });
  await step('bg_removal', async () => { await r.wait(3000); });
  await step('open_viewer', async () => { const tile = page.locator('img').filter({ hasNot: page.locator('x') }).nth(0); });
  await step('to_step2', async () => { await r.click(page.getByRole('button', { name: /^continue/i })); await r.wait(2500); });
  await step('step2_tabs', async () => {
    for (const tab of ['AI Demos', 'Motion Studio', 'Upload', 'AI Demos']) { await r.click(page.getByRole('tab', { name: new RegExp(tab, 'i') }).first()); await r.wait(2500); }
  });
  await step('step2_pick', async () => {
    await r.type(page.getByPlaceholder(/Search demos/).last(), 'Jumbo Jet'); await r.wait(2500);
    const sel = page.locator('[aria-label^="Select "]').first(); await r.click(sel); await r.wait(2500); await r.shot('picked');
  });
  await step('to_step3', async () => { await r.click(page.getByRole('button', { name: /^continue/i })); await r.wait(3000); });
  await step('remove_svg_logo', async () => {
    await page.getByText(/Your pictures in the video/i).first().scrollIntoViewIfNeeded(); await r.wait(2500);
    const btn = page.locator('xpath=//*[contains(text(),"kreindler-75th")]/ancestor::*[.//button[normalize-space()="Remove"]][1]//button[normalize-space()="Remove"]').first();
    if (await btn.count()) { await r.click(btn); await r.wait(2500); console.log('removed svg logo'); } else console.log('no svg logo row');
  });
  await step('step3_scroll', async () => { for (let i = 0; i < 5; i++) { await scrollModal(420); await r.wait(1800); } });
  await step('preview', async () => { await r.click(page.getByRole('button', { name: /Preview my video/i })); await r.wait(8000); });
  await step('before_after', async () => {
    const b = page.getByRole('button', { name: /^before$/i }).first(); await r.click(b); await r.wait(2500);
    const a = page.getByRole('button', { name: /^after$/i }).first(); if (await a.count()) { await r.click(a); await r.wait(2500); }
    await r.click(page.getByRole('button', { name: /Play preview/i }).first()); await r.wait(9000);
  });
  await step('designs', async () => { await r.click(page.getByRole('button', { name: /Browse all \d+ designs/i })); await r.wait(3000); });
  for (const tab of ['Lower thirds', 'Headlines', 'Logo reveals', 'Calls to action', 'Effects', 'Transitions']) {
    await step('tab_' + tab, async () => { await r.click(page.getByRole('tab', { name: new RegExp(tab, 'i') }).first()); await r.wait(3500); });
  }
  await step('add_lower_third', async () => { await r.click(page.getByRole('tab', { name: /Lower thirds/i }).first()); await r.wait(2000); await r.click(page.getByRole('button', { name: /Lower Third/i }).first()); await r.wait(5000); await r.shot('lt_added'); });
  await step('opening_scene', async () => { await r.click(page.getByRole('tab', { name: /Opening scene/i }).first()); await r.wait(3000); });
  await step('scroll_editor', async () => { for (let i = 0; i < 4; i++) { await scrollModal(500); await r.wait(2200); } await r.shot('editor'); });
  await step('approve', async () => { await r.click(page.getByRole('button', { name: /Approve this personalization/i })); await r.wait(3000); await r.shot('approved'); });
  await step('render', async () => { await r.wait(4000); });
  mark('end');
  require('fs').writeFileSync('marks_e.json', JSON.stringify(marks));
  const v = await r.close(); console.log('VIDEO', v);
})();
