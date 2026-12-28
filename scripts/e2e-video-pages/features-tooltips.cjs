// Tooltips on the newer Video Pages controls (help text): hover, keyboard focus and tap each show the right words; Escape closes; the
// bubble stays inside the viewport and the page never scrolls sideways at 390 and 1280 px; the help button is a 44 px target.
//   SPECS=tooltips bash scripts/e2e-video-pages/run.sh
// STAND-INS: the real PublishPanel and VpTip mounted by a dev-only harness page (harness-tooltips.tsx), https origin faked. Not production.
const { chromium } = require('playwright');
const BASE = process.env.BASE || 'http://localhost:3111';
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
let failed = 0;
async function check(name, fn) { try { await fn(); console.log(`PASS  ${name}`); } catch (e) { failed++; console.log(`FAIL  ${name}\n      ${String((e && e.message) || e).slice(0, 600)}`); } }
const noSideScroll = (p) => p.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth + 1);
const inView = async (p) => p.evaluate(() => { const r = document.querySelector('[data-testid="vp-tip"]').getBoundingClientRect(); return r.left >= 0 && r.right <= document.documentElement.clientWidth && r.top >= 0 && r.bottom <= window.innerHeight; });

(async () => {
  const b = await chromium.launch();
  for (const [w, h, touch] of [[1280, 900, false], [390, 844, true]]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, hasTouch: touch, isMobile: touch, reducedMotion: 'reduce' });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (r) => r.abort());
    const p = await ctx.newPage();
    await p.goto(`${BASE}/harness-e2e-tooltips`, { waitUntil: 'domcontentloaded', timeout: 150000 });
    await p.waitForSelector('[data-vp-tip] button', { timeout: 90000 });
    await p.waitForTimeout(500);
    const btn = (id) => p.locator(`[data-vp-tip="${id}"] button`);
    const tip = p.locator('[data-testid="vp-tip"]');
    await check(`${w}px: no sideways scroll before and with a tip open`, async () => {
      assert(await noSideScroll(p), 'overflow before');
      await btn('statLeadRate').focus(); await tip.waitFor(); assert(await noSideScroll(p), 'overflow with tip');
    });
    await check(`${w}px: keyboard focus shows the words, aria-describedby points at them, Escape closes`, async () => {
      await p.keyboard.press('Escape'); await p.locator('body').click({ position: { x: 2, y: 2 } }).catch(() => {});
      await btn('statUnique').focus(); await tip.waitFor();
      assert(/no cookies/.test(await tip.textContent()), 'text');
      const id = await tip.getAttribute('id'); assert(id && (await btn('statUnique').getAttribute('aria-describedby')) === id, 'describedby');
      assert(await inView(p), 'tip inside viewport');
      await p.keyboard.press('Escape'); await tip.waitFor({ state: 'detached', timeout: 2000 });
    });
    await check(`${w}px: help buttons are at least 44 px and the tip does not capture the pointer`, async () => {
      for (const id of ['statViews', 'publishQr', 'scheduleGoLive']) {
        const bx = await btn(id).boundingBox(); assert(bx && bx.width >= 44 && bx.height >= 44, `${id} target ${JSON.stringify(bx)}`);
      }
      await btn('statViews').focus(); await tip.waitFor();
      assert((await tip.evaluate((e) => getComputedStyle(e).pointerEvents)) === 'none', 'pointer-events');
      await p.keyboard.press('Escape');
    });
    await check(`${w}px: the QR, share-picture and schedule help in the real Publish panel`, async () => {
      await p.waitForSelector('[data-testid="qr"]', { timeout: 30000 }); await p.waitForTimeout(300);   // the QR draws late and moves the content below it
      for (const [id, re] of [['publishQr', /general page/], ['publishShareCard', /nothing is uploaded/], ['scheduleGoLive', /Scheduled/], ['scheduleExpiry', /after the go-live time/]]) {
        await btn(id).scrollIntoViewIfNeeded();
        if (touch) await btn(id).tap(); else { await btn(id).hover(); }
        await tip.waitFor({ timeout: 5000 }).catch(() => { throw new Error(`${id}: no tip after tap`); }); const tx = await tip.textContent({ timeout: 3000 }).catch(() => null); assert(tx !== null, `${id}: tip vanished right after opening`); assert(re.test(tx), `${id} text`);
        assert(await inView(p), `${id} inside viewport`); assert(await noSideScroll(p), `${id} sideways scroll`);
        await p.keyboard.press('Escape'); await tip.waitFor({ state: 'detached', timeout: 2000 });
      }
    });
    if (touch) await check('390px: a tap elsewhere closes the tip', async () => {
      await btn('statViews').tap(); await tip.waitFor();
      await p.touchscreen.tap(20, 600); await tip.waitFor({ state: 'detached', timeout: 2000 });
    });
    else await check('1280px: hover opens, leaving closes', async () => {
      await btn('statViews').hover(); await tip.waitFor(); await p.mouse.move(5, 5); await tip.waitFor({ state: 'detached', timeout: 2000 });
    });
    await ctx.close();
  }
  await b.close();
  console.log(failed ? `${failed} FAILED` : 'ALL PASSED'); process.exit(failed ? 1 : 0);
})();
