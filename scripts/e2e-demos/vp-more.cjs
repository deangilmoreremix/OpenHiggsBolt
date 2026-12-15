// More Video Pages demos. STAND-IN DATA, NOT PRODUCTION (see lib.cjs): stand-in Supabase on 54399, the app on BASE (default :3113, `next start` of a build that has
// app/harness-perf-editor = harness-page.tsx copied in), a generated test clip, made-up businesses (.example). Owner API routes are answered in the browser.
//   node scripts/e2e-demos/vp-more.cjs create|isolation|cues|leads
const fs = require('fs'); const { open, json } = require('./lib.cjs');
const BASE = process.env.BASE || 'http://127.0.0.1:3113'; const SB = 'http://127.0.0.1:54399'; const CLIP = process.env.CLIP || '/tmp/claude-0/s/071577131382/scratchpad/vp-clip.webm';
const HARNESS = process.env.HARNESS || '/harness-perf-editor';
const seed = JSON.parse(fs.readFileSync(__dirname + '/../e2e-video-pages/seed.json', 'utf8'));
const cookies = [{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }];
const wait = (p, ms) => p.waitForTimeout(ms);
const sdb = (path, body) => fetch(SB + path, { method: 'POST', body: JSON.stringify(body || {}) }).then((r) => r.json());
const clipRoute = async (p) => p.route('https://cdn.test/**', (r) => { const b = fs.readFileSync(CLIP); const n = b.length; const rg = /bytes=(\d*)-(\d*)/.exec(r.request().headers().range || ''); if (!rg) return r.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes' }, body: b }); const a = Number(rg[1] || 0); const z = rg[2] ? Math.min(Number(rg[2]), n - 1) : n - 1; r.fulfill({ status: 206, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${n}` }, body: b.subarray(a, z + 1) }); });
const which = process.argv[2];
const noise = /clerk\.accounts\.dev|clerk\.go\.smartvid|example-bistro/;

async function create() {
  const T0 = Date.now(); const lap = (m) => console.log(((Date.now() - T0) / 1000).toFixed(1) + 's', m);
  const { page: p, caption, finish } = await open({ name: 'vp-create-from-website', cookies });
  await p.route(noise, (r) => r.abort()); await clipRoute(p);
  const row = { ...seed.pages.StartPage01, id: 'ExistPage01', title: 'Example Bistro launch page', published: false, view_count: 0 };
  await p.route('**/api/assets/library**', (r) => json(r, { assets: new URL(r.request().url()).searchParams.get('kind') === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }));
  await p.route('**/api/personalization/discover-assets', (r) => json(r, { status: 'complete', providerUsed: 'STAND-IN', discoveredAssets: [{ url: 'https://example-bistro.test/logo.png', type: 'image', category: 'logo', isSiteLogo: true }, { url: 'https://example-bistro.test/dish.jpg', type: 'image', category: 'product' }], businessProfile: { name: 'Example Bistro', phone: '+1 555 0100' } }));
  await p.route('**/api/landing-pages', (r) => (r.request().method() === 'GET' ? json(r, { pages: [row] }) : json(r, { page: { ...row, id: 'NewPage0001' } })));
  await p.route('**/api/landing-pages/**', (r) => json(r, { page: row, contacts: [], stats: {}, leads: [] }));
  await p.goto(`${BASE}${HARNESS}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('text=Video Pages', { timeout: 90000 }); await wait(p, 2000);
  lap('harness open'); await caption('1. New page, then Create from website: type the business site (made-up)');
  await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 120000 }); await wait(p, 1500);
  await p.click('button:has-text("Create from website")'); await p.waitForSelector('input', { timeout: 20000 });
  const input = p.locator('[role=dialog] input[type=text], [role=dialog] input:not([type])').first(); await input.click(); await input.type('https://example-bistro.test', { delay: 55 }); await wait(p, 600);
  await p.click('[role=dialog] button:has-text("Read my website")').catch(() => {});
  await p.waitForSelector('input[value="Example Bistro"]', { timeout: 30000 }); await wait(p, 1200);
  lap('review shown'); await caption('2. Review: facts and pictures start unticked; nothing reaches the page until you approve');
  await wait(p, 2500);
  await caption('3. Tick the facts you agree with (business name, phone)');
  for (const l of ['Use business name', 'Use phone']) { await p.getByLabel(l).first().check({ timeout: 3000 }).catch(() => {}); await wait(p, 900); }
  await caption('4. Pictures need a rights choice and an explicit Approve; ones that cannot be loaded (this made-up site has none) stay unapproved');
  const useBtn = p.locator('button[aria-pressed]:has-text("Use")').first(); await useBtn.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {}); await p.mouse.wheel(0, 700); await wait(p, 1200); await useBtn.click({ timeout: 2000 }).catch(() => {}); await wait(p, 2500);
  lap('pictures done'); await caption('5. Only then: Approve and see designs; only the ticked items go on the page');
  const ap = p.locator('button:has-text("Apply")').first(); await ap.scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => {}); await p.mouse.wheel(0, 1500); await wait(p, 3000);
  await finish(2);
}

async function isolation() {
  const B = [['ctMayaDemo01', 'Maya', 'Brightline Bakery', 'Fresh sourdough every morning', ['Sourdough loaves', 'Custom cakes']], ['ctSamDemo001', 'Sam', 'Acme Plumbing', 'Same-day leak repair', ['Leak repair', 'Boiler service']], ['ctRiaDemo001', 'Ria', 'Evergreen Dental', 'Gentle family dentistry', ['Check-ups', 'Whitening']]];
  await sdb('/__seed', { contacts: Object.fromEntries(B.map(([id, f, c, h, s]) => [id, { id, page_id: 'StartPage01', created_at: new Date().toISOString(), fields: { firstname: f, company: c, variant: { headline: `${f}, a video for ${c}`, subhead: h, services: s.map((n) => ({ name: n, description: `${n} at ${c}` })) } } }])) });
  const { page: p, caption, finish } = await open({ name: 'vp-personalized-isolation', cookies });
  await p.route(noise, (r) => r.abort()); await clipRoute(p);
  const go = async (qs, cap) => { await p.goto(`${BASE}/p/StartPage01${qs}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('.pk-page', { timeout: 60000 }); await wait(p, 800); await caption(cap); await wait(p, 3500); await p.mouse.wheel(0, 500); await wait(p, 2200); };
  await go('', 'The same published page with no personal link: the standard page for everyone');
  for (const [id, f, c] of B) await go(`?c=${id}`, `Personal link for ${c} (${f}): only that business's own approved words appear (made-up .example data)`);
  await go('', 'Back to the standard page: nothing from any business leaked into it');
  await finish(1);
}

async function cues() {
  const { page: p, caption, finish } = await open({ name: 'vp-interactive-cues', cookies });
  await p.route(noise, (r) => r.abort()); await clipRoute(p);
  await p.goto(`${BASE}/p/CuePage0001`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('video', { timeout: 60000 }); await wait(p, 2000);
  await caption('Interactive video (generated test clip): chapters listed, timed button not yet shown');
  await wait(p, 2500);
  await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }); await caption('Playing: the timed "Book a call" button and a hotspot appear at their times'); await wait(p, 3200);
  await caption('Seeking: clicking the chapter "Details" jumps the video to 3.0 s');
  await p.locator('text=Details').first().click().catch(() => {}); await wait(p, 2500);
  await p.evaluate(() => { document.querySelector('video').currentTime = 1.0; }); await caption('Seeking back to 1.0 s: cues that belong to that time come back'); await wait(p, 3000);
  await p.evaluate(() => { const v = document.querySelector('video'); v.currentTime = Math.max(0, v.duration - 0.3); }); await caption('Seek to the end: the end screen shows');
  await p.waitForFunction(() => document.querySelector('video').ended, null, { timeout: 15000 }).catch(() => {}); await wait(p, 3500);
  await finish(1);
}

async function leads() {
  const PAGE = 'SparkPage01'; const before = await (await fetch(SB + '/__state')).json(); const from = before.leads.length;
  const { page: p, ctx, caption, finish } = await open({ name: 'vp-lead-to-leads-tab', cookies: [...cookies] }); await ctx.setExtraHTTPHeaders({ 'x-forwarded-for': `10.99.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` }); // the lead route rate-limits one address
  await p.route(noise, (r) => r.abort()); await clipRoute(p);
  // owner API: answered in the browser from what the stand-in database stored (as scenarios-de-leads-analytics.cjs does)
  const { withRepeatCounts } = await import(require('path').join(__dirname, '../../src/lib/landingPages/server/leadStore.js'));
  await p.route(/\/api\//, async (route) => {
    if (route.request().method() === 'POST') return route.continue(); // the visitor's own form/event posts go to the real public routes
    const u = new URL(route.request().url()); const m = u.pathname.match(/^\/api\/landing-pages(?:\/([^/]+))?(?:\/(.+))?$/); const s = await (await fetch(SB + '/__state')).json(); const row = s.pages[PAGE];
    if (u.pathname === '/api/assets/library') return json(route, { assets: [] });
    if (!m) return json(route, {}); const [, id, sub] = m;
    if (id === 'sync') return json(route, { connected: false, groups: [] }); if (!id) return json(route, { pages: [{ ...row, title: 'Spark page (stand-in)' }] }); if (!sub) return json(route, { page: row });
    if (sub === 'leads') { const data = s.leads.slice(from).filter((l) => l.page_id === PAGE).sort((a, b) => (String(a.created_at) < String(b.created_at) ? 1 : -1)); return json(route, { leads: withRepeatCounts(data).map((l) => ({ id: l.id, contactId: l.contact_id || null, who: 'Direct visit', kind: l.kind || 'lead-form', createdAt: l.created_at, answers: l.data || {}, attribution: l.attribution || null, repeat: l.repeat || 0 })) }); }
    if (sub === 'stats') return json(route, { stats: { views: 3, plays: 1, completes: 0, ctaClicks: 0, leads: s.leads.slice(from).length, uniqueContacts: 0, likes: 0 } });
    if (sub === 'contacts') return json(route, { contacts: [] }); if (sub === 'interactions') return json(route, { available: true, rows: [] }); if (sub === 'form-settings') return json(route, { settings: {} });
    return json(route, { contacts: [], stats: [], heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
  });
  p.on('response', async (r) => { if (/\/lead/.test(r.url())) console.log('lead route:', r.status(), (await r.text().catch(() => '')).slice(0, 160)); });
  await p.goto(`${BASE}/p/${PAGE}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); const form = p.locator('form').first(); await form.waitFor({ timeout: 60000 }); await form.scrollIntoViewIfNeeded(); await wait(p, 1200);
  await caption('1. A visitor fills in the lead form on the published page (real public route, stand-in database)');
  await form.locator('input[name="name"], input[type=text]').first().type('Demo Lead', { delay: 60 }).catch(() => {}); await form.locator('input[type=email]').first().type(`demo.${Date.now().toString(36)}@example.org`, { delay: 45 }); await wait(p, 600);
  await form.locator('button[type=submit]').first().click(); await wait(p, 2500);
  await caption('2. The owner opens the page in the studio and its Leads tab');
  await p.goto(`${BASE}${HARNESS}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('text=Spark page (stand-in)', { timeout: 90000 }); await wait(p, 1200);
  await p.click('text=Spark page (stand-in)'); await p.waitForSelector('text=Quality check', { timeout: 120000 }); await wait(p, 1200);
  await p.locator('button', { hasText: 'Leads' }).first().click(); await wait(p, 1500);
  await caption('3. The lead appears in the Leads tab with what the visitor typed (stand-in data, no real delivery)'); await wait(p, 5000);
  await finish(1);
}
({ create, isolation, cues, leads }[which] || (() => { console.error('usage: create|isolation|cues|leads'); process.exit(2); }))().then(() => process.exit(0)).catch((e) => { console.error(e); process.exit(1); });
