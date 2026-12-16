// Design consistency screenshots: the same surfaces at 1500, 768 and 390 wide. OUT=<dir> LABEL=before|after node design-shots.cjs
// Needs the stand-in backend and a dev server (see README.md).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const OUT = process.env.OUT || require('node:os').tmpdir();
const seed = JSON.parse(fs.readFileSync(__dirname + '/seed.json', 'utf8'));
const json = (route, obj) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(obj) });
const LABEL = process.env.LABEL || 'after'; const WIDTHS = [1500, 768, 390]; let W = 1500;
const shot = async (p, name, opts = {}) => { const H = opts.h || (W < 800 ? 3200 : 1900); delete opts.h; await p.setViewportSize({ width: W, height: H }); await p.waitForTimeout(700); await p.screenshot({ path: path.join(OUT, `${name}-${LABEL}-${W}.png`), fullPage: true, ...opts }); console.log('saved', name, W); };
const now = Date.now(); const iso = (d) => new Date(now - d * 864e5).toISOString();
(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  const ctx = await b.newContext({ viewport: { width: 1500, height: 1000 } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const p = await ctx.newPage();
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|example-bistro/, (r) => r.abort());
  await p.route('**/api/assets/library**', (r) => json(r, { assets: new URL(r.request().url()).searchParams.get('kind') === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }));
  await p.route('**/api/personalization/discover-assets', (r) => json(r, { status: 'complete', providerUsed: 'TEST', discoveredAssets: [{ url: 'https://example-bistro.test/logo.png', type: 'image', category: 'logo', isSiteLogo: true }, { url: 'https://example-bistro.test/dish.jpg', type: 'image', category: 'product' }], businessProfile: { name: 'Example Bistro', tagline: 'Fresh pasta, made daily', description: 'A family-run kitchen serving handmade pasta since 1998.', phone: '+1 555 010 2030', address: '12 Market Street, Austin', hours: 'Tue-Sun 11am-10pm', services: [{ name: 'Catering', description: 'Events up to 200 guests' }, { name: 'Private dining', description: 'Rooms for 8 to 30' }], products: [{ name: 'Fresh pasta box', description: 'Four portions', price: 24, currency: 'USD' }] } }));
  const row = { ...seed.pages.StartPage01, id: 'ExistPage01', title: 'Spring menu video', published: true, view_count: 120 };
  await p.route('**/api/landing-pages', (r) => r.request().method() === 'GET' ? json(r, { pages: [row] }) : json(r, { page: { ...row, id: 'NewPage0001', published: false } }));
  await p.route('**/api/landing-pages/ExistPage01', (r) => json(r, { page: row }));
  await p.route('**/api/landing-pages/ExistPage01/**', (r) => {
    const u = new URL(r.request().url()).pathname;
    if (u.endsWith('/contacts/stats')) return json(r, { stats: [{ contactId: 'contactMaya1', views: 3, plays: 2, maxProgress: 75, completes: 0, ctaClicks: 1, leads: 1, lastSeen: iso(1) }, { contactId: 'contactJoe01', views: 1, plays: 0, maxProgress: 0, completes: 0, ctaClicks: 0, leads: 0, lastSeen: iso(2) }] });
    if (u.endsWith('/contacts')) return json(r, { contacts: [{ id: 'contactMaya1', page_id: 'ExistPage01', fields: { firstname: 'Maya', lastname: 'Chen', company: 'Brightline Bakery', city: 'Austin', email: 'maya@example.com' }, created_at: iso(3) }, { id: 'contactJoe01', page_id: 'ExistPage01', fields: { firstname: 'Joe', company: "Joe's Pizza", city: 'Denver' }, created_at: iso(3) }, { id: 'contactSam01', page_id: 'ExistPage01', fields: { firstname: 'Sam', company: 'Sam Autos' }, created_at: iso(2) }] });
    if (u.endsWith('/leads')) return json(r, { leads: [{ id: 'l1', contactId: 'contactMaya1', who: 'Maya Chen', kind: 'lead-form', createdAt: iso(1), answers: { 'YOUR NAME': 'Maya Chen', 'YOUR EMAIL': 'maya@example.com', budget: '5k-20k', timeframe: 'asap', source: 'newsletter' } }, { id: 'l2', contactId: null, who: 'Dan Ortiz', kind: 'lead-form', createdAt: iso(2), answers: { 'YOUR NAME': 'Dan Ortiz', 'YOUR EMAIL': 'dan@example.com', budget: 'under-1k', timeframe: 'exploring' } }, { id: 'l3', contactId: null, who: 'Priya Nair', kind: 'list-builder', createdAt: iso(4), answers: { 'YOUR NAME': 'Priya Nair', 'YOUR EMAIL': 'priya@example.com', budget: '1k-5k', timeframe: 'month' } }] });
    if (u.endsWith('/stats')) return json(r, { stats: { views: 120, plays: 64, completes: 31, ctaClicks: 18, leads: 9, uniqueContacts: 3, likes: 5 } });
    return json(r, {});
  });
  for (W of WIDTHS) {
    await p.setViewportSize({ width: W, height: 900 });
    await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await p.waitForSelector('text=Spring menu video', { timeout: 90000 }); await p.waitForTimeout(2500);
    await shot(p, 'my-pages-list');
    await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.screenshot({ path: path.join(OUT, `picker-${LABEL}-${W}.png`) }); console.log('saved picker', W);
    await p.click('button:has-text("Create from website")'); await p.waitForTimeout(800);
    await p.locator('[role=dialog] input').first().fill('https://example-bistro.test').catch(() => {});
    await p.click('button:has-text("Read my website")'); await p.waitForSelector('input[value="Example Bistro"]', { timeout: 30000 }); await p.waitForTimeout(1200);
    await p.locator('[data-from-website]').evaluate((el) => { el.style.maxHeight = 'none'; }).catch(() => {});
    await p.screenshot({ path: path.join(OUT, `create-from-website-${LABEL}-${W}.png`) }); console.log('saved create-from-website', W);
    await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(600);
    await p.setViewportSize({ width: W, height: 900 }); await p.reload({ waitUntil: 'domcontentloaded' });
    await p.waitForSelector('text=Spring menu video', { timeout: 90000 }); await p.waitForTimeout(2500);
    await p.click('text=Spring menu video'); await p.waitForSelector('text=Quality check', { timeout: 120000 }); await p.waitForTimeout(3500);
    await p.screenshot({ path: path.join(OUT, `editor-design-${LABEL}-${W}.png`) }); console.log('saved editor-design', W);
    await p.click('button:has-text("Business profile")'); await p.fill('input[aria-label="Business website"]', 'https://example-bistro.test'); await p.click('button:has-text("Read website")');
    await p.waitForSelector('input[value="Example Bistro"]', { timeout: 30000 }); await p.waitForTimeout(1200);
    await p.locator('[data-business-profile-panel] input[type=checkbox]').evaluateAll((els) => els.forEach((e) => { if (!e.checked && !e.disabled) e.click(); })).catch(() => {});
    const save = p.locator('button:has-text("Save these details to this page")'); if (await save.count()) { await save.first().click(); await p.waitForTimeout(1500); }
    await p.click('summary:has-text("Quality check")'); await p.click('summary:has-text("Publish settings")'); await p.click('summary:has-text("Version history")'); await p.waitForTimeout(2000);
    await shot(p, 'editor-panels-open', { h: W < 800 ? 7000 : 4200 });
    await p.click('button:has-text("Personal links")'); await p.waitForTimeout(2500); await shot(p, 'tab-personal-links');
    await p.click('button:has-text("Leads")'); await p.waitForTimeout(2500); await shot(p, 'tab-leads');
    await p.click('button:has-text("Analytics")'); await p.waitForTimeout(2500); await shot(p, 'tab-analytics');
  }
  await b.close();
})().catch((e) => { console.error('FAILED', e.message.slice(0, 300)); process.exit(1); });
