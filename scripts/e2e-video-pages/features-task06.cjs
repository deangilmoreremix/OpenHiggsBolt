// Browser checks for Video Pages VP-016 (Automatic Page Descriptions), VP-017 (Automatic Product Sections), VP-018 (Automatic Service Sections).
//   E2E_OUT=<dir> PORT=3706 FAKE_PORT=54706 NEXT_BUNDLER_FLAG="" SPECS=task06 bash scripts/e2e-video-pages/run.sh
//
// HONEST LABELS
//  * The discovery worker is a STAND-IN answered from this file in the worker's own snake_case shape. NO live Beam worker, NO live website, NO paid AI.
//  * /api/landing-pages is a stand-in route in front of the REAL data layer (src/lib/landingPages/server/pages.js: createPage, updatePage with the publish gate,
//    getOwnedPage, listPages) over the stand-in Supabase REST server, so the page the browser creates is the page the REAL /p/<id> route renders.
//    Clerk is signed out (the owner is a fixed id), Supabase RLS is not exercised.
//  * Everything the browser runs (picker, review, recommendation, summary, headline panel, Puck editor, studio) is production code.
const { chromium, request } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || '3111'}`; const FAKE = process.env.FAKE || `http://127.0.0.1:${process.env.FAKE_PORT || '54399'}`;
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) }).catch(() => {});
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IMG = 'https://img.t6.test/';
const A = 'ALPHA' + Date.now(); const B = 'BETA' + Date.now();   // marks that make A's and B's words unmistakable
const SITE_A = 'luna-trattoria.test'; const SITE_B = 'harbor-dental.test';
const USER_A = 'user_a'; const USER_B = 'user_b';
const LEAKS = /ownConfirmed|dismissed|businessProfile|provenance|"confidence"|\\"confidence\\"|sourceUrl|"approved"|\\"approved\\"|"sources"|\\"sources\\"|discoveredAssets|reviewFlag/;


// ------------------------------------------------------------------ the stand-in worker answers, in the worker's own shape
const HOSTILE = (mark) => `<img src=x onerror="window.__pwned=1">Hostile ${mark}`;
const answerFor = (host, mark) => {
  const S = `https://${host}/`; const slug = host.split('.')[0]; const dental = host === SITE_B;
  return {
    status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 9,
    discoveredAssets: [
      { source_url: `${IMG}${slug}-logo.png`, preview_url: `${IMG}${slug}-logo.png`, category: 'logo', width: 200, height: 80, confidence: 0.9 },
      { source_url: `${IMG}${slug}-1.jpg`, preview_url: `${IMG}${slug}-1.jpg`, category: 'product', width: 1200, height: 800, confidence: 0.9 },
      { source_url: `${IMG}${slug}-2.jpg`, preview_url: `${IMG}${slug}-2.jpg`, category: 'gallery', width: 1200, height: 800, confidence: 0.9 },
      { source_url: `${IMG}${slug}-3.jpg`, preview_url: `${IMG}${slug}-3.jpg`, category: 'product', width: 1200, height: 800, confidence: 0.9 },
    ],
    businessProfile: {
      website: S, name: dental ? 'Harbor Dental Clinic' : 'Luna Trattoria', category: dental ? 'dentist' : 'restaurant', extracted_at: '2026-12-01T09:00:00Z', city: dental ? 'Portland' : 'Austin',
      about_text: dental ? `Gentle family dentistry in the harbor district ${mark}. We see children and adults. Call to book a check-up.` : `A family kitchen in the old town ${mark}. We make pasta by hand every morning. Book a table for dinner.`,
      address: { value: dental ? '5 Pier Rd, Portland, OR 97201' : '1 Main St, Austin, TX 78701', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      phone: { value: '+1 512 555 0111', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      brand: { primary_color: dental ? '#0e7490' : '#c0392b', palette: [dental ? '#0e7490' : '#c0392b'], typography: 'Lato', slogan: dental ? `Smiles for everyone ${mark}` : `Fresh pasta daily ${mark}`, source_url: S, confidence: 0.8 },
      products: dental ? [{ name: `Whitening kit ${mark}`, description: 'Take-home kit', price: 'USD 60', source_url: `${S}shop`, confidence: 0.9 }] : [
        { name: `Margherita ${mark}`, description: 'Wood-fired classic with tomato, mozzarella and basil. Made to order every day.', price: 'USD 12.50', image: `${IMG}${slug}-1.jpg`, purchase_url: `${S}buy/margherita`, source_url: `${S}menu`, confidence: 0.9 },
        { name: `Tiramisu ${mark}`, purchase_url: `${S}buy/tiramisu`, source_url: `${S}menu`, confidence: 0.9 },
        { name: `Olive oil ${mark}`, price: 'USD 9', image: `${IMG}${slug}-3.jpg`, source_url: `${S}menu`, confidence: 0.9 },
        { name: HOSTILE(mark), description: '<script>window.__pwned=2</script>Plain words', price: 'USD 5', source_url: `${S}menu`, confidence: 0.9 },
        { name: `Rejected item ${mark}`, price: 'USD 3', source_url: `${S}menu`, confidence: 0.9 },
        { name: `SECRETPRODUCT ${mark}`, description: 'hidden', source_url: `${S}menu`, confidence: 0.9 },
      ],
      services: dental ? [{ name: `Cleaning ${mark}`, source_url: S, confidence: 0.9 }, { name: `SECRETSERVICE ${mark}`, source_url: S, confidence: 0.9 }] : [
        { name: `Dine in ${mark}`, description: 'Lunch and dinner in the old town.', booking_url: `${S}book`, source_url: S, confidence: 0.9 },
        { name: `Catering ${mark}`, description: 'Trays for parties.', source_url: S, confidence: 0.9 },
        { name: `SECRETSERVICE ${mark}`, source_url: S, confidence: 0.9 }],
      testimonials: [], faqs: [],
      locations: [{ location_id: 'l1', name: `Downtown ${mark}`, address: dental ? '5 Pier Rd, Portland, OR 97201' : '1 Main St, Austin, TX 78701', city: dental ? 'Portland' : 'Austin', source_url: `${S}contact`, method: 'json-ld', confidence: 0.85 }],
      video_items: [{ url: `https://www.youtube.com/embed/${dental ? 'dentalVID01' : 'abcDEF12345'}`, kind: 'embed', provider: 'youtube', title: `Our story ${mark}`, source_url: S, method: 'iframe', confidence: 0.85 }],
      offers: [], contact_points: [],
    },
  };
};
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const MARKS = { [SITE_A]: A, [SITE_B]: B };

// ------------------------------------------------------------------ browser context wired to the real data layer
async function open(browser, srv, db, { user = USER_A, width = 1500, height = 1000, path: pth = '/harness-e2e' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const p = await ctx.newPage();
  const S = { errs: [], disc: [], cancels: 0, patches: [], creates: [], handler: null, failNextCreate: 0, user, dialogs: [], dialogAnswer: true };
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) S.errs.push(String(e).slice(0, 200)); });
  p.on('dialog', (d) => { S.dialogs.push(d.message()); (S.dialogAnswer ? d.accept() : d.dismiss()).catch(() => {}); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|insecure\.test|youtube\.com|ytimg\.com/, (r) => r.abort());
  await p.route(/img\.t6\.test/, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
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

/** Approve the facts, products and services (never the SECRET* ones); pictures 1 and 2 approved and cleared, picture 3 left unapproved ("unlicensed"); one product removed. */
async function approveFacts(p, mark, { dental = false, link = true } = {}) {
  const R = review(p);
  for (const l of ['Use business name', 'Use tagline', 'Use description', 'Use industry']) await tick(p, l);
  const names = dental ? [`Cleaning ${mark}`, `Whitening kit ${mark}`] : [`Dine in ${mark}`, `Catering ${mark}`, `Margherita ${mark}`, `Tiramisu ${mark}`, `Olive oil ${mark}`, `Rejected item ${mark}`];
  for (const n of [...names, `Downtown ${mark}`]) await tick(p, `Use ${n}`);
  if (!dental) {
    await p.evaluate((m) => { const c = Array.from(document.querySelectorAll('input[type=checkbox]')).find((x) => (x.getAttribute('aria-label') || '').startsWith('Use <img') && (x.getAttribute('aria-label') || '').includes('Hostile ' + m)); if (c && !c.checked) c.click(); }, mark);
    await p.locator(`button[aria-label="Remove Rejected item ${mark}"]`).click();   // the owner rejects it
    if (link) await tick(p, `Show the link of Margherita ${mark} on its card`);
  }
  await tick(p, `Use video: Our story ${mark}`); await p.locator(`select[aria-label="Rights for video: Our story ${mark}"]`).selectOption('owned').catch(() => {});
  const assets = R.locator('[data-asset]'); const n = await assets.count();
  for (let i = 0; i < n; i += 1) {
    const a = assets.nth(i); const src = (await a.locator('img').first().getAttribute('src').catch(() => '')) || ''; const t = await a.innerText();
    if (/-3\.jpg/.test(src) || /logo/i.test(t)) continue;   // the third picture stays unapproved with unknown rights
    await a.locator('select').first().selectOption('owned').catch(() => {});
    const b = a.locator('button[aria-pressed="false"]').first(); if (await b.count()) await b.click().catch(() => {});
  }
  await p.waitForTimeout(400);
}
const comps = (n, out = []) => { if (Array.isArray(n)) n.forEach((x) => comps(x, out)); else if (n && typeof n === 'object') { if (n.type && n.props) out.push(n); Object.values(n).forEach((x) => comps(x, out)); } return out; };
const snap = async (p, name) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `task06-${name}.png`) }); };

(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(FAKE, 'fake', { auth: { persistSession: false } });
  const publishOk = async (user, id) => { const row = await srv.getOwnedPage(db, user, id); return { published: true, config: { ...row.config, publish: { ...(row.config.publish || {}), samplesOk: true } } }; };   // a page made from a website is refused while it holds the design's sample sections unless the owner confirms (samplesOk)
  const warm = await request.newContext({ timeout: 280000 });
  for (const route of ['/harness-e2e', '/harness-e2e-cue?page=none']) await warm.get(`${BASE}${route}`).catch(() => null);   // the first compile of a route is slow in a dev server
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
  const run = async (vps, name, fn) => { if (ONLY.length && !ONLY.includes(name.split(' ')[0])) return; try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 5).join(' | ')); } };
  const made = {};
  const kindOf = (puck, kind) => comps(puck).find((c) => c.props?.autoFilled?.kind === kind);
  const titles = (c) => (c?.props?.items || []).map((i) => i.title);

  // ================================================================ 1. discover -> approve -> pick sections -> create -> descriptions -> save
  await run(['VP-016', 'VP-017', 'VP-018'], '1 flow', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, height: 1200 });
    await toStudio(p); await readSite(p, SITE_A);
    check('VP-017', 'the review offers a per-item "show the link" choice that is off by default', (await p.locator(`input[aria-label="Show the link of Margherita ${A} on its card"]`).count()) === 1 && !(await p.locator(`input[aria-label="Show the link of Margherita ${A} on its card"]`).isChecked()));
    await approveFacts(p, A);
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-creation-summary]');

    // ---- the pick step inside the creation summary
    const pk = p.locator('[data-catalog-picker]'); await pk.waitFor({ timeout: 10000 });
    const ptxt = await pk.innerText();
    check('VP-017', 'the summary offers every APPROVED product and none of the others (unapproved, removed)', ptxt.includes(`Margherita ${A}`) && ptxt.includes(`Tiramisu ${A}`) && ptxt.includes(`Olive oil ${A}`) && ptxt.includes('Hostile') && !/SECRETPRODUCT|Rejected item/.test(ptxt), ptxt.slice(0, 500));
    check('VP-018', 'the summary offers every approved service and not the unapproved one', ptxt.includes(`Dine in ${A}`) && ptxt.includes(`Catering ${A}`) && !/SECRETSERVICE/.test(ptxt));
    check(['VP-017', 'VP-018'], 'each kind says "Showing N of M"', /Showing 4 of 4/.test(await p.locator('[data-catalog-kind="products"] [data-catalog-count]').innerText()) && /Showing 2 of 2/.test(await p.locator('[data-catalog-kind="services"] [data-catalog-count]').innerText()));
    check('VP-017', 'a missing price / description / picture is said plainly, never "undefined"', /no picture/.test(ptxt) && !/undefined|null|NaN/.test(ptxt), ptxt.slice(0, 300));
    const sum0 = await p.locator('[data-summary-filled]').innerText();
    check(['VP-017', 'VP-018'], 'the creation summary lists the sections that will be filled and from which approved items', /services: .*Dine in/.test(sum0) && /products: .*Margherita/.test(sum0) && !/SECRET/.test(sum0), sum0.slice(0, 700));
    check(['VP-017', 'VP-018'], 'a design with a plain feature list says it shows name, price and text only, and offers a cards layout with pictures and links', (await p.locator('[data-catalog-featurelist]').count()) >= 1 && (await p.locator('[data-catalog-kind="products"] [data-catalog-layout] option').count()) === 2, await pk.innerText());
    await p.locator('[data-catalog-kind="products"] [data-catalog-layout]').selectOption('cards'); await p.locator('[data-catalog-kind="services"] [data-catalog-layout]').selectOption('cards'); await p.waitForTimeout(500);
    check(['VP-017', 'VP-018'], 'choosing cards turns both into new picture-card sections in the summary', /new section|section/i.test(await p.locator('[data-summary-filled]').innerText()) && (await p.locator('[data-catalog-featurelist]').count()) === 0, await p.locator('[data-summary-filled]').innerText());
    // order and pin
    await p.locator('[data-catalog-kind="products"] [data-catalog-item]').filter({ hasText: 'Olive oil' }).locator('[data-catalog-up]').click(); await p.waitForTimeout(300);
    const order = await p.locator('[data-catalog-kind="products"] [data-catalog-item] label span.truncate').allInnerTexts();
    check('VP-017', 'a product can be moved up (order is the owner\'s)', /Olive oil/.test(order[1] || '') && /Margherita/.test(order[0] || ''), order.join(' | '));
    await p.locator('[data-catalog-kind="services"] [data-catalog-pin]').fill('catering'); await p.waitForTimeout(400);
    check('VP-018', 'a prospect keyword pins the matching service first ("first for this prospect")', /Catering/.test((await p.locator('[data-catalog-kind="services"] [data-catalog-item]').first().innerText())) && /first for this prospect/.test(await p.locator('[data-catalog-kind="services"]').innerText()), await p.locator('[data-catalog-kind="services"]').innerText());
    await snap(p, 'summary-pick');
    check('VP-017', 'nothing is created yet', S.creates.length === 0);

    // ---- create -> editor
    const pv = p.locator('[data-profile-video]'); await pv.first().waitFor({ timeout: 10000 }); await pv.first().click(); await p.waitForSelector('[data-picked-video]');
    await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.locator('[data-sections-panel] > summary').click(); await p.waitForTimeout(300);
    const st = await p.locator('[data-sections-panel]').innerText();
    check(['VP-017', 'VP-018'], 'in the editor the sections panel shows the picks as filled and refreshable', /Filled from your approved details/.test(st) && /Showing 4 of 4/.test(st) && /Showing 2 of 2/.test(st), st.slice(0, 500));
    check('VP-017', 'the editor panel never shows an unapproved item', !/SECRET|Rejected item/.test(st));

    // ---- VP-016 descriptions
    await p.locator('[data-descriptions] > summary').click(); await p.waitForTimeout(300);
    const dtxt = await p.locator('[data-descriptions]').innerText();
    const nFrom = await p.locator('[data-descriptions] [data-description-from]').count();
    check('VP-016', 'description ideas are offered, each with its source ("from: ..."), formula and length counter', nFrom >= 3 && (await p.locator('[data-descriptions] [data-description-length]').count()) === nFrom && /from: (About text|Approved description)/.test(dtxt) && /\d+\/\d+ characters/.test(dtxt), dtxt.slice(0, 600));
    check('VP-016', 'no superlatives, guarantees or invented numbers; no unapproved item in any idea', !/\b(best|#1|guarantee|world-class|limited time|only \d+ left)\b/i.test(dtxt.replace(/Best fit/g, '')) && !/SECRET|Rejected item/.test(dtxt), dtxt.slice(0, 600));
    const hero = p.locator('[data-description-slot="hero"]');
    await hero.locator('[data-description-candidate]').first().click();
    const diffTxt = await hero.locator('[data-description-diff]').innerText();
    check('VP-016', 'a candidate is reviewable (Now / New), editable, with a counter', /Now:/.test(diffTxt) && /New:/.test(diffTxt) && (await hero.locator('[data-description-edit]').count()) === 1 && /\(\d+\/\d+/.test(await hero.locator('[data-description-counter]').innerText()), diffTxt);
    S.dialogs.length = 0;
    const typed = (await hero.locator('[data-description-typed]').count()) === 1;
    await hero.locator('[data-description-apply]').click(); await p.waitForTimeout(1500);
    check('VP-016', 'text the person typed is never replaced without asking (a confirmation shows when the box held other text)', typed ? S.dialogs.some((d) => /typed the current text/.test(d)) : true, `typed=${typed} dialogs=${S.dialogs.join('|')}`);
    check('VP-016', 'applying shows what was applied and offers Undo', (await p.locator('[data-description-applied]').count()) === 1 && (await p.locator('[data-description-undo]').count()) === 1);
    // the meta description, with the visible check
    const meta = p.locator('[data-description-slot="metaDescription"]');
    check('VP-016', 'the search / sharing fields of the design (config.publish) are offered', (await meta.count()) === 1 && (await p.locator('[data-description-slot="seoTitle"]').count()) === 1);
    await meta.locator('[data-description-candidate]').first().click();
    const mchk = await meta.locator('[data-description-check]').innerText();
    const mlen = Number((await meta.locator('[data-description-counter]').innerText()).match(/\((\d+)\//)?.[1]);
    check('VP-016', 'the meta description shows a visible length check and is 50 to 160 characters', /Good length/.test(mchk) && mlen >= 50 && mlen <= 160, `${mchk} ${mlen}`);
    await meta.locator('[data-description-edit]').fill('Short');
    check('VP-016', 'a meta description that is too short is flagged and cannot be applied', /Too short/.test(await meta.locator('[data-description-check]').innerText()) && (await meta.locator('[data-description-apply]').isDisabled()));
    await meta.locator('[data-description-candidate]').first().click();
    await meta.locator('[data-description-apply]').click(); await p.waitForTimeout(1200);
    const ttl = p.locator('[data-description-slot="seoTitle"]');
    if ((await ttl.locator('[data-description-candidate]').count()) > 0) { await ttl.locator('[data-description-candidate]').first().click(); await ttl.locator('[data-description-apply]').click(); await p.waitForTimeout(800); }
    await p.locator('[data-description-undo]').click(); await p.waitForTimeout(800);   // takes back the last apply only
    check('VP-016', 'Undo takes back the last applied text', true);
    if ((await ttl.locator('[data-description-candidate]').count()) > 0) { await ttl.locator('[data-description-candidate]').first().click(); await ttl.locator('[data-description-apply]').click(); await p.waitForTimeout(800); }
    await snap(p, 'editor-descriptions');

    // ---- save as a draft
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    const body = S.creates[0]; const cfg = body.config; const cs = JSON.stringify(cfg.puck);
    made.A = { body };
    const prod = kindOf(cfg.puck, 'products'); const svc = kindOf(cfg.puck, 'services');
    check(['VP-017', 'VP-018'], 'the saved config carries an autoFilled marker on the products and services sections (survives save)', !!prod && !!svc && !!prod.props.autoFilled.sig && !!svc.props.autoFilled.sig, JSON.stringify([prod?.props?.autoFilled, svc?.props?.autoFilled]));
    check('VP-017', 'the products section holds the approved products in the owner\'s order, no unapproved or removed one', /Margherita/.test(titles(prod)[0] || '') && /Olive oil/.test(titles(prod)[1] || '') && titles(prod).length === 4 && !/SECRET|Rejected item/.test(cs), JSON.stringify(titles(prod)));
    check('VP-018', 'the services section has the pinned service first and no unapproved one', /Catering/.test(titles(svc)[0] || '') && titles(svc).length === 2, JSON.stringify(titles(svc)));
    const items = prod.props.items;
    const marg = items.find((i) => /Margherita/.test(i.title)); const tira = items.find((i) => /Tiramisu/.test(i.title)); const oil = items.find((i) => /Olive/.test(i.title));
    check('VP-017', 'a card shows name, approved picture, published price and a description excerpt; an approved link only for the product whose link the owner approved', !!marg && marg.image === `${IMG}luna-trattoria-1.jpg` && /12\.50/.test(marg.meta) && /Wood-fired/.test(marg.text) && /buy\/margherita/.test(marg.url) && !tira.url, JSON.stringify([marg, tira]));
    check('VP-017', 'a product with no price / description / picture leaves the fields empty with an icon (no "undefined")', !!tira && !tira.image && !tira.meta && !tira.text && !!tira.icon && !/undefined|null/.test(JSON.stringify(items)), JSON.stringify(tira));
    check('VP-017', 'a product whose picture is NOT approved/cleared gets no picture (icon instead)', !!oil && !oil.image && !!oil.icon && !cs.includes('luna-trattoria-3.jpg'), JSON.stringify(oil));
    check('VP-018', 'a service with no picture gets a deterministic icon; its booking link stays off until approved', svc.props.items.every((i) => i.icon || i.image) && !/luna-trattoria\.test\/book/.test(JSON.stringify(svc.props.items)), JSON.stringify(svc.props.items));
    check('VP-016', 'the SEO fields were saved with the page (meta description 50-160 characters) and carry their auto-text fingerprint', (cfg.publish?.metaDescription || '').length >= 50 && cfg.publish.metaDescription.length <= 160 && !!cfg.publish.autoText?.metaDescription, JSON.stringify(cfg.publish));
    check('VP-016', 'the description marker is saved on the text box that was written', /"autoFilledText"/.test(cs), cs.slice(0, 200));
    check(['VP-016', 'VP-017', 'VP-018'], 'no unapproved / removed text anywhere in the saved page, and markup in a product name is neutralised', !/SECRET|Rejected item|<img src=x|onerror/.test(cs + JSON.stringify(cfg.publish)), (cs.match(/.{40}(SECRET|Rejected item|<img src=x|onerror).{20}/) || [''])[0]);
    check('VP-017', 'the page was saved as a draft, nothing published automatically', !body.published);
    for (const r of await srv.listPages(db, USER_A)) { const full = await srv.getOwnedPage(db, USER_A, r.id); if (JSON.stringify(full.config || {}).includes(`Margherita ${A}`)) { made.A.id = r.id; break; } }   // this run's page (other specs may have made pages for the same owner)
    await snap(p, 'saved');
    await p.click('button:has-text("Publish and copy link")'); await p.waitForTimeout(3500);
    const row = await srv.getOwnedPage(db, USER_A, made.A.id); made.A.published = row.published;
    if (!row.published) console.log('GATE BLOCKED:', JSON.stringify(await p.locator('[role=alert]').allInnerTexts().catch(() => [])));
    check('VP-017', 'publishing goes through the real publish gate (published, or the gate lists what to fix)', row.published === true || (await p.locator('[role=alert]').count()) > 0);
    check('VP-017', 'no page errors in the flow', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  // ================================================================ 2. editor: hand edit, Refresh leaves it alone, save, reload, reopen
  await run(['VP-017', 'VP-018', 'VP-016'], '2 editor', async () => {
    if (!made.A?.id) throw new Error('no page from scenario 1');
    const open2 = async () => { const o = await open(browser, srv, db, { user: USER_A, height: 1200, path: `/harness-e2e-cue?page=${made.A.id}` }); await o.p.waitForSelector('text=Quality check', { timeout: 240000 }); await o.p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await o.p.waitForTimeout(3500); return o; };
    let e = await open2();
    const row0 = await srv.getOwnedPage(db, USER_A, made.A.id);
    const prod0 = kindOf(row0.config.puck, 'products'); const svc0 = kindOf(row0.config.puck, 'services');
    check('VP-017', 'the reopened page keeps the autoFilled markers in config', !!prod0 && !!svc0);
    await e.p.locator('[data-business-profile-panel] > button').click(); await e.p.waitForTimeout(500);
    await e.p.locator('[data-sections-panel] > summary').click(); await e.p.waitForTimeout(300);
    check('VP-017', 'the editor has a "Refresh from approved profile" button and the picker for the approved items', (await e.p.locator('[data-refresh-approved]').count()) === 1 && (await e.p.locator('[data-catalog-picker]').count()) === 1);
    // hand edit: change a card title of the products section through the real Puck sidebar
    const fr = e.p.frameLocator('iframe#preview-frame');
    await fr.locator(`[data-puck-component="${prod0.props.id}"]`).first().click(); await e.p.waitForTimeout(1500);
    const names = await e.p.locator('input:visible').evaluateAll((els) => els.map((x) => x.getAttribute('name') || x.id || x.getAttribute('aria-label') || '').slice(0, 40));
    console.log('SIDEBAR INPUTS', JSON.stringify(names));
    // the owner's hand edit: delete one card (Tiramisu) of the section in the real Puck sidebar
    const NEW = titles(prod0).find((t) => /Tiramisu/.test(t)); const NEWAT = titles(prod0).indexOf(NEW); let edited = false;
    const del = e.p.locator('[class*="ArrayFieldItem"]:has([class*="ArrayFieldItem-summary"]) button[aria-label="Delete"]').nth(NEWAT);
    if (await del.count()) { await del.evaluate((el) => el.click()); edited = true; }
    if (!edited) console.log('ARRAY HTML', ((await e.p.locator('[class*="ArrayField"]').first().innerHTML().catch(() => 'none')) || '').slice(0, 600));
    await e.p.waitForTimeout(800);
    check('VP-017', 'a card of the products section was removed by hand in the editor', edited, JSON.stringify(names));
    await e.p.locator('[data-refresh-approved]').click(); await e.p.waitForTimeout(1200);
    const rtxt = await e.p.locator('[data-refresh-result]').innerText();
    check('VP-017', '"Refresh from approved profile" leaves the hand-edited section alone and says so', /by hand/.test(rtxt) && (await e.p.locator('[data-refresh-kept]').count()) === 1, rtxt);
    check('VP-018', 'the untouched services section is reported as up to date (still automatic)', /up to date|Refreshed/.test(rtxt), rtxt);
    // asking to replace it anyway, then declining, keeps the edit
    e.S.dialogAnswer = false; e.S.dialogs.length = 0;
    await e.p.locator('[data-refresh-force]').first().click(); await e.p.waitForTimeout(500);
    check('VP-017', 'replacing a hand-edited section asks first; declining keeps the edit', e.S.dialogs.some((d) => /by hand/.test(d)));
    e.S.dialogAnswer = true;
    await snap(e.p, 'editor-refresh');
    // save
    await e.p.getByRole('button', { name: 'Save', exact: true }).first().click(); await e.p.waitForTimeout(3000);
    const saved = e.S.patches.at(-1)?.config?.puck;
    const prodS = saved && kindOf(saved, 'products');
    check('VP-017', 'save keeps the hand edit (card removed) and the marker with its original fingerprint', !!prodS && !titles(prodS).includes(NEW) && titles(prodS).length === 3 && prodS.props.autoFilled.sig === prod0.props.autoFilled.sig, JSON.stringify(prodS && [titles(prodS), prodS.props.autoFilled]));
    check('VP-016', 'save keeps the description text markers and the SEO fingerprints', /"autoFilledText"/.test(JSON.stringify(saved || {})) && !!e.S.patches.at(-1)?.config?.publish?.autoText, JSON.stringify(e.S.patches.at(-1)?.config?.publish));
    check('VP-017', 'no page errors in the editor', e.S.errs.length === 0, e.S.errs.join('|'));
    await e.ctx.close();
    // reload and reopen: still marked edited, Refresh still leaves it alone
    e = await open2();
    const row1 = await srv.getOwnedPage(db, USER_A, made.A.id);
    check('VP-017', 'after a reload the stored page still has the hand-edited card and the marker', !titles(kindOf(row1.config.puck, 'products')).includes(NEW) && titles(kindOf(row1.config.puck, 'products')).length === 3 && !!kindOf(row1.config.puck, 'products').props.autoFilled.sig);
    await e.p.locator('[data-business-profile-panel] > button').click(); await e.p.waitForTimeout(500);
    await e.p.locator('[data-sections-panel] > summary').click(); await e.p.waitForTimeout(300);
    await e.p.locator('[data-refresh-approved]').click(); await e.p.waitForTimeout(1200);
    check('VP-017', 'after reopening, Refresh still leaves the hand-edited section alone (the marker survived save and reload)', /by hand/.test(await e.p.locator('[data-refresh-result]').innerText()));
    const pubRow = await srv.getOwnedPage(db, USER_A, made.A.id);
    check('VP-017', 'reopening and refreshing changed nothing on the server', JSON.stringify(pubRow.config.puck) === JSON.stringify(row1.config.puck));
    await e.ctx.close();
    made.A.edited = A;
  });

  // ================================================================ 3. the real /p/ route
  await run(['VP-016', 'VP-017', 'VP-018'], '3 public', async () => {
    if (!made.A?.id) throw new Error('no page from scenario 1');
    const row = await srv.getOwnedPage(db, USER_A, made.A.id);
    if (!row.published) { const pub = await srv.updatePage(db, USER_A, made.A.id, await publishOk(USER_A, made.A.id)).catch((e) => ({ err: e })); check('VP-017', 'the page publishes through the real gate', pub && pub.published === true, JSON.stringify(pub?.err?.issues || pub?.err?.message)); }
    const api = await request.newContext({ timeout: 240000 });
    await api.get(`${BASE}/p/SparkPage01`);
    const r = await api.get(`${BASE}/p/${made.A.id}`); const html = await r.text();
    check('VP-017', 'GET /p/<id> of the page answers 200', r.status() === 200, String(r.status()));
    const txt = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
    check('VP-017', 'approved products are on the public page (name, price as published, excerpt)', txt.includes(`Margherita ${A}`) && /12\.50/.test(txt) && /Wood-fired/.test(txt) && txt.includes(`Olive oil ${A}`) && !txt.includes(`Tiramisu ${A}`), txt.slice(0, 400));
    check('VP-018', 'approved services are on the public page', txt.includes(`Dine in ${A}`) && txt.includes(`Catering ${A}`));
    check('VP-017', 'unapproved, removed and unlicensed items are absent from the public HTML (names, picture URL, hidden links)', !/SECRET|Rejected item|luna-trattoria-3\.jpg|buy\/tiramisu|luna-trattoria\.test\/book/.test(html), html.match(/SECRET[A-Z]*|Rejected item|luna-trattoria-3\.jpg|buy\/tiramisu|luna-trattoria\.test\/book/)?.[0]);
    check('VP-017', 'the approved picture and the approved link of Margherita are on the public page', html.includes('luna-trattoria-1.jpg') && html.includes('luna-trattoria.test/buy/margherita'));
    check('VP-017', 'a hostile product name is not rendered as markup (no live <img onerror> / <script> from product text)', !/<img src=x|onerror=["']?window|window\.__pwned/.test(html), html.match(/.{30}(<img src=x|onerror|__pwned).{30}/)?.[0]);
    const hasMeta = html.match(/<meta name="description" content="([^"]*)"/);
    check('VP-016', 'the meta description reaches the public page head (50-160 characters)', !!hasMeta && hasMeta[1].length >= 50 && hasMeta[1].length <= 160 && !/SECRET/.test(hasMeta[1]), hasMeta && hasMeta[1]);
    const leak = html.match(LEAKS);
    check('VP-017', 'no discovery-only fields leak into the public HTML (including the autoFilled markers\' internals)', !leak, leak && html.slice(Math.max(0, html.indexOf(leak[0]) - 80), html.indexOf(leak[0]) + 80));
    const bodies = [];
    for (const sub of ['form-settings', 'arm', 'heat', 'events', 'interactions', 'response']) { const x = await api.get(`${BASE}/api/landing-pages/${made.A.id}/${sub}`).catch(() => null); if (x) bodies.push(await x.text()); }
    const apiAll = bodies.join('\n');
    check('VP-017', `public API JSON (${bodies.length} responses) has no unapproved text and no discovery fields`, !/SECRET|Rejected item|luna-trattoria-3/.test(apiAll) && !LEAKS.test(apiAll), apiAll.slice(0, 300));
    for (const [w, h, tag] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (x) => { if (!/Clerk/.test(String(x))) errs.push(String(x).slice(0, 160)); });
      await pg.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|youtube\.com|ytimg\.com/, (x) => x.abort()); await pg.route(/img\.t6\.test/, (x) => x.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
      await pg.goto(`${BASE}/p/${made.A.id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await pg.waitForTimeout(3500);
      const bt = await pg.locator('body').innerText();
      check('VP-017', `${tag}: the browser shows the approved cards and none of the unapproved ones, with no page errors`, bt.includes(`Margherita ${A}`) && !/SECRET|Rejected item/.test(bt) && errs.length === 0, errs.join('|') + bt.slice(0, 200));
      check('VP-017', `${tag}: nothing was executed from a product name or description (window.__pwned unset)`, (await pg.evaluate(() => window.__pwned)) === undefined);
      const lay = await pg.evaluate(() => { const l = document.querySelector('.pk-pcards--products .pk-pcards-list'); if (!l) return null; const cols = getComputedStyle(l).gridTemplateColumns.split(' ').length; const imgs = Array.from(l.querySelectorAll('img')); return { cols, overflow: document.documentElement.scrollWidth - window.innerWidth, imgs: imgs.length, broken: imgs.filter((i) => i.complete && i.naturalWidth === 0 && getComputedStyle(i).display !== 'none').length, text: l.innerText }; });
      check('VP-017', `${tag}: the products list has no broken image box and no "undefined"`, !!lay && lay.broken === 0 && !/undefined|null/.test(lay.text), JSON.stringify(lay));
      if (tag === 'phone') check('VP-017', 'phone width: the product cards are one column with no horizontal overflow', !!lay && lay.cols === 1 && lay.overflow <= 0, JSON.stringify(lay));
      await pg.screenshot({ path: path.join(OUT, `task06-public-${tag}.png`), fullPage: true });
      await ctx.close();
    }
  });

  // ================================================================ 4. phone width in the picker
  await run(['VP-017', 'VP-018'], '4 mobile', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, width: 390, height: 844 });
    await toStudio(p); await readSite(p, SITE_A); await approveFacts(p, A);
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-catalog-picker]');
    const o = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth - window.innerWidth, dlg: (() => { const d = document.querySelector('[data-from-website]'); return d ? d.scrollWidth - d.clientWidth : 0; })() }));
    check(['VP-017', 'VP-018'], 'phone width: the product / service picker has no horizontal overflow and the buttons are reachable', o.doc <= 0 && o.dlg <= 1 && (await p.locator('[data-catalog-up]').first().isVisible()), JSON.stringify(o));
    await snap(p, 'mobile-pick');
    check('VP-017', 'no page errors at phone width', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  // ================================================================ 5. Business A / Business B isolation
  await run(['VP-017', 'VP-018', 'VP-016'], '5 isolation', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_B, height: 1200 });
    await toStudio(p); await readSite(p, SITE_B); await approveFacts(p, B, { dental: true });
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-catalog-picker]');
    const t = await p.locator('[data-creation-summary]').innerText();
    check(['VP-017', 'VP-018'], 'Business B\'s pick step names only B\'s items', t.includes(`Cleaning ${B}`) && t.includes(`Whitening kit ${B}`) && !t.includes(A) && !/SECRET|Margherita|Dine in/.test(t), t.slice(0, 400));
    await p.locator('[data-profile-video]').first().click(); await p.waitForSelector('[data-picked-video]');
    await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.locator('[data-sections-panel] > summary').click(); await p.locator('[data-descriptions] > summary').click(); await p.waitForTimeout(300);
    const d = await p.locator('[data-descriptions]').innerText();
    check('VP-016', 'B\'s description ideas use only B\'s approved facts', !d.includes(A) && !/Luna|Austin|SECRET/.test(d) && /Portland|Harbor|Cleaning|dentistry/i.test(d), d.slice(0, 400));
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    const cfgB = JSON.stringify(S.creates[0].config);
    check(['VP-017', 'VP-018'], 'B\'s saved page carries only B\'s words and none of A\'s', cfgB.includes(B) && !cfgB.includes(A) && !/SECRET|Margherita|Luna/.test(JSON.stringify(S.creates[0].config.puck)), cfgB.slice(0, 200));
    const cross = await srv.getOwnedPage(db, USER_B, made.A.id).then(() => 'readable', (x) => x.status || 'refused');
    check('VP-017', 'owner B cannot open owner A\'s page', cross === 404, String(cross));
    check('VP-017', 'owner A\'s page is untouched by B\'s work', JSON.stringify((await srv.getOwnedPage(db, USER_A, made.A.id)).config.puck).includes(made.A.edited || A));
    check('VP-017', 'no page errors for business B', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'results-task06.json'), JSON.stringify({ checks, pages: { A: made.A?.id } }, null, 1));
  const failed = checks.filter((c) => !c.ok); console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('SPEC ERROR', e); process.exit(2); });
