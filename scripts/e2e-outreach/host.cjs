// Video Outreach browser check 7: the studio inside the REAL host (scripts/e2e-outreach/host.sh).
// REAL: the host's VideoOutreachFrame and bridge, the Video Pages picker (77 Puck designs, previews), the Puck editor, createPage/getPage against the page client.
// STAND-INS: Supabase (fake REST server), the signed-in user and purchase, the test-pattern video, no network beyond localhost.
const fs = require('fs'); const path = require('path');
const L = require('./lib.cjs'); const { check, finish } = L.recorder('host');
const BASE = process.env.BASE || 'http://127.0.0.1:3112';
const ASSETS = path.join(__dirname, 'assets');
const draftOf = (page) => page.evaluate(() => JSON.parse(localStorage.getItem('outreach-draft-v1') || 'null'));
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '../e2e-video-pages/seed.json'), 'utf8'));
const json = (r, o, status = 200) => r.fulfill({ status, contentType: 'application/json', body: JSON.stringify(o) });

async function open(browser, view, draft) {
  const ctx = await browser.newContext({ viewport: L.VIEWS[view], deviceScaleFactor: 1, recordVideo: process.env.REC ? { dir: process.env.REC, size: L.VIEWS[view] } : undefined });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]); // signed-out dev cookies: no Clerk handshake redirect
  const page = await ctx.newPage(); const errors = [];
  page.on('pageerror', (e) => { if (!/ClerkRuntimeError|failed_to_load_clerk_js|Failed to load Clerk JS/.test(String(e && e.message || e))) errors.push(String(e && e.message || e)); }); // Clerk's script is blocked in this sandbox (no sign-in): not a studio error
  await ctx.addInitScript(({ draft }) => { try { if (!sessionStorage.getItem('ov-seeded')) { sessionStorage.setItem('ov-seeded', '1'); localStorage.setItem('outreach-draft-v1', JSON.stringify(draft)); localStorage.setItem('smartvideo-outreach-onboarding-v1:user_standin', JSON.stringify({ step: 6, completedAt: '2026-12-01T10:00:00.000Z', firstVideo: 'later' })); } } catch (e) {} }, { draft });
  // STAND-IN page store: the host's real page client (src/lib/landingPages/api.js) calls /api/landing-pages, which needs a signed-in Clerk session; answered here in memory.
  const store = { pages: [], writes: [] };
  await ctx.route(/\/api\/landing-pages(\/[A-Za-z0-9_-]+)?$/, async (r) => {
    const req = r.request(); const id = new URL(req.url()).pathname.split('/')[3];
    if (req.method() === 'GET') return id ? json(r, { page: store.pages.find((x) => x.id === id) }) : json(r, { pages: store.pages });
    const body = JSON.parse(req.postData() || '{}');
    if (req.method() === 'POST') { const row = { ...seed.pages.StartPage01, id: `NewPage${String(store.pages.length + 1).padStart(4, '0')}`, title: body.title, video_url: body.videoUrl, poster_url: body.posterUrl || null, config: body.config, published: false, view_count: 0 }; store.writes.push(['create', body]); store.pages = [...store.pages, row]; return json(r, { page: row }, 201); }
    if (req.method() === 'PATCH') { const i = store.pages.findIndex((x) => x.id === id); store.pages[i] = { ...store.pages[i], ...(body.title ? { title: body.title } : {}), ...(body.config ? { config: body.config } : {}), ...('published' in body ? { published: body.published } : {}) }; store.writes.push(['patch', id]); return json(r, { page: store.pages[i] }); }
    return json(r, { ok: true });
  });
  await ctx.route(/\/api\/landing-pages\/[A-Za-z0-9_-]+\/contacts(\/stats)?(\?.*)?$/, (r) => json(r, r.request().url().includes('/stats') ? { stats: [] } : { contacts: [] }));
  await ctx.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, (route) => {
    const u = new URL(route.request().url());
    if (u.hostname === 'cdn.standin.test') {
      const f = path.join(ASSETS, u.pathname.slice(1)); const body = fs.existsSync(f) ? fs.readFileSync(f) : Buffer.alloc(64);
      const type = u.pathname.endsWith('.webm') ? 'video/webm' : u.pathname.endsWith('.png') ? 'image/png' : 'audio/mpeg';
      const range = /bytes=(\d*)-(\d*)/.exec(route.request().headers().range || ''); const base = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes', 'content-type': type };
      if (range) { const a = Number(range[1] || 0); const z = Math.min(body.length - 1, range[2] ? Number(range[2]) : body.length - 1); return route.fulfill({ status: 206, headers: { ...base, 'content-range': `bytes ${a}-${z}/${body.length}` }, body: body.subarray(a, z + 1) }); }
      return route.fulfill({ status: 200, headers: base, body });
    }
    if (u.hostname === 'sb.standin.test') return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' });
    return route.abort();
  });
  await page.goto(`${BASE}/harness-e2e-outreach`);
  await page.waitForSelector('iframe', { timeout: 120000 });
  let frame = null; for (let i = 0; i < 60 && !frame; i++) { frame = page.frames().find((f) => f !== page.mainFrame() && /video-outreach-app/.test(f.url())); if (!frame) await page.waitForTimeout(500); }
  await frame.waitForSelector('button', { timeout: 60000 });
  return { ctx, page, frame, errors, store };
}
const gotoStep = async (s, name) => { await s.frame.locator(`button:has(span:text-is("${name}"))`).first().click(); await s.page.waitForTimeout(500); };

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const view of ['desktop', 'phone']) {
    const tag = `[${view}] `;
    const s = await open(b, view, L.baseDraft({ campaign: null })); const before = 0;
    await gotoStep(s, 'Page'); await s.page.waitForTimeout(800);
    check(tag + 'the real host installed the bridge: the studio shows the Video Pages picker', (await s.frame.locator('[data-outreach-host-pages]').count()) >= 1);
    await s.frame.locator('[data-outreach-choose-page]').first().click();
    const picker = s.page.locator('[data-landing-picker]'); await picker.waitFor({ timeout: 60000 }); await s.page.waitForTimeout(2500);
    check(tag + 'the real Video Pages window opens in the host (not inside the iframe)', (await picker.count()) === 1 && (await s.frame.locator('[data-landing-picker]').count()) === 0);
    check(tag + 'it carries the campaign video', /Stand-in outreach/.test(await picker.locator('[data-picked-media]').innerText()), await picker.locator('[data-picked-media]').innerText().catch(() => ''));
    const cards = picker.locator('.grid > button'); const n = await cards.count();
    check(tag + 'the full template library is listed (77 designs in the host, some behind category chips)', n >= 20, String(n));
    const sized = await cards.evaluateAll((els) => els.slice(0, 8).every((e) => { const r = e.querySelector('div').getBoundingClientRect(); return r.height > 30 && e.querySelector('div').innerHTML.length > 100; }));
    check(tag + 'design previews render', sized);
    await s.page.locator('[data-landing-picker] input[aria-label="Search designs"]').fill('zzzz-nothing'); await s.page.waitForTimeout(300);
    check(tag + 'search narrows the list', (await picker.locator('.grid > button').count()) === 0);
    await s.page.locator('[data-landing-picker] input[aria-label="Search designs"]').fill(''); await s.page.waitForTimeout(300);
    if (view === 'desktop') await s.page.screenshot({ path: path.join(L.SHOTS || 'docs/outreach/screenshots', 'vo-host-picker-desktop.png') });
    await picker.locator('.grid > button').first().click();
    await picker.locator('button:has-text("Save as my page")').waitFor({ timeout: 60000 }); await s.page.waitForTimeout(2500);
    check(tag + 'the Puck editor opens for the chosen design', (await picker.locator('button:has-text("Save as my page")').isEnabled()) && (await picker.locator('[class*="Puck"]').count()) > 5, `${await picker.locator('button:has-text("Save as my page")').isEnabled()} puck nodes ${await picker.locator('[class*="Puck"]').count()}`);
    if (view === 'desktop') await s.page.screenshot({ path: path.join(L.SHOTS || 'docs/outreach/screenshots', 'vo-host-puck-desktop.png') });
    await picker.locator('button:has-text("Save as my page")').click();
    const outcome = await Promise.race([picker.locator('h2:has-text("Page saved")').waitFor({ timeout: 60000 }).then(() => 'saved'), picker.locator('[role="alert"]').first().waitFor({ timeout: 60000 }).then(() => 'alert')]).catch(() => 'timeout');
    if (outcome !== 'saved') check(tag + 'saving the page works', false, `${outcome}: ${await picker.locator('[role="alert"]').allInnerTexts().catch(() => '')} | ${s.errors.join(' | ').slice(0, 300)}`);
    const rows = s.store.pages;
    check(tag + 'the page was saved (draft) through the page client with the campaign video', rows.length === before + 1 && rows.some((r) => r.published === false && /v\.webm/.test(r.video_url || '') && r.title === 'Stand-in outreach'), JSON.stringify(rows.slice(-1)));
    const id = rows[rows.length - 1].id;
    await s.page.locator('[data-landing-picker] [aria-label="Close"]').click(); await s.page.waitForTimeout(800);
    const d = await draftOf(s.page);
    check(tag + 'the studio remembers that page (draft, id matches the store)', d.hostPage && d.hostPage.id === id && d.hostPage.published === false && d.personalPages.masterPageId === id, JSON.stringify(d.hostPage));
    check(tag + 'the window is gone and the picker names the page', (await s.page.locator('[data-landing-picker]').count()) === 0 && /Stand-in outreach/.test(await s.frame.locator('[data-outreach-host-pages]').first().innerText()));

    // Edit page: the SAME page opens in the Puck editor; no second page is made.
    await s.frame.locator('[data-outreach-edit-page]').first().click();
    const ed = s.page.locator('[data-testid="outreach-page-editor"]'); await ed.waitFor({ timeout: 60000 }); await s.page.waitForTimeout(3000);
    check(tag + 'Edit page opens the saved page in the real editor, in front of the studio', (await ed.count()) === 1 && (await ed.innerText()).length > 200);
    check(tag + 'editing did not create another page', s.store.pages.length === before + 1);
    if (view === 'desktop') await s.page.screenshot({ path: path.join(L.SHOTS || 'docs/outreach/screenshots', 'vo-host-edit-existing-desktop.png') });
    await ed.locator('button:has-text("Pages")').first().click(); await s.page.waitForTimeout(800);
    check(tag + 'going back returns to the studio with the page still chosen', (await s.page.locator('[data-testid="outreach-page-editor"]').count()) === 0 && (await draftOf(s.page)).hostPage.id === id);

    // Personalized Images: the real window, for one prospect.
    await gotoStep(s, 'Record'); await s.page.waitForTimeout(500);
    await s.frame.locator('[data-editor-tool="images"]').click(); await s.page.waitForTimeout(300);
    await s.frame.locator('[data-outreach-host-images-open]').click(); await s.page.waitForTimeout(3000);
    const modal = s.page.locator('[role="dialog"]').first();
    check(tag + 'the real Personalization window opens in the host', (await s.page.locator('[role="dialog"]').count()) >= 1, String(await s.page.locator('[role="dialog"]').count()));
    check(tag + 'it opened once (no duplicate window)', (await s.page.locator('[role="dialog"]').count()) === 1);
    if (view === 'desktop') await s.page.screenshot({ path: path.join(L.SHOTS || 'docs/outreach/screenshots', 'vo-host-personalization-desktop.png') });
    await s.page.locator('[aria-label="Close personalization modal"]').click(); await s.page.waitForTimeout(2500);
    check(tag + 'closing it removes the window', (await s.page.locator('[role="dialog"]').count()) === 0, String(await s.page.locator('[role="dialog"]').count()));
    check(tag + 'closing it without a result saves nothing for the prospect', !(await draftOf(s.page)).hostImages);
    check(tag + 'the studio is usable again (Open Personalized Images is enabled)', await s.frame.locator('[data-outreach-host-images-open]').isEnabled());
    check(tag + 'no JavaScript errors in the host page', s.errors.length === 0, s.errors.slice(0, 3).join(' | '));
    await s.ctx.close();
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
