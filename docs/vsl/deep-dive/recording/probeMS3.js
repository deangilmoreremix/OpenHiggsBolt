const { start } = require('./lib.real');
(async () => {
  const r = await start('probe_ms3', { record: false }); const { page } = r;
  await r.goto('/studio/muapi-studio'); await r.wait(4000);
  await page.getByRole('button', { name: /bytedance-seededit-v3/ }).first().click(); await r.wait(1500);
  await r.shot('ms3a');
  const txt = await page.evaluate(() => [...document.querySelectorAll('input')].map(i=>i.placeholder));
  console.log(JSON.stringify(txt));
  const items = await page.evaluate(() => [...document.querySelectorAll('[role=option],li,button')].map(e=>(e.innerText||'').trim().split('\n')[0]).filter(t=>/flux|schnell|nano|imagen|hidream/i.test(t)).slice(0,15));
  console.log(JSON.stringify(items));
  process.exit(0);
})();
