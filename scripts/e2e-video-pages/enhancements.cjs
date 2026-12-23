// Browser checks for the Video Pages enhancements: Create from website, editor tools, responsive layouts.
// Needs the dev server + fake Supabase from run.sh (BASE can be overridden). Everything external is mocked in the browser.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const OUT = process.env.E2E_OUT || require('node:os').tmpdir();
const seed = JSON.parse(fs.readFileSync(__dirname + '/seed.json', 'utf8')); const results = [];
const check = (n, ok, x = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${x && !ok ? '  [' + x + ']' : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  for (const [w, h, tag] of [[1500, 1000, 'desktop'], [820, 1100, 'tablet'], [390, 844, 'mobile']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) errs.push(String(e).slice(0, 200)); });
    await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|example-bistro/, (r) => r.abort());
    await p.route('**/api/assets/library**', (r) => json(r, { assets: new URL(r.request().url()).searchParams.get('kind') === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }));
    let discoverCalls = 0;
    await p.route('**/api/personalization/discover-assets', (r) => { discoverCalls += 1; json(r, { status: 'complete', providerUsed: 'TEST', discoveredAssets: [{ url: 'https://example-bistro.test/logo.png', type: 'image', category: 'logo', isSiteLogo: true }, { url: 'https://example-bistro.test/dish.jpg', type: 'image', category: 'product' }], businessProfile: { name: 'Example Bistro', tagline: 'Fresh pasta daily', description: 'Family-run kitchen.', phone: '+1 555 010 2030', services: [{ name: 'Catering', description: 'Events up to 200' }] } }); });
    await p.route('**/api/landing-pages', (r) => r.request().method() === 'GET' ? json(r, { pages: [] }) : json(r, { page: { ...seed.pages.StartPage01, id: 'NewPage0001', published: false, config: JSON.parse(r.request().postData() || '{}').config || seed.pages.StartPage01.config } }));
    await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await p.waitForSelector('text=Video Pages', { timeout: 90000 }); await p.waitForTimeout(3000);
    await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 120000 });
    check(`${tag}: picker offers Create from website`, true);
    await p.screenshot({ path: path.join(OUT, `picker-${tag}.png`) });
    await p.click('button:has-text("Create from website")');
    await p.waitForSelector('input', { timeout: 20000 });
    const input = p.locator('[role=dialog] input[type=text], [role=dialog] input:not([type])').first();
    await input.fill('not a site'); await p.click('[role=dialog] button:has-text("Read my website")').catch(() => {});
    const bad = await p.locator('text=/valid|website|address/i').count();
    check(`${tag}: an invalid website is rejected without calling discovery`, bad > 0 && discoverCalls === 0, `calls=${discoverCalls}`);
    await input.fill('https://example-bistro.test');
    await p.click('[role=dialog] button:has-text("Read my website")').catch(() => {});
    await p.waitForSelector('input[value="Example Bistro"]', { timeout: 30000 }).catch(() => {});
    check(`${tag}: discovered facts are shown for review`, (await p.locator('input[value="Example Bistro"]').count()) > 0 && discoverCalls === 1, `calls=${discoverCalls}`);
    check(`${tag}: nothing is applied until approved (review note shown)`, (await p.locator('text=/until you approve|nothing is added/i').count()) > 0);
    await p.screenshot({ path: path.join(OUT, `website-review-${tag}.png`), fullPage: false });
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${tag}: no horizontal overflow in the picker`, ov <= 0, String(ov));
    check(`${tag}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }

  // ---- editor tools on an existing page (Design tab) ----
  for (const [w, h, tag] of [[1500, 1000, 'desktop'], [820, 1100, 'tablet'], [390, 844, 'mobile']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) errs.push(String(e).slice(0, 200)); });
    await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (r) => r.abort());
    const row = { ...seed.pages.StartPage01, id: 'ExistPage01', title: 'Existing page', published: false, view_count: 0 };
    await p.route('**/api/landing-pages', (r) => json(r, { pages: [row] }));
    await p.route('**/api/landing-pages/ExistPage01', (r) => json(r, { page: row }));
    await p.route('**/api/landing-pages/ExistPage01/**', (r) => json(r, { contacts: [], stats: {}, leads: [] }));
    await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await p.waitForSelector('text=Existing page', { timeout: 90000 }); await p.waitForTimeout(3000);
    await p.click('text=Existing page'); await p.waitForSelector('text=Quality check', { timeout: 120000 });
    for (const name of ['Business profile', 'Quality check', 'Publish settings', 'Version history']) check(`${tag}: editor shows ${name}`, (await p.locator(`text=${name}`).count()) > 0);
    check(`${tag}: the four existing tabs are still there`, (await p.locator('button:has-text("Design")').count()) > 0 && (await p.locator('button:has-text("Personal links")').count()) > 0 && (await p.locator('button:has-text("Leads")').count()) > 0 && (await p.locator('button:has-text("Analytics")').count()) > 0);
    await p.click('button:has-text("Business profile")'); await p.waitForTimeout(500);
    check(`${tag}: a page with no saved profile can add one from a website`, (await p.locator('input[aria-label="Business website"]').count()) > 0);
    if (tag === 'desktop') {
      await p.route('**/api/personalization/discover-assets', (r) => json(r, { status: 'complete', discoveredAssets: [], businessProfile: { name: 'Example Bistro', tagline: 'Fresh pasta daily' } }));
      await p.fill('input[aria-label="Business website"]', 'https://example-bistro.test'); await p.click('button:has-text("Read website")');
      await p.waitForSelector('input[value="Example Bistro"]', { timeout: 30000 }).catch(() => {});
      check('desktop: the profile from the website is shown for approval inside the editor', (await p.locator('input[value="Example Bistro"]').count()) > 0);
      await p.screenshot({ path: path.join(OUT, 'editor-business-profile-desktop.png') });
    }
    await p.click('summary:has-text("Quality check")'); await p.waitForTimeout(2500);
    check(`${tag}: quality check reports a result for a shipped design`, (await p.locator('text=/pass|no problems|ready|Must fix|Worth fixing|Tips/i').count()) > 0);
    await p.screenshot({ path: path.join(OUT, `editor-quality-${tag}.png`) });
    await p.click('summary:has-text("Publish settings")'); await p.waitForTimeout(800);
    await p.fill('#pp-slug', 'admin'); await p.waitForTimeout(500);
    check(`${tag}: a reserved link name is refused`, ((await p.locator('#pp-slug-err').innerText()) || '').length > 0);
    await p.fill('#pp-slug', 'my-bistro'); await p.waitForTimeout(500);
    check(`${tag}: a valid link name is accepted and shown as the public path`, (await p.locator('code:has-text("/p/my-bistro")').count()) > 0 && ((await p.locator('#pp-slug-err').innerText()) || '') === '');
    await p.screenshot({ path: path.join(OUT, `editor-publish-${tag}.png`) });
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${tag}: no horizontal overflow in the editor`, ov <= 0, String(ov));
    check(`${tag}: no page errors in the editor`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close();
  const ok = results.filter(Boolean).length; console.log(`${ok}/${results.length} checks passed`); process.exit(ok === results.length ? 0 : 1);
})();
