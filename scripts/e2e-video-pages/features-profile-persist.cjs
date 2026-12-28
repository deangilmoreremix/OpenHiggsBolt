// Browser checks: the reviewed business profile is SAVED with the page (config.businessProfile) and comes back after a reload.
//   E2E_OUT=<dir> node scripts/e2e-video-pages/features-profile-persist.cjs   (dev server on :3111 + stand-in Supabase on :54399 must be running)
//
// HONEST LABELS
//  * Discovery (/api/personalization/discover-assets and its /status poll) is a STAND-IN answered from this file; only the UI behaviour is tested.
//  * /api/landing-pages is a STAND-IN ROUTE in front of the REAL data layer (src/lib/landingPages/server/pages.js: createPage, updatePage,
//    getOwnedPage, listPages, with the real sanitizers and publish gate) over an in-memory table. So what is stored is what the server code
//    would store; Clerk (sign-in) and Supabase/RLS are not exercised. The PUBLIC page check goes through the real /p/<id> route and the
//    stand-in Supabase REST server.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const OUT = process.env.E2E_OUT || require('node:os').tmpdir();
const FAKE = process.env.FAKE || 'http://127.0.0.1:54399';
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IMG = 'https://img.disc.test/';
const MARK = 'PERSISTMARK' + Date.now();

const PROFILE = {
  name: 'Disc Bistro', tagline: 'Handmade pasta, daily', description: 'A family kitchen serving handmade pasta since 1998.', industry: 'restaurant',
  phone: '+1 555 010 2030', email: 'hello@disc-bistro.test', address: '12 Market Street, Austin', hours: 'Tue-Sun 11am-10pm',
  products: [{ name: 'Pasta box', description: 'Four portions', price: 24, currency: 'USD', image: IMG + 'pasta.jpg' }],
  services: [{ name: 'Catering', description: 'Events up to 200 guests' }, { name: 'Private dining ' + MARK, description: 'Rooms for 8 to 30' }],
  faqs: [{ q: 'Do you take walk-ins?', a: 'Yes, until 9pm.' }],
  testimonials: [{ quote: 'Best pasta in Austin.', by: 'Maya C.' }, { quote: MARK + ' quote nobody agreed to show', by: 'Sam' }],
  locations: [{ name: 'Airport ' + MARK, address: 'Terminal B' }],
  colors: ['#c0392b'], fonts: ['Playfair Display'],
};
const ASSETS = [
  { url: IMG + 'logo.png', category: 'logo', isSiteLogo: true }, { url: IMG + 'dish.jpg', category: 'product', altText: 'Pasta dish' },
  { url: IMG + 'room-' + MARK + '.jpg', category: 'storefront', altText: 'Dining room' }, { url: 'https://stock.example/people-' + MARK + '.jpg', category: 'team' },
];
const answer = (o = {}) => ({ status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 5, discoveredAssets: ASSETS, businessProfile: PROFILE, ...o });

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
  const S = { errs: [], disc: [], patches: [], creates: [], handler: null };
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) S.errs.push(String(e).slice(0, 200)); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|insecure\.test/, (r) => r.abort());
  await p.route(/img\.disc\.test|stock\.example/, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
  await p.route('**/api/assets/library**', (r) => json(r, { assets: new URL(r.request().url()).searchParams.get('kind') === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }));
  await p.route('**/api/personalization/discover-assets/status**', (r) => json(r, answer()));
  await p.route('**/api/personalization/discover-assets', async (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* keep */ }
    S.disc.push(body); return S.handler ? S.handler(r, S.disc.length) : json(r, answer());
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
async function studio(p) { await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForSelector('text=Video Pages', { timeout: 150000 }); await p.waitForTimeout(2500); }
const siteInput = (p) => p.locator('[data-from-website] input').first();
const assetCard = (p, key) => p.locator(`[data-asset]:has(img[src*="${key}"])`);
async function rate(card, rights, approve) { await card.locator('select').selectOption(rights); if (approve) await card.locator('button:has-text("Approve")').click(); }
const panelBtn = (p) => p.locator('[data-business-profile-panel] > button').first();
async function openPanel(p) { if ((await panelBtn(p).getAttribute('aria-expanded')) !== 'true') await panelBtn(p).click(); await p.waitForTimeout(500); }
async function openEditorFromList(p, title) { await studio(p); await p.waitForSelector(`text=${title}`, { timeout: 90000 }); await p.click(`text=${title}`); await p.waitForSelector('text=Quality check', { timeout: 150000 }); await p.waitForTimeout(2500); }
async function saveEditor(p, S) { const n = S.patches.length; await p.click('button:has-text("Save")'); const t = Date.now(); while (S.patches.length === n && Date.now() - t < 15000) await sleep(200); await p.waitForTimeout(400); return S.patches[S.patches.length - 1] || null; }

(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const db = fakeDb();
  const row = () => db.tables.landing_pages[0];
  const saved = () => (row() && row().config && row().config.businessProfile) || null;
  const run = async (vps, name, fn) => { try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 4).join(' | ')); } };
  const T = 'Persist page';

  // ---------------------------------------------------------------- 1. create from website: review, approve, save as a page
  await run(['VP-027', 'VP-031'], '1 create', async () => {
    const { ctx, p, S } = await open(browser, db, srv, { tall: 1900 });
    await studio(p);
    await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 150000 }); await p.waitForTimeout(1500);
    await p.click('button:has-text("Launch video")'); await p.waitForSelector('[data-picked-media]', { timeout: 15000 });
    await p.click('button:has-text("Create from website")'); await p.waitForSelector('[data-from-website]', { timeout: 15000 });
    await siteInput(p).fill('https://disc-bistro.test'); await p.click('button:has-text("Read my website")'); await p.waitForSelector('[data-business-profile-review]', { timeout: 30000 });
    for (const f of ['business name', 'tagline', 'phone']) await p.locator(`input[aria-label="Use ${f}"]`).check();
    await p.locator('input[aria-label="Use Catering"]').check();
    await rate(assetCard(p, 'logo.png'), 'owned', true);
    await rate(assetCard(p, 'dish.jpg'), 'owned', true);
    await rate(assetCard(p, 'people-'), 'third_party', true);
    const quote = p.locator('[data-testimonial]').first();
    await quote.locator('input[aria-label="I have permission to show this quote"]').check();
    await quote.locator('input[aria-label="Use this quote"]').check();
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]', { timeout: 20000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-create-page]:not([disabled])', { timeout: 30000 }); await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 60000 });
    await p.waitForTimeout(2500);
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 20000 });
    // the new page is titled after the video; rename the title in the row for a stable handle
    const sp = saved();
    check(['VP-027', 'VP-031'], 'the page is stored with config.businessProfile (the reviewed profile), and config.imports stays a plain list', !!sp && Array.isArray(row().config.imports) && sp.website === 'https://disc-bistro.test', JSON.stringify(Object.keys((row() || {}).config || {})));
    check(['VP-006', 'VP-027'], 'stored: picture rights and approval decisions (owned + approved, third party not usable, unreviewed untouched)', sp && sp.assets.find((a) => /logo/.test(a.url)).rights === 'owned' && sp.assets.find((a) => /logo/.test(a.url)).approved === true && sp.assets.find((a) => /people-/.test(a.url)).rights === 'third_party' && sp.assets.find((a) => /room-/.test(a.url)).approved === false && sp.assets.find((a) => /room-/.test(a.url)).rights === 'unreviewed', JSON.stringify(sp && sp.assets.map((a) => [a.key, a.rights, a.approved])));
    check(['VP-011', 'VP-027'], 'stored: the quote the owner confirmed is granted + approved; the other quote is neither', sp && sp.testimonials.find((t) => /Best pasta/.test(t.quote)).permission === 'granted' && sp.testimonials.find((t) => /Best pasta/.test(t.quote)).approved === true && sp.testimonials.find((t) => t.quote.includes(MARK)).permission === 'unconfirmed' && sp.testimonials.find((t) => t.quote.includes(MARK)).approved === false, JSON.stringify(sp && sp.testimonials.map((t) => [t.permission, t.approved])));
    check(['VP-003', 'VP-027'], 'stored: approved facts (name, tagline, phone) and the unapproved email are all kept for review, with where they came from', sp && sp.approvedFields.includes('business.name') && sp.approvedFields.includes('business.phone') && !sp.approvedFields.includes('business.email') && sp.business.email && sp.business.email.value === 'hello@disc-bistro.test' && /disc-bistro/.test(sp.business.name.sourceUrl), JSON.stringify(sp && sp.approvedFields));
    check(['VP-031'], 'stored: revision and profileRevision are numbers the server keeps', sp && Number.isInteger(sp.revision) && row().config.profileRevision === sp.revision, JSON.stringify([sp && sp.revision, row().config.profileRevision]));
    check('VP-031', 'stored size stays under the 60 KB cap', JSON.stringify(sp).length <= 60000, String(JSON.stringify(sp).length));
    row().title = T; row().published = false;
    check('VP-001', 'no page errors while creating', S.errs.length === 0, S.errs.join(' | '));
    await ctx.close();
  });

  // ---------------------------------------------------------------- 2. reload: everything is restored; refresh has its baseline
  await run(['VP-027', 'VP-031', 'VP-032'], '2 reload', async () => {
    if (!row()) throw new Error('no page was created in step 1');
    const { ctx, p, S } = await open(browser, db, srv, { tall: 2400 });
    await openEditorFromList(p, T); await openPanel(p);
    const panel = p.locator('[data-business-profile-panel]'); const txt = await panel.innerText();
    check(['VP-031', 'VP-027'], 'after a reload the saved profile is back: business name, the website and the version', /Disc Bistro/.test(txt) && /Saved profile for https:\/\/disc-bistro\.test \(version \d+\)/.test(txt) && !/Not added yet/.test(txt), txt.slice(0, 200));
    const q = panel.locator('[data-testimonial]').filter({ hasText: 'Best pasta' });
    check(['VP-011', 'VP-027'], 'after a reload the quote permission and the "use" choice are back', (await q.locator('input[aria-label="I have permission to show this quote"]').isChecked()) && (await q.locator('input[aria-label="Use this quote"]').isChecked()) && (await q.getAttribute('data-usable')) === 'true');
    const other = panel.locator('[data-testimonial]').filter({ hasText: MARK });
    check(['VP-011'], 'the quote nobody agreed to show is still not usable', (await other.getAttribute('data-usable')) === 'false' && !(await other.locator('input[aria-label="I have permission to show this quote"]').isChecked()));
    check(['VP-015', 'VP-027'], 'approved business facts still drive the proposals (the Changes list is built from the restored approvals)', /changes to this page/i.test(txt) && !/hello@disc-bistro/.test(txt.split(/changes to this page/i)[1] || ''), txt.slice(0, 300));
    const before = S.disc.length;
    S.handler = (r) => json(r, answer({ businessProfile: { ...PROFILE, phone: '+1 555 999 0000', services: [...PROFILE.services, { name: 'Wine pairing' }] } }));
    await panel.locator('button:has-text("Refresh from website")').click(); await p.waitForSelector('[data-refresh-changes]', { timeout: 20000 });
    const diff = await p.locator('[data-refresh-changes]').innerText();
    check(['VP-032'], 'Refresh from website after a reload reads the SAVED address and compares with the saved profile', S.disc.length === before + 1 && S.disc[S.disc.length - 1].websiteUrl === 'https://disc-bistro.test' && /Changed: phone/.test(diff) && /555 999 0000/.test(diff) && /New: .*Wine pairing/.test(diff), `${JSON.stringify(S.disc.slice(before))} ${diff}`);
    await p.locator('[data-refresh-changes] button:has-text("Update my profile")').click(); await p.waitForTimeout(500);
    const patch = await saveEditor(p, S);
    const sp = saved();
    check(['VP-032', 'VP-031'], 'saved after the refresh: the version went up, new items wait for approval, approvals and quote permission survive, the owner\'s phone is the new one', sp && sp.revision >= 2 && patch.config.businessProfile.revision === sp.revision && sp.services.find((s) => s.name === 'Wine pairing').approved === false && sp.services.find((s) => s.name === 'Catering').approved === true && sp.testimonials.find((t) => /Best pasta/.test(t.quote)).permission === 'granted' && sp.business.phone.value === '+1 555 999 0000' && row().config.profileRevision === sp.revision, JSON.stringify(sp && [sp.revision, sp.services.map((s) => [s.name, s.approved])]));
    check('VP-032', 'a refresh never writes into the page itself', !JSON.stringify(row().config.puck).includes('Wine pairing'));
    check(['VP-001'], 'no page errors on reload and refresh', S.errs.length === 0, S.errs.join(' | '));
    await ctx.close();
  });

  // ---------------------------------------------------------------- 3. second reload, then withdraw the quote permission
  await run(['VP-011', 'VP-031'], '3 withdraw', async () => {
    const rev = saved().revision;
    const { ctx, p, S } = await open(browser, db, srv, { tall: 2400 });
    await openEditorFromList(p, T); await openPanel(p);
    const panel = p.locator('[data-business-profile-panel]');
    check('VP-031', 'a second reload shows the refreshed version', new RegExp(`version ${rev}\\)`).test(await panel.innerText()), (await panel.innerText()).slice(0, 160));
    const q = panel.locator('[data-testimonial]').filter({ hasText: 'Best pasta' });
    await q.locator('input[aria-label="I have permission to show this quote"]').uncheck(); await p.waitForTimeout(300);
    await saveEditor(p, S);
    const t = saved().testimonials.find((x) => /Best pasta/.test(x.quote));
    check(['VP-011', 'VP-031'], 'withdrawing permission is saved: not granted, not approved; the version went up', t.permission === 'unconfirmed' && t.approved === false && saved().revision > rev, JSON.stringify([t.permission, t.approved, saved().revision, rev]));
    await ctx.close();
    const again = await open(browser, db, srv, { tall: 2000 });
    await openEditorFromList(again.p, T); await openPanel(again.p);
    const q2 = again.p.locator('[data-business-profile-panel] [data-testimonial]').filter({ hasText: 'Best pasta' });
    check(['VP-011', 'VP-031'], 'and after another reload the permission is still withdrawn', !(await q2.locator('input[aria-label="I have permission to show this quote"]').isChecked()) && (await q2.getAttribute('data-usable')) === 'false');
    await again.ctx.close();
  });

  // ---------------------------------------------------------------- 4. publishing and the public page
  await run(['VP-003', 'VP-011', 'VP-006', 'VP-031'], '4 public', async () => {
    const id = row().id;
    const gate = await srv.updatePage(db, USER, id, { published: true }).then(() => 'ok', (e) => `${e.code}: ${e.message}`);
    const pageRow = JSON.parse(JSON.stringify(row()));
    check(['VP-006', 'VP-011'], 'the server publish gate reads the saved profile: step 3 withdrew the permission for the quote that is on the page, so publishing is refused for that reason (not for a picture)', /PUBLISH_BLOCKED/.test(gate) && /quote/i.test(gate) && row().published !== true, gate);
    row().published = true;   // the public-page check below needs a published row; it is seeded into the stand-in backend directly
    const marked = JSON.stringify(row().config.businessProfile);
    check('VP-031', 'the stored profile does contain the private research (so the next check means something)', marked.includes(MARK) && marked.includes('hello@disc-bistro.test'));
    await fetch(`${FAKE}/__seed`, { method: 'POST', body: JSON.stringify({ pages: { [id]: { ...pageRow, published: true } } }) });
    const ctx = await browser.newContext({ viewport: { width: 1200, height: 900 } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    const p = await ctx.newPage();
    await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|img\.disc\.test|stock\.example/, (r) => r.abort());
    const res = await ctx.request.get(`${BASE}/p/${id}`, { timeout: 150000 }); const raw = await res.text();
    await p.goto(`${BASE}/p/${id}`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForTimeout(2500);
    const html = await p.content();
    const private_ = [MARK, 'hello@disc-bistro.test', '12 Market Street', 'Terminal B', 'room-', 'people-', 'businessProfile', 'approvedFields', 'unconfirmed'];
    const leaks = private_.filter((m) => html.includes(m) || raw.includes(m));
    check(['VP-003', 'VP-011', 'VP-006', 'VP-031'], 'the public page (HTML and its data) has none of the saved profile: no private facts, unapproved or withdrawn quotes, unreviewed or third-party pictures, no profile keys', res.status() === 200 && raw.length > 2000 && leaks.length === 0, `status ${res.status()} len ${raw.length}; visible: ${leaks.join(', ')}`);
    check('VP-013', 'positive control: the page is real (shows the approved business name)', /Disc Bistro/.test(raw), raw.slice(0, 120));
    await ctx.close();
  });

  await browser.close();
  const failed = checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'features-profile-persist.json'), JSON.stringify({ checks }, null, 2));
  console.log(`\nprofile persistence: ${checks.length - failed.length} passed, ${failed.length} failed of ${checks.length}`);
  process.exit(failed.length ? 1 : 0);
})();
