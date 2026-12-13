const { start } = require('./lib.real');
(async () => {
  const r = await start('xpeek2', { record: false }); const { page } = r;
  await r.goto('/studio/image'); await r.wait(3000);
  await page.getByRole('button', { name: 'Thumbnail Studio' }).first().click(); await r.wait(3500);
  console.log((await page.locator('button, textarea, input').evaluateAll(els => els.map(e => (e.tagName + ':' + (e.getAttribute('aria-label') || e.placeholder || e.innerText || '').trim().slice(0, 30))).filter(Boolean))).slice(28, 80).join(' | '));
  await r.shot('thumb'); process.exit(0);
})();
