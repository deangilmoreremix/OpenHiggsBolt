// Browser checks for Video Pages VP-004 (Product Discovery), VP-005 (Service Discovery), VP-006 (Business Image Discovery).
//   E2E_OUT=<dir> PORT=3602 FAKE_PORT=54702 SPECS=task02 bash scripts/e2e-video-pages/run.sh      (or: BASE=http://localhost:3602 node scripts/e2e-video-pages/features-task02.cjs
//   with the dev server and the stand-in Supabase already running)
//
// HONEST LABELS
//  * The discovery worker is a STAND-IN answered from this file in the worker's own snake_case shape (products with price/amount/currency/
//    image_url/image_urls, services with image_url, assets with related_name/related_kind/width/height/subtype). NO live Beam worker, NO live
//    website, NO paid AI. What is tested is the real browser code and the real data layer; live crawl quality is not.
//  * /api/landing-pages is a stand-in route in front of the REAL data layer (src/lib/landingPages/server/pages.js, real sanitizers) over an
//    in-memory table. Clerk is signed out and Supabase RLS is not exercised. The picture URLs (img.disc.test) are answered by the browser route.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || '3111'}`; const OUT = process.env.E2E_OUT || require('node:os').tmpdir();
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) }).catch(() => {});
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IMG = 'https://img.disc.test/';
const MARK_A = 'ALPHA' + Date.now(); const MARK_B = 'BETA' + Date.now();

// ------------------------------------------------------------------ the stand-in worker answers, in the worker's own shape
const answerFor = (host, mark, o = {}) => {
  const S = `https://${host}/`; const I = (n) => `${IMG}${host.split('.')[0]}-${n}`;
  return {
    status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 9,
    discoveredAssets: [
      { source_url: I('logo.png'), preview_url: I('logo.png'), category: 'logo', width: 200, height: 80, confidence: 0.9 },
      { source_url: I('hero.jpg'), preview_url: I('hero.jpg'), category: 'brand', subtype: 'hero', width: 1600, height: 600, source_page: S },
      { source_url: `${I('tea.jpg')}?w=300`, preview_url: I('tea.jpg'), category: 'product', related_name: `Green tea ${mark}`, related_kind: 'product', width: 800, height: 600, source_page: `${S}shop` },
      { source_url: I('drain.jpg'), preview_url: I('drain.jpg'), category: 'service', related_name: `Drain cleaning ${mark}`, related_kind: 'service', width: 640, height: 480, source_page: `${S}services` },
      { source_url: I('work1.jpg'), preview_url: I('work1.jpg'), category: 'brand', subtype: 'gallery', width: 900, height: 900 },
      { source_url: I('broken-1.jpg'), preview_url: I('broken-1.jpg'), category: 'other' },
      ...(o.manyAssets ? Array.from({ length: o.manyAssets }, (_, i) => ({ source_url: I(`bulk-${i}.jpg`), preview_url: I(`bulk-${i}.jpg`), category: 'other' })) : []),
    ],
    businessProfile: {
      website: S, name: `${host} ${mark}`, about_text: `We are ${host}.`, extracted_at: '2026-12-01T09:00:00Z', city: 'Austin',
      phone: { value: '+1 555 010 2030', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      products: [
        { name: `Green tea ${mark}`, description: 'Loose leaf, picked in spring', price: 'USD 12.50', amount: '12.50', currency: 'USD', image_url: I('tea.jpg'), image_urls: [I('tea2.jpg')], source_url: `${S}p/green`, item_url: `${S}p/green`, confidence: 0.9, ...(o.teaPatch || {}) },
        { name: `green  tea ${mark}!`, price: 'USD 12.50', source_url: `${S}shop`, confidence: 0.6 },
        { name: `Plain mug ${mark}`, source_url: `${S}p/mug`, confidence: 0.9 },
        { name: `Card tea ${mark}`, price: '$9.00', amount: '9.00', image_url: I('card.jpg'), source_url: `${S}shop`, confidence: 0.6 },
        ...(o.extraProducts || []),
      ],
      services: [
        { name: `Drain cleaning ${mark}`, description: 'Same day', image_url: I('drain.jpg'), source_url: `${S}services`, confidence: 0.9 },
        { name: `Boiler repair ${mark}`, source_url: `${S}services`, confidence: 0.6 },
      ],
      testimonials: [], faqs: [], offers: [],
    },
  };
};
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const MARKS = { 'disc-bistro.test': MARK_A, 'north-garage.test': MARK_B };

// ------------------------------------------------------------------ the real data layer over an in-memory table
function fakeDb() {
  const tables = { landing_pages: [], landing_page_contacts: [], landing_page_leads: [] };
  const builder = (name) => {
    let op = 'select'; let payload = null; let single = false; let maybe = false; const filters = [];
    const run = () => {
      let out = tables[name].filter((r) => filters.every(([k, v]) => r[k] === v));
      if (op === 'insert') { const made = (Array.isArray(payload) ? payload : [payload]).map((x) => ({ view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString(), ...x })); tables[name].push(...made); out = made; }
      if (op === 'update') out.forEach((r) => Object.assign(r, payload, { updated_at: new Date().toISOString() }));
      if (single || maybe) return { data: out[0] || null, error: single && !out[0] ? { message: 'no rows' } : null };
      return { data: out, error: null };
    };
    const api = {
      select: () => api, order: () => api, limit: () => api,
      insert: (x) => { op = 'insert'; payload = x; return api; }, update: (x) => { op = 'update'; payload = x; return api; },
      eq: (k, v) => { filters.push([k, v]); return api; },
      single: () => { single = true; return Promise.resolve(run()); }, maybeSingle: () => { maybe = true; return Promise.resolve(run()); },
      then: (res, rej) => Promise.resolve(run()).then(res, rej),
    };
    return api;
  };
  return { tables, from: builder, rpc: async () => ({ data: null, error: null }) };
}
const USER = 'user_x';
async function open(browser, db, srv, { tall = 0 } = {}) {
  const ctx = await browser.newContext({ viewport: { width: 1500, height: tall || 1000 } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const p = await ctx.newPage();
  const S = { errs: [], disc: [], patches: [], creates: [], handler: null, imgFails: [] };
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) S.errs.push(String(e).slice(0, 200)); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|insecure\.test/, (r) => r.abort());
  await p.route(/img\.disc\.test/, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
  await p.route(/img\.disc\.test\/.*broken-/, (r) => { S.imgFails.push(r.request().url()); return r.fulfill({ status: 404, body: 'gone' }); });   // a picture address that no longer works
  await p.route('**/api/assets/library**', (r) => json(r, { assets: new URL(r.request().url()).searchParams.get('kind') === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }));
  const answer = (site) => { const h = hostOf(site || ''); return answerFor(h || 'disc-bistro.test', MARKS[h] || MARK_A); };
  await p.route('**/api/personalization/discover-assets/status**', (r) => json(r, S.last || answer('https://disc-bistro.test')));
  await p.route('**/api/personalization/discover-assets', async (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* keep */ }
    S.disc.push(body);
    const out = S.handler ? S.handler(body, S.disc.length) : answer(body.websiteUrl); S.last = out;
    return json(r, out);
  });
  const fail = (r, e) => json(r, { error: e.message, code: e.code }, e.status || 500);
  await p.route('**/api/landing-pages', async (r) => {
    try {
      if (r.request().method() === 'GET') return json(r, { pages: await srv.listPages(db, USER) });
      const body = JSON.parse(r.request().postData() || '{}'); S.creates.push(body);
      return json(r, { page: await srv.createPage(db, USER, body) });
    } catch (e) { return fail(r, e); }
  });
  await p.route('**/api/landing-pages/*', async (r) => {
    const id = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop());
    try {
      if (r.request().method() === 'PATCH') { const body = JSON.parse(r.request().postData() || '{}'); S.patches.push(body); return json(r, { page: await srv.updatePage(db, USER, id, body) }); }
      if (r.request().method() === 'GET') return json(r, { page: await srv.getOwnedPage(db, USER, id) });
    } catch (e) { return fail(r, e); }
    return r.fallback();
  });
  await p.route('**/api/landing-pages/*/**', (r) => { const u = new URL(r.request().url()).pathname; if (/\/leads$/.test(u)) return json(r, { leads: [] }); if (/\/contacts\/stats$/.test(u)) return json(r, { stats: [] }); if (/\/contacts$/.test(u)) return json(r, { contacts: [] }); return json(r, { stats: {} }); });
  return { ctx, p, S };
}
async function studio(p) { await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await p.waitForSelector('text=Video Pages', { timeout: 200000 }); await p.waitForTimeout(2500); }
const siteInput = (p) => p.locator('[data-from-website] input').first();
const review = (p) => p.locator('[data-business-profile-review]');
const item = (scope, coll, name) => scope.locator(`[data-catalog="${coll}"] [data-catalog-item]`).filter({ has: scope.page().locator(`input[value="${name}"]`) });
const card = (scope, key) => scope.locator(`[data-asset]:has(img[src*="${key}"])`);
async function setField(loc, v) { await loc.fill(v); await loc.blur(); await sleep(120); }
async function readSite(p, host) {
  await siteInput(p).fill(`https://${host}`); await p.click('button:has-text("Read my website")'); await p.waitForSelector('[data-business-profile-review]', { timeout: 30000 }); await p.waitForTimeout(800);
}
async function newPageFromSite(p) {
  await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 200000 }); await p.waitForTimeout(1200);
  await p.click('button:has-text("Launch video")'); await p.waitForSelector('[data-picked-media]', { timeout: 15000 });
  await p.click('button:has-text("Create from website")'); await p.waitForSelector('[data-from-website]', { timeout: 15000 });
}
async function toEditorAndSave(p) {
  await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]', { timeout: 30000 });
  await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-create-page]:not([disabled])', { timeout: 30000 }); await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 90000 }); await p.waitForTimeout(2500);
  await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 30000 });
}
const panelBtn = (p) => p.locator('[data-business-profile-panel] > button').first();
async function openPanel(p) { if ((await panelBtn(p).getAttribute('aria-expanded')) !== 'true') await panelBtn(p).click(); await p.waitForTimeout(500); }
async function openEditorFromList(p, title) { await studio(p); await p.waitForSelector(`text=${title}`, { timeout: 90000 }); await p.click(`text=${title}`); await p.waitForSelector('text=Quality check', { timeout: 200000 }); await p.waitForTimeout(2500); }
async function saveEditor(p, S) { const n = S.patches.length; await p.click('button:has-text("Save")'); const t = Date.now(); while (S.patches.length === n && Date.now() - t < 15000) await sleep(200); await p.waitForTimeout(400); return S.patches[S.patches.length - 1] || null; }
async function editSaved(p) { await openPanel(p); const sum = p.locator('[data-business-profile-panel] summary:has-text("Edit saved details")'); if ((await sum.getAttribute('aria-expanded').catch(() => null)) === 'false' || !(await p.locator('[data-business-profile-panel] [data-catalog]').count())) await sum.click(); await p.waitForTimeout(500); }
const shot = async (p, name) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, `task02-${name}.png`) }); };
const T = 'Task02 page';

(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const db = fakeDb();
  const rowOf = (mark) => db.tables.landing_pages.find((r) => JSON.stringify(r.config?.businessProfile || {}).includes(mark));
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
  const run = async (vps, name, fn) => { if (ONLY.length && !ONLY.includes(name.split(' ')[0])) return; try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 4).join(' | ')); } };
  const nm = (s, m) => `${s} ${m}`;

  // ---------------------------------------------------------------- 1. discovery -> review -> edit / approve / remove -> page
  await run(['VP-004', 'VP-005', 'VP-006'], '1 review', async () => {
    const { ctx, p, S } = await open(browser, db, srv, { tall: 2600 });
    await studio(p); await newPageFromSite(p); await readSite(p, 'disc-bistro.test');
    const R = review(p);
    const tea = nm('Green tea', MARK_A); const mug = nm('Plain mug', MARK_A); const cardTea = nm('Card tea', MARK_A); const drain = nm('Drain cleaning', MARK_A); const boiler = nm('Boiler repair', MARK_A);
    check('VP-004', 'products from the read are listed once each: the same product found twice is merged (3 products, not 4)', (await R.locator('[data-catalog="products"] [data-catalog-item]').count()) === 3, await R.locator('[data-catalog="products"] legend').innerText());
    const t = item(R, 'products', tea);
    check('VP-004', 'a product shows its name, description, published price and currency, picture, the page it came from and when it was read', (await t.locator('textarea').inputValue()) === 'Loose leaf, picked in spring' && (await t.locator('input[id$="-price"]').inputValue()) === '12.5' && (await t.locator('input[id$="-cur"]').inputValue()) === 'USD' && /Shown as: USD 12.50/.test(await t.innerText()) && (await t.locator('[data-item-images] img').count()) === 2 && /read 2026-12-/.test(await t.innerText()) && (await t.locator('a[href*="/p/green"]').count()) === 1, await t.innerText());
    const m = item(R, 'products', mug);
    check('VP-004', 'a product with no published price and no description stays empty (nothing is invented) and says so', (await m.locator('input[id$="-price"]').inputValue()) === '' && (await m.locator('textarea').inputValue()) === '' && (await m.locator('[data-no-price]').count()) === 1 && !/\d+\.\d\d/.test(await m.innerText()), await m.innerText());
    check('VP-004', 'a price with no currency code keeps the text the page showed and no currency is guessed', (await item(R, 'products', cardTea).locator('input[id$="-cur"]').inputValue()) === '' && /Shown as: \$9\.00/.test(await item(R, 'products', cardTea).innerText()));
    const d = item(R, 'services', drain); const b = item(R, 'services', boiler);
    check('VP-005', 'a service shows its description, picture and source; one the page said little about stays empty', (await d.locator('textarea').inputValue()) === 'Same day' && (await d.locator('[data-item-images] img').count()) === 1 && (await b.locator('textarea').inputValue()) === '' && (await b.locator('[data-item-images] img').count()) === 0 && (await b.locator('[data-no-price]').count()) === 1, await d.innerText());
    const teaTxt = await card(R, 'tea.jpg').innerText(); const drainTxt = await card(R, 'drain.jpg').innerText(); const legendTxt = await R.locator('fieldset:has([data-asset]) legend').first().innerText();
    check('VP-006', 'pictures: category, dimensions, source page and the product it belongs to are shown', /product · 800×600/.test(teaTxt) && /from disc-bistro\.test/.test(teaTxt) && /Picture of product: Green tea/.test(teaTxt), teaTxt);
    check('VP-006', 'a service picture says which service it belongs to; the count follows PROFILE_LIMITS', /Picture of service: Drain cleaning/.test(drainTxt) && /Pictures \(\d+ of up to 120\)/i.test(legendTxt), `${drainTxt} || ${legendTxt}`);
    const cats = await R.locator('[data-filter-category]').evaluateAll((els) => els.map((e) => e.getAttribute('data-filter-category')));
    check('VP-006', 'the grid offers a filter per category (logo, hero, product, service, gallery, other) and it narrows the grid', ['logo', 'hero', 'product', 'service', 'gallery', 'other'].every((c) => cats.includes(c)), JSON.stringify(cats));
    const total = await R.locator('[data-asset]').count();
    await R.locator('[data-filter-category="hero"]').click(); const heroOnly = await R.locator('[data-asset]').count();
    await R.locator('[data-asset-filter] button').first().click(); const allBack = await R.locator('[data-asset]').count();
    check('VP-006', 'choosing Hero shows only the hero picture; All brings every picture back', heroOnly === 1 && allBack === total && total >= 8, `${heroOnly}/${allBack}/${total}`);
    const bad = card(R, 'broken-1.jpg');
    check('VP-006', 'a picture address that does not load is shown as unavailable, cannot be approved and says why', await (async () => { for (let i = 0; i < 40; i += 1) { if ((await bad.getAttribute('data-broken')) === 'true') break; await sleep(250); } return (await bad.getAttribute('data-broken')) === 'true' && /Picture unavailable/.test(await bad.innerText()) && /Could not load this picture/.test(await bad.innerText()) && (await bad.locator('button[aria-pressed]').first().isDisabled()); })(), await bad.innerText());
    await shot(p, 'review-desktop');
    // edit, remove, add, approve
    await setField(m.locator('input[id$="-price"]'), '7.5'); await setField(item(R, 'products', mug).locator('input[id$="-cur"]'), 'gbp'); await setField(item(R, 'products', mug).locator('textarea'), `Hand glazed ${MARK_A}`);
    check('VP-004', 'the owner can type a description, price and currency for a product that had none', (await item(R, 'products', mug).locator('input[id$="-price"]').inputValue()) === '7.5' && /Shown as: GBP 7.5/.test(await item(R, 'products', mug).innerText()), await item(R, 'products', mug).innerText());
    await item(R, 'products', cardTea).locator(`button[aria-label="Remove ${cardTea}"]`).click(); await sleep(200);
    check('VP-004', 'a product can be removed', (await R.locator('[data-catalog="products"] [data-catalog-item]').count()) === 2 && (await item(R, 'products', cardTea).count()) === 0);
    await R.locator('[data-add-item="service"] input').fill(`Wine pairing ${MARK_A}`); await R.locator('[data-add-item="service"] button:has-text("Add")').click(); await sleep(200);
    check('VP-005', 'a service the site did not list can be added, and it starts approved', (await R.locator(`input[aria-label="Use Wine pairing ${MARK_A}"]`).isChecked()));
    await R.locator(`input[aria-label="Use ${tea}"]`).check(); await R.locator(`input[aria-label="Use ${mug}"]`).check(); await R.locator(`input[aria-label="Use ${drain}"]`).check();
    check(['VP-004', 'VP-005'], 'approval is per item: the two ticked products and the ticked service are approved, the unticked service is not', (await R.locator(`input[aria-label="Use ${boiler}"]`).isChecked()) === false && (await R.locator(`input[aria-label="Use ${tea}"]`).isChecked()));
    // pictures: tea owned+approved, drain licensed+approved, hero approved without a rights choice, tea2 left alone
    await card(R, 'tea.jpg').locator('select').selectOption('owned'); await card(R, 'tea.jpg').locator('button:has-text("Approve")').click();
    await card(R, 'drain.jpg').locator('select').selectOption('licensed'); await card(R, 'drain.jpg').locator('button:has-text("Approve")').click();
    await card(R, 'hero.jpg').locator('button:has-text("Approve")').click();
    check('VP-006', 'a picture is ready to use only with approval AND a rights choice (hero approved without rights is not ready)', (await card(R, 'tea.jpg').getAttribute('data-usable')) === 'true' && (await card(R, 'drain.jpg').getAttribute('data-usable')) === 'true' && (await card(R, 'hero.jpg').getAttribute('data-usable')) === 'false');
    await card(R, 'work1.jpg').locator('select').selectOption('third_party'); await card(R, 'work1.jpg').locator('button:has-text("Approve")').click();
    await p.locator('input[aria-label="Use business name"]').check();
    await toEditorAndSave(p);
    const row = rowOf(MARK_A); const sp = row && row.config.businessProfile;
    const puck = JSON.stringify(row.config.puck);
    check(['VP-004', 'VP-005'], 'saved profile: edited and approved products and services with their prices, descriptions, images and sources', !!sp && sp.products.find((x) => x.name === mug) && sp.products.find((x) => x.name === mug).price === 7.5 && sp.products.find((x) => x.name === mug).currency === 'GBP' && sp.products.find((x) => x.name === mug).approved === true && sp.products.find((x) => x.name === tea).price === 12.5 && sp.products.find((x) => x.name === tea).images.length === 2 && /disc-bistro/.test(sp.products.find((x) => x.name === tea).provenance.sourceUrl) && !!sp.products.find((x) => x.name === tea).provenance.observedAt && sp.services.find((x) => x.name === drain).approved === true && sp.services.find((x) => x.name === boiler).approved === false, JSON.stringify(sp && sp.products.map((x) => [x.name, x.price, x.approved])));
    check('VP-004', 'saved profile: the removed product is remembered as removed, the typed service and edits are manual', !!sp && !sp.products.find((x) => x.name === cardTea) && Object.keys(sp.dismissed || {}).length === 1 && sp.services.some((x) => x.name === `Wine pairing ${MARK_A}` && x.approved) && Object.keys(sp.manual).length >= 2, JSON.stringify([sp && sp.dismissed, sp && sp.manual]));
    check('VP-006', 'saved profile: picture rights, approval, size, category, source and the link to the product or service', !!sp && (() => { const a = sp.assets.find((x) => /tea\.jpg/.test(x.url)); const h = sp.assets.find((x) => /hero/.test(x.url)); return a.rights === 'owned' && a.approved && a.width === 800 && a.category === 'product' && a.linkedTo && a.linkedTo.coll === 'products' && h.category === 'hero' && h.rights === 'unreviewed' && sp.assets.find((x) => /work1/.test(x.url)).rights === 'third_party' && sp.assets.find((x) => /broken-1/.test(x.url)).broken === true; })(), JSON.stringify(sp && sp.assets.map((a) => [a.url.split('/').pop(), a.rights, a.approved, a.broken])));
    check(['VP-004', 'VP-005', 'VP-006'], 'the page handoff reads the approved items: approved products and services (and the typed price) are in the page; the unapproved ones are not', puck.includes(tea) && puck.includes(mug) && puck.includes('GBP 7.5') && puck.includes('USD 12.50') && puck.includes(drain) && !puck.includes(boiler) && !puck.includes(cardTea), puck.slice(0, 200));
    check('VP-006', 'only rights-cleared approved pictures are on the page: tea and drain are; the unreviewed hero, the third-party gallery picture, the broken one and the unapproved extra product picture are not', puck.includes('tea.jpg') && puck.includes('drain.jpg') && !puck.includes('hero.jpg') && !puck.includes('work1.jpg') && !puck.includes('broken-1') && !puck.includes('tea2.jpg'), puck.match(/img\.disc\.test[^"]*/g));
    row.title = T; row.published = false;
    check('VP-004', 'no page errors while reviewing and creating', S.errs.length === 0, S.errs.join(' | '));
    await ctx.close();
  });

  // ---------------------------------------------------------------- 2. reload / reopen: persistence, media chooser, Puck page, refresh keeps manual edits
  await run(['VP-004', 'VP-005', 'VP-006'], '2 reopen', async () => {
    const row0 = rowOf(MARK_A); if (!row0) throw new Error('no page was created in step 1');
    const tea = nm('Green tea', MARK_A); const mug = nm('Plain mug', MARK_A); const cardTea = nm('Card tea', MARK_A); const boiler = nm('Boiler repair', MARK_A);
    const { ctx, p, S } = await open(browser, db, srv, { tall: 2800 });
    await openEditorFromList(p, T); await editSaved(p);
    const P = p.locator('[data-business-profile-panel]');
    check(['VP-004', 'VP-005'], 'after a reload the saved products and services are back with their edits and approvals', (await item(P, 'products', mug).locator('input[id$="-price"]').inputValue()) === '7.5' && (await item(P, 'products', mug).locator('textarea').inputValue()) === `Hand glazed ${MARK_A}` && (await P.locator(`input[aria-label="Use ${mug}"]`).isChecked()) && (await item(P, 'products', cardTea).count()) === 0 && (await P.locator(`input[aria-label="Use Wine pairing ${MARK_A}"]`).isChecked()) && !(await P.locator(`input[aria-label="Use ${boiler}"]`).isChecked()));
    check('VP-006', 'after a reload the picture decisions are back (tea owned + approved; hero not ready; the broken one still unusable)', (await card(P, 'tea.jpg').getAttribute('data-usable')) === 'true' && (await card(P, 'hero.jpg').getAttribute('data-usable')) === 'false' && (await card(P, 'broken-1.jpg').getAttribute('data-usable')) === 'false' && /Picture of product: Green tea/.test(await card(P, 'tea.jpg').innerText()));
    // the page in the real Puck editor shows the approved picture
    const fr = p.frameLocator('iframe#preview-frame');
    await fr.locator('.pk-pcards').first().waitFor({ timeout: 60000 });
    const shown = await fr.locator('.pk-pcard-img').evaluateAll((els) => els.map((e) => e.getAttribute('src')));
    check('VP-006', 'the Puck page shows the approved pictures and no unapproved one', shown.some((s) => /tea\.jpg/.test(s)) && shown.some((s) => /drain\.jpg/.test(s)) && !shown.some((s) => /hero|work1|broken|tea2/.test(s)), JSON.stringify(shown));
    // the media chooser of a picture field: only the approved, rights-cleared pictures are offered
    await fr.locator('.pk-pcards').first().click(); await p.waitForTimeout(1200);
    let opened = false;
    const lib = p.locator('button:has-text("Choose from my library")').first();
    const dump = async (tag) => fs.writeFileSync(path.join(OUT, `task02-puck-${tag}.html`), await p.content());
    for (const sel of ['[class*="ArrayFieldItem"] [class*="summary"], [class*="ArrayFieldItem"] [class*="Summary"]', '[class*="ArrayFieldItem"]']) {
      if (await lib.count()) break;
      const els = p.locator(sel); const n = Math.min(await els.count(), 3);
      for (let k = 0; k < n && !(await lib.count()); k += 1) { await els.nth(k).click({ force: true, timeout: 5000 }).catch(() => {}); await p.waitForTimeout(500); }
    }
    if (await lib.count()) { await lib.scrollIntoViewIfNeeded().catch(() => {}); await lib.evaluate((el) => el.click()); opened = true; } else await dump('panel');
    await p.waitForTimeout(800);
    const offered = await p.locator('[data-profile-image]').evaluateAll((els) => els.map((e) => e.querySelector('img').getAttribute('src')));
    check('VP-006', 'the media chooser ("Choose from my library") of a picture field lists the approved business pictures first, and only those', opened && offered.length === 2 && offered.some((s) => /tea\.jpg/.test(s)) && offered.some((s) => /drain\.jpg/.test(s)), `opened=${opened} ${JSON.stringify(offered)}`);
    await shot(p, 'media-chooser');
    let picked = '';
    if (opened && offered.length) { await p.locator('[data-profile-image]').first().evaluate((el) => el.click()); await p.waitForTimeout(700); picked = await p.locator('input[placeholder*="choose from your library"]').first().inputValue().catch(() => ''); }
    check('VP-006', 'choosing a business picture fills the picture field with its address', /disc-bistro-(tea|drain)\.jpg/.test(picked), picked);
    // refresh from the website: the worker now answers with a changed catalogue; the owner's edits and the removal must hold
    S.handler = (body) => answerFor('disc-bistro.test', MARK_A, { teaPatch: { description: 'WEBSITE CHANGED THIS' }, extraProducts: [{ name: `Teapot ${MARK_A}`, price: 'USD 30.00', amount: '30.00', currency: 'USD', source_url: 'https://disc-bistro.test/p/pot', confidence: 0.9 }] });
    await P.locator('button:has-text("Refresh from website")').click(); await p.waitForSelector('[data-refresh-changes]', { timeout: 30000 });
    const diff = await p.locator('[data-refresh-changes]').innerText();
    check(['VP-004'], 'the refresh reports the new product and the changed description, and never lists the removed product as new', /New: .*Teapot/.test(diff) && /Changed: .*Green tea/.test(diff) && !new RegExp(`New: .*Card tea`).test(diff), diff);
    await p.locator('[data-refresh-changes] button:has-text("Update my profile")').click(); await p.waitForTimeout(600);
    await editSaved(p);
    check(['VP-004', 'VP-005'], 'after the refresh: the owner\'s typed product edits, the typed service and the removal are kept; the new product waits for approval', (await item(P, 'products', mug).locator('input[id$="-price"]').inputValue()) === '7.5' && (await item(P, 'products', mug).locator('textarea').inputValue()) === `Hand glazed ${MARK_A}` && (await item(P, 'products', cardTea).count()) === 0 && (await item(P, 'services', `Wine pairing ${MARK_A}`).count()) === 1 && (await item(P, 'products', `Teapot ${MARK_A}`).count()) === 1 && !(await P.locator(`input[aria-label="Use Teapot ${MARK_A}"]`).isChecked()) && (await item(P, 'products', tea).locator('textarea').inputValue()) === 'WEBSITE CHANGED THIS');
    const patch = await saveEditor(p, S);
    const sp = rowOf(MARK_A).config.businessProfile;
    check(['VP-004', 'VP-005', 'VP-006'], 'saved after the refresh: version up, manual edits and removal kept, approved pictures still approved with their rights', !!patch && sp.revision >= 2 && sp.products.find((x) => x.name === mug).price === 7.5 && !sp.products.find((x) => x.name === cardTea) && sp.dismissed && Object.keys(sp.dismissed).length === 1 && sp.products.find((x) => x.name === `Teapot ${MARK_A}`).approved === false && sp.assets.find((a) => /tea\.jpg/.test(a.url)).approved === true && sp.assets.find((a) => /tea\.jpg/.test(a.url)).rights === 'owned', JSON.stringify(sp.products.map((x) => [x.name, x.approved])));
    check('VP-004', 'a refresh never writes into the page itself', !JSON.stringify(rowOf(MARK_A).config.puck).includes('Teapot') && !JSON.stringify(rowOf(MARK_A).config.puck).includes('WEBSITE CHANGED THIS'));
    await ctx.close();
    const again = await open(browser, db, srv, { tall: 2400 });
    await openEditorFromList(again.p, T); await editSaved(again.p);
    const P2 = again.p.locator('[data-business-profile-panel]');
    check(['VP-004', 'VP-006'], 'a second reload shows the refreshed catalogue and the same picture approvals', (await item(P2, 'products', `Teapot ${MARK_A}`).count()) === 1 && (await card(P2, 'tea.jpg').getAttribute('data-usable')) === 'true');
    check('VP-004', 'no page errors on reopen and refresh', S.errs.length === 0 && again.S.errs.length === 0, S.errs.concat(again.S.errs).join(' | '));
    await again.ctx.close();
  });

  // ---------------------------------------------------------------- 3. two businesses never mix
  await run(['VP-004', 'VP-005', 'VP-006'], '3 isolation', async () => {
    const { ctx, p } = await open(browser, db, srv, { tall: 2400 });
    await studio(p); await newPageFromSite(p);
    const text = async () => { const R = review(p); return `${await R.innerText()} | ${await R.locator('input, textarea').evaluateAll((els) => els.map((e) => e.value).join(' | '))}`; };
    await readSite(p, 'disc-bistro.test'); const a1 = await text();
    check(['VP-004', 'VP-005', 'VP-006'], 'Business A\'s review shows A\'s products, services and pictures only', a1.includes(`Green tea ${MARK_A}`) && a1.includes(`Drain cleaning ${MARK_A}`) && !a1.includes(MARK_B) && (await card(review(p), 'disc-bistro-tea.jpg').count()) === 1);
    await p.click('[data-other-site]').catch(async () => { await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]'); });
    await p.waitForSelector('[data-from-website] input[inputmode=url]');
    await readSite(p, 'north-garage.test'); const b1 = await text();
    check(['VP-004', 'VP-005', 'VP-006'], 'Business B shows only B\'s products, services and pictures (nothing of Business A)', !b1.includes(MARK_A) && b1.includes(`Green tea ${MARK_B}`) && b1.includes(`Drain cleaning ${MARK_B}`) && (await card(review(p), 'north-garage-tea.jpg').count()) === 1 && (await card(review(p), 'disc-bistro').count()) === 0);
    await item(review(p), 'products', `Green tea ${MARK_B}`).locator(`input[aria-label="Use Green tea ${MARK_B}"]`).check();
    await toEditorAndSave(p);
    const rowB = rowOf(MARK_B); const rowA = rowOf(MARK_A);
    rowB.title = 'Task02 B'; rowB.published = false;
    check(['VP-004', 'VP-006'], 'the page saved for B holds nothing of A (and A\'s saved page, when there is one, nothing of B)', !JSON.stringify(rowB.config).includes(MARK_A) && (!rowA || !JSON.stringify(rowA.config).includes(MARK_B)), 'cross-contamination');
    await ctx.close();
  });

  // ---------------------------------------------------------------- 4. bounded counts
  await run(['VP-006'], '4 bounds', async () => {
    const { ctx, p } = await open(browser, db, srv, { tall: 1600 });
    const manyProducts = Array.from({ length: 45 }, (_, i) => ({ name: `Bulk ${i} ${MARK_A}`, source_url: 'https://disc-bistro.test/shop', confidence: 0.6 }));
    await studio(p); await newPageFromSite(p);
    await p.route('**/api/personalization/discover-assets', async (r) => { if (r.request().method() !== 'POST') return r.fallback(); const a = answerFor('disc-bistro.test', MARK_A, { manyAssets: 130, extraProducts: manyProducts }); return json(r, a); });
    await readSite(p, 'disc-bistro.test');
    const R = review(p);
    const legend = await R.locator('fieldset:has([data-asset]) legend').innerText();
    check('VP-006', 'pictures are bounded at 120 and the review says some were left out', /Pictures \(120 of up to 120\)/i.test(legend) && (await R.locator('[data-asset]').count()) === 120 && /more pictures were found/.test(await R.innerText()), legend);
    check('VP-004', 'products are bounded at 40 and the review says how many were left out', (await R.locator('[data-catalog="products"] [data-catalog-item]').count()) === 40 && /more products were found/.test(await R.innerText()));
    await ctx.close();
  });

  await browser.close();
  const failed = checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'features-task02.json'), JSON.stringify({ stand_in: 'discovery worker answers simulated inside the spec; no live worker, site or paid AI', checks }, null, 2));
  console.log(`\ntask02 (VP-004/005/006): ${checks.length - failed.length} passed, ${failed.length} failed of ${checks.length}`);
  process.exit(failed.length ? 1 : 0);
})();
