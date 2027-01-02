// Captures every SmartAgentSDR feature page (demo mode, sample data) in each site's colours.
//   node capture.cjs http://localhost:3999
const { chromium } = require('playwright');
const fs = require('node:fs');
const path = require('node:path');
const base = process.argv[2] || 'http://localhost:3999';
const features = require('./src/features.json');
const only = process.argv[3]?.split(',');

(async () => {
  const browser = await chromium.launch();
  const layout = only ? require('./src/layout.json') : {};
  for (const brand of ['remix', 'ohb']) {
    const out = path.join(__dirname, 'public/shots', brand);
    fs.mkdirSync(out, { recursive: true });
    const ctx = await browser.newContext({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 2, colorScheme: 'light' } /* app theme is set to dark below; an OS dark preference would let upstream's blue override the brand colours */);
    await ctx.addCookies([{ name: 'agentsdr-brand', value: brand, url: base }]);
    // Published videos must not show the recording machine's address or the upstream vendor's names.
    await ctx.addInitScript(() => {
      const fix = (t) => t.replace(/http:\/\/localhost:\d+/g, 'https://agentsdr.smartvid.app').replace(/kandid\.ai/gi, 'example.com').replace(/(?<!Smart)AgentSDR/g, 'SmartAgentSDR');
      setInterval(() => {
        const w = document.createTreeWalker(document.body || document, NodeFilter.SHOW_TEXT);
        for (let n; (n = w.nextNode());) {
          if (/Running on localhost|for local development/.test(n.data)) { let e = n.parentElement.closest('li') || n.parentElement; while (e.tagName !== 'LI' && e.parentElement && !e.querySelector('svg')) e = e.parentElement; e.style.display = 'none'; continue; }
          const v = fix(n.data); if (v !== n.data) n.data = v;
        }
        for (const i of document.querySelectorAll('input, textarea')) { const v = fix(i.value); if (v !== i.value) i.value = v; const h = fix(i.placeholder || ''); if (h !== (i.placeholder || '')) i.placeholder = h; }
      }, 50);
      localStorage.setItem('theme', 'dark');
      setInterval(() => { for (const e of document.querySelectorAll('a,button')) if (/Self-host it free/.test(e.textContent)) { let n = e; while (n.parentElement && n.parentElement.offsetHeight < 60) n = n.parentElement; n.style.display = 'none'; } }, 50);
    });
    const p = await ctx.newPage();
    await p.goto(base + '/demo'); await p.waitForTimeout(3000);
    for (const f of features) {
      if (only && !only.includes(f.id)) continue;
      await p.goto(base + f.href, { waitUntil: 'load' }); await p.waitForTimeout(3500); await p.waitForFunction(() => !/No organization/.test(document.body.innerText), null, { timeout: 15000 }).catch(() => console.log('still loading', f.id));
      await p.mouse.move(1900, 1070);
      const info = await p.evaluate(() => {
        const box = (e) => { const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; };
        const main = document.querySelector('main') || document.body;
        const seen = (e) => { const r = e.getBoundingClientRect(); return r.width > 30 && r.height > 20 && r.y >= 0 && r.bottom <= 1080 && r.x > 300; };
        const pick = [...main.querySelectorAll('button, a[role=button]')].filter((e) => seen(e) && e.textContent.trim().length > 2 && e.textContent.trim() !== '?' && getComputedStyle(e).backgroundColor !== 'rgba(0, 0, 0, 0)')[0]
          || [...main.querySelectorAll('button, [role=tab], input, table tbody tr, article, h2')].filter(seen)[0] || null;
        const dark = document.documentElement.classList.contains('dark');
        return { focus: pick ? box(pick) : null, focusText: pick ? pick.textContent.trim().slice(0, 40) : '', path: location.pathname, dark, brand: document.documentElement.dataset.brand || '', text: main.innerText.length };
      });
      await p.screenshot({ path: path.join(out, f.id + '.png') });
      let help = null;
      const q = p.locator('button', { hasText: /^\?$/ }).first();
      if (await q.isVisible().catch(() => false)) {
        await q.click(); await p.waitForTimeout(600);
        help = await p.evaluate(() => { const e = [...document.querySelectorAll('[role=dialog], .asdr-help, div')].filter((d) => { const s = getComputedStyle(d); const r = d.getBoundingClientRect(); return (s.position === 'fixed' || s.position === 'absolute') && r.width > 220 && r.width < 520 && r.height > 80 && r.height < 600 && r.x > 1200 && d.innerText.length > 40; })[0]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height }; });
        if (help) await p.screenshot({ path: path.join(out, f.id + '-help.png'), clip: { x: help.x, y: help.y, width: help.w, height: help.h } });
        await p.keyboard.press('Escape');
      }
      layout[f.id] = { ...(layout[f.id] || {}), [brand]: { ...info, help } };
      console.log(brand, f.id, info.path === f.href ? 'ok' : '-> ' + info.path, info.text, info.focusText.replace(/\n/g, ' '), help ? 'help' : 'no-help', info.brand);
    }
    await ctx.close();
  }
  fs.writeFileSync(path.join(__dirname, 'src/layout.json'), JSON.stringify(layout, null, 1) + '\n');
  await browser.close();
})();
