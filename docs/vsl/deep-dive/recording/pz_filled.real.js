// Personalize Step 3 filled in: a business name, logo and product photo the visitor supplies, wording typed in. No website scan, no credits.
const { start } = require('./lib.real'); const H = require('./pz_helpers');
const LOGO = process.env.PZ_LOGO, PHOTO = process.env.PZ_PHOTO;
(async () => {
  const r = await start('pz_filled', { record: process.env.REC === '1' }); const { page } = r;
  const pick = async (re) => (await page.evaluateHandle((src) => { const rx = new RegExp(src, 'i'); return [...document.querySelectorAll('input[type=file]')].find((e) => { const t = (e.parentElement && e.parentElement.innerText) || ''; return t.length < 90 && rx.test(t); }) || null; }, re)).asElement();
  await r.step('open', async () => { await H.open(r, page); });
  await r.step('name', async () => { await r.type(page.getByPlaceholder('Your business name').first(), 'Koaio Paris', 1200); });
  await r.step('advanced', async () => { await r.click(page.getByRole('button', { name: /ADVANCED EDITING/i }).first(), 1800); });
  await r.step('assets_tab', async () => { await r.click(page.getByText(/Logo, people, products/i).first(), 1800); });
  await r.step('upload', async () => {
    const logo = await pick('upload logo'); if (!logo) throw new Error('no logo input'); await logo.setInputFiles(LOGO); await r.wait(2500);
    const photos = await pick('add images'); if (!photos) throw new Error('no images input'); await photos.setInputFiles(PHOTO); await r.wait(2500); await r.shot('assets');
  });
  await r.step('simple', async () => { await r.click(page.getByRole('button', { name: /SIMPLE MODE/i }).first(), 1800); });
  await r.step('step3', async () => { await r.click(page.locator('button', { hasText: /Personalize/ }).first(), 2200); });
  await r.step('layout', async () => { await r.click(page.getByRole('button', { name: /Service Promotion/i }).first(), 2000); });
  await r.step('typing', async () => {
    const field = async (label) => (await page.evaluateHandle((l) => { const lab = [...document.querySelectorAll('label, div, span')].find((e) => e.children.length === 0 && e.innerText && e.innerText.trim().toLowerCase() === l); if (!lab) return null; let p = lab.parentElement; for (let i = 0; i < 3 && p; i++, p = p.parentElement) { const inp = p.querySelector('input[type=text], input:not([type])'); if (inp) return inp; } return null; }, label)).asElement();
    const h = await field('headline'); if (!h) throw new Error('no headline field'); await h.scrollIntoViewIfNeeded(); await h.click(); await page.keyboard.type('Scent of a new season', { delay: 55 }); await r.wait(900);
    await r.type(page.getByPlaceholder('A short line about what makes your business different').first(), 'Small-batch perfume, made in Paris', 1500);
    await r.shot('typed');
  });
  await r.step('use_photo', async () => { const b = page.getByRole('button', { name: /as the service image/i }).first(); await H.scrollBy(r, page, b, 200, 1500); await r.click(b, 1800); });
  await r.step('step4', async () => { await r.click(page.locator('button', { hasText: /Preview and approve/ }).first(), 3000); });
  await r.step('logo_layer', async () => { const sel = page.getByLabel('Layer image').first(); await sel.scrollIntoViewIfNeeded(); await sel.selectOption({ index: 1 }); await r.wait(1800); await r.shot('logo_set'); });
  await r.step('back3', async () => { await r.click(page.locator('button', { hasText: /Personalize/ }).first(), 2200); });
  await r.step('top', async () => { await r.wait(2500); });
  await r.step('placed', async () => { await H.scrollBy(r, page, page.getByText(/What will be placed on your video/i).first(), 160, 3000); await r.wait(5500); await r.shot('placed'); });
  console.log('PLACED', await page.evaluate(() => { const t = document.body.innerText; const i = t.indexOf('WHAT WILL BE PLACED'); return t.slice(i, i + 420).replace(/\n+/g, ' | '); }));
  await r.done(); process.exit(0);
})().catch(e => { console.error('ERR', e.message); process.exit(1); });
