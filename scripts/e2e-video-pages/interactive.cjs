// Interactive video checks on a published page (real browser, real <video> playing a generated clip).
// Set CLIP to a local .webm to serve for https://cdn.test/clip.webm.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); const CLIP = process.env.CLIP; const results = [];
const check = (n, ok, x = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${x && !ok ? '  [' + x + ']' : ''}`); };
(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  for (const [w, h, tag] of [[1500, 1000, 'desktop'], [390, 844, 'mobile']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) errs.push(String(e).slice(0, 200)); });
    await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
    await p.route('https://cdn.test/**', (r) => (CLIP ? r.fulfill({ status: 200, contentType: 'video/webm', body: fs.readFileSync(CLIP) }) : r.abort()));
    await p.goto(`${BASE}/p/CuePage0001`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await p.waitForSelector('video', { timeout: 60000 }); await p.waitForTimeout(2500);
    check(`${tag}: chapters are listed`, (await p.locator('text=Details').count()) > 0 && (await p.locator('text=Intro').count()) > 0);
    check(`${tag}: the timed button is not shown before its time`, (await p.locator('a:has-text("Book a call"), button:has-text("Book a call")').count()) === 0);
    await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }); await p.waitForTimeout(2500);
    check(`${tag}: the timed button appears while playing`, (await p.locator('a:has-text("Book a call"), button:has-text("Book a call")').count()) > 0);
    check(`${tag}: the hotspot is a real keyboard-reachable control`, (await p.locator('a:has-text("See pricing"), button:has-text("See pricing")').first().evaluate((el) => el.tabIndex >= 0).catch(() => false)));
    await p.screenshot({ path: path.join(OUT, `interactive-${tag}.png`) });
    await p.evaluate(() => { const v = document.querySelector('video'); v.currentTime = Math.max(0, v.duration - 0.2); }); await p.waitForFunction(() => document.querySelector('video').ended, null, { timeout: 15000 }).catch(() => {}); await p.waitForTimeout(1500);
    await p.screenshot({ path: path.join(OUT, `interactive-end-${tag}.png`) });
    check(`${tag}: the end screen shows when the video ends`, (await p.locator('text=Thanks for watching').count()) > 0);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${tag}: no horizontal overflow`, ov <= 0, String(ov)); check(`${tag}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close(); const ok = results.filter(Boolean).length; console.log(`${ok}/${results.length} checks passed`); process.exit(ok === results.length ? 0 : 1);
})();
