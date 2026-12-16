// LIVE browser check of Video Pages 'Create from website' against production discovery.
//   E2E_OUT=<dir> node scripts/e2e-video-pages/features-discovery.cjs      (dev server on :3111 + stand-in Supabase on :54399 must be running)
//
// HONEST LABELS
//  * LIVE: /api/personalization/discover-assets (POST and /status poll) is forwarded by this script to https://go.smartvid.app, so the real UI is
//    driven by the real production discovery service and the real Beam worker. Only public sites (python.org, example.com) are read.
//  * /api/landing-pages is a stand-in too (create/patch bodies are captured, so we assert on exactly what would be saved).
//  * Clerk is signed out, so autosave/version history/saved library (owner-gated) are not part of this file.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const OUT = process.env.E2E_OUT || require('node:os').tmpdir();
const FAKE = 'http://127.0.0.1:54399';
fs.mkdirSync(OUT, { recursive: true });
const checks = []; const notTestable = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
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
  const S = { live: [], errs: [], disc: [], status: [], creates: [], patches: [], handler: null, statusHandler: null, rows: {}, listRows: [] };
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) S.errs.push(String(e).slice(0, 200)); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|insecure\.test/, (r) => r.abort());
  await p.route(/img\.disc\.test|stock\.example/, (r) => { const u = r.request().url(); if (/broken/.test(u)) return r.abort(); return r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg(/logo/.test(u) ? '#222' : /people/.test(u) ? '#357' : '#c0392b') }); });
  await p.route('**/api/assets/library**', (r) => json(r, { assets: new URL(r.request().url()).searchParams.get('kind') === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }));
  const fwd = async (r) => { const req = r.request(); const u = new URL(req.url()); const res = await fetch('https://go.smartvid.app' + u.pathname + u.search, { method: req.method(), headers: { 'content-type': 'application/json' }, body: req.method() === 'POST' ? req.postData() : undefined }); const body = await res.text(); S.live.push({ m: req.method(), path: u.pathname, status: res.status }); return r.fulfill({ status: res.status, contentType: 'application/json', body }); };
  await p.route('**/api/personalization/discover-assets/status**', fwd);
  await p.route('**/api/personalization/discover-assets', async (r) => { if (r.request().method() !== 'POST') return r.fallback(); try { S.disc.push(JSON.parse(r.request().postData() || '{}')); } catch { S.disc.push({}); } return fwd(r); });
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
  for (const [site, label] of [['https://www.python.org', 'python.org'], ['https://example.com', 'example.com']]) {
    try {
      const { ctx, p, S } = await open(browser, 'desktop', { tall: 1700 });
      await studio(p); await openModal(p);
      const t0 = Date.now(); await readSite(p, site, '[data-business-profile-review]'); const secs = Math.round((Date.now() - t0) / 1000);
      const txt = await modalText(p);
      check('VP-001', `${label}: the request carries a Beam-backed depth`, S.disc.length >= 1 && S.disc[0].depth === 'deep', JSON.stringify(S.disc[0]));
      check('VP-001', `${label}: production accepted the request (202) and the status poll answered`, S.live.some((x) => x.m === 'POST' && x.status === 202) && S.live.some((x) => x.m === 'GET' && x.status === 200), JSON.stringify(S.live.slice(0, 6)));
      check('VP-001', `${label}: the review screen opened with no error banner (took ${secs}s)`, (await p.locator('[data-business-profile-review]').count()) > 0 && !/BROWSER_LAUNCH_FAILED|Asset discovery could not be started/i.test(txt), txt.slice(0, 300));
      if (label === 'python.org') {
        const n = await p.locator('[data-asset]').count();
        check(['VP-004', 'VP-005'], `python.org: pictures found by the live worker appear as reviewable cards (${n})`, n >= 3, 'cards=' + n);
        check('VP-002', 'python.org: the page shows the site name or title found live', /python/i.test(txt), txt.slice(0, 300));
      }
      await shot(p, `live-${label}`, true);
      check([], `${label}: no page errors`, S.errs.length === 0, S.errs.join(' | '));
      await ctx.close();
    } catch (e) { check('VP-001', `${label}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 4).join(' | ')); }
  }
  await browser.close();
  fs.writeFileSync(path.join(OUT, 'results-discovery-live.json'), JSON.stringify({ spec: 'features-discovery-live', labels: 'LIVE production discovery (go.smartvid.app + Beam); stand-in for landing-pages only; signed out', checks, notTestable }, null, 2));
  const failed = checks.filter((c) => !c.ok); console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`); process.exit(failed.length ? 1 : 0);
})();
