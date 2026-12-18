// Records the Video Pages demo: Create from website review, quality check, interactive video, lead form.
// STAND-IN DATA, NOT PRODUCTION: needs the stand-in stack from scripts/e2e-video-pages (fake Supabase on 54399, `next dev` on 3111,
// harness page app/harness-e2e). Discovery, library and page-save calls are answered in the browser with fixed data.
//   node scripts/e2e-demos/video-pages.cjs        (BASE=http://localhost:3111, CLIP=<local .webm for the interactive page>)
const fs = require('fs'); const { open, json } = require('./lib.cjs');
const BASE = process.env.BASE || 'http://localhost:3111'; const CLIP = process.env.CLIP || '/tmp/vp-clip.webm';
const seed = JSON.parse(fs.readFileSync(__dirname + '/../e2e-video-pages/seed.json', 'utf8'));
const wait = (p, ms) => p.waitForTimeout(ms);
(async () => {
  const { page: p, caption, finish } = await open({ name: 'video-pages-demo', cookies: [{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }] });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|example-bistro/, (r) => r.abort());
  await p.route('https://cdn.test/**', (r) => r.fulfill({ status: 200, contentType: 'video/webm', body: fs.readFileSync(CLIP) }));
  const row = { ...seed.pages.StartPage01, id: 'ExistPage01', title: 'Example Bistro launch page', published: false, view_count: 0 };
  await p.route('**/api/assets/library**', (r) => json(r, { assets: new URL(r.request().url()).searchParams.get('kind') === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }));
  await p.route('**/api/personalization/discover-assets', (r) => json(r, { status: 'complete', providerUsed: 'STAND-IN', discoveredAssets: [{ url: 'https://example-bistro.test/logo.png', type: 'image', category: 'logo', isSiteLogo: true }, { url: 'https://example-bistro.test/dish.jpg', type: 'image', category: 'product' }], businessProfile: { name: 'Example Bistro', tagline: 'Fresh pasta daily', description: 'Family-run kitchen.', phone: '+1 555 010 2030', services: [{ name: 'Catering', description: 'Events up to 200' }] } }));
  let created = false;
  await p.route('**/api/landing-pages', (r) => r.request().method() === 'GET' ? json(r, { pages: created ? [row] : [row] }) : json(r, { page: { ...row, id: 'NewPage0001' } }));
  await p.route('**/api/landing-pages/ExistPage01', (r) => json(r, { page: row }));
  await p.route('**/api/landing-pages/ExistPage01/**', (r) => json(r, { contacts: [], stats: {}, leads: [] }));

  // 1. Create from website
  await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('text=Video Pages', { timeout: 90000 }); await wait(p, 2500);
  await caption('1. Create from website: type the business website (a made-up one)');
  await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 120000 }); await wait(p, 1800);
  await p.click('button:has-text("Create from website")'); await p.waitForSelector('input', { timeout: 20000 }); await wait(p, 1200);
  const input = p.locator('[role=dialog] input[type=text], [role=dialog] input:not([type])').first();
  await input.click(); await input.type('https://example-bistro.test', { delay: 55 }); await wait(p, 800);
  await p.click('[role=dialog] button:has-text("Read my website")').catch(() => {});
  await p.waitForSelector('input[value="Example Bistro"]', { timeout: 30000 }); await wait(p, 1000);
  await caption('Review screen: facts and pictures start unapproved; nothing reaches the page until you approve');
  await wait(p, 3500);
  await p.mouse.wheel(0, 300); await wait(p, 1500);

  // 2. Quality check in the editor
  await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('text=Example Bistro launch page', { timeout: 90000 }); await wait(p, 2500);
  await caption('2. Editor: open a page, then its Quality check');
  await p.click('text=Example Bistro launch page'); await p.waitForSelector('text=Quality check', { timeout: 120000 }); await wait(p, 2000);
  await p.click('summary:has-text("Quality check")'); await wait(p, 1800);
  await caption('Quality check lists what to fix before publishing (stand-in page)');
  await p.locator('summary:has-text("Quality check")').scrollIntoViewIfNeeded().catch(() => {}); await wait(p, 3000);

  // 3. Interactive video
  await caption('3. Interactive video: chapters, a timed button and an end screen (generated test clip)');
  await p.goto(`${BASE}/p/CuePage0001`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('video', { timeout: 60000 }); await wait(p, 2500);
  await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }); await wait(p, 3500);
  await p.evaluate(() => { const v = document.querySelector('video'); v.currentTime = Math.max(0, v.duration - 0.2); });
  await p.waitForFunction(() => document.querySelector('video').ended, null, { timeout: 15000 }).catch(() => {}); await wait(p, 2500);

  // 4. Lead form on a published page
  await caption('4. Lead form on a published page: a visitor fills it in and sends it');
  await p.goto(`${BASE}/p/SparkPage01`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  const form = p.locator('form').first(); await form.waitFor({ timeout: 60000 }); await form.scrollIntoViewIfNeeded(); await wait(p, 1500);
  await form.locator('input[name="name"], input[type=text]').first().type('Test Lead', { delay: 60 }).catch(() => {});
  await form.locator('input[type=email]').first().type('lead@example.com', { delay: 50 }); await wait(p, 800);
  await form.locator('button[type=submit]').first().click(); await wait(p, 3000);
  await finish(3.5);
  process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
