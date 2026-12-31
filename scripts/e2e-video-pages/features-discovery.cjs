// Browser checks for Video Pages VP-001..VP-032: business discovery, website-to-video-page, brand intelligence.
//   E2E_OUT=<dir> node scripts/e2e-video-pages/features-discovery.cjs      (dev server on :3111 + stand-in Supabase on :54399 must be running)
//
// HONEST LABELS
//  * /api/personalization/discover-assets (and its /status poll) is a STAND-IN: every answer comes from a Playwright route in this file.
//    What is tested is what the real UI does with an answer, and what it sends. Live discovery quality is NOT tested here.
//  * /api/landing-pages is a stand-in too (create/patch bodies are captured, so we assert on exactly what would be saved).
//  * Clerk is signed out, so autosave/version history/saved library (owner-gated) are not part of this file.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const OUT = process.env.E2E_OUT || require('node:os').tmpdir();
const FAKE = process.env.FAKE || 'http://127.0.0.1:54399';
fs.mkdirSync(OUT, { recursive: true });
const checks = []; const notTestable = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
// VP-025 (Task 02 rule): the brand's primary colour (the first one, #3a2418) is KEPT and moved in small steps until it reads at 4.5:1 on the page background
// (lightened on a dark page); the raw too-dark colour is never written. The expected value comes from the real contrast function, not a hard-coded hex.
const brandAccentFor = async (bg) => {
  const { planBrandColours, ACCENT_MIN } = await import(path.join(__dirname, '../../src/lib/landingPages/enhance/brand.js'));
  const { contrastRatio } = await import(path.join(__dirname, '../../src/lib/landingPages/templates.js'));
  const plan = planBrandColours(PROFILE.colors, { background: bg });
  return { ...plan, ok: plan.from === '#3a2418' && plan.adjusted && plan.accent !== '#3a2418' && contrastRatio(plan.accent, bg) >= ACCENT_MIN, ratio: (a) => contrastRatio(a, bg), min: ACCENT_MIN };
};
const IMG = 'https://img.disc.test/';

// ------------------------------------------------------------------ stand-in discovery answers
const PROFILE = {
  name: 'Disc Bistro', tagline: 'Handmade pasta, daily', description: 'A family kitchen serving handmade pasta since 1998.', industry: 'restaurant',
  phone: '+1 555 010 2030', email: 'hello@disc-bistro.test', address: '12 Market Street, Austin', hours: 'Tue-Sun 11am-10pm',
  products: [{ name: 'Pasta box', description: 'Four portions', price: 24, currency: 'USD', image: IMG + 'pasta.jpg' }, { name: 'Sauce jar', description: 'Slow-cooked tomato, made with love for family and community. A friendly welcome, together' }],
  services: [{ name: 'Catering', description: 'Events up to 200 guests', image: IMG + 'catering.jpg' }, { name: 'Private dining', description: 'Rooms for 8 to 30', image: IMG + 'dining.jpg' }],
  offers: [{ name: 'Spring tasting menu', terms: 'Two courses for 30', endsAt: '2020-03-01' }],
  faqs: [{ q: 'Do you take walk-ins?', a: 'Yes, until 9pm.' }],
  testimonials: [{ quote: 'Best pasta in Austin.', by: 'Maya C.' }],
  locations: [{ name: 'Downtown', address: '12 Market Street' }, { name: 'Airport', address: 'Terminal B' }],
  colors: ['#3a2418', '#c0392b'], fonts: ['Playfair Display', 'Wingdings Custom'],
};
const ASSETS = [
  { url: IMG + 'logo.png', category: 'logo', isSiteLogo: true },
  { url: IMG + 'dish.jpg', category: 'product', altText: 'Pasta dish' },
  { url: IMG + 'dish.jpg?utm_source=mail', category: 'product' },            // same picture again (tracking parameter)
  { url: IMG + 'dish-300x200.jpg', category: 'product' },                    // same picture again (size suffix)
  { url: IMG + 'room.jpg', category: 'storefront', altText: 'Dining room' },
  { url: 'https://stock.example/people.jpg', category: 'team' },              // looks third-party
  { url: 'http://insecure.test/a.jpg', category: 'product' },                // not https: must be dropped
  { url: 'javascript:alert(1)', category: 'product' },                        // must be dropped
  { url: IMG + 'promo.mp4', category: 'video' },
  { url: IMG + 'broken.jpg', category: 'product' },                           // fails to load in the browser
];
const answer = (o = {}) => ({ status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 5, discoveredAssets: ASSETS, businessProfile: PROFILE, ...o });

// ------------------------------------------------------------------ browser helpers
const VIEWS = { desktop: [1500, 1000], tablet: [768, 1024], mobile: [390, 844] };
async function open(browser, tag = 'desktop', { tall = 0 } = {}) {
  const [w, h] = VIEWS[tag];
  const ctx = await browser.newContext({ viewport: { width: w, height: tall || h } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const p = await ctx.newPage();
  const S = { errs: [], disc: [], status: [], creates: [], patches: [], handler: null, statusHandler: null, rows: {}, listRows: [] };
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) S.errs.push(String(e).slice(0, 200)); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|insecure\.test/, (r) => r.abort());
  await p.route(/img\.disc\.test|stock\.example/, (r) => { const u = r.request().url(); if (/broken/.test(u)) return r.abort(); return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg(/logo/.test(u) ? '#222' : /people/.test(u) ? '#357' : '#c0392b') }); });
  await p.route('**/api/assets/library**', (r) => json(r, { assets: new URL(r.request().url()).searchParams.get('kind') === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }));
  await p.route('**/api/personalization/discover-assets/status**', async (r) => { S.status.push(r.request().url()); if (S.statusHandler) return S.statusHandler(r, S.status.length); return json(r, { status: 'complete', discoveredAssets: ASSETS, businessProfile: PROFILE }); });
  await p.route('**/api/personalization/discover-assets', async (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* keep */ }
    S.disc.push(body); return S.handler ? S.handler(r, S.disc.length) : json(r, answer());
  });
  await p.route('**/api/landing-pages', async (r) => {
    if (r.request().method() === 'GET') return json(r, { pages: S.listRows });
    const body = JSON.parse(r.request().postData() || '{}'); S.creates.push(body);
    return json(r, { page: { id: 'DiscNew00001', title: body.title, video_url: body.videoUrl, published: false, config: body.config, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() } });
  });
  await p.route('**/api/landing-pages/*', async (r) => {
    const u = new URL(r.request().url()); const id = decodeURIComponent(u.pathname.split('/').pop()); const row = S.rows[id];
    if (!row) return r.fallback();
    if (r.request().method() === 'PATCH') { const body = JSON.parse(r.request().postData() || '{}'); S.patches.push(body); Object.assign(row, { ...(body.title ? { title: body.title } : {}), ...(body.config ? { config: body.config } : {}), ...(body.published !== undefined ? { published: body.published } : {}), updated_at: new Date().toISOString() }); return json(r, { page: row }); }
    return json(r, { page: row });
  });
  await p.route('**/api/landing-pages/*/**', (r) => { const u = new URL(r.request().url()).pathname; if (/\/leads$/.test(u)) return json(r, { leads: [] }); if (/\/contacts\/stats$/.test(u)) return json(r, { stats: [] }); if (/\/contacts$/.test(u)) return json(r, { contacts: [] }); return json(r, { stats: {} }); });
  return { ctx, p, S };
}
async function studio(p) { await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForSelector('text=Video Pages', { timeout: 150000 }); await p.waitForTimeout(2500); }
async function openModal(p, { withVideo = true } = {}) {
  await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 150000 }); await p.waitForTimeout(1500);
  if (withVideo) { await p.click('button:has-text("Launch video")'); await p.waitForSelector('[data-picked-media]', { timeout: 15000 }); }
  await p.click('button:has-text("Create from website")'); await p.waitForSelector('[data-from-website]', { timeout: 15000 });
}
const siteInput = (p) => p.locator('[data-from-website] input').first();
async function readSite(p, url, wait = '[data-business-profile-review]') {
  await siteInput(p).fill(url); await p.click('button:has-text("Read my website")');
  if (wait) await p.waitForSelector(wait, { timeout: 30000 }).catch(() => {});
}
const modalText = (p) => p.locator('[data-from-website]').innerText();
const shot = async (p, name, full = false) => { await p.waitForTimeout(500); await p.screenshot({ path: path.join(OUT, name + '.png'), fullPage: full }); };
const overflow = (p) => p.evaluate(() => { const d = document.documentElement.scrollWidth - window.innerWidth; const m = document.querySelector('[data-from-website]'); const e = document.querySelector('[data-business-profile-panel]'); return Math.max(d, m ? m.scrollWidth - m.clientWidth : 0, e ? e.scrollWidth - e.clientWidth : 0); });
const comps = (data) => { const out = []; const walk = (l) => (Array.isArray(l) ? l : []).forEach((c) => { if (!c || typeof c.type !== 'string') return; out.push(c); Object.values(c.props || {}).forEach((v) => { if (Array.isArray(v) && v.length && v.every((x) => x && typeof x.type === 'string' && x.props)) walk(v); }); }); walk(data && data.content); return out; };
const ofType = (data, t) => comps(data).filter((c) => c.type === t);
const previewText = async (p) => (await Promise.all(p.frames().filter((f) => f !== p.mainFrame()).map((f) => f.evaluate(() => document.body.innerText).catch(() => '')))).join('\n');
async function waitPreview(p, re, ms = 25000) { const t = Date.now(); while (Date.now() - t < ms) { if (re.test(await previewText(p))) return true; await sleep(500); } return false; }
const assetCard = (p, key) => p.locator(`[data-asset]:has(img[src*="${key}"])`);
async function rate(card, rights, approve) { await card.locator('select').selectOption(rights); if (approve) await card.locator('button:has-text("Approve")').click(); }
const usable = (card) => card.getAttribute('data-usable');

// ------------------------------------------------------------------ editor helpers
async function templateConfig(id, title) { const { defaultConfig } = await import(path.join(__dirname, '../../src/lib/landingPages/templates.js')); return defaultConfig(id, { title }); }
async function profileLib() { return import(path.join(__dirname, '../../src/lib/landingPages/enhance/businessProfile.js')); }
function pageRow(id, title, config) { const now = new Date().toISOString(); return { id, clerk_user_id: 'user_x', title, video_url: 'https://cdn.test/clip.webm', poster_url: null, duration: 4, source: {}, config, published: false, view_count: 0, created_at: now, updated_at: now }; }
async function openEditor(p, S, row) {
  S.rows[row.id] = row; S.listRows = [row];
  await studio(p); await p.waitForSelector(`text=${row.title}`, { timeout: 90000 });
  await p.click(`text=${row.title}`); await p.waitForSelector('text=Quality check', { timeout: 150000 }); await p.waitForTimeout(2500);
}
const panelBtn = (p) => p.locator('[data-business-profile-panel] > button').first();
async function openPanel(p) { if ((await panelBtn(p).getAttribute('aria-expanded')) !== 'true') await panelBtn(p).click(); await p.waitForTimeout(400); }
async function saveEditor(p, S) { const n = S.patches.length; await p.click('button:has-text("Save")'); const t = Date.now(); while (S.patches.length === n && Date.now() - t < 15000) await sleep(200); return S.patches[S.patches.length - 1] || null; }
async function approveEverything(scope, { assetRights = 'owned' } = {}) {
  await scope.locator('button:has-text("Approve all text")').click();
  for (const card of await scope.locator('[data-asset]').all()) { const sel = card.locator('select'); if (await sel.count()) { await sel.selectOption(assetRights); const b = card.locator('button:has-text("Approve")'); if (await b.isEnabled()) await b.click(); } }
}

// ======================================================================================================
(async () => {
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
  const run = async (vps, name, fn) => { if (ONLY.length && !ONLY.includes(name.split(' ')[0])) return; try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 4).join(' | ')); } };

  // ---------------------------------------------------------------- A. invalid addresses + request + review (desktop)
  await run(['VP-001', 'VP-003', 'VP-004', 'VP-005', 'VP-006', 'VP-007', 'VP-008', 'VP-009', 'VP-010', 'VP-011'], 'A review', async () => {
    const { ctx, p, S } = await open(browser, 'desktop', { tall: 1700 });
    await studio(p); await openModal(p);
    const bad = [['not a site', /web address|full address|valid/i], ['localhost', /full address|not a public/i], ['http://192.168.1.5/admin', /not a public website/i], ['ftp://files.example.com', /normal web address/i], ['https://user:pw@example.com', /username or password/i], ['http://127.0.0.1:8080', /not a public website|standard web/i]];
    let allRejected = true; const seen = [];
    for (const [v, re] of bad) {
      await siteInput(p).fill(v); await p.click('button:has-text("Read my website")'); await p.waitForTimeout(300);
      const txt = await p.locator('[role=dialog]').innerText(); const ok = re.test(txt) && !(await p.locator('[data-business-profile-review]').count()); seen.push(`${v}=>${ok}`); if (!ok) allRejected = false;
    }
    check('VP-001', 'invalid addresses (text, localhost, private IP, ftp, credentials, loopback:port) are refused with a message and nothing is sent', allRejected && S.disc.length === 0, `${seen.join('; ')} calls=${S.disc.length}`);
    await shot(p, 'discovery-invalid-url-desktop');
    await readSite(p, 'disc-bistro.test');
    check('VP-001', 'a bare domain is accepted, https is added, and discovery is called once', S.disc.length === 1, JSON.stringify(S.disc));
    check('VP-001', 'only the website address, the chosen read size and its limits are sent to discovery (no page, contact or account data)', S.disc.length === 1 && JSON.stringify(S.disc[0]) === JSON.stringify({ websiteUrl: 'https://disc-bistro.test', depth: 'complete_profile', maxPages: 15, maxAssets: 100 }), JSON.stringify(S.disc[0]));
    const review = p.locator('[data-business-profile-review]'); const rtxt = await review.innerText();
    const val = (id) => p.locator(id).inputValue().catch(() => null);
    check(['VP-001', 'VP-003'], 'review shows business facts in editable fields', (await val('#bp-field-name')) === 'Disc Bistro' && (await val('#bp-field-tagline')) === 'Handmade pasta, daily' && (await val('#bp-field-phone')) === '+1 555 010 2030' && (await val('#bp-field-address')) === '12 Market Street, Austin' && (await val('#bp-field-hours')) === 'Tue-Sun 11am-10pm' && (await val('#bp-field-email')) === 'hello@disc-bistro.test' && (await val('#bp-field-industry')) === 'restaurant', rtxt.slice(0, 200));
    check('VP-003', 'every fact shows where it came from', (rtxt.match(/from disc-bistro\.test/g) || []).length >= 8, `sources=${(rtxt.match(/from disc-bistro\.test/g) || []).length}`);
    check(['VP-003', 'VP-001'], 'review states nothing is added to the page until approved', /Nothing is added to your page until you approve it/.test(rtxt));
    const ids = await p.locator('[data-business-profile-review] input[type=checkbox]').evaluateAll((els) => els.map((e) => ({ l: e.getAttribute('aria-label'), c: e.checked })));
    check(['VP-003', 'VP-001'], 'nothing is pre-approved (every box starts unticked)', ids.length > 5 && ids.every((x) => !x.c), JSON.stringify(ids));
    check('VP-004', 'both products are listed for review (one has no price)', /Products/i.test(rtxt) && (await p.locator('input[value="Pasta box"]').count()) === 1 && (await p.locator('input[value="Sauce jar"]').count()) === 1, rtxt.slice(0, 300));
    check('VP-005', 'both services are listed for review', (await p.locator('input[value="Catering"]').count()) === 1 && (await p.locator('input[value="Private dining"]').count()) === 1);
    const cards = await p.locator('[data-asset]').count();
    const dish = await p.locator('[data-asset] img[src*="dish"]').count();
    check('VP-006', 'duplicate pictures (tracking parameter, size suffix) collapse to one', dish === 1, `dish tiles=${dish}`);
    check('VP-006', 'non-https and javascript: pictures are dropped (6 usable of 10 found, plus the 3 product and service pictures the site published: 9 cards)', cards === 9 && !(await p.locator('img[src^="http:"], img[src^="javascript:"]').count()), `cards=${cards}`);
    const states = []; for (const c of await p.locator('[data-asset]').all()) states.push(await usable(c));
    check('VP-006', 'every picture starts as not usable (rights not checked, not approved)', states.length === 9 && states.every((s) => s === 'false'), states.join(','));
    check('VP-007', 'a discovered video appears as a reviewable tile, not placed on the page', (await p.locator('[data-asset]:has-text("Video")').count()) === 1);
    const unseen = []; for (const t of ['Spring tasting menu', 'walk-ins', 'Best pasta in Austin', 'Downtown', 'Airport']) { const inText = rtxt.includes(t); const inInput = await p.locator(`input[value*="${t}"], textarea:has-text("${t}")`).count(); if (!inText && !inInput) unseen.push(t); }
    check('VP-008', 'the offer found on the website can be reviewed before use', !unseen.includes('Spring tasting menu'), 'The review screen has no section for offers, so a discovered offer can never be seen or approved');
    check('VP-010', 'the branches found on the website can be reviewed and one chosen', !unseen.includes('Downtown') && !unseen.includes('Airport'), 'The review screen has no section for locations/branches (discovery data holds 2 branches; none shown, no branch picker)');
    check('VP-011', 'the testimonial found on the website can be reviewed and permission confirmed', !unseen.includes('Best pasta in Austin'), 'The review screen has no testimonial section, so quotes can neither be seen nor marked as permitted');
    check('VP-009', 'phone and email are separate facts the owner can tick individually', ids.some((x) => /phone/i.test(x.l)) && ids.some((x) => /email/i.test(x.l)));
    const broken = assetCard(p, 'broken.jpg'); await broken.scrollIntoViewIfNeeded(); await p.waitForTimeout(1500);   // pictures load lazily; the review is longer now (videos, offers, contacts sit above the grid), so bring the tile into view first
    const brokenNote = (await broken.innerText()).toLowerCase();
    check('VP-006', 'a picture that fails to load is flagged as unavailable', /unavailable|could not load|did not load|broken|failed/.test(brokenNote), `tile text: ${brokenNote.replace(/\s+/g, ' ')}`);
    await shot(p, 'discovery-review-desktop');
    check('VP-001', 'no page errors on the review screen', S.errs.length === 0, S.errs.join(' | '));
    await ctx.close();
  });

  // ---------------------------------------------------------------- B. nothing applied until approved (full flow, nothing approved)
  await run(['VP-013', 'VP-003', 'VP-015', 'VP-016', 'VP-023'], 'B nothing approved', async () => {
    const { ctx, p, S } = await open(browser, 'desktop', { tall: 1700 });
    await studio(p); await openModal(p); await readSite(p, 'https://disc-bistro.test');
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]', { timeout: 20000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-create-page]:not([disabled])', { timeout: 30000 }); await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 60000 });
    await waitPreview(p, /./, 20000); await p.waitForTimeout(3000);
    const pv = await previewText(p);
    check(['VP-013', 'VP-015'], 'with nothing approved, the editor preview shows none of the discovered facts', !/Disc Bistro|Handmade pasta/.test(pv), pv.slice(0, 200));
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 20000 });
    const post = S.creates[0]; const puck = JSON.stringify(post.config.puck);
    check(['VP-013', 'VP-015', 'VP-016'], 'the saved page contains none of the unapproved text (name, tagline, description, phone)', !/Disc Bistro|Handmade pasta|family kitchen|555 010/.test(puck), puck.match(/Disc Bistro|Handmade pasta|family kitchen|555 010/g));
    check('VP-023', 'the unapproved logo is not written to the page', !/logo\.png/.test(puck));
    check('VP-013', 'the page is saved as a draft and not published by the wizard', !(post.published === true) && /as a draft/.test(await p.locator('[role=dialog]').innerText()) && (await p.locator('button:has-text("Publish and copy link")').count()) === 1);
    const prof = post.config.businessProfile;
    check(['VP-003', 'VP-006'], 'unapproved items stay unapproved in what is saved (assets, services)', prof && prof.assets.every((a) => !a.approved) && prof.services.every((s) => !s.approved), JSON.stringify(prof && prof.assets.map((a) => a.approved)));
    await ctx.close();
  });

  // ---------------------------------------------------------------- C. approved flow: what reaches the page
  await run(['VP-013', 'VP-014', 'VP-015', 'VP-016', 'VP-018', 'VP-022', 'VP-023', 'VP-025', 'VP-026', 'VP-028', 'VP-030', 'VP-006'], 'C approved', async () => {
    const { ctx, p, S } = await open(browser, 'desktop', { tall: 1700 });
    await studio(p); await openModal(p); await readSite(p, 'https://disc-bistro.test');
    // approve: name, tagline, description, phone (NOT email), both services, both products
    for (const f of ['business name', 'tagline', 'description', 'phone']) await p.locator(`input[aria-label="Use ${f}"]`).check();
    for (const s of ['Catering', 'Private dining', 'Pasta box', 'Sauce jar']) await p.locator(`input[aria-label="Use ${s}"]`).check();
    await p.locator('summary:has-text("Brand wording and fonts")').click(); await p.locator('input[aria-label="Use fonts"]').check();   // fonts only reach the page once ticked
    await rate(assetCard(p, 'logo.png'), 'owned', true);
    await rate(assetCard(p, 'dish.jpg'), 'owned', true);
    await rate(assetCard(p, 'room.jpg'), 'owned', false);          // rights confirmed but NOT approved
    await rate(assetCard(p, 'people.jpg'), 'third_party', true);   // approved but belongs to someone else
    const promo = p.locator('[data-asset]:has-text("Video")'); await promo.locator('button:has-text("Approve")').click(); // approved, rights never checked
    await assetCard(p, 'broken.jpg').locator('button:has-text("Reject")').click();
    const st = { logo: await usable(assetCard(p, 'logo.png')), dish: await usable(assetCard(p, 'dish.jpg')), room: await usable(assetCard(p, 'room.jpg')), people: await usable(assetCard(p, 'people.jpg')), promo: await usable(promo), broken: await usable(assetCard(p, 'broken.jpg')) };
    check('VP-006', 'only an approved picture the owner says they own/licence becomes "Ready to use"', st.logo === 'true' && st.dish === 'true' && st.room === 'false' && st.people === 'false' && st.promo === 'false' && st.broken === 'false', JSON.stringify(st));
    check('VP-006', 'a rejected picture cannot be approved again (Approve is disabled)', await assetCard(p, 'broken.jpg').locator('button:has-text("Approve")').isDisabled());
    check('VP-006', 'a picture marked "belongs to someone else" explains why it is not usable', /Confirm your rights|Not approved/.test(await assetCard(p, 'people.jpg').innerText()) && st.people === 'false');
    await shot(p, 'discovery-approval-desktop', true);
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]', { timeout: 20000 });
    const picks = await p.locator('[data-recommended]').allInnerTexts();
    check(['VP-014', 'VP-030'], 'three recommended designs are offered, best fit first, each with a reason', picks.length === 3 && /Best fit/.test(picks[0]) && picks.every((t) => t.split('\n').length >= 2), picks.join(' || '));
    check('VP-014', 'the best fit for a restaurant is a restaurant design and says why', /restaurant|bistro|eats/i.test(picks[0]) && /Made for .+ businesses/i.test(picks[0]), picks[0]);
    await shot(p, 'discovery-recommended-designs-desktop', true);
    const firstId = await p.locator('[data-recommended]').first().getAttribute('data-recommended');
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-create-page]:not([disabled])', { timeout: 30000 }); await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 60000 });
    const seenOnPage = await waitPreview(p, /Disc Bistro/, 40000);
    check(['VP-013', 'VP-015'], 'the editor preview shows the approved name and tagline on the chosen design', seenOnPage && /Handmade pasta, daily/.test(await previewText(p)), (await previewText(p)).slice(0, 200));
    await shot(p, 'discovery-website-page-preview-desktop');
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 20000 });
    const post = S.creates[0]; const cfg = post.config; const puck = cfg.puck; const js = JSON.stringify(puck);
    const nav = ofType(puck, 'NavBar')[0]; const hero = ofType(puck, 'Hero')[0]; const foot = ofType(puck, 'Footer')[0];
    check(['VP-013', 'VP-023'], 'the saved page uses the template the owner picked (' + firstId + ')', cfg.template === firstId, cfg.template);
    check(['VP-013', 'VP-015'], 'saved: menu bar shows the approved business name', nav && nav.props.brand === 'Disc Bistro', nav && nav.props.brand);
    check(['VP-015', 'VP-028'], 'saved: hero headline is the approved tagline', hero && hero.props.headline === 'Handmade pasta, daily', hero && hero.props.headline);
    check(['VP-016', 'VP-028'], 'saved: hero description is the approved description', hero && hero.props.subhead === 'A family kitchen serving handmade pasta since 1998.', hero && hero.props.subhead);
    check('VP-023', 'saved: the approved logo is placed in the menu bar', nav && nav.props.logo === IMG + 'logo.png', nav && nav.props.logo);
    check('VP-022', 'saved: footer carries the approved phone number', foot && /15550102030/.test(foot.props.text.replace(/\D/g, '')), foot && foot.props.text);
    check(['VP-009', 'VP-022'], 'saved: the email (not approved) is nowhere in the page', !/hello@disc-bistro/.test(js) && !/12 Market Street/.test(js));
    check(['VP-018'], 'saved: approved services fill an existing feature-card section', ofType(puck, 'FeaturesCard').some((c) => JSON.stringify(c.props.items).includes('Catering') && JSON.stringify(c.props.items).includes('Private dining') && JSON.stringify(c.props.items).includes('Events up to 200 guests')), JSON.stringify(ofType(puck, 'FeaturesCard').map((c) => c.props.items && c.props.items.map((i) => i.title))));
    check(['VP-006', 'VP-023'], 'saved: unapproved, third-party, unreviewed or rejected pictures are not on the page', !/room\.jpg|people\.jpg|promo\.mp4|broken\.jpg/.test(js), js.match(/room\.jpg|people\.jpg|promo\.mp4|broken\.jpg/g));
    { const bg = puck.root.props.background; const exp = await brandAccentFor(bg);
      check(['VP-025'], 'saved: the accent is the brand primary adjusted to 4.5:1 on this design (' + exp.accent + ' from #3a2418); the raw too-dark brown is never written', exp.ok && puck.root.props.accent === exp.accent && exp.ratio(puck.root.props.accent) >= exp.min, JSON.stringify({ saved: puck.root.props.accent, expected: exp.accent, bg })); }
    check(['VP-030'], 'saved: the recommended theme keeps the page accessible (accent contrast >= 3:1 on its background)', await (async () => { const { contrastRatio } = await import(path.join(__dirname, '../../src/lib/landingPages/templates.js')); const bg = /^#[0-9a-f]{6}$/i.test(puck.root.props.background || '') ? puck.root.props.background : '#ffffff'; return contrastRatio(puck.root.props.accent, bg) >= 3; })(), JSON.stringify(puck.root.props).slice(0, 300));
    check(['VP-026'], 'saved: the known site font maps to a licensed font; the unknown one is never loaded from the site', (puck.root.props.headingFont === 'playfair' || puck.root.props.bodyFont === 'playfair') && !/Wingdings/.test(JSON.stringify(cfg).replace(/"fonts":\[[^\]]*\]/g, '')), JSON.stringify({ h: puck.root.props.headingFont, b: puck.root.props.bodyFont }));
    check(['VP-026'], 'saved: no external stylesheet or font file reference was taken from the site', !/@import|\.woff|\.ttf|fonts\.googleapis/.test(js));
    const prof = cfg.businessProfile;
    check(['VP-006', 'VP-027'], 'saved profile records rights per picture (owned / third-party / unreviewed) and approval', prof && prof.assets.find((a) => /logo/.test(a.url)).rights === 'owned' && prof.assets.find((a) => /people/.test(a.url)).rights === 'third_party' && prof.assets.find((a) => /room/.test(a.url)).approved === false && prof.assets.find((a) => /broken/.test(a.url)).rejected === true, JSON.stringify(prof && prof.assets.map((a) => [a.key, a.rights, a.approved, a.rejected])));
    check(['VP-004'], 'saved profile: product without a price has no price (nothing invented)', prof && prof.products.find((x) => x.name === 'Sauce jar').price === null && prof.products.find((x) => x.name === 'Pasta box').price === 24, JSON.stringify(prof && prof.products.map((x) => [x.name, x.price])));
    check(['VP-005'], 'saved profile keeps each service with its own image reference', prof && prof.services.find((x) => x.name === 'Catering').image.endsWith('catering.jpg') && prof.services.find((x) => x.name === 'Private dining').image.endsWith('dining.jpg'), JSON.stringify(prof && prof.services.map((x) => [x.name, x.image])));
    check(['VP-013'], 'nothing is published by the wizard; publish is a separate, explicit step', post.published !== true && (await p.locator('button:has-text("Publish and copy link")').count()) === 1);
    check(['VP-013'], 'no page errors across the whole website-to-page flow', S.errs.length === 0, S.errs.join(' | '));
    await shot(p, 'discovery-page-saved-desktop');
    await ctx.close();
  });

  // ---------------------------------------------------------------- D. cache, ranking determinism, override, branches
  await run(['VP-012', 'VP-014'], 'D cache', async () => {
    const { ctx, p, S } = await open(browser, 'desktop', { tall: 1700 });
    const again = async () => { await p.click('button:has-text("All pages")'); await p.click('button:has-text("Create from website")'); await p.waitForSelector('[data-from-website] form'); };
    await studio(p); await openModal(p); await readSite(p, 'https://disc-bistro.test');
    await p.locator('input[aria-label="Use business name"]').check();
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]');
    const first = await p.locator('[data-recommended]').allInnerTexts();
    await again(); await readSite(p, 'disc-bistro.test'); await p.waitForTimeout(1500); // same business again
    check('VP-012', 'reading the same business again in this session makes no new discovery request', S.disc.length === 1, `calls=${S.disc.length}`);
    check(['VP-012', 'VP-001'], 'the cached answer is shown again for review (not a blank screen)', (await p.locator('[data-business-profile-review]').count()) === 1, 'After the cached answer is returned the review step stays empty: useBusinessDiscovery sets the same cached profile object, so the modal effect that copies it into siteProfile does not run again, and startSite had just cleared siteProfile. Repro: Create from website > read a site > All pages > Create from website > read the same site.');
    await shot(p, 'discovery-cache-hit-blank-desktop');
    await again(); await readSite(p, 'https://other-shop.test');
    check('VP-012', 'a different business is a cache miss and is read again', S.disc.length === 2 && S.disc[1].websiteUrl === 'https://other-shop.test', JSON.stringify(S.disc));
    await p.locator('input[aria-label="Use business name"]').check();
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]');
    const second = await p.locator('[data-recommended]').allInnerTexts();
    check('VP-014', 'ranking is deterministic: the same business gives the same three designs in the same order (the reasons differ with what was ticked)', JSON.stringify(first.map((t) => (t.match(/(?:Best fit|Fit \d+): ([^\n]+)/) || [])[1])) === JSON.stringify(second.map((t) => (t.match(/(?:Best fit|Fit \d+): ([^\n]+)/) || [])[1])), JSON.stringify([first, second]).slice(0, 300));
    await again(); await p.locator('[data-from-website] select').selectOption('sales'); await readSite(p, 'https://third-shop.test');
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]');
    const sales = (await p.locator('[data-recommended]').allInnerTexts()).join(' ');
    check('VP-014', 'choosing a different goal changes the reasons shown ("sell products")', /sell products/.test(sales), sales.slice(0, 300));
    await p.click('button:has-text("Browse all designs")'); await p.waitForSelector('text=Choose a landing page');
    const n = await p.locator('[data-landing-picker] .grid button').count();
    check('VP-014', 'the owner can still override the match: "Browse all designs" shows the full list', n >= 20, `designs=${n}`);
    await shot(p, 'discovery-browse-override-desktop');
    await ctx.close();
  });

  // ---------------------------------------------------------------- E. unhappy discovery answers
  await run(['VP-001', 'VP-002', 'VP-003', 'VP-009', 'VP-032'], 'E unhappy', async () => {
    const { ctx, p, S } = await open(browser, 'desktop', { tall: 1500 });
    await studio(p); await openModal(p, { withVideo: false });
    const again = async () => { if (!(await p.locator('[data-from-website] form').count())) { const btn = p.locator('button:has-text("Try another address")'); if (await btn.count()) await btn.click(); else { await p.click('button:has-text("All pages")'); await p.click('button:has-text("Create from website")'); } await p.waitForSelector('[data-from-website] form'); } };
    // E1 empty
    S.handler = (r) => json(r, { status: 'complete', discoveredAssets: [], businessProfile: {} });
    await readSite(p, 'empty-site.test'); const t1 = await modalText(p);
    check(['VP-001', 'VP-003'], 'an empty result says nothing was found and asks the owner to type the name', /No business name was found/.test(t1) && /No pictures were found/.test(t1), t1.slice(0, 250));
    const vals = await p.locator('[data-business-profile-review] input:not([type=checkbox]), [data-business-profile-review] textarea').evaluateAll((e) => e.map((x) => x.value));
    check('VP-003', 'with nothing found no value is invented (all fields empty, tick boxes disabled)', vals.every((v) => v === '') && (await p.locator('[data-business-profile-review] input[type=checkbox]:disabled').count()) === 8, JSON.stringify(vals));
    await p.locator('#bp-field-name').fill('Typed Bistro'); await p.locator('#bp-field-name').blur(); await p.waitForTimeout(300);
    check(['VP-003', 'VP-032'], 'a name typed by the owner is marked as typed by them and is ready to use', /typed by you/.test(await modalText(p)) && (await p.locator('input[aria-label="Use business name"]').isChecked()), (await modalText(p)).slice(0, 200));
    await shot(p, 'discovery-empty-result-desktop');
    // E2 server error
    await again(); S.handler = (r) => json(r, { error: 'Our reader could not open that site' }, 500);
    await readSite(p, 'down-site.test', '[data-from-website] [role=alert]'); const t2 = await modalText(p);
    check('VP-001', 'a failed read shows the reason and a way to try another address; no review is shown', /could not open that site/.test(t2) && (await p.locator('button:has-text("Try another address")').count()) === 1 && !(await p.locator('[data-business-profile-review]').count()), t2.slice(0, 200));
    await shot(p, 'discovery-error-desktop');
    // E3 401/403
    await again(); S.handler = (r) => json(r, {}, 401); await readSite(p, 'a1.test', '[data-from-website] [role=alert]');
    const t3 = await modalText(p);
    await again(); S.handler = (r) => json(r, {}, 403); await readSite(p, 'a2.test', '[data-from-website] [role=alert]');
    const t4 = await modalText(p);
    check('VP-001', 'signed-out (401) and not-allowed (403) answers get plain-language messages', /sign in/i.test(t3) && /does not have access|administrator/i.test(t4), `${t3.slice(0, 100)} | ${t4.slice(0, 120)}`);
    // E4 non-JSON body
    await again(); S.handler = (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<html>oops</html>' }); await readSite(p, 'a3.test', null); await p.waitForTimeout(1500);
    check('VP-001', 'a garbled (non-JSON) 200 answer does not crash the screen', S.errs.length === 0 && (await p.locator('[role=dialog]').count()) === 1, S.errs.join('|'));
    // E5 hostile content + invalid phone/email
    await again(); S.handler = (r) => json(r, { status: 'complete', discoveredAssets: [{ url: IMG + 'x.jpg', category: 'product', altText: '<img src=x onerror="window.__xss=1">' }], businessProfile: { name: '<img src=x onerror="window.__xss=1">Evil Co', phone: 'call us any time', email: 'not-an-email', tagline: 'x'.repeat(5000), description: 'ok' } });
    await readSite(p, 'evil.test'); await p.waitForTimeout(800);
    check('VP-001', 'markup in discovered text is shown as plain text and never runs', (await p.evaluate(() => window.__xss)) === undefined && (await p.locator('[data-business-profile-review] img[src="x"]').count()) === 0);
    check(['VP-009', 'VP-003'], 'a phone number and an email that are not valid are dropped, not shown as facts', (await p.locator('#bp-field-phone').inputValue()) === '' && (await p.locator('#bp-field-email').inputValue()) === '');
    check('VP-003', 'very long discovered text is clipped', (await p.locator('#bp-field-tagline').inputValue()).length <= 160);
    // E6 progress and partial results (polled job)
    await again();
    let gate2; const hold = new Promise((res) => { gate2 = res; });
    S.handler = (r) => json(r, { status: 'processing', jobId: 'job-1', discoveredAssets: ASSETS.slice(0, 2), businessProfile: { name: 'Disc Bistro' } }, 202);
    S.statusHandler = async (r) => { await hold; return json(r, { status: 'complete', discoveredAssets: ASSETS, businessProfile: PROFILE }); };
    await siteInput(p).fill('slow-site.test'); await p.click('button:has-text("Read my website")');
    await p.waitForSelector('[data-business-profile-review]', { timeout: 15000 }); await p.waitForTimeout(1500);
    const partialText = await modalText(p);
    check('VP-002', 'partial results (2 pictures) are already reviewable while the job is still running', (await p.locator('[data-asset]').count()) === 2);
    check('VP-002', 'while the job is still running the screen says so (progress / pictures found so far)', /so far|still reading|reading your website|in progress/i.test(partialText.replace(/Read my website/gi, '')), 'Once partial pictures arrive the status flips to "reviewing", so the "Reading your website (N pictures so far)" banner disappears while polling continues: the owner sees an ordinary review screen with no sign that more is coming. Screen text: ' + partialText.slice(0, 120).replace(/\n/g, ' / '));
    await p.locator('input[aria-label="Use business name"]').check(); await rate(assetCard(p, 'logo.png'), 'owned', true);
    await shot(p, 'discovery-progress-desktop');
    gate2(); await p.waitForFunction(() => document.querySelectorAll('[data-asset]').length === 6, null, { timeout: 30000 }).catch(() => {});
    check('VP-002', 'when the job completes the full result (6 pictures + 3 product and service pictures) replaces the partial one and a poll was made for that job', (await p.locator('[data-asset]').count()) === 9 && S.status.length >= 1 && /jobId=job-1/.test(S.status[0]), `cards=${await p.locator('[data-asset]').count()} polls=${S.status.length}`);
    { const nm = await p.locator('input[aria-label="Use business name"]').isChecked(); const lg = await usable(assetCard(p, 'logo.png')); check(['VP-002', 'VP-003'], 'approvals and rights the owner gave on the partial result are kept when the full result arrives', nm && lg === 'true', `after completion: name ticked=${nm}, logo usable=${lg}. The completed profile replaces the partial one wholesale (siteProfile is overwritten from discovery.profile), so approvals given meanwhile are lost`); }
    // E7 fallback: job fails but has salvaged pictures
    await again(); S.status.length = 0;
    S.handler = (r) => json(r, { status: 'processing', jobId: 'job-2' }, 202);
    S.statusHandler = (r) => json(r, { status: 'error', result: { discoveredAssets: ASSETS.slice(0, 2) } });
    await readSite(p, 'flaky-site.test'); await p.waitForTimeout(500);
    check('VP-002', 'fallback: a failed deep read still offers the pictures it did get, with an honest notice', /The read could not finish[\s\S]*Showing what was found so far/.test(await modalText(p)) && (await p.locator('[data-asset]').count()) === 2, (await modalText(p)).slice(0, 200));
    // E8 failure without salvage
    await again(); S.statusHandler = (r) => json(r, { status: 'error' }); await readSite(p, 'dead-site.test', '[data-from-website] [role=alert]');
    check('VP-002', 'fallback: a failed read with nothing salvaged ends in a clear error, not an endless spinner', /could not read that website/i.test(await modalText(p)));
    // E9 cancel and a late answer
    await again(); let release; const gate = new Promise((res) => { release = res; });
    S.handler = async (r) => { await gate; return json(r, answer()); };
    await siteInput(p).fill('late-site.test'); await p.click('button:has-text("Read my website")'); await p.waitForSelector('[data-discovery-status][data-discovery-phase="discovering"], [data-discovery-status][data-discovery-phase="starting"]');
    await p.click('[data-discovery-status] button:has-text("Cancel")'); await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]'); await p.waitForSelector('[data-from-website] form'); release(); await p.waitForTimeout(1500);
    check(['VP-001', 'VP-032'], 'a late answer after Cancel is dropped: the form stays, no review appears', (await p.locator('[data-business-profile-review]').count()) === 0 && (await p.locator('[data-from-website] form').count()) === 1);
    // E10: a newer request wins over an older, slower one
    await again(); let rel1; const gate1 = new Promise((res) => { rel1 = res; });
    S.handler = async (r, n) => { if (S.disc[n - 1].websiteUrl.includes('old-site')) { await gate1; return json(r, { status: 'complete', discoveredAssets: [], businessProfile: { name: 'OLD SITE' } }); } return json(r, { status: 'complete', discoveredAssets: [], businessProfile: { name: 'NEW SITE' } }); };
    await siteInput(p).fill('old-site.test'); await p.click('button:has-text("Read my website")'); await p.waitForSelector('[data-discovery-status][data-discovery-phase="discovering"], [data-discovery-status][data-discovery-phase="starting"]');
    await p.click('[data-discovery-status] button:has-text("Cancel")'); await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]'); await p.waitForSelector('[data-from-website] form'); await readSite(p, 'new-site.test'); rel1(); await p.waitForTimeout(1500);
    check(['VP-032', 'VP-001'], 'when two reads overlap only the newest answer is shown (stale answer rejected)', (await p.locator('#bp-field-name').inputValue()) === 'NEW SITE', await p.locator('#bp-field-name').inputValue());
    check('VP-001', 'no page errors across all unhappy paths', S.errs.length === 0, S.errs.join(' | '));
    await ctx.close();
  });

  // ---------------------------------------------------------------- F. editor panel on an existing page: apply, preview, undo, brand kit
  await run(['VP-015', 'VP-016', 'VP-017', 'VP-018', 'VP-022', 'VP-025', 'VP-026', 'VP-027', 'VP-028', 'VP-029', 'VP-031', 'VP-009', 'VP-004', 'VP-005'], 'F editor', async () => {
    const { ctx, p, S } = await open(browser, 'desktop', { tall: 2600 });
    const cfg0 = await templateConfig('puck-pb-eats', 'Disc editor page'); const row = pageRow('DiscEdit0001', 'Disc editor page', cfg0);
    const ctaBefore = JSON.stringify(ofType(cfg0.puck, 'CtaBar').map((c) => c.props.url)); const heroBtnBefore = JSON.stringify(ofType(cfg0.puck, 'Hero').map((c) => c.props.buttons));
    await openEditor(p, S, row); await openPanel(p);
    check('VP-031', 'a page with no saved profile offers "Business website" to start one', (await p.locator('input[aria-label="Business website"]').count()) === 1);
    await p.fill('input[aria-label="Business website"]', 'nope'); await p.click('button:has-text("Read website")');
    check('VP-001', 'the editor panel also refuses an invalid address without calling discovery', (await p.locator('[data-business-profile-panel] [role=alert]').count()) >= 1 && S.disc.length === 0, `calls=${S.disc.length}`);
    await p.fill('input[aria-label="Business website"]', 'https://disc-bistro.test'); await p.click('button:has-text("Read website")'); await p.waitForSelector('[data-business-profile-review]', { timeout: 30000 });
    const scope = p.locator('[data-business-profile-panel]');
    await scope.locator('button:has-text("Approve all text")').click();
    await rate(assetCard(p, 'logo.png'), 'owned', true); await rate(assetCard(p, 'dish.jpg'), 'owned', true); await rate(assetCard(p, 'people.jpg'), 'third_party', true);
    await scope.locator('summary:has-text("Brand wording and fonts")').click(); await p.locator('input[aria-label="Use fonts"]').check();   // fonts only reach the page once ticked (approved content only)
    await p.locator('#bp-field-tagline').fill('Pasta made by hand'); await p.locator('#bp-field-tagline').blur(); // owner's own wording
    await shot(p, 'discovery-editor-profile-review-desktop', true);
    await p.click('button:has-text("Save these details to this page")'); await p.waitForSelector('text=Changes to this page', { timeout: 15000 });
    check('VP-031', 'after approval the details are kept with the page and the panel shows the saved profile (version 1)', /version 1/.test(await scope.innerText()));
    const body = await scope.innerText();
    check(['VP-015', 'VP-028'], 'the panel previews headline/description changes as old-to-new before anything is applied', /Hero headline/.test(body) && /Hero description/.test(body) && /to Pasta made by hand/.test(body), body.slice(0, 500));
    check('VP-015', 'nothing has changed on the page yet (preview only)', !/Pasta made by hand/.test(await previewText(p)));
    check(['VP-017', 'VP-018', 'VP-004', 'VP-005'], 'the panel proposes services and products for existing card sections', /Services section/.test(body) && /Products section/.test(body), body.slice(0, 700));
    check('VP-022', 'the panel proposes a footer contact line', /Footer contact line/.test(body));
    const accentLabel = p.locator('label:has-text("Page accent colour")');
    { const exp = await brandAccentFor(cfg0.puck.root.props.background); const lbl = await accentLabel.innerText().catch(() => '');
      const proposed = (lbl.match(/\bto\s+(#[0-9a-f]{6})/i) || [])[1] || '';   // the "old to new" line; the amber note may still NAME the site colour it adjusted
      check('VP-025', 'the too-dark site colour #3a2418 is never proposed as the accent: the proposal is the brand primary adjusted to 4.5:1 (' + exp.accent + ')', exp.ok && (await accentLabel.count()) === 1 && proposed.toLowerCase() === exp.accent && /adjusted to/i.test(lbl), JSON.stringify(lbl) + ' | expected ' + exp.accent); }
    // apply the ticked ones
    await scope.locator('button:has-text("Apply selected")').click(); await p.waitForTimeout(800);
    const msg = await scope.locator('[role=status]:has-text("applied")').first().innerText(); check(['VP-015', 'VP-016'], 'Apply selected reports how many changes were made', /\d+ applied/.test(msg), msg);
    check(['VP-015', 'VP-016'], 'the editor preview now shows the approved tagline (owner-typed wording) and description', await waitPreview(p, /Pasta made by hand/, 40000) && /family kitchen/.test(await previewText(p)), (await previewText(p)).slice(0, 200));
    await shot(p, 'discovery-editor-applied-desktop', true);
    let patch = await saveEditor(p, S); let puck = patch && patch.config.puck;
    const hero = ofType(puck, 'Hero')[0];
    check(['VP-015', 'VP-016'], 'saved: hero headline and description are the approved text', hero.props.headline === 'Pasta made by hand' && hero.props.subhead.startsWith('A family kitchen'), JSON.stringify([hero.props.headline, hero.props.subhead]));
    const cards = ofType(puck, 'FeaturesCard');
    check(['VP-017', 'VP-018'], 'saved: services and products are written into existing cards (price only when published)', JSON.stringify(cards.map((c) => c.props.items)).includes('Catering') && /Pasta box[^}]*24/.test(JSON.stringify(cards.map((c) => c.props.items))) && !/Sauce jar[^}]*null|Sauce jar[^}]*undefined|Sauce jar[^}]*\b0\b/.test(JSON.stringify(cards.map((c) => c.props.items))), JSON.stringify(cards.map((c) => c.props.items && c.props.items.map((i) => i.title + ':' + i.text))));
    check(['VP-009', 'VP-022'], 'saved: sender conversion buttons and links were not touched', JSON.stringify(ofType(puck, 'CtaBar').map((c) => c.props.url)) === ctaBefore && JSON.stringify(ofType(puck, 'Hero').map((c) => c.props.buttons)) === heroBtnBefore, ctaBefore);
    check(['VP-027', 'VP-031'], 'saved: profile (with the approved pictures) is stored on the page config', patch.config.businessProfile && patch.config.businessProfile.assets.filter((a) => a.approved).length === 3, JSON.stringify(patch.config.businessProfile && patch.config.businessProfile.assets.map((a) => [a.key, a.approved])));
    // undo
    await scope.locator('button:has-text("Undo last apply")').click(); await p.waitForTimeout(800);
    check(['VP-015', 'VP-016'], 'Undo last apply brings the original words back in the preview', await waitPreview(p, /./, 5000) && !/Pasta made by hand/.test(await previewText(p)) && /Undone/.test(await scope.locator('[role=status]:has-text("Undone")').innerText()), (await previewText(p)).slice(0, 150));
    patch = await saveEditor(p, S);
    check(['VP-015', 'VP-016'], 'saved after undo: hero text is back to the design\'s own', ofType(patch.config.puck, 'Hero')[0].props.headline === ofType(cfg0.puck, 'Hero')[0].props.headline, ofType(patch.config.puck, 'Hero')[0].props.headline);
    // brand kit
    await scope.locator('button:has-text("Apply brand colours and fonts")').click(); await p.waitForTimeout(800);
    patch = await saveEditor(p, S); const rp = patch.config.puck.root.props;
    { const exp = await brandAccentFor(rp.background || cfg0.puck.root.props.background);
      check(['VP-025', 'VP-026'], 'Apply brand colours and fonts: accent is the brand primary adjusted to 4.5:1 (' + exp.accent + '), heading font is a licensed one', exp.ok && rp.accent === exp.accent && rp.headingFont === 'playfair' && !/Wingdings/.test(JSON.stringify(patch.config.puck)), JSON.stringify(rp).slice(0, 300)); }
    check('VP-025', 'brand colour change can be undone (Undo last apply is offered)', (await scope.locator('button:has-text("Undo last apply")').count()) === 1);
    await scope.locator('button:has-text("Undo last apply")').click(); patch = await saveEditor(p, S);
    check('VP-025', 'after undo the original accent is saved again', patch.config.puck.root.props.accent === cfg0.puck.root.props.accent, `${patch.config.puck.root.props.accent} vs ${cfg0.puck.root.props.accent}`);
    // tone
    const before = S.disc.length;
    await scope.locator('select:has(option[value="friendly"])').first().selectOption('friendly'); await p.waitForTimeout(300);
    check('VP-029', 'choosing a tone shows plain writing guidance and makes no discovery or AI call', /warm sentences/.test(await scope.innerText()) && S.disc.length === before);
    await scope.locator('button:has-text("Apply brand colours and fonts")').click(); patch = await saveEditor(p, S);
    const keptTone = JSON.stringify(patch.config).match(/friendly/g);
    check(['VP-029', 'VP-031'], 'the chosen tone of voice is kept with the page (survives save and reload)', !!keptTone, 'Tone is only held in component state; the saved config has no tone and no config.brandKit (VP-031 reuse), so it is lost on reload');
    check(['VP-029'], 'the tone is labelled as a guess from the website when we worked it out', /guess|inferred|worked out/i.test(await scope.innerText()), 'Tone is a manual select; the website-based tone guess (inferTone) is not wired to the UI, so there is no inferred suggestion at all');
    await shot(p, 'discovery-editor-brand-kit-desktop', true);
    // reload: profile persists
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector(`text=${row.title}`, { timeout: 90000 }); await p.waitForTimeout(2500);
    await p.click(`text=${row.title}`); await p.waitForSelector('text=Quality check', { timeout: 150000 }); await p.waitForTimeout(2000); await openPanel(p);
    check(['VP-031', 'VP-027'], 'after a reload the saved profile and its approved pictures come back from the page', /version 1/.test(await p.locator('[data-business-profile-panel]').innerText()) && (await p.locator('[data-business-profile-panel]').innerText()).includes('Disc Bistro'), (await p.locator('[data-business-profile-panel]').innerText()).slice(0, 200));
    // refresh on a SAVED profile after reload
    const calls0 = S.disc.length; S.handler = (r) => json(r, answer({ businessProfile: { ...PROFILE, tagline: 'Pasta, fresh every day', phone: '+1 555 999 0000', services: [...PROFILE.services, { name: 'Wine pairing' }] } }));
    await p.locator('[data-business-profile-panel] button:has-text("Refresh from website")').click(); await p.waitForTimeout(3500);
    check('VP-032', 'Refresh from website on a saved profile (after a reload) sends a new discovery request', S.disc.length === calls0 + 1, `requests after click: ${S.disc.length - calls0}. useBusinessDiscovery.refresh() only works after start() was called in the same page session (last.current is empty after reload), so the button silently does nothing`);
    check(['VP-001', 'VP-003'], 'no page errors in the editor flows', S.errs.length === 0, S.errs.join(' | '));
    await ctx.close();
  });

  // ---------------------------------------------------------------- G. refresh diff in the same session (profile created in the panel)
  await run(['VP-032'], 'G refresh', async () => {
    const { ctx, p, S } = await open(browser, 'desktop', { tall: 2400 });
    const cfg0 = await templateConfig('puck-pb-eats', 'Disc refresh page'); const row = pageRow('DiscRefr0001', 'Disc refresh page', cfg0);
    await openEditor(p, S, row); await openPanel(p);
    await p.fill('input[aria-label="Business website"]', 'https://disc-bistro.test'); await p.click('button:has-text("Read website")'); await p.waitForSelector('[data-business-profile-review]', { timeout: 30000 });
    const scope = p.locator('[data-business-profile-panel]');
    await scope.locator('button:has-text("Approve all text")').click();
    await p.locator('#bp-field-tagline').fill('My own tagline'); await p.locator('#bp-field-tagline').blur();
    await p.click('button:has-text("Save these details to this page")'); await p.waitForSelector('text=Changes to this page');
    S.handler = (r) => json(r, answer({ businessProfile: { ...PROFILE, tagline: 'Pasta, fresh every day', phone: '+1 555 999 0000', services: [...PROFILE.services, { name: 'Wine pairing' }] } }));
    await scope.locator('button:has-text("Refresh from website")').click(); await p.waitForSelector('[data-refresh-changes]', { timeout: 20000 });
    const diff = await p.locator('[data-refresh-changes]').innerText();
    check('VP-032', 'refresh lists what changed field by field (phone changed, new service)', /Changed: phone/.test(diff) && /555 999 0000/.test(diff) && /New: .*Wine pairing/.test(diff), diff);
    check('VP-032', 'the owner\'s own tagline wins over the new website text ("Kept your edit")', /Kept your edit: tagline/.test(diff) && !/Changed: tagline/.test(diff), diff);
    check('VP-032', 'changes are listed in plain words (no internal ids)', !/svc-[0-9a-z]{5,}|phone \(/.test(diff.replace(/Changed: phone/, '')), 'New items are shown as "New: svc-xxxx (nothing to Wine pairing)": a raw internal id and "nothing to" instead of a plain sentence. ' + diff.split('\n').join(' / '));
    await shot(p, 'discovery-refresh-diff-desktop', true);
    await p.locator('[data-refresh-changes] button:has-text("Update my profile")').click(); await p.waitForTimeout(500);
    check('VP-032', 'accepting the refresh bumps the version and says new items wait for approval', /version 2/.test(await scope.innerText()) && /New items wait for your approval/.test(await scope.innerText()), (await scope.innerText()).slice(0, 200));
    const patch = await saveEditor(p, S); const prof = patch.config.businessProfile;
    check('VP-032', 'saved: the owner\'s tagline and approvals survive the refresh; the new service is unapproved; the new phone is taken', prof.business.tagline.value === 'My own tagline' && prof.services.find((s) => s.name === 'Wine pairing') && prof.services.find((s) => s.name === 'Wine pairing').approved === false && prof.services.find((s) => s.name === 'Catering').approved === true && prof.business.phone.value === '+1 555 999 0000' && prof.revision === 2, JSON.stringify({ t: prof.business.tagline.value, r: prof.revision, p: prof.business.phone.value }));
    check('VP-032', 'a refresh never writes to the page itself: the new service is not in any card', !JSON.stringify(patch.config.puck).includes('Wine pairing'));
    await scope.locator('button:has-text("Refresh from website")').click(); await p.waitForSelector('[data-refresh-changes]', { timeout: 20000 });
    check('VP-032', 'refreshing again with nothing new lists no changes to apply and offers only Dismiss (the owner\'s edit is still reported as kept)', !/Changed:|New:|Gone:/.test(await p.locator('[data-refresh-changes]').innerText()) && (await p.locator('[data-refresh-changes] button:has-text("Update my profile")').count()) === 0);
    await ctx.close();
  });

  // ---------------------------------------------------------------- H. seeded approved profile: FAQ / offer / testimonial / gallery rules in the panel
  await run(['VP-011', 'VP-019', 'VP-020', 'VP-021', 'VP-006', 'VP-023'], 'H seeded', async () => {
    const lib = await profileLib();
    const mk = (extra = (x) => x) => {
      let prof = lib.normalizeDiscovery(answer({ discoveredAssets: [{ url: 'https://stock.example/people.jpg', category: 'product', altText: 'Stock people' }, { url: IMG + 'dish.jpg', category: 'product', altText: 'Pasta dish' }, { url: IMG + 'logo.png', isSiteLogo: true, category: 'logo' }] }), { websiteUrl: 'https://disc-bistro.test', now: new Date().toISOString() });
      const ids = ['business.name', 'business.tagline', 'business.description', 'business.phone', ...['products', 'services', 'offers', 'faqs', 'testimonials', 'assets'].flatMap((c) => prof[c].map((i) => i.id))];
      prof = lib.approveProfile(prof, ids);
      prof.assets = prof.assets.map((a) => (/people/.test(a.url) ? { ...a, rights: 'third_party' } : { ...a, rights: 'owned' }));
      return extra(prof);
    };
    // H1: eats design (FAQ, offer bar, testimonials)
    { const { ctx, p, S } = await open(browser, 'desktop', { tall: 2600 });
      const cfg = await templateConfig('puck-pb-eats', 'Disc seeded eats'); cfg.businessProfile = mk();
      await openEditor(p, S, pageRow('DiscSeed0001', 'Disc seeded eats', cfg)); await openPanel(p);
      const txt = await p.locator('[data-business-profile-panel]').innerText();
      const faqL = p.locator('label:has-text("Questions and answers section")'); /* Task 07 renamed the proposal */ const offL = p.locator('label:has-text("Offer banner text")'); const quoteL = p.locator('label:has-text("Testimonials")');
      check('VP-020', 'approved published questions and answers are proposed for the existing FAQ section, ticked by default', (await faqL.count()) === 1 && (await faqL.locator('input').isChecked()), `labels=${await faqL.count()} checked=${await faqL.first().locator('input').isChecked().catch(() => 'n/a')} ` + (await p.locator('label').allInnerTexts()).filter((t) => /FAQ|question/i.test(t)).join(' || ').slice(0, 600));
      check(['VP-021', 'VP-008'], 'an offer that ended in the past is blocked ("This offer ended on 2020-03-01") and cannot be ticked', (await offL.count()) === 1 && /This offer ended on 2020-03-01/.test(await offL.innerText()) && (await offL.locator('input').isDisabled()), (await offL.innerText().catch(() => 'none')));
      check(['VP-011'], 'a testimonial without confirmed permission is never offered for the page', (await quoteL.count()) === 0 && !/Best pasta/.test(await p.locator('[data-business-profile-panel] fieldset').allInnerTexts().then((a) => a.join(' '))), txt.slice(0, 300));   // the quote may be SHOWN for the owner to review (outside the page proposals), but is never a proposal
      check(['VP-011'], 'the owner has a way to confirm permission for a testimonial in the UI', /permission|I have permission|confirm.*quote/i.test(await p.locator('[data-business-profile-panel]').innerText()) && (await p.locator('[data-business-profile-panel] input[aria-label*="permission" i]').count()) > 0, 'A testimonial found on the site is shown nowhere (not in review, not as a blocked proposal) and no control sets its permission to granted, so a discovered testimonial can never be reviewed or used');
      await shot(p, 'discovery-editor-faq-offer-blocked-desktop', true);
      // tick everything not blocked, apply, save
      for (const cb of await p.locator('[data-business-profile-panel] fieldset:not([data-featured-picker]) > label > input[type=checkbox]:not(:disabled)').all()) if (!(await cb.isChecked())) await cb.check();
      await p.locator('button:has-text("Apply selected")').click(); await p.waitForTimeout(800);
      const patch = await saveEditor(p, S); const puck = patch.config.puck; const faq = ofType(puck, 'FaqCard')[0]; const js = JSON.stringify(puck);
      check('VP-020', 'saved: the FAQ section holds the website\'s own question and answer', JSON.stringify(faq.props.items) === JSON.stringify([{ q: 'Do you take walk-ins?', a: 'Yes, until 9pm.' }]), JSON.stringify(faq.props.items));
      check(['VP-021', 'VP-008'], 'saved: the expired offer is not written and no invented price or deadline appears', !/Spring tasting menu/.test(js) && !/Two courses for 30/.test(js));
      check(['VP-011'], 'saved: the unconfirmed testimonial is not on the page', !/Best pasta in Austin/.test(js));
      const logo = ofType(puck, 'NavBar')[0].props.logo;
      check(['VP-023'], 'saved: an approved, owned logo is written to the menu bar; a different existing logo is replaced only because the owner ticked it', logo === IMG + 'logo.png', logo);
      await ctx.close(); }
    // H2: gallery design
    { const { ctx, p, S } = await open(browser, 'desktop', { tall: 2600 });
      const cfg = await templateConfig('puck-pc-tub-short', 'Disc seeded gallery'); cfg.businessProfile = mk();
      await openEditor(p, S, pageRow('DiscSeed0002', 'Disc seeded gallery', cfg)); await openPanel(p);
      const txt = await p.locator('[data-business-profile-panel]').innerText();
      check(['VP-019', 'VP-006'], 'gallery: the approved owned picture is proposed for the image slot, the third-party one is not offered at all', /Picture 1/.test(txt) && !/people\.jpg/.test(txt), txt.slice(0, 500));
      for (const cb of await p.locator('[data-business-profile-panel] fieldset:not([data-featured-picker]) > label > input[type=checkbox]:not(:disabled)').all()) if (!(await cb.isChecked())) await cb.check();
      await p.locator('button:has-text("Apply selected")').click(); await p.waitForTimeout(800);
      const patch = await saveEditor(p, S); const img = ofType(patch.config.puck, 'PageImage')[0];
      check(['VP-019', 'VP-006'], 'saved: the gallery slot has the owned picture and its description for screen readers; the stock picture is nowhere', img && img.props.src === IMG + 'dish.jpg' && img.props.alt === 'Pasta dish' && !/people\.jpg/.test(JSON.stringify(patch.config.puck)), JSON.stringify(img && img.props).slice(0, 200));
      check(['VP-019'], 'gallery: an existing image slot is filled, no new gallery section is added', ofType(patch.config.puck, 'PageImage').length === ofType(cfg.puck, 'PageImage').length);
      await shot(p, 'discovery-editor-gallery-desktop', true);
      await ctx.close(); }
    // H3: no approved rights at all -> nothing placed
    { const { ctx, p, S } = await open(browser, 'desktop', { tall: 2000 });
      const cfg = await templateConfig('puck-pc-tub-short', 'Disc seeded unreviewed'); cfg.businessProfile = mk((x) => ({ ...x, assets: x.assets.map((a) => ({ ...a, rights: 'unreviewed' })) }));
      await openEditor(p, S, pageRow('DiscSeed0003', 'Disc seeded unreviewed', cfg)); await openPanel(p);
      const txt = await p.locator('[data-business-profile-panel]').innerText();
      check(['VP-019', 'VP-006'], 'pictures whose rights were never confirmed are not proposed for the page', !/Picture 1/.test(txt), txt.slice(0, 300));
      await ctx.close(); }
  });

  // ---------------------------------------------------------------- I. suggestions are labelled and not auto-ticked
  await run(['VP-015', 'VP-016', 'VP-028'], 'I suggestion', async () => {
    const lib = await profileLib();
    const { ctx, p, S } = await open(browser, 'desktop', { tall: 2000 });
    let prof = lib.normalizeDiscovery({ businessProfile: { name: 'Bare Bones Cafe' }, discoveredAssets: [] }, { websiteUrl: 'https://bare.test', now: new Date().toISOString() });
    prof = lib.approveProfile(prof, ['business.name']);
    const cfg = await templateConfig('puck-pb-eats', 'Disc suggestion'); cfg.businessProfile = prof;
    await openEditor(p, S, pageRow('DiscSugg0001', 'Disc suggestion', cfg)); await openPanel(p);
    const l = p.locator('label:has-text("Hero headline (suggestion)")');
    check(['VP-015', 'VP-028'], 'with no tagline on the site the headline is offered as a clearly labelled suggestion with a warning, not ticked by default', (await l.count()) === 1 && /Edit it before publishing/.test(await l.innerText()) && !(await l.locator('input').isChecked()), await l.innerText().catch(() => 'none'));
    check(['VP-016'], 'a missing description leaves the existing hero description alone (no proposal, stays editable)', (await p.locator('label:has-text("Hero description")').count()) === 0);
    await ctx.close();
  });

  // ---------------------------------------------------------------- J. public page does not expose the private profile
  await run(['VP-003', 'VP-011', 'VP-006', 'VP-031'], 'J public leak', async () => {
    const lib = await profileLib(); const marker = 'LEAKMARK' + Date.now();
    let prof = lib.normalizeDiscovery({ businessProfile: { name: 'Leak Co', phone: '+1 555 010 9999', email: 'private@leak.test', testimonials: [{ quote: marker + ' quote' }], faqs: [{ q: marker + '?', a: 'a' }] }, discoveredAssets: [{ url: 'https://stock.example/' + marker + '.jpg', category: 'product' }] }, { websiteUrl: 'https://leak.test', now: new Date().toISOString() });
    const cfg = await templateConfig('puck-starter', 'Disc public'); cfg.businessProfile = prof;
    const row = { ...pageRow('discleak0001', 'Disc public', cfg), published: true };
    await fetch(`${FAKE}/__seed`, { method: 'POST', body: JSON.stringify({ pages: { discleak0001: row } }) });
    const { ctx, p, S } = await open(browser, 'desktop');
    await p.goto(`${BASE}/p/discleak0001`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForTimeout(2500);
    const html = await p.content(); const res = await ctx.request.get(`${BASE}/p/discleak0001`); const raw = await res.text();
    const leaks = ['LEAKMARK', 'private@leak.test', '555 010 9999'].filter((m) => html.includes(m) || raw.includes(m));
    check(['VP-003', 'VP-011', 'VP-006', 'VP-031'], 'the published page does not send the private discovered profile (unapproved quotes, email, phone, unreviewed pictures) to visitors', leaks.length === 0, `Visible in the public page HTML/flight data: ${leaks.join(', ')}. config.businessProfile (owner-private) is part of the page config; the public route must never serialize it to a visitor, including unapproved and rights-unreviewed items`);
    await ctx.close();
  });

  // ---------------------------------------------------------------- K. tablet and phone: modal review + editor panel
  for (const tag of ['tablet', 'mobile']) {
    await run(['VP-001', 'VP-003', 'VP-006', 'VP-014', 'VP-031'], `K ${tag}`, async () => {
      const { ctx, p, S } = await open(browser, tag);
      await studio(p); await shot(p, `discovery-studio-${tag}`);
      await openModal(p); await shot(p, `discovery-from-website-form-${tag}`);
      await readSite(p, 'disc-bistro.test'); await p.waitForTimeout(500);
      check(['VP-001', 'VP-003'], `${tag}: review screen shows the facts and is readable (name field visible)`, await p.locator('#bp-field-name').isVisible() && (await p.locator('#bp-field-name').inputValue()) === 'Disc Bistro');
      await shot(p, `discovery-review-${tag}`);
      await p.locator('[data-from-website]').evaluate((e) => { e.scrollTop = e.scrollHeight / 2; }); await shot(p, `discovery-review-pictures-${tag}`);
      { const ov = await overflow(p); check(['VP-001', 'VP-006'], `${tag}: no horizontal overflow on the review screen`, ov <= 0, `${ov}px: the 2-column picture tiles (image, rights select, Approve/Reject row) extend ${ov}px past the scroll area, so their right edge is clipped`); }
      await rate(assetCard(p, 'logo.png'), 'owned', true);
      await p.locator('input[aria-label="Use business name"]').check();
      await p.locator('button:has-text("Approve and see designs")').scrollIntoViewIfNeeded(); await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]');
      await shot(p, `discovery-recommended-designs-${tag}`);
      check(['VP-014'], `${tag}: recommended designs are shown with reasons and no overflow`, (await p.locator('[data-recommended]').count()) === 3 && (await overflow(p)) <= 0, String(await overflow(p)));
      await p.keyboard.press('Escape'); await p.waitForTimeout(500); await p.keyboard.press('Escape');
      await ctx.close();
      // editor panel
      const e = await open(browser, tag, { tall: tag === 'mobile' ? 1800 : 1600 }); const cfg = await templateConfig('puck-pb-eats', 'Disc responsive'); const lib = await profileLib();
      let prof = lib.normalizeDiscovery(answer(), { websiteUrl: 'https://disc-bistro.test', now: new Date().toISOString() });
      prof = lib.approveProfile(prof, ['business.name', 'business.tagline', 'business.description', 'business.phone', ...prof.services.map((s) => s.id)]); prof.assets = prof.assets.map((a) => ({ ...a, rights: 'owned', approved: /logo|dish/.test(a.url) }));
      cfg.businessProfile = prof;
      await openEditor(e.p, e.S, pageRow('DiscResp0001', 'Disc responsive', cfg)); await openPanel(e.p);
      await shot(e.p, `discovery-editor-panel-${tag}`, true);
      check(['VP-031', 'VP-015'], `${tag}: editor panel with a saved profile shows proposals and has no horizontal overflow`, /changes to this page/i.test(await e.p.locator('[data-business-profile-panel]').innerText()) && (await overflow(e.p)) <= 0, String(await overflow(e.p)));
      check(['VP-001', 'VP-003', 'VP-006', 'VP-014', 'VP-031'], `${tag}: no page errors`, S.errs.length === 0 && e.S.errs.length === 0, S.errs.concat(e.S.errs).join(' | '));
      await e.ctx.close();
    });
  }

  await browser.close();

  // ---------------------------------------------------------------- what cannot be tested in a browser
  const NT = (vp, reason) => notTestable.push({ vp, reason });
  NT('VP-002', 'Quick / Deep / Complete budgets, progress, partial results, Cancel and Retry are browser-tested (features-task01.cjs) against a stand-in worker; real crawl timings and the Complete scope on a live site were not run because no live worker run was authorised.');
  NT('VP-001', 'Live discovery of a real public site needs the shared discovery service and public internet; here only the UI behaviour against stand-in answers is tested (invalid input, request body, review, errors).');
  NT('VP-007', 'Verifying that a discovered video is public, rights-cleared and playable, and importing it through the library, needs the live service and is not built in the UI (a video shows as a "Video" tile and is never placed). Only review/gating of the tile is browser-tested.');
  NT('VP-012', 'Reusing a profile saved by Personalization or Video Outreach (shared, private-isolated profiles) is not built, and the server-side no-new-worker-task guarantee needs the live service. Only the per-browser-session cache is browser-tested.');
  NT('VP-024', 'Logo variations: rankLogoVariants() exists but no screen offers logo variants or a light/dark preview, so there is nothing to drive in a browser (unit tests only).');
  NT('VP-005', 'Per-service images on the page: the existing card sections have no image field, so service images stay in the saved profile only; the page-level association cannot be asserted in a browser.');
  NT('VP-027', 'A brand imagery library shared across pages / the media picker is not built; only persistence of approved pictures on the page is browser-tested.');
  NT('VP-031', 'Reusing a brand kit on a NEW page is not wired (no config.brandKit, no kit picker); only the profile kept on the page and its reload are browser-tested.');
  NT('VP-029', 'Website-derived tone suggestion (inferTone) is not connected to any screen; only the manual tone choice and its guidance are browser-tested (see the failing persistence check).');
  NT('VP-024', 'No signed-in session is needed here, but there is no UI at all for logo variants.');
  fs.writeFileSync(path.join(OUT, 'results-discovery.json'), JSON.stringify({ checks, notTestable }, null, 1));
  const ok = checks.filter((c) => c.ok).length; console.log(`${ok}/${checks.length} checks passed`);
  const range = Array.from({ length: 32 }, (_, i) => `VP-${String(i + 1).padStart(3, '0')}`); const covered = new Set([...checks.flatMap((c) => c.vp), ...notTestable.map((n) => n.vp)]);
  const missing = range.filter((v) => !covered.has(v)); if (missing.length) console.log('NOT COVERED: ' + missing.join(', '));
  process.exit(ok === checks.length ? 0 : 1);
})();
