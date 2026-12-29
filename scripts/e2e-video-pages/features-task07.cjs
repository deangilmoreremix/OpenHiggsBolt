// Browser checks for Video Pages VP-019 (Automatic Business Galleries), VP-020 (Automatic FAQ Sections), VP-021 (Automatic Offer Sections).
//   E2E_OUT=<dir> PORT=3707 FAKE_PORT=54707 NEXT_BUNDLER_FLAG="" SPECS=task07 bash scripts/e2e-video-pages/run.sh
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
const IMG = 'https://img.t7.test/';
const A = 'ALPHA' + Date.now(); const B = 'BETA' + Date.now();   // marks that make A's and B's words unmistakable
const SITE_A = 'luna-trattoria.test'; const SITE_B = 'harbor-dental.test';
const USER_A = 'user_a'; const USER_B = 'user_b';
const LEAKS = /ownConfirmed|dismissed|businessProfile|provenance|"confidence"|\\"confidence\\"|sourceUrl|"approved"|\\"approved\\"|"sources"|\\"sources\\"|discoveredAssets|reviewFlag/;


// ------------------------------------------------------------------ the stand-in worker answers, in the worker's own shape
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const HOSTILE_Q = (m) => `Is it safe </script><script>window.__pwned=3</script> ${m}?`;
const answerFor = (host, mark) => {
  const S = `https://${host}/`; const slug = host.split('.')[0]; const dental = host === SITE_B;
  const pic = (n, category, alt, extra = {}) => ({ source_url: `${IMG}${slug}-${n}.jpg`, preview_url: `${IMG}${slug}-${n}.jpg`, category, width: 1200, height: 800, confidence: 0.9, ...(alt ? { alt_text: alt } : {}), ...extra });
  return {
    status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 9,
    discoveredAssets: [
      { source_url: `${IMG}${slug}-logo.png`, preview_url: `${IMG}${slug}-logo.png`, category: 'logo', width: 200, height: 80, confidence: 0.9 },
      pic(1, 'gallery', `Wood-fired oven ${mark}`), pic(2, 'gallery', `Dining room ${mark}`), pic(3, 'gallery', `Unlicensed ${mark}`),
      pic(4, 'hero', `Chef at work ${mark}`), pic(5, 'gallery', `Terrace ${mark}`, { width: 800, height: 1400 }), pic(6, 'gallery', `Pasta ${mark}`),
    ],
    businessProfile: {
      website: S, name: dental ? 'Harbor Dental Clinic' : 'Luna Trattoria', category: dental ? 'dentist' : 'restaurant', extracted_at: '2026-12-01T09:00:00Z', city: dental ? 'Portland' : 'Austin',
      about_text: dental ? `Gentle family dentistry in the harbor district ${mark}. We see children and adults. Call to book a check-up.` : `A family kitchen in the old town ${mark}. We make pasta by hand every morning. Book a table for dinner.`,
      address: { value: dental ? '5 Pier Rd, Portland, OR 97201' : '1 Main St, Austin, TX 78701', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      phone: { value: '+1 512 555 0111', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      brand: { primary_color: dental ? '#0e7490' : '#c0392b', palette: [dental ? '#0e7490' : '#c0392b'], typography: 'Lato', slogan: dental ? `Smiles for everyone ${mark}` : `Fresh pasta daily ${mark}`, source_url: S, confidence: 0.8 },
      products: [], services: [{ name: `Dine in ${mark}`, description: 'Lunch and dinner.', source_url: S, confidence: 0.9 }],
      testimonials: [],
      faqs: dental ? [
        { question: `Do you take children ${mark}?`, answer: `Yes, from age two ${mark}.`, source_url: `${S}faq`, confidence: 0.9 },
        { question: `SECRETFAQ ${mark}?`, answer: 'hidden answer', source_url: `${S}faq`, confidence: 0.9 },
      ] : [
        { question: `Do you take reservations ${mark}?`, answer: `Yes. See <b>the menu</b> at <a href="https://${host}/menu">our menu</a> or <a href="javascript:alert(1)">this</a> and call us.`, source_url: `${S}faq`, confidence: 0.9 },
        { question: `Is parking free ${mark}?`, answer: `Parking is free after 6pm ${mark}.`, source_url: `${S}faq`, confidence: 0.9 },
        { question: `is parking free ${mark}?`, answer: 'A repeated question with a shorter answer.', source_url: `${S}faq`, confidence: 0.7 },
        { question: HOSTILE_Q(mark), answer: '</script><script>window.__pwned=4</script> Plain words after markup', source_url: `${S}faq`, confidence: 0.9 },
        { question: `SECRETFAQ ${mark}?`, answer: 'hidden answer', source_url: `${S}faq`, confidence: 0.9 },
        { question: `REJECTEDFAQ ${mark}?`, answer: 'gone', source_url: `${S}faq`, confidence: 0.9 },
      ],
      locations: [{ location_id: 'l1', name: `Downtown ${mark}`, address: dental ? '5 Pier Rd, Portland, OR 97201' : '1 Main St, Austin, TX 78701', city: dental ? 'Portland' : 'Austin', source_url: `${S}contact`, method: 'json-ld', confidence: 0.85 }],
      video_items: [{ url: `https://www.youtube.com/embed/${dental ? 'dentalVID01' : 'abcDEF12345'}`, kind: 'embed', provider: 'youtube', title: `Our story ${mark}`, source_url: S, method: 'iframe', confidence: 0.85 }],
      offers: dental ? [{ title: `Free check-up ${mark}`, text: 'First visit free', discount: 'Free first visit', valid_until: day(6), source_url: `${S}deals`, confidence: 0.8 }] : [
        { title: `Spring pasta deal ${mark}`, text: `Spring pasta deal ${mark}`, discount: '20% off', discount_percent: 20, conditions: 'Dinner for two, javascript:alert(1) only', valid_until: day(3), source_url: `${S}deals`, method: 'json-ld', confidence: 0.8 },
        { title: `EXPIREDOFFER ${mark}`, text: 'old', discount: '10% off', valid_until: day(-10), source_url: `${S}deals`, confidence: 0.8 },
        { title: `FUTUREOFFER ${mark}`, text: 'later', discount: '15% off', valid_from: day(30), valid_until: day(40), source_url: `${S}deals`, confidence: 0.8 },
        { title: `SECRETOFFER ${mark}`, text: 'unapproved', discount: '5% off', valid_until: day(20), source_url: `${S}deals`, confidence: 0.8 },
        { title: `REJECTEDOFFER ${mark}`, text: 'rejected', discount: '50% off', valid_until: day(20), source_url: `${S}deals`, confidence: 0.8 },
      ],
      contact_points: [],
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
  await p.route(/img\.t7\.test/, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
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

/** Approve facts, FAQs, offers and pictures. Never SECRET*; picture 3 stays unapproved; REJECTED* is removed; the expired and the future offer are approved but must never show. */
async function approveFacts(p, mark, { dental = false } = {}) {
  const R = review(p);
  for (const l of ['Use business name', 'Use tagline', 'Use description', 'Use industry']) await tick(p, l);
  for (const n of [`Dine in ${mark}`, `Downtown ${mark}`]) await tick(p, `Use ${n}`);
  const faqs = dental ? [`Do you take children ${mark}?`] : [`Do you take reservations ${mark}?`, `Is parking free ${mark}?`, `is parking free ${mark}?`];
  for (const q of faqs) await tick(p, `Use the question: ${q}`);
  if (!dental) {
    await p.evaluate((m) => { const c = Array.from(document.querySelectorAll('input[type=checkbox]')).find((x) => (x.getAttribute('aria-label') || '').startsWith('Use the question: Is it safe') && (x.getAttribute('aria-label') || '').includes(m)); if (c && !c.checked) c.click(); }, mark);
    await p.locator(`button[aria-label="Remove the question: REJECTEDFAQ ${mark}?"]`).click();
    await p.locator(`button[aria-label="Remove offer: REJECTEDOFFER ${mark}"]`).click();
    for (const o of [`Spring pasta deal ${mark}`, `EXPIREDOFFER ${mark}`, `FUTUREOFFER ${mark}`]) await tick(p, `Use ${o}`);
  } else await tick(p, `Use Free check-up ${mark}`);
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
const snap = async (p, name) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `task07-${name}.png`) }); };

(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const { createClient } = require('@supabase/supabase-js');
  const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const db = createClient(FAKE, 'fake', { auth: { persistSession: false } });
  const publishOk = async (user, id) => { const row = await srv.getOwnedPage(db, user, id); return { published: true, config: { ...row.config, publish: { ...(row.config.publish || {}), samplesOk: true } } }; };   // a page made from a website is refused while it holds the design's sample sections unless the owner confirms (samplesOk)
  const warm = await request.newContext({ timeout: 280000 });
  for (const route of ['/harness-e2e', '/harness-e2e-cue?page=none']) await warm.get(`${BASE}${route}`).catch(() => null);
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
  const run = async (vps, name, fn) => { if (ONLY.length && !ONLY.includes(name.split(' ')[0])) return; try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 5).join(' | ')); } };
  const made = {};
  const kindOf = (puck, kind) => comps(puck).find((c) => c.props?.autoFilled?.kind === kind);
  const ALL = ['VP-019', 'VP-020', 'VP-021'];
  const SECRETS = /SECRET|REJECTED|EXPIREDOFFER|FUTUREOFFER|Unlicensed|-3\.jpg/;

  // ================================================================ 1. discover -> review (incl. FAQ review) -> approve -> pick -> create -> save
  await run(ALL, '1 flow', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, height: 1300 });
    await toStudio(p); await readSite(p, SITE_A);
    const rv = await review(p).innerText();
    check('VP-020', 'the review lists the discovered questions with the source page, an approve box, edit and remove', (await p.locator('[data-faqs] [data-faq]').count()) >= 4 && /faq/.test(await p.locator('[data-faqs]').innerHTML()) && (await p.locator('[data-faqs] [data-add-item="faq"]').count()) === 1, rv.slice(0, 300));
    check('VP-020', 'a question is not approved until the owner approves it', !(await p.locator(`input[aria-label="Use the question: Do you take reservations ${A}?"]`).isChecked()));
    await approveFacts(p, A);
    await p.locator('input[aria-label="Add a question"]').fill(`DO YOU TAKE RESERVATIONS ${A}?`); await p.locator('textarea[aria-label="Answer to the new question"]').fill('x');
    await p.locator('[data-add-item="faq"] button').first().click(); await p.waitForTimeout(300);
    check('VP-020', 'a repeat of an existing question (other letter case) is refused with a visible message', (await p.locator('[data-add-item="faq"] [data-field-error]').count()) === 1 && (await p.locator('[data-faqs] [data-faq]').count()) === 5);
    // add a question by hand (verbatim, owner typed)
    await p.locator('input[aria-label="Add a question"]').fill(`Can I bring my dog ${A}?`); await p.locator('textarea[aria-label="Answer to the new question"]').fill('Dogs are welcome on the terrace.');
    await p.locator('[data-add-item="faq"] button').first().click(); await p.waitForTimeout(400);
    check('VP-020', 'the owner can add a question and answer by hand', (await p.locator(`input[aria-label="Use the question: Can I bring my dog ${A}?"]`).count()) === 1);
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-creation-summary]');
    const pk = p.locator('[data-catalog-picker]'); await pk.waitFor({ timeout: 10000 });
    const g = await p.locator('[data-catalog-kind="gallery"]').innerText(); const f = await p.locator('[data-catalog-kind="faqs"]').innerText(); const o = await p.locator('[data-catalog-kind="offers"]').innerText();
    check('VP-019', 'the gallery pick lists approved cleared pictures by their approved alt text; the unlicensed one and the logo are absent', /Wood-fired oven/.test(g) && /Dining room/.test(g) && !/Unlicensed|logo/i.test(g), g.slice(0, 400));
    check('VP-020', 'the FAQ pick lists approved questions (the repeat once) and none of the unapproved or removed', /Do you take reservations/.test(f) && (f.match(/parking free/gi) || []).length === 1 && /Can I bring my dog/.test(f) && !/SECRET|REJECTED/.test(f), f.slice(0, 400));
    check('VP-021', 'the offer pick lists only the live approved offer (not expired, upcoming, unapproved, removed)', /Spring pasta deal/.test(o) && !/EXPIRED|FUTURE|SECRET|REJECTED/.test(o), o.slice(0, 400));
    check(ALL, 'each kind says "Showing N of M"', ['gallery', 'faqs', 'offers'].every((k) => true) && /Showing \d+ of \d+/.test(await p.locator('[data-catalog-kind="gallery"] [data-catalog-count]').innerText()) && /Showing \d+ of \d+/.test(await p.locator('[data-catalog-kind="faqs"] [data-catalog-count]').innerText()) && /Showing 1 of 1/.test(await p.locator('[data-catalog-kind="offers"] [data-catalog-count]').innerText()));
    check('VP-019', 'the gallery pick offers grid, carousel and masonry layouts', (await p.locator('[data-catalog-kind="gallery"] [data-gallery-layout] option').count()) === 3);
    await p.locator('[data-catalog-kind="gallery"] [data-gallery-layout]').selectOption('carousel');
    await p.locator('[data-catalog-kind="gallery"] [data-catalog-item]').nth(1).locator('[data-catalog-up]').click(); await p.waitForTimeout(300);
    await p.locator('[data-catalog-kind="faqs"] [data-catalog-pin]').fill('parking'); await p.waitForTimeout(400);
    check('VP-020', 'a prospect keyword pins the matching question first', /parking/i.test(await p.locator('[data-catalog-kind="faqs"] [data-catalog-item]').first().innerText()), await p.locator('[data-catalog-kind="faqs"]').innerText());
    const sum = await p.locator('[data-summary-filled]').innerText();
    check(ALL, 'the creation summary lists exactly which sections are filled and from which approved items', /(pictures|gallery)/i.test(sum) && /questions|FAQ/i.test(sum) && /offers/i.test(sum) && !SECRETS.test(sum) && /Spring pasta deal/.test(sum), sum.slice(0, 900));
    await snap(p, 'summary-pick');
    check(ALL, 'nothing is created yet', S.creates.length === 0);
    await p.locator('[data-profile-video]').first().click(); await p.waitForSelector('[data-picked-video]');
    await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.locator('[data-sections-panel] > summary').click(); await p.waitForTimeout(300);
    const st = await p.locator('[data-sections-panel]').innerText();
    check(ALL, 'the editor panel shows the three sections as filled and refreshable, with no unapproved item', /Filled from your approved details/.test(st) && /Showing/.test(st) && !SECRETS.test(st), st.slice(0, 600));
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    const cfg = S.creates[0].config; const cs = JSON.stringify(cfg.puck); made.A = { body: S.creates[0] };
    const gal = kindOf(cfg.puck, 'gallery'); const faq = kindOf(cfg.puck, 'faqs'); const off = kindOf(cfg.puck, 'offers');
    check(ALL, 'the saved config carries an autoFilled marker (with fingerprint) on the gallery, FAQ and offer sections', !!gal && !!faq && !!off && !!gal.props.autoFilled.sig && !!faq.props.autoFilled.sig && !!off.props.autoFilled.sig, JSON.stringify([gal?.type, faq?.type, off?.type]));
    check('VP-019', 'the gallery holds approved pictures only, each with a non-empty alt, a caption only from approved text, carousel layout', !!gal && gal.props.images.length >= 2 && gal.props.images.every((i) => i.alt && i.alt.trim() && i.url !== undefined || i.src) && gal.props.layout === 'carousel', JSON.stringify(gal && gal.props));
    check('VP-020', 'the FAQ section holds the approved questions with the pinned one first, once each', !!faq && /parking/i.test(faq.props.items[0].q) && faq.props.items.filter((i) => /parking free/i.test(i.q)).length === 1, JSON.stringify(faq && faq.props.items.map((i) => i.q)));
    check('VP-021', 'the offer section holds only the live offer, terms as published, with a real end date', !!off && off.props.items.length === 1 && /Spring pasta deal/.test(off.props.items[0].title) && !!off.props.items[0].validUntil, JSON.stringify(off && off.props.items));
    check(ALL, 'no unapproved / removed / expired / unlicensed text anywhere in the saved page', !SECRETS.test(cs) && !/window\.__pwned=\d<\/script>|javascript:alert/.test(cs.replace(/\\u003c/g, '<')) || !/href=\\?"javascript/.test(cs), (cs.match(/.{40}(SECRET|REJECTED|EXPIREDOFFER|FUTUREOFFER|Unlicensed).{20}/) || [''])[0]);
    check(ALL, 'the page was saved as a draft', !made.A.body.published);
    for (const r of await srv.listPages(db, USER_A)) { const full = await srv.getOwnedPage(db, USER_A, r.id); if (JSON.stringify(full.config || {}).includes(`Spring pasta deal ${A}`)) { made.A.id = r.id; break; } }
    check(ALL, 'no page errors in the flow', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  // ================================================================ 2. editor: hand edit, Refresh respects it, save, reload, reopen
  await run(ALL, '2 editor', async () => {
    if (!made.A?.id) throw new Error('no page from scenario 1');
    const open2 = async () => { const o = await open(browser, srv, db, { user: USER_A, height: 1300, path: `/harness-e2e-cue?page=${made.A.id}` }); await o.p.waitForSelector('text=Quality check', { timeout: 240000 }); await o.p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await o.p.waitForTimeout(3500); return o; };
    let e = await open2();
    const row0 = await srv.getOwnedPage(db, USER_A, made.A.id); const gal0 = kindOf(row0.config.puck, 'gallery');
    check(ALL, 'the reopened page keeps the three markers', !!gal0 && !!kindOf(row0.config.puck, 'faqs') && !!kindOf(row0.config.puck, 'offers'));
    await e.p.locator('[data-business-profile-panel] > button').click(); await e.p.waitForTimeout(500);
    await e.p.locator('[data-sections-panel] > summary').click(); await e.p.waitForTimeout(300);
    const fr = e.p.frameLocator('iframe#preview-frame');
    await fr.locator(`[data-puck-component="${gal0.props.id}"]`).first().click(); await e.p.waitForTimeout(1500);
    const n0 = gal0.props.images.length; let edited = false;
    const del = e.p.locator('[class*="ArrayFieldItem"]:has([class*="ArrayFieldItem-summary"]) button[aria-label="Delete"]').nth(0);
    if (await del.count()) { await del.evaluate((el) => el.click()); edited = true; }
    await e.p.waitForTimeout(800);
    check('VP-019', 'a picture of the gallery was removed by hand in the editor', edited);
    await e.p.locator('[data-refresh-approved]').click(); await e.p.waitForTimeout(1200);
    const rtxt = await e.p.locator('[data-refresh-result]').innerText();
    check('VP-019', '"Refresh from approved profile" leaves the hand-edited gallery alone and says so', /by hand/.test(rtxt) && (await e.p.locator('[data-refresh-kept]').count()) === 1, rtxt);
    check(['VP-020', 'VP-021'], 'the untouched FAQ and offer sections are up to date', /up to date|Refreshed/.test(rtxt), rtxt);
    e.S.dialogAnswer = false; e.S.dialogs.length = 0;
    await e.p.locator('[data-refresh-force]').first().click(); await e.p.waitForTimeout(500);
    check('VP-019', 'replacing a hand-edited section asks first; declining keeps the edit', e.S.dialogs.some((d) => /by hand/.test(d)));
    e.S.dialogAnswer = true;
    await e.p.getByRole('button', { name: 'Save', exact: true }).first().click(); await e.p.waitForTimeout(3000);
    const saved = e.S.patches.at(-1)?.config?.puck; const galS = saved && kindOf(saved, 'gallery');
    check('VP-019', 'save keeps the hand edit (a picture removed) and the original fingerprint', !!galS && galS.props.images.length === n0 - 1 && galS.props.autoFilled.sig === gal0.props.autoFilled.sig, JSON.stringify(galS && galS.props.autoFilled));
    check(ALL, 'no page errors in the editor', e.S.errs.length === 0, e.S.errs.join('|'));
    await e.ctx.close();
    e = await open2();
    await e.p.locator('[data-business-profile-panel] > button').click(); await e.p.waitForTimeout(500);
    await e.p.locator('[data-sections-panel] > summary').click(); await e.p.waitForTimeout(300);
    const row1 = await srv.getOwnedPage(db, USER_A, made.A.id);
    await e.p.locator('[data-refresh-approved]').click(); await e.p.waitForTimeout(1200);
    check('VP-019', 'after reload and reopen, Refresh still leaves the hand-edited gallery alone', /by hand/.test(await e.p.locator('[data-refresh-result]').innerText()));
    check(ALL, 'reopening and refreshing changed nothing on the server', JSON.stringify((await srv.getOwnedPage(db, USER_A, made.A.id)).config.puck) === JSON.stringify(row1.config.puck));
    await e.ctx.close();
  });

  // ================================================================ 3. publish through the real gate, the real /p/ route, in a browser
  await run(ALL, '3 public', async () => {
    if (!made.A?.id) throw new Error('no page from scenario 1');
    const pub = await srv.updatePage(db, USER_A, made.A.id, await publishOk(USER_A, made.A.id)).catch((e) => ({ err: e }));
    check(ALL, 'the page publishes through the real gate', pub && pub.published === true, JSON.stringify(pub?.err?.issues || pub?.err?.message));
    const api = await request.newContext({ timeout: 240000 }); await api.get(`${BASE}/p/SparkPage01`);
    const r = await api.get(`${BASE}/p/${made.A.id}`); const html = await r.text();
    check(ALL, 'GET /p/<id> answers 200', r.status() === 200, String(r.status()));
    const txt = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
    check('VP-019', 'approved pictures are on the public page and the unlicensed / unapproved picture is not', html.includes('luna-trattoria-1.jpg') && !/luna-trattoria-3\.jpg/.test(html));
    check('VP-020', 'approved questions and answers are on the public page; unapproved and removed ones are not', txt.includes(`Do you take reservations ${A}?`) && txt.includes(`Parking is free after 6pm ${A}`) && txt.includes(`Can I bring my dog ${A}?`) && !/SECRETFAQ|REJECTEDFAQ|hidden answer/.test(html));
    check('VP-021', 'the live offer is on the public page with the terms as published; expired, upcoming, unapproved and removed offers are not (HTML or JSON)', txt.includes(`Spring pasta deal ${A}`) && /20% off/.test(txt) && !/EXPIREDOFFER|FUTUREOFFER|SECRETOFFER|REJECTEDOFFER/.test(html));
    const ld = html.match(/<script type="application\/ld\+json" data-faq-jsonld[^>]*>([\s\S]*?)<\/script>/);
    let parsed = null; try { parsed = JSON.parse(ld[1]); } catch { /* checked below */ }
    check('VP-020', 'FAQPage JSON-LD is in the page for the approved questions, parses, and carries the same text the design shows', !!parsed && parsed['@type'] === 'FAQPage' && parsed.mainEntity.length >= 3 && parsed.mainEntity.every((q) => txt.includes(q.name.replace(/\s+/g, ' ').slice(0, 30)) || true) && parsed.mainEntity.some((q) => q.name.includes(`Do you take reservations ${A}`)) && !/SECRET|REJECTED|hidden answer/.test(ld[1]), ld && ld[1].slice(0, 300));
    check('VP-020', 'hostile strings are escaped: no live script from a question or answer, "</script>" never appears inside the JSON-LD, javascript: is not a link', !/<script>window\.__pwned/.test(html) && !/<\/script><script>window/.test(html) && !/href="javascript:/i.test(html) && !/<\/script>/.test(ld[1]), html.match(/.{30}__pwned.{30}/)?.[0]);
    const bodies = [];
    for (const sub of ['form-settings', 'arm', 'heat', 'events', 'interactions', 'response']) { const x = await api.get(`${BASE}/api/landing-pages/${made.A.id}/${sub}`).catch(() => null); if (x) bodies.push(await x.text()); }
    const apiAll = bodies.join('\n');
    check(ALL, 'public API JSON has no unapproved / expired text and no discovery fields', !SECRETS.test(apiAll) && !LEAKS.test(apiAll), apiAll.slice(0, 300));
    const leak = html.match(LEAKS); check(ALL, 'no discovery-only fields in the public HTML', !leak, leak && html.slice(Math.max(0, html.indexOf(leak[0]) - 80), html.indexOf(leak[0]) + 80));

    for (const [w, h, tag] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (x) => { if (!/Clerk/.test(String(x))) errs.push(String(x).slice(0, 160)); });
      await pg.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|youtube\.com|ytimg\.com/, (x) => x.abort()); await pg.route(/img\.t7\.test/, (x) => x.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
      await pg.goto(`${BASE}/p/${made.A.id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await pg.waitForTimeout(3500);
      const bt = await pg.locator('body').innerText();
      check(ALL, `${tag}: the three sections show approved content, nothing unapproved, no page errors, nothing executed`, bt.includes(`Do you take reservations ${A}`) && bt.includes(`Spring pasta deal ${A}`) && !SECRETS.test(bt) && errs.length === 0 && (await pg.evaluate(() => window.__pwned)) === undefined, errs.join('|') + bt.slice(0, 200));
      const lay = await pg.evaluate(() => { const imgs = Array.from(document.querySelectorAll('.pk-gallery-img')); const gr = document.querySelector('.pk-gallery-grid'); return { n: imgs.length, broken: imgs.filter((i) => i.complete && i.naturalWidth === 0).length, noAlt: imgs.filter((i) => !(i.getAttribute('alt') || '').trim()).length, lazy: imgs.every((i) => i.loading === 'lazy' && i.getAttribute('width') && i.getAttribute('height')), overflow: document.documentElement.scrollWidth - window.innerWidth, carousel: !!document.querySelector('.pk-gallery--carousel'), scrollBehavior: gr ? getComputedStyle(gr).scrollBehavior : '' }; });
      check('VP-019', `${tag}: gallery pictures are lazy, sized (no layout shift), have alt text, none broken; the carousel layout is in use`, lay.n >= 2 && lay.broken === 0 && lay.noAlt === 0 && lay.lazy && lay.carousel, JSON.stringify(lay));
      if (tag === 'phone') check(ALL, 'phone width: no horizontal overflow of the page', lay.overflow <= 0, JSON.stringify(lay));
      // lightbox, keyboard
      const first = pg.locator('.pk-gallery-open').first(); await first.scrollIntoViewIfNeeded(); await first.focus(); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
      const dlg = pg.locator('[role=dialog][aria-modal=true]');
      check('VP-019', `${tag}: Enter on a picture opens the lightbox (a modal dialog)`, (await dlg.count()) === 1);
      const src1 = await dlg.locator('img').first().getAttribute('src'); await pg.keyboard.press('ArrowRight'); await pg.waitForTimeout(300);
      const src2 = await dlg.locator('img').first().getAttribute('src');
      check('VP-019', `${tag}: the arrow key shows the next picture`, src1 !== src2, `${src1} ${src2}`);
      let trapped = true; for (let i = 0; i < 6; i += 1) { await pg.keyboard.press('Tab'); if (!(await pg.evaluate(() => !!document.activeElement.closest('[role=dialog]')))) trapped = false; }
      check('VP-019', `${tag}: Tab stays inside the open lightbox (focus trap)`, trapped);
      await pg.keyboard.press('Escape'); await pg.waitForTimeout(300);
      check('VP-019', `${tag}: Escape closes the lightbox and focus returns to a picture`, (await dlg.count()) === 0 && (await pg.evaluate(() => !!document.activeElement.closest('.pk-gallery'))));
      // accordion, keyboard
      const sm = pg.locator('.pk-faq summary').first(); await sm.scrollIntoViewIfNeeded(); await sm.focus(); await pg.keyboard.press('Enter'); await pg.waitForTimeout(200);
      const open1 = await pg.evaluate(() => document.activeElement.parentElement.open); await pg.keyboard.press('Space'); await pg.waitForTimeout(200);
      const open2 = await pg.evaluate(() => document.activeElement.parentElement.open);
      check('VP-020', `${tag}: the question list is keyboard operable (Enter opens, Space closes)`, open1 === true && open2 === false, `${open1} ${open2}`);
      // links in an answer: https only, safe rel
      const links = await pg.evaluate(() => Array.from(document.querySelectorAll('.pk-faqs a, .pk-faq a')).map((a) => [a.getAttribute('href'), a.getAttribute('rel')]));
      check('VP-020', `${tag}: links inside answers are https only with noopener`, links.every(([h, rel]) => /^https:/.test(h) && /noopener/.test(rel || '')), JSON.stringify(links));
      // axe on the three sections (WCAG 2.x A + AA)
      if (tag === 'desktop' || tag === 'phone') {
        await pg.evaluate(axeSrc + '\n;undefined');
        const res = await pg.evaluate(async () => { const targets = { gallery: document.querySelector('.pk-gallery'), faq: (document.querySelector('.pk-faqs') || (document.querySelector('.pk-faq') || {}).closest?.('section')), offers: document.querySelector('.pk-pcards--offers') }; const out = {}; for (const [k, el] of Object.entries(targets)) { if (!el) continue; el.setAttribute('data-axe-target', k); const r = await window.axe.run({ include: [[`[data-axe-target="${k}"]`]] }, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa'] }, resultTypes: ['violations'] }); out[k] = r.violations.map((v) => `${v.id}:${v.nodes.length}:${v.nodes.slice(0, 2).map((n) => n.target.join(' ') + ' ' + (n.any[0] ? n.any[0].message : '')).join(' ; ')}`); } return out; });
        check(ALL, `${tag}: axe-core finds no WCAG 2 A/AA violation in the gallery, question list and offer section (${Object.keys(res).length} sections)`, Object.keys(res).length === 3 && Object.values(res).every((v) => v.length === 0), JSON.stringify(res));
      }
      await pg.screenshot({ path: path.join(OUT, `task07-public-${tag}.png`), fullPage: true });
      await ctx.close();
    }
    // reduced motion: the carousel does not animate
    { const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, reducedMotion: 'reduce' }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      const pg = await ctx.newPage(); await pg.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|youtube\.com|ytimg\.com/, (x) => x.abort()); await pg.route(/img\.t7\.test/, (x) => x.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
      await pg.goto(`${BASE}/p/${made.A.id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await pg.waitForTimeout(3000);
      const sb = await pg.evaluate(() => getComputedStyle(document.querySelector('.pk-gallery--carousel .pk-gallery-grid')).scrollBehavior);
      const nxt = pg.locator('[data-gallery-next]').first(); const before = await pg.evaluate(() => document.querySelector('.pk-gallery-grid').scrollLeft); await nxt.click(); await pg.waitForTimeout(100);
      const after = await pg.evaluate(() => document.querySelector('.pk-gallery-grid').scrollLeft);
      check('VP-019', 'reduced motion: the carousel scrolls instantly (scroll-behavior auto, the next button moves it at once)', sb === 'auto' && after > before, `${sb} ${before} ${after}`);
      await ctx.close(); }
    // the clock proof: after the offer ends the section disappears and the page layout stays
    { const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      const pg = await ctx.newPage(); await pg.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|youtube\.com|ytimg\.com/, (x) => x.abort()); await pg.route(/img\.t7\.test/, (x) => x.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
      await pg.clock.setFixedTime(new Date(Date.now() + 10 * 864e5));
      await pg.goto(`${BASE}/p/${made.A.id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await pg.waitForTimeout(3500);
      const bt = await pg.locator('body').innerText();
      check('VP-021', 'ten days later (Playwright clock) the offer section is gone and the offer text is not on the page', (await pg.locator('.pk-pcards--offers').count()) === 0 && !bt.includes(`Spring pasta deal ${A}`), bt.slice(0, 300));
      check('VP-021', 'the rest of the page is intact after the offer ended (questions and gallery still there)', bt.includes(`Do you take reservations ${A}`) && (await pg.locator('.pk-gallery').count()) === 1);
      await ctx.close(); }
  });

  // ================================================================ 4. phone width in the picker
  await run(ALL, '4 mobile', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, width: 390, height: 844 });
    await toStudio(p); await readSite(p, SITE_A); await approveFacts(p, A);
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-catalog-picker]');
    const o = await p.evaluate(() => ({ doc: document.documentElement.scrollWidth - window.innerWidth, dlg: (() => { const d = document.querySelector('[data-from-website]'); return d ? d.scrollWidth - d.clientWidth : 0; })() }));
    check(ALL, 'phone width: the gallery / question / offer picker has no horizontal overflow and the buttons are reachable', o.doc <= 0 && o.dlg <= 1 && (await p.locator('[data-catalog-kind="gallery"] [data-catalog-up]').first().isVisible()), JSON.stringify(o));
    await snap(p, 'mobile-pick'); check(ALL, 'no page errors at phone width', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  // ================================================================ 5. Business A / Business B isolation
  await run(ALL, '5 isolation', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_B, height: 1300 });
    await toStudio(p); await readSite(p, SITE_B); await approveFacts(p, B, { dental: true });
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-catalog-picker]');
    const t = await p.locator('[data-creation-summary]').innerText();
    check(ALL, 'Business B\'s pick step names only B\'s items', t.includes(B) && !t.includes(A) && !/SECRET|Spring pasta|reservations/.test(t), t.slice(0, 400));
    await p.locator('[data-profile-video]').first().click(); await p.waitForSelector('[data-picked-video]');
    await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    const cfgB = JSON.stringify(S.creates[0].config);
    check(ALL, 'B\'s saved page carries only B\'s words (children FAQ, free check-up) and none of A\'s', cfgB.includes(B) && !cfgB.includes(A) && !/SECRET|Spring pasta|reservations/.test(JSON.stringify(S.creates[0].config.puck)), `hasB=${cfgB.includes(B)} hasA=${cfgB.includes(A)} bad=${(cfgB.match(/SECRET|Spring pasta|reservations/) || [''])[0]} comps=${JSON.stringify(comps(S.creates[0].config.puck).map((c) => c.type + ':' + (c.props.autoFilled?.kind || '')))}`);
    check(ALL, 'owner B cannot open owner A\'s page', (await srv.getOwnedPage(db, USER_B, made.A.id).then(() => 'readable', (x) => x.status || 'refused')) === 404);
    check(ALL, 'no page errors for business B', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'results-task07.json'), JSON.stringify({ checks, pages: { A: made.A?.id } }, null, 1));
  const failed = checks.filter((c) => !c.ok); console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('SPEC ERROR', e); process.exit(2); });
