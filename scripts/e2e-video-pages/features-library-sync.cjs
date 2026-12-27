// Real-browser checks for the account copy of saved sections, templates and brand kits (VP-038, VP-039, VP-031).
//   E2E_OUT=<dir> node scripts/e2e-video-pages/features-library-sync.cjs
// Needs: Next dev on :3111 (run.sh) and app/harness-e2e-library/ (a copy of harness-library.tsx). STAND-INS, NOT PRODUCTION:
//  - the REAL panel (LibraryPanel + useLibrarySync + librarySync.js + the browser stores) runs in Chromium;
//  - /api/landing-pages/library is answered in the browser context by the REAL server functions (src/lib/landingPages/server/library.js)
//    over an in-memory database (memdb.cjs), one fixed owner per browser context, because the real route needs a Clerk session this run does not have.
// Two fresh browser contexts stand in for two devices (separate localStorage). Writes nothing outside $E2E_OUT; exits non-zero on any failure.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const memDb = require('./memdb.cjs');
const BASE = process.env.BASE || 'http://localhost:3111';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 500) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  [' + String(detail).slice(0, 300) + ']' : ''}`); };

async function newDevice(b, owner, memdb, mode, size = { width: 1300, height: 1500 }) {
  const ctx = await b.newContext({ viewport: size });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  ctx.calls = { GET: 0, PUT: 0, DELETE: 0 };
  const L = await import('../../src/lib/landingPages/server/library.js');
  await ctx.route('**/api/landing-pages/library**', async (route) => {
    const req = route.request(); const u = new URL(req.url());
    if (mode.m === 'offline') return route.abort('failed');
    if (mode.m === 'missing') return route.fulfill({ status: 404, contentType: 'text/html', body: 'not found' });
    if (mode.m === 'table') return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ code: 'LIBRARY_UNAVAILABLE' }) });
    ctx.calls[req.method()] = (ctx.calls[req.method()] || 0) + 1;
    const send = (status, obj) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
    try {
      if (req.method() === 'GET') return send(200, await L.listLibrary(memdb, owner));
      if (req.method() === 'PUT') { const body = JSON.parse(req.postData() || '{}'); const r = await L.saveLibraryItem(memdb, owner, body.kind, body.item); return send(200, { ok: true, item: r.item, replaced: r.replaced }); }
      if (req.method() === 'DELETE') { await L.removeLibraryItem(memdb, owner, u.searchParams.get('kind') || '', u.searchParams.get('id') || ''); return send(200, { ok: true }); }
      return send(405, { error: 'method' });
    } catch (e) { return send(e.status || 500, { error: e.message, code: e.code }); }
  });
  return ctx;
}
async function open(ctx, owner) {
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|v\.test/, (r) => r.abort());
  await p.goto(`${BASE}/harness-e2e-library?owner=${owner}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('[data-library-panel]', { timeout: 90000 });
  return p;
}
const syncState = (p) => p.locator('[data-library-sync]').getAttribute('data-library-sync');
const settle = async (p, want, ms = 10000) => { await p.waitForFunction((w) => document.querySelector('[data-library-sync]')?.getAttribute('data-library-sync') === w, want, { timeout: ms }).catch(() => {}); return syncState(p); };
const rows = (m, owner) => m.tables.landing_page_library_items.filter((r) => !owner || r.clerk_user_id === owner);

(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  const memdb = memDb(); const mode = { m: 'ok' };

  // 1. device 1 saves one of each kind
  const d1 = await newDevice(b, 'owner_a', memdb, mode); const p1 = await open(d1, 'owner_a');
  check('device 1: with nothing saved the account check finishes as "synced"', (await settle(p1, 'synced')) === 'synced', await syncState(p1));
  await p1.fill('input[aria-label="Section name"]', 'Pricing band'); await p1.click('button:has-text("Save section")');
  await p1.fill('input[aria-label="Template name"]', 'Spring offer'); await p1.click('button:has-text("Save as template")');
  await p1.fill('input[aria-label="Brand kit name"]', 'Joe brand'); await p1.click('button:has-text("Save brand kit")');
  await p1.waitForFunction(() => document.querySelector('[data-library-sync]')?.getAttribute('data-library-sync') === 'synced', null, { timeout: 8000 }).catch(() => {});
  await p1.waitForTimeout(600);
  const kinds = rows(memdb, 'owner_a').map((r) => r.kind).sort().join(',');
  check('device 1: a section, a template and a brand kit are saved to the account (one row each, owner from the session)', kinds === 'brand_kit,section,template', kinds + ' | ' + JSON.stringify(memdb.tables.landing_page_library_items.map((r) => r.clerk_user_id)));
  check('device 1: the panel says it is saved to the account too', /Saved to your account too/.test(await p1.locator('[data-library-sync]').innerText()) && (await syncState(p1)) === 'synced');
  const stored = JSON.stringify(memdb.tables.landing_page_library_items);
  check('the account copy holds no publish link name, video address, contact address or credential-like setting', !/private-slug|v\.test|a@b\.co|apiKey|sk-/.test(stored), stored.slice(0, 200));
  await p1.screenshot({ path: path.join(OUT, 'library-sync-device1.png'), fullPage: true }).catch(() => {});

  // 2. device 2 (fresh storage) gets all three
  const d2 = await newDevice(b, 'owner_a', memdb, mode); const p2 = await open(d2, 'owner_a');
  await p2.waitForSelector('li:has-text("Pricing band")', { timeout: 10000 }).catch(() => {});
  check('device 2 (empty browser storage): the saved section appears after sign-in', (await p2.locator('li:has-text("Pricing band")').count()) === 1);
  check('device 2: the saved template and the brand kit appear too', (await p2.locator('li:has-text("Spring offer")').count()) === 1 && (await p2.locator('li:has-text("Joe brand")').count()) === 1);
  await p2.click('button:has-text("refresh templates")'); await p2.waitForTimeout(300);
  check('device 2: the template is offered in the "My templates" list of the page picker', (await p2.locator('[data-my-templates] button:has-text("Spring offer")').count()) === 1);
  await p2.click('button[aria-label="Add Pricing band to this page"]');
  check('device 2: a section from the other device can be added to a page', Number(await p2.locator('[data-section-count]').innerText()) >= 2);
  await p2.click('button[aria-label="Use Joe brand on this page"]');
  check('device 2: a brand kit from the other device sets the page accent colour', (await p2.locator('[data-accent]').innerText()) === '#b91c1c');
  await p2.screenshot({ path: path.join(OUT, 'library-sync-device2.png'), fullPage: true }).catch(() => {});

  // 2b. the REAL page picker (LandingPagePickerModal) on a third device: "My templates" gets the account's template and starts a page from it
  {
    const dk = await newDevice(b, 'owner_a', memdb, mode, { width: 1300, height: 1000 }); const created = [];
    await dk.route('**/api/landing-pages', async (route) => {
      if (route.request().method() !== 'POST') return route.fallback();
      const body = JSON.parse(route.request().postData() || '{}'); created.push(body);
      return route.fulfill({ status: 201, contentType: 'application/json', body: JSON.stringify({ page: { id: 'PickedPg01', title: body.title, video_url: body.videoUrl, published: false, config: body.config } }) });
    });
    const pk = await dk.newPage(); pk.errs = [];
    pk.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) pk.errs.push(String(e).slice(0, 200)); });
    await pk.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|v\.test/, (r) => r.abort());
    await pk.goto(`${BASE}/harness-e2e-task05?owner=owner_a&video=1`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await pk.waitForFunction(() => window.__t5ready === true, null, { timeout: 90000 });
    await pk.waitForSelector('button:has-text("My templates")', { timeout: 15000 }).catch(() => {});
    check('page picker on a fresh device: the "My templates" tab appears with the template saved on another device', (await pk.locator('button:has-text("My templates")').count()) === 1);
    await pk.click('button:has-text("My templates")');
    check('the account template is listed in the picker', (await pk.locator('[data-my-templates] button:has-text("Spring offer")').count()) === 1);
    await pk.click('[data-my-templates] button:has-text("Spring offer")'); await pk.waitForTimeout(1500);
    await pk.waitForSelector('button:has-text("Save as my page")', { timeout: 20000 }).catch(() => {});
    const edOk = (await pk.locator('button:has-text("Save as my page")').count()) === 1;
    check('choosing it opens the page editor (the "Save as my page" step)', edOk, (await pk.locator('body').innerText().catch(() => '')).slice(0, 300));
    if (!edOk) await pk.screenshot({ path: path.join(OUT, 'library-sync-picker-fail.png') }).catch(() => {});
    if (edOk) { await pk.click('button:has-text("Save as my page")'); await pk.waitForTimeout(1500); }
    const cfg = created[0] && created[0].config; const txt = JSON.stringify(cfg || {});
    check('"Save as my page" sends the template\'s design with the chosen video; the template\'s private settings never travel', !!cfg && created[0].videoUrl === 'https://cdn.test/a.mp4' && !/private-slug|a@b\.co|apiKey/.test(txt) && Array.isArray(cfg.puck && cfg.puck.content) && cfg.puck.content.length > 0, txt.slice(0, 200));
    await pk.screenshot({ path: path.join(OUT, 'library-sync-picker.png') }).catch(() => {});
    check('no page errors in the picker', pk.errs.length === 0, pk.errs.join('|'));
    await dk.close();
  }

  // 3. delete on device 2 reaches the account and device 1; nothing comes back
  await p2.click('button[aria-label="Delete Pricing band"]'); await p2.waitForTimeout(700);
  check('device 2: deleting the section removes it from the account', rows(memdb, 'owner_a').filter((r) => r.kind === 'section').length === 0);
  await p1.reload({ waitUntil: 'domcontentloaded' }); await p1.waitForSelector('[data-library-panel]'); await settle(p1, 'synced'); await p1.waitForTimeout(500);
  check('device 1 after a reload: the deleted section is gone and was not sent back', (await p1.locator('li:has-text("Pricing band")').count()) === 0 && rows(memdb, 'owner_a').filter((r) => r.kind === 'section').length === 0);
  check('device 1: the template and the kit are still there', (await p1.locator('li:has-text("Spring offer")').count()) === 1 && (await p1.locator('li:has-text("Joe brand")').count()) === 1);

  // 4. another owner
  const db_ = await newDevice(b, 'owner_b', memdb, mode); const pb = await open(db_, 'owner_b'); await settle(pb, 'synced'); await pb.waitForTimeout(400);
  check('another signed-in owner sees none of owner A\'s saved items', (await pb.locator('li:has-text("Spring offer")').count()) === 0 && (await pb.locator('li:has-text("Joe brand")').count()) === 0);
  await pb.fill('input[aria-label="Brand kit name"]', 'B kit'); await pb.click('button:has-text("Save brand kit")'); await pb.waitForTimeout(700);
  check('owner B\'s own save is stored under owner B only; owner A\'s rows are unchanged', rows(memdb, 'owner_b').length === 1 && rows(memdb, 'owner_a').length === 2 && rows(memdb).every((r) => ['owner_a', 'owner_b'].includes(r.clerk_user_id)));
  await db_.close();

  // 5. server not set up: route missing (404) and table missing (503) -> this browser only, nothing breaks
  for (const m of ['missing', 'table']) {
    mode.m = m;
    const dm = await newDevice(b, 'owner_m' + m, memdb, mode); const pm = await open(dm, 'owner_m' + m);
    const st = await settle(pm, 'unavailable');
    await pm.fill('input[aria-label="Section name"]', 'Local only ' + m); await pm.click('button:has-text("Save section")'); await pm.waitForTimeout(500);
    check(`server not set up (${m}): the panel says it is kept in this browser and saving still works`, st === 'unavailable' && /this browser/.test(await pm.locator('[data-library-sync]').innerText()) && (await pm.locator('li:has-text("Local only ' + m + '")').count()) === 1, st);
    await pm.reload({ waitUntil: 'domcontentloaded' }); await pm.waitForSelector('[data-library-panel]');
    check(`server not set up (${m}): it is still there after a reload and no page error happened`, (await pm.locator('li:has-text("Local only ' + m + '")').count()) === 1 && pm.errs.length === 0, pm.errs.join('|'));
    await dm.close();
  }
  // 6. offline, then back: the local item is caught up
  mode.m = 'offline';
  const dof = await newDevice(b, 'owner_o', memdb, mode); const po = await open(dof, 'owner_o');
  check('offline: the panel reports it is offline, not an error', (await settle(po, 'offline')) === 'offline');
  await po.fill('input[aria-label="Template name"]', 'Made offline'); await po.click('button:has-text("Save as template")'); await po.waitForTimeout(400);
  check('offline: the template is saved in this browser', (await po.locator('li:has-text("Made offline")').count()) === 1 && rows(memdb, 'owner_o').length === 0);
  mode.m = 'ok'; await po.reload({ waitUntil: 'domcontentloaded' }); await po.waitForSelector('[data-library-panel]'); await settle(po, 'synced'); await po.waitForTimeout(500);
  check('back online: the next pass sends it to the account', rows(memdb, 'owner_o').length === 1 && rows(memdb, 'owner_o')[0].name === 'Made offline');
  await dof.close();

  // 7. phone width
  const dp = await newDevice(b, 'owner_a', memdb, mode, { width: 390, height: 1400 }); const pp = await open(dp, 'owner_a'); await settle(pp, 'synced'); await pp.waitForTimeout(500);
  const ov = await pp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
  check('phone width (390): no sideways scroll, the account note is visible and nothing errors', ov <= 0 && (await pp.locator('[data-library-sync]').isVisible()) && pp.errs.length === 0, `${ov} ${pp.errs.join('|')}`);
  await pp.screenshot({ path: path.join(OUT, 'library-sync-mobile.png'), fullPage: true }).catch(() => {});
  for (const c of [d1, d2, dp]) await c.close();
  await b.close();
  const ok = checks.filter((c) => c.ok).length;
  fs.writeFileSync(path.join(OUT, 'results-library-sync.json'), JSON.stringify({ at: new Date().toISOString(), total: checks.length, passed: ok, checks }, null, 2));
  console.log(`${ok}/${checks.length} checks passed`); process.exit(ok === checks.length ? 0 : 1);
})();
