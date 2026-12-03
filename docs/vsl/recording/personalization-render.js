const { start } = require('./lib');
async function run(label, o) {
  const r = await start('b_' + label, false); const { page } = r;
  await page.goto('https://go.smartvid.app/', { waitUntil: 'networkidle', timeout: 60000 }); await r.wait(1000);
  await r.click(page.getByRole('button', { name: /Personalize This Demo/i }).first()); await r.wait(1000);
  await page.getByPlaceholder('Your business name').fill('Kreindler & Kreindler LLP');
  await page.getByPlaceholder('https://yourbusiness.com').fill('https://www.kreindler.com/practices/inflight-personal-injury');
  await page.getByRole('button', { name: /Find business assets/i }).click();
  await page.getByText(/Logo found/i).first().waitFor({ timeout: 90000 }); await r.wait(3000);
  await page.getByRole('button', { name: /^continue/i }).click(); await r.wait(1500);
  await page.getByRole('tab', { name: /AI Demos/i }).first().click(); await r.wait(800);
  if (o.tabs2) for (const tab of ['Motion Studio', 'Upload', 'AI Demos']) { await page.getByRole('tab', { name: new RegExp(tab, 'i') }).first().click(); await r.wait(1200); }
  await page.getByPlaceholder(/Search demos/).last().fill('Jumbo Jet'); await r.wait(2000); await page.locator('[aria-label^="Select "]').last().click(); await r.wait(1500);
  await page.getByRole('button', { name: /^continue/i }).click(); await r.wait(2000);
  if (o.scroll3) { for (let i = 0; i < 5; i++) { await page.mouse.move(700, 500); await page.mouse.wheel(0, 420); await r.wait(600); } }
  await page.getByRole('button', { name: /Preview my video/i }).click(); await r.wait(8000);
  if (o.ba) { await page.getByRole('button', { name: /^before$/i }).first().click(); await r.wait(1500); await page.getByRole('button', { name: /Play preview/i }).first().click(); await r.wait(5000); }
  if (o.tabs4) { await page.getByRole('button', { name: /Browse all \d+ designs/i }).click(); await r.wait(1500); for (const tab of ['Lower thirds', 'Headlines', 'Logo reveals', 'Calls to action']) { await page.getByRole('tab', { name: new RegExp(tab, 'i') }).first().click(); await r.wait(2500); } await page.getByRole('tab', { name: /Lower thirds/i }).first().click(); await r.wait(1500); await page.getByRole('button', { name: /Lower Third/i }).first().click(); await r.wait(3000); }
  if (o.opening) { await page.getByRole('tab', { name: /Opening scene/i }).first().click(); await r.wait(2000); }
  await page.getByRole('button', { name: /Approve this personalization/i }).click(); await r.wait(2000);
  await page.getByRole('button', { name: /Render branded video/i }).click();
  const t0 = Date.now(); let done = false;
  for (let i = 0; i < 20; i++) { await r.wait(6000); const t = await r.text(); if (/Download video/i.test(t)) { done = true; break; } }
  if (done) { const dl = page.getByRole('button', { name: /Download video/i }).first(); const [d] = await Promise.all([page.waitForEvent('download', { timeout: 30000 }), dl.click()]); await d.saveAs('rendered_kreindler.mp4'); console.log('DOWNLOADED', d.suggestedFilename()); }
  const t = await r.text();
  console.log(label, 'done', done, Math.round((Date.now() - t0) / 1000), '|', (t.match(/[^\n]*(Error loading|could not|failed|unable)[^\n]*/gi) || []).slice(0, 3).join(' || ').slice(0, 300));
  await r.close();
}
(async () => { await run('dl', { tabs4: 1 }); })();
