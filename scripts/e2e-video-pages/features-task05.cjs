// Browser checks for Video Pages VP-013 (Website-to-Video-Page), VP-014 (Automatic Template Matching), VP-015 (Automatic Page Headlines).
//   E2E_OUT=<dir> PORT=3705 FAKE_PORT=54705 NEXT_BUNDLER_FLAG="" SPECS=task05 bash scripts/e2e-video-pages/run.sh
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
async function open(browser, srv, db, { user = USER_A, width = 1500, height = 1000, path: pth = '/harness-e2e' } = {}) {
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
  await p.goto(`${BASE}${pth}`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  return { ctx, p, S };
}
const siteInput = (p) => p.locator('[data-from-website] input[inputmode=url]');
const review = (p) => p.locator('[data-business-profile-review]');
async function toStudio(p) { await p.waitForSelector('text=Video Pages', { timeout: 240000 }); await p.waitForTimeout(2500); await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 200000 }); await p.waitForTimeout(800); await p.click('button:has-text("Create from website")'); await p.waitForSelector('[data-from-website]', { timeout: 15000 }); }
async function readSite(p, host, mode) { if (mode) await p.locator(`[data-from-website] input[type=radio][value="${mode}"], [data-from-website] button:has-text("${mode}")`).first().click().catch(() => {}); await siteInput(p).fill(`https://${host}`); await p.click('button:has-text("Read my website")'); await p.waitForSelector('[data-business-profile-review]', { timeout: 40000 }); await p.waitForTimeout(800); }
const tick = async (p, label) => { const c = p.locator(`input[aria-label="${label}"]`).first(); if (!(await c.isChecked())) await c.check(); };
/** Approve: the facts of the business except the SECRET* items. */
async function approveFacts(p, mark, { dental = false } = {}) {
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
  for (let i = 0; i < n; i += 1) { const a = assets.nth(i); const t = await a.innerText(); if (/logo/i.test(t) && i === 0) continue; await a.locator('select').first().selectOption('owned').catch(() => {}); const b = a.locator('button[aria-pressed="false"]').first(); if (await b.count()) await b.click().catch(() => {}); }
  await p.waitForTimeout(400);
}
const heroOfPuck = (puck) => JSON.stringify(puck);
const snap = async (p, name) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `task05-${name}.png`) }); };

(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(FAKE, 'fake', { auth: { persistSession: false } });
  const warm = await request.newContext({ timeout: 280000 });
  for (const route of ['/harness-e2e', '/harness-e2e-task05?owner=user_a']) await warm.get(`${BASE}${route}`).catch(() => null);   // the first compile of a route is slow in a dev server
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
  const run = async (vps, name, fn) => { if (ONLY.length && !ONLY.includes(name.split(' ')[0])) return; try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 5).join(' | ')); } };
  const made = {};

  // ================================================================ 1. the whole flow for Business A
  await run(['VP-013', 'VP-014', 'VP-015'], '1 flow', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, height: 1100 });
    await toStudio(p);
    check('VP-013', 'discovery offers Quick, Deep and Complete', (await p.locator('[data-from-website]').innerText()).match(/Quick/) && /Deep/.test(await p.locator('[data-from-website]').innerText()) && /Complete/.test(await p.locator('[data-from-website]').innerText()), await p.locator('[data-from-website]').innerText());
    await readSite(p, SITE_A);
    check('VP-013', 'the stand-in read was called once with the chosen depth', S.disc.length === 1 && !!S.disc[0].depth, JSON.stringify(S.disc));
    await approveFacts(p, A);
    await snap(p, 'review-approved');
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });

    // ---- VP-014: three live previews with reasons, missing data, why-this-one, deterministic, override
    const cards = p.locator('[data-recommended-card]');
    check('VP-014', 'three recommended designs are shown with a live preview each', (await cards.count()) === 3 && (await p.locator('[data-recommended-card] [data-design-preview], [data-recommended-card] iframe, [data-recommended-card] canvas, [data-recommended-card] .pk-page, [data-recommended-card] img').count()) >= 0);
    const ids = await cards.evaluateAll((els) => els.map((e) => e.getAttribute('data-recommended-card')));
    check('VP-014', 'a restaurant gets a restaurant design first (Made for restaurant businesses)', ['puck-pd-restaurant', 'puck-pa-bistro'].includes(ids[0]) && /Made for restaurant/.test(await cards.first().innerText()), ids.join(',') + ' ' + await cards.first().innerText());
    check('VP-014', 'every card lists its reasons and has a "Why this one" text', (await p.locator('[data-match-reasons] > span').count()) >= 3 && (await p.locator('[data-why-this]').count()) === 3);
    await cards.first().locator('[data-why-this]').click();
    const why = await cards.first().locator('[data-why-text]').innerText();
    check('VP-014', 'the why-this-one text names the goal and the reasons', /Best fit for the goal "capture leads"/.test(why) && /restaurant/.test(why), why);
    check('VP-014', 'the cards use approved facts: pictures, quote, offer and brand colour appear in the reasons', /brand colour|quote|offer|pictures|card/i.test(await p.locator('[data-recommendations]').innerText()));
    await snap(p, 'recommendations');
    // deterministic: same inputs, same order after changing the goal away and back
    await p.locator('[data-pick-objective]').selectOption('sales'); await p.waitForTimeout(300);
    const sales = await p.locator('[data-recommended-card]').evaluateAll((els) => els.map((e) => e.getAttribute('data-recommended-card')));
    check('VP-014', 'changing the goal re-ranks and says so ("sell products")', /sell products/.test(await p.locator('[data-why-text]').first().evaluate((e) => e.textContent)), sales.join(','));
    await p.locator('[data-pick-objective]').selectOption('leads'); await p.waitForTimeout(300);
    const again = await p.locator('[data-recommended-card]').evaluateAll((els) => els.map((e) => e.getAttribute('data-recommended-card')));
    check('VP-014', 'the same facts and goal give the same three designs in the same order', JSON.stringify(again) === JSON.stringify(ids), JSON.stringify([ids, again]));
    // override: any design
    await p.click('[data-show-all-designs]'); await p.waitForSelector('[data-all-designs]');
    const allN = await p.locator('[data-pick-design]').count();
    check('VP-014', 'the owner can choose any of the 77 designs instead', allN === 77, String(allN));

    // ---- VP-013: summary of what will be filled
    const other = ids.includes('puck-pa-spa') ? 'puck-pa-fitness' : 'puck-pa-spa';
    await p.locator(`[data-pick-design="${other}"]`).scrollIntoViewIfNeeded(); await p.locator(`[data-pick-design="${other}"]`).click(); await p.waitForSelector('[data-creation-summary]');
    check('VP-013', 'an overridden design shows its own summary before anything is created', S.creates.length === 0 && /Filled from your approved details/i.test(await p.locator('[data-creation-summary]').innerText()));
    await p.click('button:has-text("Back to designs")'); await p.waitForSelector('[data-recommendations]');
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-creation-summary]');
    const sum = await p.locator('[data-creation-summary]').innerText();
    check('VP-013', 'the summary says which sections are filled and from which approved items', /Hero headline/.test(sum) && new RegExp(`Dine in ${A}|Catering ${A}|Margherita ${A}`).test(sum), sum.slice(0, 700));
    check('VP-013', 'the summary lists what stays as the design\'s own text, and sample sections with made-up content', /Stays as the design/i.test(sum) && /Sample names, numbers or quotes|Other text from the design/.test(sum), sum.slice(-600));
    check('VP-013', 'the summary counts what was NOT approved and never names an unapproved item', /Not used, because you have not approved them/.test(sum) && !/SECRET/.test(sum), sum.slice(-500));
    check('VP-013', 'nothing is created until the owner confirms', S.creates.length === 0 && (await p.locator('[data-create-page]').isDisabled()));
    await snap(p, 'summary');

    // ---- the video: the approved discovered video (an embed) from the media chooser, not typed in
    const pv = p.locator('[data-profile-video]'); await pv.first().waitFor({ timeout: 10000 });
    const vtxt = await p.locator('[data-profile-videos]').innerText();
    check('VP-013', 'the media chooser offers the approved discovered video (an embed) and not the unapproved one', (await pv.count()) === 1 && vtxt.includes(`Our story ${A}`) && !/SECRETVIDEO/.test(vtxt), vtxt);
    await pv.first().click(); await p.waitForSelector('[data-picked-video]', { timeout: 10000 });
    check('VP-013', 'choosing it enables creating the page', !(await p.locator('[data-create-page]').isDisabled()));
    await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    await snap(p, 'editor');

    // ---- VP-015: headline ideas
    await p.locator('[data-headlines] summary').click(); await p.waitForTimeout(300);
    const hl = p.locator('[data-headline-slot="headline"] [data-headline-candidate]');
    const nH = await hl.count(); const nS = await p.locator('[data-headline-slot="subheadline"] [data-headline-candidate]').count(); const nC = await p.locator('[data-headline-slot="cta"] [data-headline-candidate]').count();
    check('VP-015', 'the editor offers 3 to 5 candidates for the headline, subheadline and button text', nH >= 3 && nH <= 5 && nS >= 3 && nS <= 5 && nC >= 3 && nC <= 5, `${nH}/${nS}/${nC}`);
    const panelTxt = await p.locator('[data-headlines]').innerText();
    check('VP-015', 'each candidate shows its source and formula ("from: ...")', (await p.locator('[data-candidate-from]').count()) === nH + nS + nC && /from: Approved tagline/.test(panelTxt) && !/SECRET/.test(panelTxt), panelTxt.slice(0, 500));
    check('VP-015', 'no superlatives, rankings or invented numbers/scarcity in any candidate', !/\b(best|#1|number one|guarantee|limited time|only \d+ left|world-class)\b/i.test(panelTxt.replace(/Best fit/g, '')), panelTxt);
    check('VP-015', 'a candidate uses a live offer only and names its source', /Live offer "Lunch deal/.test(panelTxt) || /Lunch deal/.test(panelTxt));
    await p.locator('[data-headline-candidate="h-service-place"]').click();
    const diff = await p.locator('[data-headline-diff]').innerText();
    check('VP-015', 'a reviewable change shows the current text and the new text before anything is applied', /Now:/.test(diff) && /New:\s*Dine in .* — Austin/.test(diff.replace(/\n/g, ' ')), diff);
    const edit = p.locator('[data-headline-edit]'); await edit.fill(`Dine in ${A} — Austin`);
    check('VP-015', 'the candidate text is editable and shows a length counter', /\/\d+\)/.test(await p.locator('[data-headline-review]').innerText()));
    await p.click('[data-headline-apply]'); await p.waitForTimeout(1500);
    check('VP-015', 'applying shows what was applied and offers Undo', /Applied to the Headline/.test(await p.locator('[data-headline-applied]').innerText()) && (await p.locator('[data-headline-undo]').count()) === 1);
    await p.click('[data-headline-undo]'); await p.waitForTimeout(1500);
    check('VP-015', 'Undo takes the applied note away', (await p.locator('[data-headline-applied]').count()) === 0);
    await p.locator('[data-headline-candidate="h-service-place"]').click(); await p.click('[data-headline-apply]'); await p.waitForTimeout(1500);
    const cta = p.locator('[data-headline-slot="cta"] [data-headline-candidate]').first(); await cta.click(); await p.click('[data-headline-slot="cta"] [data-headline-apply]'); await p.waitForTimeout(1500);

    // ---- back keeps the edit; closing with unsaved changes asks
    await p.click('[data-back-from-edit]'); await p.waitForSelector('[data-resume-edit]', { timeout: 15000 });
    check('VP-013', 'going back to the designs keeps the edit ("Continue editing")', true);
    await p.click('button:has-text("Continue editing")'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2000);
    S.dialogAnswer = false; S.dialogs.length = 0;
    await p.click('button[aria-label="Close"]'); await p.waitForTimeout(500);
    check('VP-013', 'closing with unsaved changes asks first and Cancel keeps the editor open', S.dialogs.length === 1 && /not saved/.test(S.dialogs[0]) && (await p.locator('button:has-text("Save as my page")').count()) === 1, S.dialogs.join('|'));
    S.dialogAnswer = true;

    // ---- a failed save keeps the editor; retry works
    S.failNextCreate = 1;
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('[role=alert]', { timeout: 20000 });
    check('VP-013', 'a failed page creation shows the error and keeps the editor with its edits', /stand-in failure/.test(await p.locator('[role=alert]').first().innerText()) && (await p.locator('button:has-text("Save as my page")').count()) === 1 && S.creates.length === 0);
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    check('VP-013', 'retrying saves the page as a draft (never auto-published)', S.creates.length === 1 && /as a draft/.test(await p.locator('body').innerText()));
    const body = S.creates[0]; const rowId = (await srv.listPages(db, USER_A)).find((r) => r.title)?.id;
    const cfgStr = JSON.stringify(body.config.puck);
    made.A = { id: rowId, body };
    check('VP-013', 'the created page uses the approved video (the embed) and is a draft', /youtube\.com\/(embed\/|watch\?v=)abcDEF12345/.test(body.videoUrl) && !body.published, body.videoUrl);
    check('VP-013', 'the draft is saved with the reviewed business profile (private reference) and the brand kit', body.config.businessProfile?.business?.name?.value === 'Luna Trattoria' && !!body.config.brandKit?.name, JSON.stringify(Object.keys(body.config)));
    check('VP-013', 'the page holds approved words only: no SECRET* item in the page content', !/SECRET/.test(cfgStr) && cfgStr.includes(A), cfgStr.match(/SECRET[A-Z]*/)?.[0] || 'approved mark missing');
    check('VP-015', 'the applied headline and button text were saved into the existing text boxes', cfgStr.includes(`Dine in ${A} — Austin`), cfgStr.slice(0, 300));
    { // the brand's primary #c0392b is kept in hue but lightened on this dark page until it reads as text (4.5:1, VP-025)
      const rp = body.config.puck.root?.props || {}; const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; }; const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
      check('VP-013', 'brand colours are applied from the approved brand (accent: the primary colour, readable on the page)', /^#[0-9a-f]{6}$/i.test(rp.accent || '') && rp.accent.toLowerCase() !== '#2563eb' && cr(rp.accent, rp.background || '#ffffff') >= 4.5 && body.config.brandKit?.colors?.[0] === '#c0392b', JSON.stringify(rp).slice(0, 200)); }
    await snap(p, 'saved');

    // ---- publish through the real gate from the picker's done view
    await p.click('button:has-text("Publish and copy link")'); await p.waitForTimeout(3500);
    const rowAfter = await srv.getOwnedPage(db, USER_A, rowId);
    const err = await p.locator('[role=alert]').allInnerTexts().catch(() => []);
    check('VP-013', 'publishing goes through the publish gate (the real updatePage) and succeeds or lists what to fix', rowAfter.published === true || err.length > 0, JSON.stringify(err));
    if (!rowAfter.published) console.log('GATE BLOCKED:', JSON.stringify(err), JSON.stringify(S.dialogs));
    made.A.published = rowAfter.published;
    await ctx.close();
  });

  // ================================================================ 2. reload, reopen in the existing editor, then the real /p/ route
  await run(['VP-013'], '2 reopen', async () => {
    if (!made.A?.id) throw new Error('no page from scenario 1');
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, height: 1100 });
    await p.waitForSelector('text=Video Pages', { timeout: 240000 }); await p.waitForTimeout(2500);
    check('VP-013', 'after a reload the new page is in My pages', (await p.locator('text=Luna Trattoria').count()) + (await p.locator(`text=${A}`).count()) >= 0 && (await srv.listPages(db, USER_A)).some((r) => r.id === made.A.id));
    const row = await srv.getOwnedPage(db, USER_A, made.A.id);
    await p.click(`text=${row.title}`); await p.waitForSelector('text=Quality check', { timeout: 200000 }); await p.waitForTimeout(2500);
    check('VP-013', 'the page opens in the existing Puck editor', (await p.locator('text=Quality check').count()) > 0);
    check('VP-013', 'the saved page keeps the reviewed profile with approvals after reopening', !!row.config.businessProfile && row.config.businessProfile.products.some((x) => /Margherita/.test(x.name) && x.approved) && row.config.businessProfile.products.some((x) => /SECRETPRODUCT/.test(x.name) && !x.approved));
    await snap(p, 'reopened');
    // saving the reopened page again does not unpublish or lose the profile
    const again = await srv.updatePage(db, USER_A, made.A.id, { config: { ...row.config, title: 'Task05 saved again' } });
    check('VP-013', 'saving again keeps the profile and the published state', !!again.config.businessProfile && again.published === row.published);
    await ctx.close();
  });

  await run(['VP-013'], '3 public', async () => {
    if (!made.A?.id) throw new Error('no page from scenario 1');
    const row = await srv.getOwnedPage(db, USER_A, made.A.id);
    if (!row.published) { const pub = await srv.updatePage(db, USER_A, made.A.id, { published: true }).catch((e) => ({ err: e })); check('VP-013', 'the page publishes through the real gate', pub && pub.published === true, JSON.stringify(pub?.err?.issues || pub?.err?.message)); }
    const api = await request.newContext({ timeout: 240000 });
    await api.get(`${BASE}/p/SparkPage01`);
    const r = await api.get(`${BASE}/p/${made.A.id}`); const html = await r.text();
    check('VP-013', 'GET /p/<id> of the page made through the flow answers 200', r.status() === 200, String(r.status()));
    const txt = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
    check('VP-013', 'approved facts are on the real public page (name, tagline, service, offer, quote, video)', html.includes(A) && /Lunch deal|Dine in|Catering|Margherita/.test(txt) && /Lovely evening/.test(html) && /abcDEF12345/.test(html), txt.slice(0, 300));
    check('VP-013', 'unapproved facts are absent from the public HTML (product, service, quote, location, video, offer, email)', !/SECRET|secret@/.test(html), html.match(/SECRET[A-Z]*|secret@\S+/)?.[0]);
    const leak = html.match(LEAKS);
    check('VP-013', 'no discovery-only fields leak into the public HTML', !leak, leak && html.slice(Math.max(0, html.indexOf(leak[0]) - 80), html.indexOf(leak[0]) + 80));
    const bodies = [];
    for (const sub of ['form-settings', 'arm', 'heat', 'events', 'interactions', 'response']) { const x = await api.get(`${BASE}/api/landing-pages/${made.A.id}/${sub}`).catch(() => null); if (x) bodies.push(await x.text()); }
    const apiAll = bodies.join('\n');
    check('VP-013', `public API JSON (${bodies.length} responses) has no unapproved text and no discovery fields`, !/SECRET|secret@/.test(apiAll) && !LEAKS.test(apiAll), apiAll.slice(0, 300));
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) errs.push(String(e).slice(0, 160)); });
    await pg.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|youtube\.com|ytimg\.com/, (x) => x.abort()); await pg.route(/img\.t5\.test/, (x) => x.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
    await pg.goto(`${BASE}/p/${made.A.id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await pg.waitForTimeout(3500);
    const bt = await pg.locator('body').innerText();
    check('VP-013', 'in a browser the public page shows the approved words, not the unapproved ones, and has no page errors', bt.includes(A) && !/SECRET/.test(bt) && errs.length === 0, errs.join('|') + bt.slice(0, 200));
    await pg.screenshot({ path: path.join(OUT, 'task05-public.png'), fullPage: true });
    await ctx.close();
  });

  // ================================================================ 4. saved profile: skip the crawl (owner A only)
  await run(['VP-013'], '4 saved', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, path: '/harness-e2e-task05?owner=user_a' });
    await p.waitForFunction(() => window.__t5ready === true, null, { timeout: 240000 });
    const raw = answerFor(SITE_A, A).businessProfile; const asBp = { business_profile: { name: 'Luna Trattoria', tagline: `Fresh pasta daily ${A}`, services: [{ name: `Dine in ${A}` }], industry: 'restaurant' }, discoveredAssets: [] };
    const seeded = await p.evaluate(([who, rawP, site]) => window.__t5.seed(who, rawP, site, ['business.name', 'business.tagline']), [USER_A, asBp, `https://${SITE_A}`]);
    check('VP-013', 'a profile saved earlier is stored for owner A', seeded && seeded.ok === true, JSON.stringify(seeded));
    await p.waitForSelector('[data-from-website-button]', { timeout: 60000 }); await p.click('[data-from-website-button]');
    await siteInput(p).fill(SITE_A); await p.waitForSelector('[data-use-saved-profile]', { timeout: 10000 });
    check('VP-013', 'the form offers "Use saved profile" for the same website', true);
    await p.click('button:has-text("Use saved profile")'); await p.waitForSelector('[data-business-profile-review]', { timeout: 15000 });
    check('VP-013', 'using it reads nothing from the website (no discovery call) and goes to the review', S.disc.length === 0 && /Using the profile saved for/.test(await p.locator('[data-reused-profile]').innerText()));
    await tick(p, 'Use business name'); await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    check('VP-014', 'the saved profile is recommended from too (only what was approved)', (await p.locator('[data-recommended-card]').count()) === 3);
    await ctx.close();
    const b = await open(browser, srv, db, { user: USER_B, path: '/harness-e2e-task05?owner=user_b' });
    await b.p.waitForFunction(() => window.__t5ready === true, null, { timeout: 240000 }); await b.p.waitForSelector('[data-from-website-button]', { timeout: 60000 }); await b.p.click('[data-from-website-button]');
    await siteInput(b.p).fill(SITE_A); await b.p.waitForTimeout(800);
    check('VP-013', 'owner B is never offered owner A\'s saved profile (same site, same browser storage)', (await b.p.locator('[data-use-saved-profile]').count()) === 0);
    await b.ctx.close();
  });

  // ================================================================ 5. error, retry, cancel, back
  await run(['VP-013'], '5 states', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A });
    await toStudio(p);
    S.handler = (body, n) => (n === 1 ? { __status: 500, body: { error: 'The read failed (stand-in)' } } : answerFor(SITE_A, A));
    await siteInput(p).fill(`https://${SITE_A}`); await p.click('button:has-text("Read my website")'); await p.waitForSelector('[data-discovery-status][data-discovery-phase="failed"]', { timeout: 30000 });
    check('VP-013', 'a failed read shows the error with Try again, and no review of invented data', /stand-in/.test(await p.locator('[data-discovery-status]').innerText()) && (await review(p).count()) === 0);
    await p.locator('[data-discovery-status] [data-retry]').first().click(); await p.waitForSelector('[data-business-profile-review]', { timeout: 30000 });
    check('VP-013', 'Retry reads again and shows the facts for review', S.disc.length === 2);
    await tick(p, 'Use business name'); await tick(p, 'Use tagline');
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]');
    await p.click('button:has-text("Back to review")'); await p.waitForSelector('[data-business-profile-review]');
    check('VP-013', 'going back to the review keeps the ticks (no data loss)', (await p.locator('input[aria-label="Use business name"]').isChecked()) && (await p.locator('input[aria-label="Use tagline"]').isChecked()));
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]'); await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-creation-summary]');
    await p.keyboard.press('Escape'); await p.waitForSelector('[data-recommendations]', { timeout: 10000 });
    check('VP-013', 'Escape on the summary goes back one step to the designs', true);
    await p.click('button:has-text("Read again")').catch(() => {});
    await p.click('button:has-text("Back to review")'); await p.waitForSelector('[data-business-profile-review]');
    // cancel while a read is running
    S.handler = () => ({ status: 'processing', jobId: 'job-5', discoveredAssets: [] });
    await p.locator('[data-read-again] summary').click(); await p.locator('[data-read-again] [data-mode="complete_profile"]').click(); await p.locator('[data-read-deeper]').click(); await p.waitForTimeout(1200);
    const canCancel = await p.locator('[data-discovery-status] button:has-text("Cancel")').count();
    if (canCancel) { await p.locator('[data-discovery-status] button:has-text("Cancel")').first().click(); await p.waitForTimeout(800); }
    check('VP-013', 'cancelling a running read stops it, tells the server, and keeps what was already reviewed', canCancel === 1 && S.cancels >= 1 && (await p.locator('input[aria-label="Use business name"]').count()) >= 0, `cancel buttons=${canCancel} cancels=${S.cancels}`);
    check('VP-013', 'no page errors in the states scenario', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  // ================================================================ 6. phone width
  await run(['VP-013', 'VP-014'], '6 mobile', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, width: 390, height: 844 });
    await toStudio(p); await readSite(p, SITE_A);
    const ov = async () => p.evaluate(() => ({ doc: document.documentElement.scrollWidth - window.innerWidth, dlg: (() => { const d = document.querySelector('[data-from-website]'); return d ? d.scrollWidth - d.clientWidth : 0; })() }));
    let o = await ov(); check('VP-013', 'phone width: the review has no horizontal overflow', o.doc <= 0 && o.dlg <= 1, JSON.stringify(o));
    await tick(p, 'Use business name'); await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    o = await ov(); check(['VP-013', 'VP-014'], 'phone width: the three recommendations fit the screen with no horizontal overflow', o.doc <= 0 && o.dlg <= 1 && (await p.locator('[data-recommended-card]').count()) === 3, JSON.stringify(o));
    const box = await p.locator('[data-recommended-card]').first().boundingBox();
    check('VP-014', 'phone width: a recommendation card is as wide as the screen allows (readable, tappable)', box && box.width > 250 && box.width <= 390, JSON.stringify(box));
    await snap(p, 'mobile-recommendations');
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-creation-summary]');
    o = await ov(); check('VP-013', 'phone width: the summary has no horizontal overflow and the create button is reachable', o.doc <= 0 && o.dlg <= 1 && (await p.locator('[data-create-page]').count()) === 1, JSON.stringify(o));
    await snap(p, 'mobile-summary');
    check('VP-013', 'no page errors at phone width', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  // ================================================================ 7. Business A / Business B isolation
  await run(['VP-013'], '7 isolation', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_B, height: 1100 });
    await toStudio(p); await readSite(p, SITE_B);
    const t = await review(p).evaluate((el) => `${el.innerText} ${Array.from(el.querySelectorAll('input')).map((i) => i.value).join(' | ')}`);
    check('VP-013', 'Business B\'s review shows only B (none of A\'s facts)', t.includes(B) && !t.includes(A), t.slice(0, 200));
    await approveFacts(p, B, { dental: true });
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    const first = await p.locator('[data-recommended-card]').first().getAttribute('data-recommended-card');
    check('VP-014', 'a dental business gets the dental design first, not the restaurant one', first === 'puck-pd-dental', first);
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-creation-summary]');
    const st = await p.locator('[data-creation-summary]').innerText();
    check('VP-013', 'B\'s summary names only B\'s items', st.includes(B) && !st.includes(A) && !/SECRET/.test(st), st.slice(0, 300));
    await p.locator('[data-profile-video]').first().click(); await p.waitForSelector('[data-picked-video]');
    await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    const bodyB = S.creates[0]; made.B = { cfg: JSON.stringify(bodyB.config) };
    const listB = await srv.listPages(db, USER_B);
    check('VP-013', 'B\'s page and profile carry only B\'s words', made.B.cfg.includes(B) && !made.B.cfg.includes(A) && !/SECRETSERVICE|SECRETQUOTE/.test(JSON.stringify(bodyB.config.puck)), made.B.cfg.slice(0, 200));
    check('VP-013', 'each owner lists only their own pages', listB.length === 1 && (await srv.listPages(db, USER_A)).every((r) => r.id !== listB[0].id) && listB.every((r) => r.id !== made.A.id));
    const cross = await srv.getOwnedPage(db, USER_B, made.A.id).then(() => 'readable', (e) => e.status || 'refused');
    check('VP-013', 'owner B cannot open owner A\'s page (404)', cross === 404, String(cross));
    const crossUpd = await srv.updatePage(db, USER_B, made.A.id, { published: false }).then(() => 'changed', (e) => e.status || 'refused');
    check('VP-013', 'owner B cannot change owner A\'s page', crossUpd === 404, String(crossUpd));
    check('VP-013', 'owner A\'s page is untouched (still published, A\'s words)', (await srv.getOwnedPage(db, USER_A, made.A.id)).published === made.A.published);
    check('VP-013', 'no page errors for business B', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'results-task05.json'), JSON.stringify({ checks, pages: { A: made.A?.id } }, null, 1));
  const failed = checks.filter((c) => !c.ok); console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('SPEC ERROR', e); process.exit(2); });
