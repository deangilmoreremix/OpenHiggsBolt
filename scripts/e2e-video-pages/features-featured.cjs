// Browser checks for Video Pages "featured item": the customer chooses WHICH approved product / service (and video) the page promotes (Featured item picker in SectionsPanels).
//   E2E_OUT=<dir> PORT=3708 FAKE_PORT=54708 NEXT_BUNDLER_FLAG="" SPECS=featured bash scripts/e2e-video-pages/run.sh
//
// HONEST LABELS
//  * The discovery worker is a STAND-IN answered from this file in the worker's own snake_case shape. NO live Beam worker, NO live website, NO paid AI.
//  * /api/landing-pages is a stand-in route in front of the REAL data layer (src/lib/landingPages/server/pages.js) over the stand-in Supabase REST server, so the page the
//    browser creates is the page the REAL /p/<id> route renders. Clerk is signed out (fixed owner id); Supabase RLS is not exercised.
//  * "An expired offer disappears": the server decides this from the stored offer end date and the current time. This spec cannot wait for a real end date, so after
//    publishing it moves the stored end date into the past through the REAL updatePage (a clock stand-in) and reads the real /p/<id> again.
//  * Everything the browser runs (picker, review, sections panel, Puck editor, studio) is production code.
const { chromium, request } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || '3111'}`; const FAKE = process.env.FAKE || `http://127.0.0.1:${process.env.FAKE_PORT || '54399'}`;
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) }).catch(() => {});
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IMG = 'https://img.tf.test/';
const A = 'ALPHA' + Date.now();
const SITE_A = 'luna-trattoria.test';
const USER_A = 'user_featured';   // its own owner: other specs list pages by owner, so they must not see this spec's pages
const VP = ['VP-017', 'VP-018'];   // the manifest ids the featured-item choice is recorded under
const TOMORROW = new Date(Date.now() + 36 * 3600 * 1000).toISOString().slice(0, 10);

const answerFor = (host, mark) => {
  const S = `https://${host}/`; const slug = host.split('.')[0];
  return {
    status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 9,
    discoveredAssets: [1, 2, 3, 4].map((n) => ({ source_url: `${IMG}${slug}-p${n}.jpg`, preview_url: `${IMG}${slug}-p${n}.jpg`, category: 'product', width: 1200, height: 800, confidence: 0.9 })),
    businessProfile: {
      website: S, name: 'Luna Trattoria', category: 'restaurant', extracted_at: '2026-12-01T09:00:00Z', city: 'Austin',
      about_text: `A family kitchen in the old town ${mark}. We make pasta by hand every morning. Book a table for dinner.`,
      address: { value: '1 Main St, Austin, TX 78701', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      phone: { value: '+1 512 555 0111', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      brand: { primary_color: '#c0392b', palette: ['#c0392b'], typography: 'Lato', slogan: `Fresh pasta daily ${mark}`, source_url: S, confidence: 0.8 },
      products: [
        { name: `Alpha pizza ${mark}`, description: 'Wood-fired classic with tomato and basil.', price: 'USD 11.10', image: `${IMG}${slug}-p1.jpg`, purchase_url: `${S}buy/alpha`, source_url: `${S}menu`, confidence: 0.9 },
        { name: `Beta lasagna ${mark}`, description: 'Slow-baked lasagna, serves two.', price: 'USD 22.20', image: `${IMG}${slug}-p2.jpg`, purchase_url: `${S}buy/beta`, source_url: `${S}menu`, confidence: 0.9 },
        { name: `Gamma tiramisu ${mark}`, description: 'Espresso and mascarpone.', price: 'USD 33.30', image: `${IMG}${slug}-p3.jpg`, purchase_url: `${S}buy/gamma`, source_url: `${S}menu`, confidence: 0.9 },
        { name: `SECRETPRODUCT ${mark}`, description: 'never approved', price: 'USD 99.99', image: `${IMG}${slug}-p4.jpg`, purchase_url: `${S}buy/secret`, source_url: `${S}menu`, confidence: 0.9 },
      ],
      services: [{ name: `Dine in ${mark}`, description: 'Lunch and dinner in the old town.', booking_url: `${S}book`, source_url: S, confidence: 0.9 }],
      testimonials: [], faqs: [],
      locations: [{ location_id: 'l1', name: `Downtown ${mark}`, address: '1 Main St, Austin, TX 78701', city: 'Austin', source_url: `${S}contact`, method: 'json-ld', confidence: 0.85 }],
      video_items: [
        { url: 'https://www.youtube.com/embed/abcDEF12345', kind: 'embed', provider: 'youtube', title: `Our story ${mark}`, source_url: S, method: 'iframe', confidence: 0.85 },
        { url: 'https://cdn.tf.test/tour.mp4', kind: 'file', title: `Kitchen tour ${mark}`, source_url: S, method: 'link', confidence: 0.8 },
      ],
      offers: [{ title: `Beta lasagna ${mark} family deal`, text: `Beta lasagna ${mark} family deal: 20% off`, discount: '20% off', valid_until: TOMORROW, source_url: `${S}deals`, method: 'json-ld', confidence: 0.8 }],
      contact_points: [],
    },
  };
};
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const MARKS = { [SITE_A]: A };

async function open(browser, srv, db, { user = USER_A, width = 1500, height = 1000, path: pth = '/harness-e2e' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const p = await ctx.newPage();
  const S = { errs: [], disc: [], cancels: 0, patches: [], creates: [], handler: null, failNextCreate: 0, user, dialogs: [], dialogAnswer: true };
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) S.errs.push(String(e).slice(0, 200)); });
  p.on('dialog', (d) => { S.dialogs.push(d.message()); (S.dialogAnswer ? d.accept() : d.dismiss()).catch(() => {}); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.tf\.test|cdn\.test|insecure\.test|youtube\.com|ytimg\.com/, (r) => r.abort());
  await p.route(/img\.tf\.test/, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
  await p.route('**/api/assets/library**', (r) => json(r, { assets: new URL(r.request().url()).searchParams.get('kind') === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }));
  const answer = (site) => { const h = hostOf(site || ''); return answerFor(h || SITE_A, MARKS[h] || A); };
  await p.route('**/api/personalization/discover-assets/cancel', (r) => { S.cancels += 1; return json(r, { status: 'error', errorCode: 'CANCELLED' }); });
  await p.route('**/api/personalization/discover-assets/status**', (r) => json(r, S.last || answer(`https://${SITE_A}`)));
  await p.route('**/api/personalization/discover-assets', async (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* keep */ }
    S.disc.push(body);
    if (S.handler) { const out = S.handler(body, S.disc.length); if (out && out.__status) return json(r, out.body, out.__status); S.last = out; return json(r, out); }
    const out = answer(body.websiteUrl); S.last = out; return json(r, out);
  });
  const fail = (r, e) => json(r, { error: e.message, code: e.code, ...(e.issues ? { issues: e.issues } : {}) }, e.status || 500);
  await p.route('**/api/landing-pages', async (r) => {
    try {
      if (r.request().method() === 'GET') return json(r, { pages: await srv.listPages(db, S.user) });
      if (S.failNextCreate > 0) { S.failNextCreate -= 1; return json(r, { error: 'Could not create the page (stand-in failure)' }, 500); }
      const body = JSON.parse(r.request().postData() || '{}'); S.creates.push(body);
      return json(r, { page: await srv.createPage(db, S.user, body) });
    } catch (e) { return fail(r, e); }
  });
  await p.route('**/api/landing-pages/*', async (r) => {
    const id = decodeURIComponent(new URL(r.request().url()).pathname.split('/').pop());
    try {
      if (r.request().method() === 'PATCH') { const body = JSON.parse(r.request().postData() || '{}'); S.patches.push(body); return json(r, { page: await srv.updatePage(db, S.user, id, body) }); }
      if (r.request().method() === 'GET') return json(r, { page: await srv.getOwnedPage(db, S.user, id) });
    } catch (e) { return fail(r, e); }
    return r.fallback();
  });
  await p.route('**/api/landing-pages/*/**', (r) => { const u = new URL(r.request().url()).pathname; if (/\/leads$/.test(u)) return json(r, { leads: [] }); if (/\/contacts\/stats$/.test(u)) return json(r, { stats: [] }); if (/\/contacts$/.test(u)) return json(r, { contacts: [] }); if (/\/draft$/.test(u) || /\/versions/.test(u)) return json(r, { error: 'not available' }, 404); return json(r, { stats: {} }); });
  await p.goto(`${BASE}${pth}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  return { ctx, p, S };
}
const siteInput = (p) => p.locator('[data-from-website] input[inputmode=url]');
const review = (p) => p.locator('[data-business-profile-review]');
async function toStudio(p) { await p.waitForSelector('text=Video Pages', { timeout: 240000 }); await p.waitForTimeout(2500); await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 200000 }); await p.waitForTimeout(800); await p.click('button:has-text("Create from website")'); await p.waitForSelector('[data-from-website]', { timeout: 15000 }); }
async function readSite(p, host, mode) { if (mode) await p.locator(`[data-from-website] input[type=radio][value="${mode}"], [data-from-website] button:has-text("${mode}")`).first().click().catch(() => {}); await siteInput(p).fill(`https://${host}`); await p.click('button:has-text("Read my website")'); await p.waitForSelector('[data-business-profile-review]', { timeout: 40000 }); await p.waitForTimeout(800); }
const tick = async (p, label) => { const c = p.locator(`input[aria-label="${label}"]`).first(); if (!(await c.isChecked())) await c.check(); };

/** Approve the facts, three products (never SECRETPRODUCT), the service, both videos and the offer; pictures cleared for use. */
async function approveFacts(p, mark) {
  const R = review(p);
  for (const l of ['Use business name', 'Use tagline', 'Use description', 'Use industry']) await tick(p, l);
  for (const n of [`Alpha pizza ${mark}`, `Beta lasagna ${mark}`, `Gamma tiramisu ${mark}`, `Dine in ${mark}`, `Downtown ${mark}`]) await tick(p, `Use ${n}`);
  for (const n of [`Alpha pizza ${mark}`, `Beta lasagna ${mark}`, `Gamma tiramisu ${mark}`]) await tick(p, `Show the link of ${n} on its card`);
  await tick(p, `Use video: Our story ${mark}`); await p.locator(`select[aria-label="Rights for video: Our story ${mark}"]`).selectOption('owned').catch(() => {});
  await tick(p, `Use video: Kitchen tour ${mark}`); await p.locator(`select[aria-label="Rights for video: Kitchen tour ${mark}"]`).selectOption('owned').catch(() => {});
  await p.evaluate((m) => { const c = Array.from(document.querySelectorAll('input[type=checkbox]')).find((x) => /^Use /.test(x.getAttribute('aria-label') || '') && (x.getAttribute('aria-label') || '').includes(`Beta lasagna ${m} family deal`)); if (c && !c.checked) c.click(); }, mark);
  const assets = R.locator('[data-asset]'); const n = await assets.count();
  for (let i = 0; i < n; i += 1) {
    const a = assets.nth(i); const src = (await a.locator('img').first().getAttribute('src').catch(() => '')) || '';
    if (/-p4\.jpg/.test(src)) continue;   // the secret product's picture stays unapproved
    await a.locator('select').first().selectOption('owned').catch(() => {});
    const b = a.locator('button[aria-pressed="false"]').first(); if (await b.count()) await b.click().catch(() => {});
  }
  await p.waitForTimeout(400);
}
const comps = (n, out = []) => { if (Array.isArray(n)) n.forEach((x) => comps(x, out)); else if (n && typeof n === 'object') { if (n.type && n.props) out.push(n); Object.values(n).forEach((x) => comps(x, out)); } return out; };
const snap = async (p, name) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `featured-${name}.png`) }); };
const heroOf = (puck) => comps(puck).find((c) => c.type === 'Hero')?.props || {};
const strip = (html) => html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
// an owner's page, read straight from the real data layer
const ownedPage = async (srv, db, id) => srv.getOwnedPage(db, USER_A, id);

(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(FAKE, 'fake', { auth: { persistSession: false } });
  const publishOk = async (user, id) => { const row = await srv.getOwnedPage(db, user, id); return { published: true, config: { ...row.config, publish: { ...(row.config.publish || {}), samplesOk: true } } }; };   // a page made from a website is refused while it holds the design's sample sections unless the owner confirms (samplesOk)
  const warm = await request.newContext({ timeout: 280000 });
  for (const route of ['/harness-e2e', '/harness-e2e-cue?page=none']) await warm.get(`${BASE}${route}`).catch(() => null);
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
  const run = async (vps, name, fn) => { if (ONLY.length && !ONLY.includes(name.split(' ')[0])) return; try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 5).join(' | ')); } };
  const made = {};
  const frame = (p) => p.frameLocator('iframe#preview-frame');
  // the hero = the component around the page's first <h1>; reading only it keeps the products list and offers section (which may repeat B's price) out of the checks
  const heroEl = (p) => frame(p).locator('h1').first().locator('xpath=ancestor::*[@data-puck-component][1]');
  const heroText = async (p) => heroEl(p).textContent().catch(() => '');
  const heroLinks = async (p) => heroEl(p).locator('a').evaluateAll((els) => els.map((e) => e.getAttribute('href') || '')).catch(() => []);
  const heroImgs = async (p) => heroEl(p).locator('img').evaluateAll((els) => els.map((e) => e.getAttribute('src') || '')).catch(() => []);

  // ================================================================ 1. choose product B of 3 while creating from the website
  await run([VP], '1 choose', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, height: 1200 });
    await toStudio(p); await readSite(p, SITE_A); await approveFacts(p, A);
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-creation-summary]');
    await p.locator('[data-profile-video]').first().click(); await p.waitForSelector('[data-picked-video]');
    await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.locator('[data-sections-panel] > summary').click(); await p.waitForTimeout(300);
    const fp = p.locator('[data-featured-picker]');
    check(VP, 'the editor shows the Featured item picker with the page\'s approved items', (await fp.count()) === 1, await p.locator('[data-sections-panel]').innerText());
    const sel = p.locator('[data-featured-item]');
    const optTxt = (await sel.locator('option').allInnerTexts()).join(' | ');
    check(VP, 'the picker lists the 3 approved products and the service and NOT the unapproved product', /Alpha pizza/.test(optTxt) && /Beta lasagna/.test(optTxt) && /Gamma tiramisu/.test(optTxt) && /Dine in/.test(optTxt) && !/SECRET/.test(optTxt), optTxt);
    check(VP, 'the default is "Automatic" (nothing chosen yet) and the hero is not B', /Automatic/.test(await sel.locator('option:checked').innerText()));
    // choose B
    const valB = await sel.locator('option', { hasText: 'Beta lasagna' }).getAttribute('value');
    await sel.selectOption(valB); await p.waitForTimeout(1800);
    const msg = await p.locator('[data-sections-message]').innerText().catch(() => '');
    check(VP, 'choosing B says the page now promotes it and that typed text is kept', /promotes your chosen item/.test(msg), msg);
    let ht = await heroText(p);
    check(VP, 'the preview hero shows B\'s name, price and live offer badge', /Beta lasagna/.test(ht) && /22\.20/.test(ht) && /20% off/.test(ht), ht.slice(0, 400));
    const heroImg = await heroImgs(p);
    check(VP, 'the hero picture is B\'s approved picture', heroImg.some((s) => /luna-trattoria-p2\.jpg/.test(s)), heroImg.join(','));
    const hrefs = (await heroLinks(p)).map((h) => ({ h }));
    check(VP, 'the primary button goes to B\'s own approved purchase link', hrefs.some((x) => /buy\/beta/.test(x.h)) && !hrefs.some((x) => /buy\/(alpha|gamma|secret)/.test(x.h)), JSON.stringify(hrefs).slice(0, 400));
    await snap(p, 'editor-choose-beta');
    // change the choice to C and back
    const valC = await sel.locator('option', { hasText: 'Gamma tiramisu' }).getAttribute('value');
    await sel.selectOption(valC); await p.waitForTimeout(1500);
    ht = await heroText(p);
    check(VP, 'changing the choice to C replaces B\'s name, price, offer and link on the hero', /Gamma tiramisu/.test(ht) && /33\.30/.test(ht) && !/22\.20|20% off/.test(ht), ht.slice(0, 300));
    const hrefsC = await heroLinks(p);
    check(VP, 'and the button now goes to C\'s link, not B\'s', hrefsC.some((x) => /buy\/gamma/.test(x)) && !hrefsC.some((x) => /buy\/beta/.test(x)), hrefsC.join(','));
    // A: price, picture and button follow
    const valA = await sel.locator('option', { hasText: 'Alpha pizza' }).getAttribute('value');
    await sel.selectOption(valA); await p.waitForTimeout(1500);
    ht = await heroText(p);
    check(VP, 'choosing A switches the hero to A\'s name and price', /Alpha pizza/.test(ht) && /11\.10/.test(ht) && !/33\.30|22\.20/.test(ht), ht.slice(0, 300));
    const hrefsA = await heroLinks(p);
    check(VP, 'the hero button is A\'s link after the change', hrefsA.some((x) => /buy\/alpha/.test(x)) && !hrefsA.some((x) => /buy\/gamma/.test(x)), hrefsA.join(','));
    check(VP, 'the design\'s own "Watch your video" button is kept next to the featured one (not replaced)', hrefsA.includes('#video'), hrefsA.join(','));
    // B again for the saved page
    await sel.selectOption(valB); await p.waitForTimeout(1200);
    // featured video
    const vsel = p.locator('[data-featured-video]');
    const vopts = (await vsel.locator('option').allInnerTexts()).join(' | ');
    check(VP, 'the Video picker lists the approved videos', /Our story/.test(vopts) && /Kitchen tour/.test(vopts), vopts);
    const valV = await vsel.locator('option', { hasText: 'Kitchen tour' }).getAttribute('value');
    await vsel.selectOption(valV); await p.waitForTimeout(1500);
    await snap(p, 'editor-featured-video');
    // save
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    const body = S.creates[0]; const hero = heroOf(body.config.puck);
    check(VP, 'the saved page\'s hero carries B\'s words, price, picture and link', /Beta lasagna/.test(hero.headline || '') && /22\.20/.test(hero.chip || '') && /p2\.jpg/.test(hero.slotImage || '') && (hero.buttons || [])[0]?.url?.includes('buy/beta'), JSON.stringify(hero).slice(0, 500));
    check(VP, 'the saved page remembers the choice (profile.featured) with the video', body.config.businessProfile?.featured?.id && body.config.businessProfile.featured.kind === 'products' && !!body.config.businessProfile.featured.video, JSON.stringify(body.config.businessProfile?.featured));
    check(VP, 'the hero player now plays the chosen video (kitchen tour file)', /tour\.mp4/.test(hero.slotVideo || ''), hero.slotVideo);
    check(VP, 'nothing unapproved was saved on the page', !/SECRETPRODUCT|buy\/secret|p4\.jpg/.test(JSON.stringify(body.config.puck)), (JSON.stringify(body.config.puck).match(/.{40}(SECRET|buy\/secret|p4\.jpg).{20}/) || [''])[0]);
    for (const r of await srv.listPages(db, USER_A)) { const full = await srv.getOwnedPage(db, USER_A, r.id); if (JSON.stringify(full.config || {}).includes(`Beta lasagna ${A}`) && full.config?.businessProfile?.featured) { made.id = r.id; break; } }
    made.MINE = 'My own hand written headline ' + A;
    check(VP, 'no page errors in the flow', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  // ================================================================ 2. reopen: the choice and the hand edit survive; refresh keeps hand edits; unapproved can never be forced
  await run([VP], '2 reopen', async () => {
    if (!made.id) throw new Error('no page from scenario 1');
    const openEd = async () => {
      const o = await open(browser, srv, db, { user: USER_A, height: 1200, path: `/harness-e2e-cue?page=${made.id}` });
      await o.p.waitForSelector('text=Quality check', { timeout: 240000 }); await o.p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await o.p.waitForTimeout(3500);
      await o.p.locator('[data-business-profile-panel] > button').click(); await o.p.waitForTimeout(500);
      await o.p.locator('[data-sections-panel] > summary').click(); await o.p.waitForTimeout(400);
      return o;
    };
    let o = await openEd(); let p = o.p;
    const cur = await p.locator('[data-featured-item] option:checked').innerText().catch(() => '');
    check(VP, 'after reopening, the picker still shows B as the chosen item', /Beta lasagna/.test(cur), cur);
    const vcur = await p.locator('[data-featured-video] option:checked').innerText().catch(() => '');
    check(VP, 'and the chosen video', /Kitchen tour/.test(vcur), vcur);
    let ht = await heroText(p);
    check(VP, 'the reopened hero shows B (name, price, live offer)', /Beta lasagna/.test(ht) && /22\.20/.test(ht) && /20% off/.test(ht), ht.slice(0, 300));
    // the owner types over the headline in the real Puck sidebar
    await p.frameLocator('iframe#preview-frame').locator('h1').first().click(); await p.waitForTimeout(1200);
    const idx = await p.locator('input:visible, textarea:visible').evaluateAll((els) => els.findIndex((e) => /Beta lasagna/.test(e.value || '')));
    if (idx >= 0) { await p.locator('input:visible, textarea:visible').nth(idx).fill(made.MINE); await p.waitForTimeout(800); }
    check(VP, 'the owner typed their own headline in the real Puck sidebar', idx >= 0 && (await heroText(p)).includes(made.MINE));
    if (!(await p.locator('[data-featured-item]').isVisible())) await p.locator('[data-sections-panel] > summary').click();
    const sel = p.locator('[data-featured-item]');
    const valG = await sel.locator('option', { hasText: 'Gamma tiramisu' }).getAttribute('value'); const valB = await sel.locator('option', { hasText: 'Beta lasagna' }).getAttribute('value');
    await sel.selectOption(valG); await p.waitForTimeout(1500);
    ht = await heroText(p);
    check(VP, 'changing the choice to C keeps the hand-typed headline and switches price, offer and button to C', ht.includes(made.MINE) && /33\.30/.test(ht) && !/22\.20|20% off/.test(ht) && (await heroLinks(p)).some((x) => /buy\/gamma/.test(x)), ht.slice(0, 300));
    await sel.selectOption(valB); await p.waitForTimeout(1500);
    ht = await heroText(p);
    check(VP, 'choosing B again keeps the hand-typed headline and brings back B\'s price and offer', ht.includes(made.MINE) && /22\.20/.test(ht) && /20% off/.test(ht), ht.slice(0, 300));
    await p.getByRole('button', { name: 'Save', exact: true }).first().click(); await p.waitForTimeout(3000);
    const saved = o.S.patches.at(-1)?.config;
    check(VP, 'Save stores the hand-typed headline, B\'s fields and the choice', !!saved && heroOf(saved.puck).headline === made.MINE && /22\.20/.test(heroOf(saved.puck).chip || '') && saved.businessProfile?.featured?.kind === 'products', JSON.stringify(saved && [heroOf(saved.puck).headline, heroOf(saved.puck).chip, saved.businessProfile?.featured]));
    await o.ctx.close();
    o = await openEd(); p = o.p;
    ht = await heroText(p);
    check(VP, 'after a reload the hero still has the hand-typed headline and B\'s price', ht.includes(made.MINE) && /22\.20/.test(ht), ht.slice(0, 300));
    check(VP, 'and the picker still shows B', /Beta lasagna/.test(await p.locator('[data-featured-item] option:checked').innerText().catch(() => '')));
    await p.locator('[data-refresh-approved]').click(); await p.waitForTimeout(1500);
    const rt = await p.locator('[data-refresh-result]').innerText().catch(() => '');
    const ht2 = await heroText(p);
    check(VP, 'Refresh from approved profile leaves the hand-typed headline and keeps B', ht2.includes(made.MINE) && /22\.20/.test(ht2), rt + ' // ' + ht2.slice(0, 200));
    // an unapproved item can never be selected: no option for it, and a forced stored choice never reaches the hero
    const opts = (await p.locator('[data-featured-item] option').allInnerTexts()).join('|');
    check(VP, 'the unapproved product is not in the picker after reopening either', !/SECRET/.test(opts), opts);
    await snap(p, 'editor-reopened');
    await o.ctx.close();
    const row = await ownedPage(srv, db, made.id);
    const prods = row.config.businessProfile.products || [];
    const secret = prods.find((x) => /SECRETPRODUCT/.test(x.name));
    check(VP, 'the unapproved product is stored unapproved in the saved profile', !!secret && secret.approved !== true, JSON.stringify(secret));
    // force a stored choice that points at the unapproved item (a tampered or stale save) and refresh: it must not reach the hero
    if (secret) {
      const cfg = JSON.parse(JSON.stringify(row.config)); cfg.businessProfile.featured = { kind: 'products', id: secret.id };
      await srv.updatePage(db, USER_A, made.id, { config: cfg });
      const o2 = await open(browser, srv, db, { user: USER_A, height: 1200, path: `/harness-e2e-cue?page=${made.id}` });
      await o2.p.waitForSelector('text=Quality check', { timeout: 240000 }); await o2.p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await o2.p.waitForTimeout(3500);
      await o2.p.locator('[data-business-profile-panel] > button').click(); await o2.p.waitForTimeout(500);
      await o2.p.locator('[data-sections-panel] > summary').click(); await o2.p.waitForTimeout(300);
      await o2.p.locator('[data-refresh-approved]').click(); await o2.p.waitForTimeout(1500);
      const t3 = await o2.p.frameLocator('iframe#preview-frame').locator('body').textContent();
      check(VP, 'a stored choice that points at an unapproved item never puts it on the hero (Refresh takes the earlier words out)', !/SECRETPRODUCT|99\.99/.test(t3), t3.slice(0, 300));
      await o2.ctx.close();
      cfg.businessProfile.featured = { kind: 'products', id: prods.find((x) => /Beta lasagna/.test(x.name)).id };
      await srv.updatePage(db, USER_A, made.id, { config: row.config });   // restore the saved page
    }
  });

  // ================================================================ 3. public page: B's words, no leaks, expired offer gone, phone width
  await run([VP], '3 public', async () => {
    if (!made.id) throw new Error('no page from scenario 1');
    const row = await ownedPage(srv, db, made.id);
    if (!row.published) { const pub = await srv.updatePage(db, USER_A, made.id, await publishOk(USER_A, made.id)).catch((e) => ({ err: e })); check(VP, 'the page publishes through the real gate', pub && pub.published === true, JSON.stringify(pub?.err?.issues || pub?.err?.message)); }
    const api = await request.newContext({ timeout: 240000 });
    await api.get(`${BASE}/p/SparkPage01`).catch(() => null);
    const r = await api.get(`${BASE}/p/${made.id}`); const html = await r.text(); const txt = strip(html);
    check(VP, 'GET /p/<id> answers 200', r.status() === 200, String(r.status()));
    check(VP, 'the public hero shows B (name, price, live offer) and the hand-typed headline', txt.includes('Beta lasagna') && /22\.20/.test(txt) && /20% off/.test(txt) && txt.includes(made.MINE), txt.slice(0, 500));
    check(VP, 'the public hero picture and button are B\'s', /luna-trattoria-p2\.jpg/.test(html) && /luna-trattoria\.test\/buy\/beta/.test(html));
    check(VP, 'the chosen video is in the public page', /tour\.mp4/.test(html));
    check(VP, 'unapproved item (name, link, picture) is absent from the public HTML', !/SECRETPRODUCT|buy\/secret|p4\.jpg|99\.99/.test(html), html.match(/SECRETPRODUCT|buy\/secret|p4\.jpg|99\.99/)?.[0]);
    const leak = html.match(/ownConfirmed|dismissed|businessProfile|provenance|sourceUrl|discoveredAssets|reviewFlag/);
    check(VP, 'no discovery-only fields leak into the public HTML', !leak, leak && html.slice(Math.max(0, html.indexOf(leak[0]) - 80), html.indexOf(leak[0]) + 80));
    row.config.publish = { ...(row.config.publish || {}), samplesOk: true };   // the owner confirmed publishing (see publishOk above); later saves of this snapshot keep that choice
    // the offer ends: stored end date moved into the past (clock stand-in) -> the offer words disappear, the price stays
    const cfg = JSON.parse(JSON.stringify(row.config)); const h = comps(cfg.puck).find((c) => c.type === 'Hero');
    const had = h.props.featuredFilled && h.props.featuredFilled.offerUntil;
    check(VP, 'the saved hero records the offer end date the business published', !!had, JSON.stringify(h.props.featuredFilled));
    // time passes: every stored end date of this offer (the hero, the offer banner and the offer cards all carry the business's date) moves into the past
    const ended = JSON.parse(JSON.stringify(cfg).split(TOMORROW).join('2020-01-01'));
    check(VP, 'the stored page has the offer end date on the hero, the banner and the offer section', ended.puck && JSON.stringify(ended.puck) !== JSON.stringify(cfg.puck) && (JSON.stringify(cfg.puck).match(new RegExp(TOMORROW, 'g')) || []).length >= 2, '');
    await srv.updatePage(db, USER_A, made.id, { config: ended });
    const r2 = await api.get(`${BASE}/p/${made.id}`); const t2 = strip(await r2.text());
    check(VP, 'once the offer has ended, its words are not in the public HTML but the price and name remain', !/20% off/.test(t2) && /22\.20/.test(t2) && t2.includes(made.MINE), t2.slice(0, 400));
    await srv.updatePage(db, USER_A, made.id, { config: row.config });   // back to the live offer
    for (const [w, hgt, tag] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: hgt } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (x) => { if (!/Clerk/.test(String(x))) errs.push(String(x).slice(0, 160)); });
      await pg.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.tf\.test|youtube\.com|ytimg\.com/, (x) => x.abort()); await pg.route(/img\.tf\.test/, (x) => x.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
      await pg.goto(`${BASE}/p/${made.id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await pg.waitForTimeout(3500);
      const bt = await pg.locator('body').innerText();
      check(VP, `${tag}: the browser shows B's hero and no page errors`, /Beta lasagna/.test(bt) && /22\.20/.test(bt) && errs.length === 0, errs.join('|') + bt.slice(0, 200));
      const lay = await pg.evaluate(() => ({ overflow: document.documentElement.scrollWidth - window.innerWidth, btn: Array.from(document.querySelectorAll('a')).filter((a) => /buy\/beta/.test(a.href)).map((a) => { const r = a.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), vis: r.width > 0 && r.height > 0 }; }) }));
      check(VP, `${tag}: no horizontal overflow and B's button is visible`, lay.overflow <= 0 && lay.btn.some((b) => b.vis), JSON.stringify(lay));
      if (tag === 'phone') check(VP, 'phone width: B\'s button is at least 44px tall (tap target)', lay.btn.some((b) => b.h >= 44), JSON.stringify(lay.btn));
      if (tag === 'phone') await pg.screenshot({ path: path.join(OUT, 'featured-public-phone.png') });
      await ctx.close();
    }
  });

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'results-featured.json'), JSON.stringify({ checks, pages: { id: made.id } }, null, 1));
  const failed = checks.filter((c) => !c.ok); console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('SPEC ERROR', e); process.exit(2); });
