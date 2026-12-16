const { start } = require('./lib.real');
(async () => {
  const r = await start('probe_ms5', { record: false }); const { page } = r;
  await r.goto('/studio/muapi-studio'); await r.wait(4000);
  await page.getByRole('button', { name: /bytedance-seededit-v3/ }).first().click(); await r.wait(1000);
  await page.getByPlaceholder('Search models...').fill('flux-schnell'); await r.wait(1500);
  const out = await page.evaluate(() => { const i=document.querySelector('input[placeholder="Search models..."]'); let n=i; for(let k=0;k<4;k++) n=n.parentElement; return [...n.querySelectorAll('*')].filter(e=>e.children.length===0 && /schnell/i.test(e.textContent)).map(e=>e.tagName+':'+e.textContent.trim().slice(0,60)); });
  console.log(JSON.stringify(out));
  process.exit(0);
})();
