const { start } = require('./lib.real');
(async () => {
  const r = await start('probe_ms2', { record: false }); const { page } = r;
  await r.goto('/studio/muapi-studio'); await r.wait(5000);
  const info = await page.evaluate(() => ({
    selects: [...document.querySelectorAll('select')].map(s => ({n: s.options.length, v: s.value, o: [...s.options].slice(0,6).map(o=>o.value)})),
    btns: [...document.querySelectorAll('button')].map(b => (b.innerText||'').trim().slice(0,30)).filter(Boolean).slice(0,40),
    ta: [...document.querySelectorAll('textarea,input[type=text]')].map(e => e.placeholder).slice(0,6),
  }));
  console.log(JSON.stringify(info));
  await r.shot('ms2'); process.exit(0);
})();
