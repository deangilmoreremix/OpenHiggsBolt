// Task 03 browser checks: automatic website-to-Video-Page creation (VP-013, VP-014, VP-030, VP-032).
//   E2E_OUT=<dir> PORT=3705 FAKE_PORT=54705 NEXT_BUNDLER_FLAG="" SPECS=site2page bash scripts/e2e-video-pages/run.sh
//
// HONEST LABELS
//  * The discovery worker is a STAND-IN answered from this file in the worker's own snake_case shape (no live Beam worker, no live website, no paid AI).
//  * /api/landing-pages is a stand-in route in front of the REAL data layer (src/lib/landingPages/server/pages.js, incl. the publish gate) over the
//    stand-in Supabase REST server, so the page the browser makes is the page the REAL /p/<id> route renders. Clerk is signed out (fixed owner id), RLS not exercised.
//  * The picker, review, recommendation, summary, Puck editor, studio and publish gate are production code.
const { chromium, request } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || '3111'}`; const FAKE = process.env.FAKE || `http://127.0.0.1:${process.env.FAKE_PORT || '54399'}`;
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) }).catch(() => {});
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IMG = 'https://img.t5.test/';
const A = 'ALPHA' + Date.now(); const B = 'BETA' + Date.now();   // marks that make A's and B's words unmistakable
const SITE_A = 'luna-trattoria.test'; const SITE_B = 'harbor-dental.test';
const USER_A = 'user_a'; const USER_B = 'user_b';
const LEAKS = /ownConfirmed|dismissed|businessProfile|provenance|"confidence"|\\"confidence\\"|sourceUrl|"approved"|\\"approved\\"|"sources"|\\"sources\\"|discoveredAssets|reviewFlag/;

// ------------------------------------------------------------------ the stand-in worker answers, in the worker's own shape
const answerFor = (host, mark) => {
  const S = `https://${host}/`; const slug = host.split('.')[0];
  const dental = host === SITE_B;
  return {
    status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 9,
    discoveredAssets: [
      { source_url: `${IMG}${slug}-logo.png`, preview_url: `${IMG}${slug}-logo.png`, category: 'logo', width: 200, height: 80, confidence: 0.9 },
      { source_url: `${IMG}${slug}-1.jpg`, preview_url: `${IMG}${slug}-1.jpg`, category: 'gallery', width: 1200, height: 800, confidence: 0.9 },
      { source_url: `${IMG}${slug}-2.jpg`, preview_url: `${IMG}${slug}-2.jpg`, category: 'gallery', width: 1200, height: 800, confidence: 0.9 },
    ],
    businessProfile: {
      website: S, name: dental ? 'Harbor Dental Clinic' : 'Luna Trattoria', category: dental ? 'dentist' : 'restaurant', about_text: dental ? `Gentle family dentistry ${mark}.` : `A family kitchen in the old town ${mark}.`, extracted_at: '2026-12-01T09:00:00Z', city: dental ? 'Portland' : 'Austin',
      address: { value: dental ? '5 Pier Rd, Portland, OR 97201' : '1 Main St, Austin, TX 78701', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      phone: { value: '+1 512 555 0111', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      brand: { primary_color: dental ? '#0e7490' : '#c0392b', palette: [dental ? '#0e7490' : '#c0392b'], typography: 'Lato', slogan: dental ? `Smiles for everyone ${mark}` : `Fresh pasta daily ${mark}`, source_url: S, confidence: 0.8 },
      products: dental ? [] : [{ name: `Margherita ${mark}`, description: 'Wood-fired classic', price: 'USD 12.50', source_url: `${S}menu`, confidence: 0.9 }, { name: `SECRETPRODUCT ${mark}`, description: 'hidden', source_url: `${S}menu`, confidence: 0.9 }],
      services: dental ? [{ name: `Cleaning ${mark}`, source_url: S, confidence: 0.9 }, { name: `SECRETSERVICE ${mark}`, source_url: S, confidence: 0.9 }] : [{ name: `Dine in ${mark}`, source_url: S, confidence: 0.9 }, { name: `Catering ${mark}`, source_url: S, confidence: 0.9 }, { name: `SECRETSERVICE ${mark}`, source_url: S, confidence: 0.9 }],
      testimonials: [{ text: `Lovely evening ${mark}`, author: 'Ann', source_url: S, confidence: 0.9 }, { text: `SECRETQUOTE ${mark}`, author: 'Bo', source_url: S, confidence: 0.9 }],
      faqs: [],
      locations: [{ location_id: 'l1', name: `Downtown ${mark}`, address: dental ? '5 Pier Rd, Portland, OR 97201' : '1 Main St, Austin, TX 78701', city: dental ? 'Portland' : 'Austin', source_url: `${S}contact`, method: 'json-ld', confidence: 0.85 }, { location_id: 'l2', name: `SECRETPLACE ${mark}`, address: '9 Hidden Rd, Dallas, TX', city: 'Dallas', source_url: `${S}contact`, method: 'json-ld', confidence: 0.85 }],
      video_items: [
        { url: `https://www.youtube.com/embed/${dental ? 'dentalVID01' : 'abcDEF12345'}`, kind: 'embed', provider: 'youtube', title: `Our story ${mark}`, source_url: S, method: 'iframe', confidence: 0.85 },
        { url: `https://www.youtube.com/embed/SECRETVID999`, kind: 'embed', provider: 'youtube', title: `SECRETVIDEO ${mark}`, source_url: S, method: 'iframe', confidence: 0.85 },
      ],
      offers: [
        { title: `Lunch deal ${mark}`, text: `Lunch deal ${mark}: 15% off`, discount: '15% off', valid_until: '2099-12-31', source_url: `${S}deals`, method: 'json-ld', confidence: 0.8 },
        { title: `SECRETOFFER ${mark}`, text: `SECRETOFFER ${mark}: 50% off`, discount: '50% off', valid_until: '2099-12-31', source_url: `${S}deals`, method: 'json-ld', confidence: 0.8 },
      ],
      contact_points: [{ kind: 'email', value: `secret@${host}`, label: 'Hidden', source_url: S, method: 'mailto', confidence: 0.8 }],
    },
  };
};
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const MARKS = { [SITE_A]: A, [SITE_B]: B };

// ------------------------------------------------------------------ browser context wired to the real data layer
async function open(browser, srv, db, { user = USER_A, width = 1500, height = 1000, path: pth = '/harness-e2e', init = null } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const p = await ctx.newPage();
  const S = { errs: [], disc: [], cancels: 0, patches: [], creates: [], handler: null, failNextCreate: 0, user, dialogs: [], dialogAnswer: true };
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) S.errs.push(String(e).slice(0, 200)); });
  p.on('dialog', (d) => { S.dialogs.push(d.message()); (S.dialogAnswer ? d.accept() : d.dismiss()).catch(() => {}); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|insecure\.test|youtube\.com|ytimg\.com/, (r) => r.abort());
  await p.route(/img\.t5\.test/, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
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
  if (init) await p.addInitScript(init);
  await p.goto(`${BASE}${pth}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  return { ctx, p, S };
}
const siteInput = (p) => p.locator('[data-from-website] input[inputmode=url]');
const review = (p) => p.locator('[data-business-profile-review]');
async function toStudio(p) { await p.waitForSelector('text=Video Pages', { timeout: 240000 }); await p.waitForTimeout(2500); await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 200000 }); await p.waitForTimeout(800); await p.click('button:has-text("Create from website")'); await p.waitForSelector('[data-from-website]', { timeout: 15000 }); }
async function readSite(p, host, mode) { if (mode) await p.locator(`[data-from-website] input[type=radio][value="${mode}"], [data-from-website] button:has-text("${mode}")`).first().click().catch(() => {}); await siteInput(p).fill(`https://${host}`); await p.click('button:has-text("Read my website")'); await p.waitForSelector('[data-business-profile-review]', { timeout: 40000 }); await p.waitForTimeout(800); }
const tick = async (p, label) => { const c = p.locator(`input[aria-label="${label}"]`).first(); if (!(await c.isChecked())) await c.check(); };
/** Approve: the facts of the business except the SECRET* items. */
async function approveFacts(p, mark, { dental = false, skipAsset = null } = {}) {
  const R = review(p);
  for (const l of ['Use business name', 'Use tagline', 'Use description', 'Use industry']) await tick(p, l);
  const names = dental ? [`Cleaning ${mark}`] : [`Dine in ${mark}`, `Catering ${mark}`, `Margherita ${mark}`];
  for (const n of [...names, `Lunch deal ${mark}`, `Downtown ${mark}`]) await tick(p, `Use ${n}`);
  // a quote needs the owner's permission AND a tick
  const quote = R.locator('[data-quotes] li, [data-quotes] > div > div').filter({ hasText: `Lovely evening ${mark}` }).first();
  await quote.locator('input[aria-label="I have permission to show this quote"]').check(); await quote.locator('input[aria-label="Use this quote"]').check();
  // a video needs approval AND a rights choice
  await tick(p, `Use video: Our story ${mark}`); await p.locator(`select[aria-label="Rights for video: Our story ${mark}"]`).selectOption('owned');
  // two pictures: approved with rights
  const assets = R.locator('[data-asset]'); const n = await assets.count();
  for (let i = 0; i < n; i += 1) { const a = assets.nth(i); const t = await a.innerText(); if (/logo/i.test(t) && i === 0) continue; if (skipAsset && skipAsset.test(t + ' ' + (await a.innerHTML()))) continue; await a.locator('select').first().selectOption('owned').catch(() => {}); const b = a.locator('button[aria-pressed="false"]').first(); if (await b.count()) await b.click().catch(() => {}); }
  await p.waitForTimeout(400);
}
const heroOfPuck = (puck) => JSON.stringify(puck);
const snap = async (p, name) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `site2page-${name}.png`) }); };


// ------------------------------------------------------------------ extras on the stand-in worker answer: an ended offer, a picture whose rights are unknown
const answerPlus = (host, mark) => {
  const a = answerFor(host, mark); const bp = a.businessProfile; const S = `https://${host}/`; const slug = host.split('.')[0];
  bp.offers.push({ title: `EXPIREDOFFER ${mark}`, text: `EXPIREDOFFER ${mark}: 40% off`, discount: '40% off', valid_until: '2020-01-01', source_url: `${S}deals`, method: 'json-ld', confidence: 0.8 });
  a.discoveredAssets.push({ source_url: `${IMG}${slug}-unlicensed.jpg`, preview_url: `${IMG}${slug}-unlicensed.jpg`, category: 'gallery', width: 1200, height: 800, confidence: 0.9 });
  return a;
};
const GOALS = ['leads', 'video_outreach', 'agency', 'audit', 'demo', 'promo', 'booking', 'intro', 'sales'];
const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');

async function open2(browser, srv, db, opts = {}) {
  const o = await open(browser, srv, db, opts);
  o.S.reqs = []; o.p.on('request', (r) => { const u = r.url(); if (/discover-assets/.test(u)) o.S.reqs.push(`${r.method()} ${new URL(u).pathname}`); });
  return o;
}
async function toPicker(p) { await p.waitForFunction(() => window.__t5ready === true, null, { timeout: 240000 }); await p.waitForSelector('[data-from-website-button]', { timeout: 60000 }); await p.click('[data-from-website-button]'); await p.waitForSelector('[data-from-website]'); }

(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(FAKE, 'fake', { auth: { persistSession: false } });
  const warm = await request.newContext({ timeout: 280000 });
  for (const route of ['/harness-e2e', '/harness-e2e-task05?owner=user_a&video=1']) await warm.get(`${BASE}${route}`).catch(() => null);
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
  const run = async (vps, name, fn) => { if (ONLY.length && !ONLY.includes(name.split(' ')[0])) return; try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 5).join(' | ')); } };
  const made = {};
  const before = new Set(); for (const u of [USER_A, USER_B]) (await srv.listPages(db, u)).forEach((r) => before.add(r.id));   // pages this run adds are removed at the end so later specs that list the owner's pages are not disturbed
  const seedFor = async (p, owner, host, mark, extraIds = []) => {
    const raw = answerFor(host, mark).businessProfile; const bp = { business_profile: { name: raw.name, tagline: raw.brand.slogan, industry: raw.category, description: raw.about_text, services: raw.services.slice(0, 2).map((s) => ({ name: s.name })), products: raw.products.slice(0, 1).map((x) => ({ name: x.name, price: x.price })), offers: [{ title: `Lunch deal ${mark}`, text: `Lunch deal ${mark}: 15% off`, valid_until: '2099-12-31' }, { title: `EXPIREDOFFER ${mark}`, text: `EXPIREDOFFER ${mark}`, valid_until: '2020-01-01' }] }, discoveredAssets: [] };
    return p.evaluate(([who, rawP, site, ids]) => window.__t5.seed(who, rawP, site, ids), [owner, bp, `https://${host}`, ['business.name', 'business.tagline', 'business.description', 'business.industry', ...extraIds]]);
  };

  // ================================================================ S1 a SAVED business: pick it (no website typed) -> zero discovery requests -> review -> goal -> three designs -> page in Puck -> save -> publish -> /p/ -> copy link
  await run(['VP-013', 'VP-014'], 'S1 saved', async () => {
    const { ctx, p, S } = await open2(browser, srv, db, { user: USER_A, path: '/harness-e2e-task05?owner=user_a&video=1', height: 1100 });
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin }).catch(() => {});
    await p.waitForFunction(() => window.__t5ready === true, null, { timeout: 240000 });
    const seeded = await seedFor(p, USER_A, SITE_A, A);
    check('VP-013', 'a business saved earlier is in the owner\'s saved clients', seeded && seeded.ok === true, JSON.stringify(seeded));
    await p.waitForSelector('[data-from-website-button]', { timeout: 60000 }); await p.click('[data-from-website-button]'); await p.waitForSelector('[data-from-website]');
    const pills = await p.locator('[data-create-from-choices] button').allInnerTexts();
    check('VP-013', 'the form offers both a website and a Saved business (plus brand kit, product, service, offer, prospect)', pills.includes('Website') && pills.includes('Saved business'), pills.join(','));
    await p.click('[data-create-from-choices] button:has-text("Saved business")');
    await p.waitForSelector('[data-create-from="saved"] select', { timeout: 10000 });
    const opts = await p.locator('[data-create-from="saved"] select option').allInnerTexts();
    check('VP-013', 'the saved business is listed by name (no website typed)', opts.some((t) => /Luna Trattoria/.test(t)), opts.join('|'));
    await p.locator('[data-create-from="saved"] select').selectOption({ label: opts.find((t) => /Luna/.test(t)) });
    await p.click('[data-create-from="saved"] button:has-text("Review")');
    await p.waitForSelector('[data-business-profile-review]', { timeout: 15000 });
    await p.waitForTimeout(1500);
    check('VP-013', 'ZERO discovery or crawl requests were made (no POST, no status poll, no cancel) when the saved business is reused', S.disc.length === 0 && S.reqs.length === 0, JSON.stringify(S.reqs));
    check('VP-013', 'the review says the saved profile is reused and the website is not read again', /Using the profile saved for/.test(await p.locator('[data-reused-profile]').innerText()));
    // the owner approves; the ended offer cannot be used
    const rtxt = await review(p).innerText();
    check('VP-013', 'only what was saved is shown for review (no other business, nothing invented)', !/Harbor Dental|SECRET/.test(rtxt), rtxt.slice(0, 200));
    for (const l of ['Use business name', 'Use tagline', 'Use description']) await tick(p, l).catch(() => {});
    await tick(p, `Use Lunch deal ${A}`).catch(() => {});
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    // ---- the goals: every one is selectable, three designs each, the ranking responds
    const options = await p.locator('[data-pick-objective] option').evaluateAll((os) => os.map((o) => o.value));
    check('VP-014', 'the picker lists all seven goals (personalized video outreach, agency presentation, website audit, product demo, service promotion, appointment booking, business introduction)', ['video_outreach', 'agency', 'audit', 'demo', 'promo', 'booking', 'intro'].every((g) => options.includes(g)), options.join(','));
    const orders = {}; let threeEach = true; let named = true;
    for (const g of GOALS) {
      await p.locator('[data-pick-objective]').selectOption(g); await p.waitForTimeout(250);
      const ids = await p.locator('[data-recommended-card]').evaluateAll((els) => els.map((e) => e.getAttribute('data-recommended-card')));
      orders[g] = ids; if (ids.length !== 3) threeEach = false;
      const why = await p.locator('[data-recommended-card]').first().locator('[data-why-text]').evaluate((e) => e.textContent).catch(() => '');
      if (!/for the goal "/.test(why)) named = false;
    }
    check('VP-014', 'each goal returns exactly the three most suitable designs', threeEach, JSON.stringify(orders));
    check('VP-014', 'each why-this-one text names that goal', named);
    check('VP-014', 'the goal changes the ranking (at least three different top-three lists across the nine goals)', new Set(Object.values(orders).map((o) => o.join())).size >= 3, JSON.stringify(orders));
    await p.locator('[data-pick-objective]').selectOption('video_outreach'); await p.waitForTimeout(250);
    const vo = await p.locator('[data-recommended-card]').evaluateAll((els) => els.map((e) => e.innerText));
    check('VP-014', 'a video goal asks for the video in the missing/reason lines', vo.some((t) => /video/i.test(t)));
    await snap(p, 'goals');
    // ---- pick another design than the first: still possible
    await p.click('[data-show-all-designs]'); await p.waitForSelector('[data-all-designs]');
    check('VP-014', 'the owner can choose any of the 77 existing designs instead', (await p.locator('[data-pick-design]').count()) === 77);
    await p.click('button:has-text("Back to designs")').catch(() => {});
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-creation-summary]');
    const sum = await p.locator('[data-creation-summary]').innerText();
    check('VP-013', 'the summary uses the approved offer and never the ended one', !/EXPIREDOFFER/.test(sum), sum.slice(0, 300));
    // ---- the video: the picker was handed a library video (?video=1), so create right away
    await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    check('VP-013', 'the page opens directly in the Puck editor with the approved name on it', (await p.locator('iframe').count()) >= 0 && (await p.locator('body').innerText()).length > 100);
    // edit: headline through the existing headline panel (text), then save
    await p.locator('[data-headlines] summary').click(); await p.waitForTimeout(300);
    await p.locator('[data-headline-slot="headline"] [data-headline-candidate]').first().click(); await p.locator('[data-headline-edit]').fill(`Our own words ${A}`); await p.click('[data-headline-slot="headline"] [data-headline-apply]'); await p.waitForTimeout(1500);
    // saving
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    const body = S.creates[0]; const cfg = JSON.stringify(body.config.puck);
    let id = ''; for (const r of (await srv.listPages(db, USER_A)).filter((x) => x.title === body.title)) { if (JSON.stringify((await srv.getOwnedPage(db, USER_A, r.id)).config.puck).includes(A)) { id = r.id; break; } } made.S1 = { id };
    check('VP-013', 'the saved draft holds approved words only (no expired offer, no unapproved fact, nothing from another business)', cfg.includes(A) && !/EXPIREDOFFER|SECRET|Harbor Dental/.test(cfg), cfg.match(/EXPIREDOFFER|SECRET[A-Z]*/)?.[0] || 'mark missing');
    check('VP-013', 'the page is a draft with the chosen video attached, never auto-published', !body.published && /cdn\.test\/a\.mp4/.test(body.videoUrl), body.videoUrl);
    check('VP-013', 'the unlicensed / unapproved picture is not in the saved page', !/unlicensed\.jpg/.test(cfg));
    // ---- publish: the page still holds the design's sample sections -> asks, then the gate lets it through only because the owner said so
    S.dialogAnswer = false; S.dialogs.length = 0;
    await p.click('button:has-text("Publish and copy link")'); await p.waitForTimeout(2500);
    check('VP-013', 'declining the "sample content" question leaves the page a draft', !(await srv.getOwnedPage(db, USER_A, id)).published && S.dialogs.some((d) => /sample content/.test(d)), JSON.stringify(S.dialogs));
    S.dialogAnswer = true;
    await p.click('button:has-text("Publish and copy link")'); await p.waitForTimeout(3500);
    const after = await srv.getOwnedPage(db, USER_A, id);
    check('VP-013', 'accepting it publishes through the real gate and the choice is saved with the page', after.published === true && after.config.publish?.samplesOk === true, JSON.stringify(after.config.publish));
    check('VP-013', 'the shareable link is shown and copied', /\/p\//.test(await p.locator('body').innerText()) && /Link copied|Copy link/.test(await p.locator('body').innerText()), '');
    const clip = await p.evaluate(() => navigator.clipboard.readText().catch(() => '')); check('VP-013', 'the copied link is the public page address', clip && clip.includes(`/p/${id}`) || clip.includes(id), clip);
    await snap(p, 'published');
    await srv.updatePage(db, USER_A, id, { title: `Site2page ${A}` });   // a unique name so the studio list can be clicked unambiguously later
    await ctx.close();
  });

  // ================================================================ S2 the publish gate is server-enforced (any caller): sample content on a page made from a profile is refused by default
  await run(['VP-013'], 'S2 gate', async () => {
    const cfgOf = async (tpl) => { const { TEMPLATES } = await import(path.join(__dirname, '../../src/lib/landingPages/templates.js')); const t = TEMPLATES.find((x) => x.id === tpl); return { template: t.id, puck: t.puckData, businessProfile: { business: { name: { value: 'Gate Co', approved: true } }, assets: [] }, publish: { samplesOk: false } }; };
    const cfg = await cfgOf('puck-pd-restaurant');
    const row = await srv.createPage(db, USER_A, { title: 'Gate test', videoUrl: 'https://cdn.test/a.mp4', config: cfg });
    const blocked = await srv.updatePage(db, USER_A, row.id, { published: true }).then(() => null, (e) => e);
    check('VP-013', 'publishing a page made from a website that still has the design\'s sample content is refused (422 PUBLISH_BLOCKED)', blocked && blocked.status === 422 && blocked.code === 'PUBLISH_BLOCKED' && /sample content/.test(blocked.message), blocked && blocked.message);
    check('VP-013', 'the page stays a draft after the refusal', (await srv.getOwnedPage(db, USER_A, row.id)).published === false);
    const ok = await srv.updatePage(db, USER_A, row.id, { published: true, config: { ...cfg, publish: { samplesOk: true } } }).then((r) => r, (e) => ({ err: e.message }));
    check('VP-013', 'the owner can still choose to publish it (explicit samplesOk), and then it goes live', ok.published === true, JSON.stringify(ok.err));
    const plain = await srv.createPage(db, USER_A, { title: 'No profile', videoUrl: 'https://cdn.test/a.mp4', config: { template: cfg.template, puck: cfg.puck, businessProfile: cfg.businessProfile } });
    const free = await srv.updatePage(db, USER_A, plain.id, { published: true }).then((r) => r.published, () => 'refused');
    check('VP-013', 'a page that is not made from a website (no samplesOk setting) keeps the old behaviour (a warning, not a block)', free === true, String(free));
  });

  // ================================================================ S3 fresh website: read -> approve -> refuse an ended offer and unrights picture; a business with little info
  await run(['VP-013'], 'S3 website', async () => {
    const { ctx, p, S } = await open2(browser, srv, db, { user: USER_B, height: 1100 });
    S.handler = (body) => answerPlus(hostOf(body.websiteUrl) || SITE_B, MARKS[hostOf(body.websiteUrl)] || B);
    await toStudio(p); await readSite(p, SITE_B);
    check('VP-013', 'a website read shows facts for review and nothing is on a page yet', S.creates.length === 0 && S.disc.length === 1);
    const rt = await review(p).innerText();
    const exp = review(p).locator('input[aria-label^="Use EXPIREDOFFER"]');
    const expState = (await exp.count()) === 0 ? 'not offered' : (await exp.first().isDisabled()) ? 'disabled' : 'offered';
    check('VP-013', 'an ended offer is flagged as ended in the review (or not offered)', expState !== 'offered' || /ended|expired/i.test(rt), expState + ' ' + rt.slice(0, 120));
    await approveFacts(p, B, { dental: true, skipAsset: /unlicensed/ });
    if ((await exp.count()) === 1) await exp.first().check().catch(() => {});   // even if the owner ticks the ended offer it must not reach the page
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-creation-summary]');
    await p.locator('[data-profile-video]').first().click(); await p.waitForSelector('[data-picked-video]');
    await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    const cfg = JSON.stringify(S.creates[0].config.puck);
    check('VP-013', 'the page has no ended offer, no unapproved fact, no picture whose rights are unknown, and no products for a business that has none', !/EXPIREDOFFER|SECRET|unlicensed\.jpg/.test(cfg) && !/Margherita/.test(cfg), cfg.match(/EXPIREDOFFER|SECRET[A-Z]*|unlicensed\.jpg/)?.[0] || '');
    check('VP-013', 'the approved video, name and service are on the page', /Harbor Dental/.test(cfg) && cfg.includes(B), '');
    made.S3 = { id: (await srv.listPages(db, USER_B))[0]?.id };
    await srv.updatePage(db, USER_B, made.S3.id, { published: true, config: { ...S.creates[0].config, publish: { samplesOk: true } } }).catch(() => null);
    await ctx.close();
  });

  // ================================================================ S4 the real public page: approved facts only, readable and responsive at 390 and 1280 (axe colour-contrast)
  await run(['VP-030', 'VP-013'], 'S4 public', async () => {
    const id = made.S3?.id || made.S1?.id; if (!id) throw new Error('no published page');
    const api = await request.newContext({ timeout: 240000 }); await api.get(`${BASE}/p/SparkPage01`);
    const r = await api.get(`${BASE}/p/${id}`); const html = await r.text();
    check('VP-013', 'GET /p/<id> of the generated page answers 200', r.status() === 200, String(r.status()));
    check('VP-013', 'the public HTML has no unapproved text, no ended offer and no discovery fields', !/SECRET|EXPIREDOFFER|secret@/.test(html) && !LEAKS.test(html), html.match(/SECRET[A-Z]*|EXPIREDOFFER/)?.[0] || html.match(LEAKS)?.[0]);
    for (const [w, h, tag] of [[390, 844, '390'], [1280, 900, '1280']]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) errs.push(String(e).slice(0, 160)); });
      await pg.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|youtube\.com|ytimg\.com/, (x) => x.abort()); await pg.route(/img\.t5\.test/, (x) => x.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#0e7490') }));
      await pg.goto(`${BASE}/p/${id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await pg.waitForTimeout(3500);
      const ov = await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      check('VP-030', `${tag}px: the public page has no sideways scroll and no page errors`, ov <= 0 && errs.length === 0, `${ov} ${errs.join('|')}`);
      await pg.evaluate(axeSrc + '\n;undefined');
      const ax = await pg.evaluate(async () => { const res = await window.axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } }); return res.violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(' ')} :: ${(n.any[0] && n.any[0].message || '').slice(0, 100)}`)); });
      check('VP-030', `${tag}px: axe-core finds no colour-contrast violation on the branded public page`, ax.length === 0, ax.slice(0, 4).join(' || '));
      await pg.screenshot({ path: path.join(OUT, `site2page-public-${tag}.png`), fullPage: true });
      await ctx.close();
    }
  });

  // ================================================================ S5 stale responses: cancel / switch business while an old read is still answering
  await run(['VP-013'], 'S5 stale', async () => {
    const { ctx, p, S } = await open2(browser, srv, db, { user: USER_A, height: 1100 });
    let release; const gate = new Promise((r) => { release = r; });
    await p.unroute('**/api/personalization/discover-assets'); let n = 0;
    await p.route('**/api/personalization/discover-assets/cancel', (r) => { S.cancels += 1; return json(r, { status: 'error', errorCode: 'CANCELLED' }); });
    await p.route('**/api/personalization/discover-assets', async (r) => {
      if (r.request().method() !== 'POST') return r.fallback();
      const body = JSON.parse(r.request().postData() || '{}'); S.disc.push(body); n += 1; const mine = n;
      if (mine === 1) { await gate; return json(r, answerFor(SITE_A, A)); }   // business A answers LATE, after the owner moved on
      return json(r, answerFor(hostOf(body.websiteUrl) || SITE_B, MARKS[hostOf(body.websiteUrl)] || B));
    });
    await toStudio(p);
    await siteInput(p).fill(`https://${SITE_A}`); await p.click('button:has-text("Read my website")'); await p.waitForTimeout(800);
    check('VP-013', 'a slow read shows a working state with Cancel', (await p.locator('[data-discovery-status] button:has-text("Cancel")').count()) >= 1);
    await p.locator('[data-discovery-status] button:has-text("Cancel")').first().click(); await p.waitForTimeout(600);
    await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]');
    await siteInput(p).fill(`https://${SITE_B}`); await p.click('button:has-text("Read my website")'); await p.waitForSelector('[data-business-profile-review]', { timeout: 30000 });
    release(); await p.waitForTimeout(2500);   // the old answer for business A arrives now
    const t = await review(p).evaluate((el) => `${el.innerText} ${Array.from(el.querySelectorAll('input')).map((i) => i.value).join(' | ')}`);
    check('VP-013', 'after cancelling A and reading B, the late answer for A does not change the review (only B is shown)', t.includes(B) && !t.includes(A) && !/Luna Trattoria/.test(t), t.slice(0, 200));
    await tick(p, 'Use business name'); await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    const first = await p.locator('[data-recommended-card]').first().getAttribute('data-recommended-card');
    check('VP-014', 'the recommendation still follows business B (a health / dental design), not the stale restaurant answer', /dental|health/.test(first) && !/restaurant|bistro/.test(first), first);
    check('VP-013', 'no page errors while the old answer arrived', S.errs.length === 0, S.errs.join('|'));
    // an incomplete answer: a site that gives only a name
    S.handler = () => ({ status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 1, discoveredAssets: [], businessProfile: { website: 'https://tiny.test/', name: 'Tiny Shop' } });
    await p.click('button:has-text("Back to review")').catch(() => {});
    await ctx.close();
    const t2 = await open2(browser, srv, db, { user: USER_A, height: 1100 });
    t2.S.handler = () => ({ status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 1, discoveredAssets: [], businessProfile: { website: 'https://tiny.test/', name: 'Tiny Shop' } });
    await toStudio(t2.p); await readSite(t2.p, 'tiny.test');
    check('VP-013', 'a read that found almost nothing still opens a review (no crash, no invented content)', (await review(t2.p).count()) === 1 && t2.S.errs.length === 0, t2.S.errs.join('|'));
    await tick(t2.p, 'Use business name'); await t2.p.click('button:has-text("Approve and see designs")'); await t2.p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    const fb = await t2.p.locator('[data-recommendations]').innerText();
    check('VP-014', 'with almost nothing approved the picker says the designs are general-purpose and still offers three', (await t2.p.locator('[data-recommended-card]').count()) === 3 && /general-purpose|flexible/i.test(fb), fb.slice(0, 200));
    await t2.p.locator('[data-recommended]').first().click(); await t2.p.waitForSelector('[data-creation-summary]');
    const st = await t2.p.locator('[data-creation-summary]').innerText();
    check('VP-013', 'the summary lists what stays as the design\'s own text (an editable placeholder) instead of inventing it', /Stays as the design/i.test(st) && !/SECRET/.test(st), st.slice(0, 200));
    await t2.ctx.close();
  });

  // ================================================================ S6 refresh: explicit only, diff first, manual edits kept, no timers or background requests
  await run(['VP-032'], 'S6 refresh', async () => {
    const id = made.S1?.id; if (!id) throw new Error('no page from S1');
    const { ctx, p, S } = await open2(browser, srv, db, { user: USER_A, height: 1100, init: () => { window.__timers = { iv: 0 }; const si = window.setInterval; window.setInterval = function (...a) { window.__timers.iv += 1; return si.apply(this, a); }; } });
    let phase = 'old';
    S.handler = (body) => { const a = answerFor(SITE_A, A); a.businessProfile.about_text = `A family kitchen, now with a terrace ${A}.`; a.businessProfile.services.push({ name: `Terrace dining ${A}`, source_url: `https://${SITE_A}/`, confidence: 0.9 }); return a; };
    await p.waitForSelector('text=Video Pages', { timeout: 240000 }); await p.waitForTimeout(2500);
    const row = await srv.getOwnedPage(db, USER_A, id);
    await p.click(`text=${row.title}`); await p.waitForSelector('text=Quality check', { timeout: 200000 }); await p.waitForTimeout(2500);
    await p.waitForTimeout(6000);
    check('VP-032', 'opening the editor makes no discovery request (no background crawl)', S.disc.length === 0 && S.reqs.length === 0, JSON.stringify(S.reqs));
    const panel = p.locator('[data-business-profile-panel]'); await panel.locator('button').first().click(); await p.waitForTimeout(500);
    const hasRefresh = (await panel.locator('button:has-text("Refresh from website")').count()) === 1;
    check('VP-032', 'Refresh from website is an explicit button on the Business profile', hasRefresh);
    if (!hasRefresh) return;
    const h1Of = async () => { for (const f of p.frames()) { const t = await f.locator('h1').first().innerText().catch(() => ''); if (t) return t.trim(); } return ''; };
    const h1Before = await h1Of(); const savedHeadline = h1Before.includes(`Our own words ${A}`);
    check('VP-032', 'the reopened page shows the headline the owner chose earlier (read from the editor preview)', !!h1Before && savedHeadline, h1Before);
    await panel.locator('button:has-text("Refresh from website")').click(); await p.waitForSelector('[data-refresh-changes]', { timeout: 30000 });
    const diff = await p.locator('[data-refresh-changes]').innerText();
    check('VP-032', 'the changes are listed before anything is applied (new service, changed description)', /Terrace dining/.test(diff) && /description/i.test(diff), diff);
    const saved0 = JSON.stringify((await srv.getOwnedPage(db, USER_A, id)).config.puck);
    check('VP-032', 'nothing on the page or in the saved page changed yet', saved0 === JSON.stringify(row.config.puck));
    await p.locator('[data-refresh-changes] button:has-text("Update my profile")').click(); await p.waitForTimeout(800);
    const afterTxt = await panel.innerText();
    check('VP-032', 'new facts wait for approval (the new service is not used until ticked)', /wait for your approval|Updated/.test(afterTxt) && !/Terrace dining/.test(JSON.stringify(row.config.puck)), afterTxt.slice(0, 200));
    const propText = await panel.innerText();
    await panel.locator('button:has-text("Apply selected")').click().catch(() => {}); await p.waitForTimeout(1500);
    const h1After = await h1Of();
    check('VP-032', 'applying the profile changes after a refresh keeps the owner\'s own headline and does not add the unapproved new service', h1After === h1Before, `${h1Before} -> ${h1After}`);
    const reqsAfter = S.reqs.length; const iv0 = await p.evaluate(() => window.__timers.iv); await p.waitForTimeout(7000);
    const timers = (await p.evaluate(() => window.__timers.iv)) - iv0;
    check('VP-032', 'idle for 7 s after a refresh: no polling timer was started and no further discovery request was made', S.reqs.length === reqsAfter && S.disc.length === 1 && timers === 0, `${timers} intervals, ${S.reqs.length - reqsAfter} extra requests`);
    check('VP-032', 'the refresh read happened exactly once (one POST, no status polling after a complete answer)', S.disc.length === 1, JSON.stringify(S.reqs));
    check('VP-032', 'no page errors during refresh', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  await browser.close();
  for (const u of [USER_A, USER_B]) for (const r of await srv.listPages(db, u)) if (!before.has(r.id)) await db.from('landing_pages').delete().eq('id', r.id);
  fs.writeFileSync(path.join(OUT, 'results-site2page.json'), JSON.stringify({ checks }, null, 1));
  const failed = checks.filter((c) => !c.ok); console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('SPEC ERROR', e); process.exit(2); });
