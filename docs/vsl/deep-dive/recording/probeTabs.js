const { start } = require('./lib.real');
(async () => {
  const r = await start('probe_tabs', { record: false }); const { page } = r;
  for (const tab of (process.env.TABS||'').split('|')) {
    await r.goto('/studio/image'); await r.wait(3500);
    try { await page.getByRole('button', { name: new RegExp(tab, 'i') }).first().click({ timeout: 8000 }); await r.wait(3000);
      const i = await page.evaluate(() => ({ ph: [...document.querySelectorAll('textarea,input[type=text],input:not([type])')].filter(e=>e.offsetParent).map(e=>e.placeholder).slice(0,6), files: [...document.querySelectorAll('input[type=file]')].map(e=>e.accept), btns: [...document.querySelectorAll('button')].filter(b=>b.offsetParent).map(b=>(b.innerText||'').trim().slice(0,24)).filter(Boolean).slice(30,70) }));
      console.log(tab, JSON.stringify(i)); await r.shot('tab_'+tab.replace(/\W/g,''));
    } catch (e) { console.log(tab, 'ERR', e.message.slice(0,80)); }
  }
  process.exit(0);
})();
