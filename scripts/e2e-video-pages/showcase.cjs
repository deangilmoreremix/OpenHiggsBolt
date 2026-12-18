// Captures full-size screenshots of the Video Pages modal and editor with every new panel open (stand-in backend).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const OUT = process.env.OUT || require('node:os').tmpdir();
const seed = JSON.parse(fs.readFileSync(__dirname + '/seed.json', 'utf8'));
const json = (route, obj) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(obj) });
const shot = async (p, name, opts = {}) => { await p.waitForTimeout(700); await p.screenshot({ path: path.join(OUT, name + '.png'), ...opts }); console.log('saved', name); };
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
  await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('text=Spring menu video', { timeout: 90000 }); await p.waitForTimeout(3000);
  await shot(p, '01-my-video-pages-list');

  // ---- the Video Pages modal (picker) ----
  await p.setViewportSize({ width: 1500, height: 1500 });
  await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 120000 }); await p.waitForTimeout(3000);
  await shot(p, '02-video-pages-modal-picker');
  await p.click('button:has-text("Launch video")'); await p.waitForTimeout(1500);
  await shot(p, '03-video-pages-modal-video-chosen');

  // ---- Create from website (new) ----
  await p.click('button:has-text("Create from website")'); await p.waitForTimeout(1000);
  await shot(p, '04-create-from-website-form');
  await p.fill('[role=dialog] input[type=text], [role=dialog] input:not([type])', 'https://example-bistro.test').catch(async () => { await p.locator('[role=dialog] input').first().fill('https://example-bistro.test'); });
  await p.click('button:has-text("Read my website")'); await p.waitForSelector('input[value="Example Bistro"]', { timeout: 30000 }); await p.waitForTimeout(1500);
  await p.setViewportSize({ width: 1500, height: 2300 }); await shot(p, '05-create-from-website-review');
  await p.locator('[role=dialog] input[type=checkbox]').evaluateAll((els) => els.forEach((e) => { if (!e.checked && !e.disabled) e.click(); })).catch(() => {});
  await shot(p, '06-create-from-website-review-approved');
  const approve = p.locator('button:has-text("Approve and see designs")'); if (await approve.count()) { await approve.first().click(); await p.waitForTimeout(2000); await p.setViewportSize({ width: 1500, height: 1700 }); await shot(p, '07-create-from-website-recommended-designs'); }
  await p.keyboard.press('Escape'); await p.keyboard.press('Escape'); await p.waitForTimeout(800);

  // ---- the editor ----
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.setViewportSize({ width: 1500, height: 1000 });
  await p.waitForSelector('text=Spring menu video', { timeout: 90000 }); await p.waitForTimeout(3000);
  await p.click('text=Spring menu video'); await p.waitForSelector('text=Quality check', { timeout: 120000 }); await p.waitForTimeout(4000);
  await shot(p, '08-editor-design-tab');
  await p.setViewportSize({ width: 1500, height: 3600 });
  await p.click('button:has-text("Business profile")'); await p.fill('input[aria-label="Business website"]', 'https://example-bistro.test'); await p.click('button:has-text("Read website")');
  await p.waitForSelector('input[value="Example Bistro"]', { timeout: 30000 }); await p.waitForTimeout(1500);
  await shot(p, '09-editor-business-profile-review', { fullPage: true });
  await p.locator('[data-business-profile-panel] input[type=checkbox]').evaluateAll((els) => els.forEach((e) => { if (!e.checked && !e.disabled) e.click(); })).catch(() => {});
  const save = p.locator('button:has-text("Save these details to this page")'); if (await save.count()) { await save.first().click(); await p.waitForTimeout(2000); }
  await shot(p, '10-editor-business-profile-saved-proposals', { fullPage: true });
  await p.click('summary:has-text("Quality check")'); await p.click('summary:has-text("Publish settings")'); await p.click('summary:has-text("Version history")'); await p.waitForTimeout(2500);
  await shot(p, '11-editor-all-panels-open', { fullPage: true });

  // ---- the other three tabs ----
  await p.setViewportSize({ width: 1500, height: 1900 });
  await p.click('button:has-text("Personal links")'); await p.waitForTimeout(3000); await shot(p, '12-tab-personal-links-campaign', { fullPage: true });
  await p.click('button:has-text("Leads")'); await p.waitForTimeout(3000); await shot(p, '13-tab-leads-scoring', { fullPage: true });
  await p.click('button:has-text("Analytics")'); await p.waitForTimeout(3000); await shot(p, '14-tab-analytics-insights', { fullPage: true });
  await b.close();
})().catch((e) => { console.error('FAILED', e.message.slice(0, 300)); process.exit(1); });
