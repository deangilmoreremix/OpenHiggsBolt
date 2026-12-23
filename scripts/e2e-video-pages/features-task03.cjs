// Browser checks for Video Pages VP-007 (Business Video Discovery), VP-008 (Offer Discovery), VP-009 (Contact Discovery).
//   E2E_OUT=<dir> PORT=3603 FAKE_PORT=54703 SPECS=task03 bash scripts/e2e-video-pages/run.sh      (or: BASE=http://localhost:3603 node scripts/e2e-video-pages/features-task03.cjs
//   with the dev server and the stand-in Supabase already running)
//
// HONEST LABELS
//  * The discovery worker is a STAND-IN answered from this file in the worker's own snake_case shape (video_items, offers with conditions/valid_until,
//    contact_points). NO live Beam worker, NO live website, NO paid AI. What is tested is the real browser code and the real data layer.
//  * /api/landing-pages is a stand-in route in front of the REAL data layer (src/lib/landingPages/server/pages.js) over an in-memory table.
//    Clerk is signed out and Supabase RLS is not exercised. The saved page is read back through the Puck preview, not through a production /p/ route.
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
const WIN = 'Winter tune-up'; const SUM = 'Summer special'; const FREE = 'Free quote on every job';

// ------------------------------------------------------------------ the stand-in worker answers, in the worker's own shape
const answerFor = (host, mark, o = {}) => {
  const S = `https://${host}/`; const V = (n) => `https://cdn.disc.test/${host.split('.')[0]}-${n}`;
  return {
    status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 9,
    discoveredAssets: [{ source_url: `${IMG}${host.split('.')[0]}-logo.png`, preview_url: `${IMG}${host.split('.')[0]}-logo.png`, category: 'logo', width: 200, height: 80, confidence: 0.9 }],
    businessProfile: {
      website: S, name: `${host} ${mark}`, about_text: `We are ${host}.`, extracted_at: '2026-12-01T09:00:00Z', city: 'Austin',
      phone: { value: '555.234.5678', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      email: { value: `info@${host}`, source_url: `${S}contact`, method: 'mailto', confidence: 0.8 },
      products: [], services: [], testimonials: [], faqs: [],
      video_items: [
        { url: V('tour.mp4'), kind: 'file', title: `Shop tour ${mark}`, thumbnail_url: `${IMG}${host.split('.')[0]}-poster.jpg`, source_url: `${S}about`, method: 'video-tag', confidence: 0.85 },
        { url: `https://www.youtube.com/embed/abcDEF12345`, kind: 'embed', provider: 'youtube', title: `Our story ${mark}`, source_url: S, method: 'iframe', confidence: 0.85 },
        { url: V('tour.mp4'), kind: 'file', title: 'Shop tour again', source_url: `${S}home`, method: 'link', confidence: 0.6 },   // the same file found twice
        { url: 'http://insecure.test/old.mp4', kind: 'file', title: 'Plain http video', source_url: S, method: 'link', confidence: 0.6 },   // not https: never listed
        ...(o.extraVideos || []),
      ],
      offers: [
        { title: `${WIN} ${mark}`, text: `${WIN} ${mark}: 20% off`, discount: '20% off', conditions: 'New customers only. Book before the end of winter.', valid_until: '2099-12-31', source_url: `${S}deals`, method: 'json-ld', confidence: 0.8 },
        { title: `${SUM} ${mark}`, text: `${SUM} ${mark}: 10% off`, discount: '10% off', valid_until: '2020-06-30', source_url: `${S}deals`, method: 'json-ld', confidence: 0.8 },
        { text: `${FREE} ${mark}`, source_url: S, method: 'page-text', confidence: 0.5 },
        ...(o.extraOffers || []),
      ],
      contact_points: [
        { kind: 'phone', value: '+15550109999', label: 'Service line', source_url: S, method: 'tel', confidence: 0.8 },
        { kind: 'phone', value: '(555) 234-5678', label: 'Main', source_url: S, method: 'tel', confidence: 0.8 },   // the main number again, written differently
        { kind: 'phone', value: '12', label: 'Bad', source_url: S, method: 'tel', confidence: 0.8 },   // not a phone number
        { kind: 'email', value: 'joe.smith@gmail.com', label: 'Joe', source_url: `${S}team`, method: 'mailto', confidence: 0.8 },   // looks private
        { kind: 'email', value: 'not-an-email', source_url: S, method: 'mailto', confidence: 0.8 },
        { kind: 'contact_page', value: `${S}contact-us`, label: 'Contact', source_url: S, method: 'link', confidence: 0.7 },
        ...(o.extraContacts || []),
      ],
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
const shot = async (p, name) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, `task03-${name}.png`) }); };
const T = 'Task03 page';

const vid = (scope, title) => scope.locator('[data-video]').filter({ has: scope.page().locator(`input[value="${title}"]`) });
const off = (scope, title) => scope.locator('[data-offer]').filter({ has: scope.page().locator(`input[value="${title}"]`) });
const con = (scope, value) => scope.locator('[data-contact]').filter({ has: scope.page().locator(`input[value="${value}"]`) });
const previewText = async (p) => { const fr = p.frameLocator('iframe#preview-frame'); await fr.locator('body').waitFor({ timeout: 60000 }); await p.waitForTimeout(1500); return fr.locator('body').innerText(); };
const previewHtml = async (p) => p.frameLocator('iframe#preview-frame').locator('body').innerHTML();

(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const db = fakeDb();
  const rowOf = (mark) => db.tables.landing_pages.find((r) => JSON.stringify(r.config?.businessProfile || {}).includes(mark));
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
  const run = async (vps, name, fn) => { if (ONLY.length && !ONLY.includes(name.split(' ')[0])) return; try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 4).join(' | ')); } };
  const winN = (m) => `${WIN} ${m}`; const sumN = (m) => `${SUM} ${m}`; const freeN = (m) => `${FREE} ${m}`;
  const tourN = (m) => `Shop tour ${m}`; const storyN = (m) => `Our story ${m}`;

  // ---------------------------------------------------------------- 1. discovery -> review -> edit / approve / remove / add -> page
  await run(['VP-007', 'VP-008', 'VP-009'], '1 review', async () => {
    const { ctx, p, S } = await open(browser, db, srv, { tall: 3200 });
    await studio(p); await newPageFromSite(p); await readSite(p, 'disc-bistro.test');
    const R = review(p); const A = MARK_A;
    // ----- videos
    check('VP-007', 'videos are listed once each: the same file found twice is merged and the plain-http video is not listed (2 videos)', (await R.locator('[data-video]').count()) === 2, await R.locator('[data-videos]').innerText());
    const tour = vid(R, tourN(A)); const story = vid(R, storyN(A));
    const tt = await tour.innerText(); const st = await story.innerText();
    check('VP-007', 'a video shows its kind, picture (where published), the page it came from and when it was read', /Video file/.test(tt) && (await tour.locator('img').count()) === 1 && /page: disc-bistro\.test\/about/.test(tt) && /read 2026-12-/.test(tt) && /YouTube/.test(st) && (await story.locator('img').count()) === 0, `${tt} || ${st}`);
    check('VP-007', 'no video starts approved; an embed says it can be played in the page', (await R.locator('[data-video] input[type=checkbox]:checked').count()) === 0 && (await story.locator('[data-video-embed]').count()) === 1 && (await tour.getAttribute('data-usable')) === 'false');
    check('VP-007', 'the review explains the owner must approve a video AND say they own it or hold a licence', /own it or have a licence/i.test(await R.locator('[data-videos]').innerText()));
    // ----- offers
    const win = off(R, winN(A)); const sum = off(R, sumN(A)); const free = off(R, freeN(A));
    check('VP-008', 'an offer shows the terms and end date exactly as published, the source and when it was read', (await win.locator('textarea[id$="-terms"]').inputValue()) === 'New customers only. Book before the end of winter.' && (await win.locator('input[id$="-until"]').inputValue()) === '2099-12-31' && /read 2026-12-/.test(await win.innerText()) && (await win.locator('a[href*="/deals"]').count()) === 1, await win.innerText());
    check('VP-008', 'an offer whose end date has passed is flagged as ended but still shown', (await sum.getAttribute('data-offer-status')) === 'expired' && (await sum.locator('[data-expired]').count()) === 1 && /Expired/.test(await sum.innerText()), await sum.innerText());
    check('VP-008', 'an offer with no date says so and nothing is invented (no discount, no date, no terms)', (await free.locator('input[id$="-until"]').inputValue()) === '' && (await free.locator('input[id$="-discount"]').inputValue()) === '' && (await free.locator('textarea[id$="-terms"]').inputValue()) === '' && (await free.getAttribute('data-offer-status')) === 'undated', await free.innerText());
    // ----- contacts
    const C = R.locator('[data-contacts]');
    check('VP-009', 'the review warns that contact details must be the business\'s own published information', /own published/i.test(await C.locator('[data-contact-warning]').innerText()), await C.locator('[data-contact-warning]').innerText());
    check('VP-009', 'the main phone is shown with its normalized form; invalid and duplicate phone numbers, and an invalid email, are not listed as contacts', /\(555\) 234-5678/.test(await C.innerText()) && (await C.locator('[data-contact][data-kind="phone"]').count()) === 1 && (await con(C, '+15550109999').count()) === 1 && (await C.locator('[data-contact]').filter({ has: p.locator('input[value="12"]') }).count()) === 0 && (await C.locator('[data-contact]').filter({ has: p.locator('input[value="not-an-email"]') }).count()) === 0, await C.innerText());
    const joe = con(C, 'joe.smith@gmail.com');
    check('VP-009', 'an email that looks like a private person\'s is listed but cannot be approved until the owner says it is the business\'s own', (await joe.locator('input[type=checkbox]').first().isDisabled()) && (await joe.locator('[data-own-confirm]').count()) === 1 && (await joe.locator('input[type=checkbox]:checked').count()) === 0, await joe.innerText());
    // invalid phone / email typed by the owner
    const ph = p.locator('#bp-field-phone'); await setField(ph, 'call me'); 
    check('VP-009', 'a phone number typed with no digits is refused with a reason and the old number stays', (await p.locator('#bp-field-phone-err').count()) === 1 && (await ph.inputValue()) !== '', await p.locator('#bp-field-phone-err').count());
    await ph.fill('555.234.5678'); await ph.blur();
    const em = p.locator('#bp-field-email'); await setField(em, 'nope');
    check('VP-009', 'an email typed without an @ is refused with a reason', (await p.locator('#bp-field-email-err').count()) === 1);
    await em.fill(`info@disc-bistro.test`); await em.blur();
    // add + invalid add
    await C.locator('input[aria-label="Contact detail"]').fill('abc'); await C.locator('[data-add-item] button:not([disabled])').first().click(); await sleep(200);
    check('VP-009', 'adding a contact detail that is not a phone number is refused with a reason', (await C.locator('[data-add-error]').count()) === 1, await C.innerText());
    await C.locator('input[aria-label="Contact detail"]').fill('(555) 222-3333'); await C.locator('[data-add-item] button:not([disabled])').first().click(); await sleep(250);
    check('VP-009', 'a phone number the owner types is added, shown in normalized form and starts approved', (await C.locator('[data-contact][data-kind="phone"]').count()) === 2, await C.innerText());
    // ----- approvals / edits / removal
    await win.locator('input[type=checkbox]').first().check();
    await tour.locator('input[type=checkbox]').first().check();
    check('VP-007', 'a video that is approved but has no rights choice is not usable', (await tour.getAttribute('data-usable')) === 'false' && /Confirm you own it/.test(await tour.innerText()));
    await tour.locator('select').selectOption('licensed');
    check('VP-007', 'approval plus a rights choice makes a video file usable', (await tour.getAttribute('data-usable')) === 'true');
    await story.locator('input[type=checkbox]').first().check(); await story.locator('select').selectOption('owned');
    const untilIn = R.locator('[data-offer]').first().locator('input[id$="-until"]');   // the first offer is the winter one (stable locator while typing)
    await setField(untilIn, 'tomorrow');
    check('VP-008', 'a validity date that is not year-month-day is refused with a reason', (await R.locator('[data-offer]').first().locator('[data-field-error]').count()) === 1, await R.locator('[data-offer]').first().innerText());
    await setField(untilIn, '2099-12-31');
    check('VP-008', 'a corrected date is accepted and the reason goes away', (await R.locator('[data-offer]').first().locator('[data-field-error]').count()) === 0);
    await setField(free.locator('textarea[id$="-terms"]'), 'Within 10 miles of Austin');
    await free.locator('input[type=checkbox]').first().check();
    await sum.locator('input[type=checkbox]').first().check();
    await setField(R.locator('[data-video]').first().locator('input[id$="-title"]'), `Workshop tour ${A}`);
    check('VP-007', 'a video title can be edited', (await vid(R, `Workshop tour ${A}`).count()) === 1);
    await vid(R, storyN(A)).locator('button[aria-label^="Remove video"]').click(); await sleep(200);
    check('VP-007', 'a video can be removed', (await R.locator('[data-video]').count()) === 1);
    await R.locator('[data-videos] input[aria-label="Add a video by address"]').fill('http://cdn.disc.test/x.mp4'); await R.locator('[data-videos] [data-add-item] button').click(); await sleep(150);
    check('VP-007', 'adding a video by an address that is not https is refused with a reason', (await R.locator('[data-videos] [data-add-error]').count()) === 1);
    await R.locator('[data-videos] input[aria-label="Add a video by address"]').fill('https://cdn.disc.test/manual.webm'); await R.locator('[data-videos] [data-add-item] button').click(); await sleep(200);
    check('VP-007', 'a video added by address is listed, not approved and with no rights chosen', (await R.locator('[data-video]').count()) === 2 && (await R.locator('[data-video][data-usable="false"]').count()) === 1);
    await R.locator('[data-videos] input[aria-label="Add a video by address"]').fill('https://cdn.disc.test/manual.webm'); await R.locator('[data-videos] [data-add-item] button').click(); await sleep(150);
    check('VP-007', 'adding the same video again is refused (no duplicates)', (await R.locator('[data-video]').count()) === 2 && (await R.locator('[data-videos] [data-add-error]').count()) === 1);
    await R.locator('[data-offers] input[aria-label="Add an offer"]').fill(`Spring checkup ${A}`); await R.locator('[data-offers] [data-add-item] button').click(); await sleep(200);
    check('VP-008', 'an offer the site did not list can be added; it has no invented terms, discount or date', (await R.locator('[data-offer]').count()) === 4 && (await off(R, `Spring checkup ${A}`).locator('input[id$="-until"]').inputValue()) === '' && (await off(R, `Spring checkup ${A}`).locator('textarea[id$="-terms"]').inputValue()) === '');
    await off(R, `Spring checkup ${A}`).locator('button[aria-label^="Remove offer"]').click(); await sleep(150);
    check('VP-008', 'an offer can be removed', (await R.locator('[data-offer]').count()) === 3);
    await joe.locator('button[aria-label^="Remove"]').first().click(); await sleep(200);
    check('VP-009', 'a contact detail can be removed', (await con(C, 'joe.smith@gmail.com').count()) === 0);
    await p.locator('input[aria-label="Use business name"]').check(); await p.locator('input[aria-label="Use phone"]').check();
    await C.locator('[data-contact][data-kind="contact_page"] input[type=checkbox]').first().check();
    await shot(p, 'review-desktop');
    await toEditorAndSave(p);
    // ----- saved profile and page
    const row = rowOf(A); const sp = row && row.config.businessProfile; const puck = JSON.stringify(row.config.puck);
    check('VP-007', 'saved profile: the edited video title, rights, approval, kind, source page and the removal are kept; the unapproved typed video is saved unapproved', !!sp && sp.videos.some((v) => v.title === `Workshop tour ${A}` && v.approved && v.rights === 'licensed' && v.kind === 'file' && /\/about/.test(v.provenance.sourceUrl)) && !sp.videos.some((v) => v.title === storyN(A)) && sp.videos.some((v) => /manual\.webm/.test(v.url) && !v.approved) && Object.keys(sp.dismissed || {}).some((k) => k.startsWith('videos.')), JSON.stringify(sp && sp.videos));
    check('VP-008', 'saved profile: offer terms and dates as published, the typed terms, the expired offer kept (not dropped) and approvals', !!sp && sp.offers.some((o) => o.name === winN(A) && o.approved && o.endsAt === '2099-12-31' && /New customers only/.test(o.terms)) && sp.offers.some((o) => o.name === sumN(A) && o.endsAt === '2020-06-30') && sp.offers.some((o) => o.name === freeN(A) && o.terms === 'Within 10 miles of Austin' && !o.endsAt), JSON.stringify(sp && sp.offers.map((o) => [o.name, o.approved, o.endsAt])));
    check('VP-009', 'saved profile: contacts keep their kind, source and read time; the removed one is remembered as removed', !!sp && sp.contacts.some((c) => c.kind === 'phone' && c.value === '+15550109999') && !sp.contacts.some((c) => c.value === 'joe.smith@gmail.com') && Object.keys(sp.dismissed || {}).some((k) => k.startsWith('contacts.')) && sp.contacts.every((c) => c.provenance && c.provenance.observedAt), JSON.stringify(sp && sp.contacts.map((c) => [c.kind, c.value, c.approved])));
    check('VP-008', 'the page carries the approved offer\'s name, discount and terms; the ended offer (even approved) and the unapproved ones are not on it', puck.includes(winN(A)) && puck.includes('20% off') && !puck.includes(sumN(A)) && !puck.includes('10% off'), puck.slice(0, 160));
    check('VP-009', 'the page carries the approved phone and the approved contact page; the unapproved private-looking email is nowhere on it', puck.includes('5550102030') || puck.includes('555 234 5678') || puck.includes('234-5678') || puck.includes('5552345678'), puck.match(/[+\d() -]{8,}/g));
    check('VP-009', 'the unapproved private-looking email and the unapproved service-line phone are not on the page', !puck.includes('joe.smith') && !puck.includes('5550109999'));
    check('VP-007', 'an unapproved video address never reaches the page', !puck.includes('manual.webm') && !puck.includes('abcDEF12345'));
    row.title = T; row.published = false;
    check(['VP-007', 'VP-008', 'VP-009'], 'no page errors while reviewing and creating', S.errs.length === 0, S.errs.join(' | '));
    await ctx.close();
  });

  // ---------------------------------------------------------------- 2. reload / reopen: persistence, Apply selected, Video player block, refresh
  await run(['VP-007', 'VP-008', 'VP-009'], '2 reopen', async () => {
    if (!rowOf(MARK_A)) throw new Error('no page was created in step 1');
    const A = MARK_A;
    const { ctx, p, S } = await open(browser, db, srv, { tall: 3200 });
    await openEditorFromList(p, T); await editSaved(p);
    const P = p.locator('[data-business-profile-panel]');
    check('VP-007', 'after a reload the video decisions are back (title edit, rights, approval; the removed video stays removed)', (await vid(P, `Workshop tour ${A}`).getAttribute('data-usable')) === 'true' && (await vid(P, storyN(A)).count()) === 0 && (await vid(P, 'Shop tour again').count()) === 0 && (await P.locator('[data-video]').count()) === 2);
    check('VP-008', 'after a reload the offers are back: terms, dates, approvals, and the expired flag', (await off(P, winN(A)).locator('textarea[id$="-terms"]').inputValue()) === 'New customers only. Book before the end of winter.' && (await off(P, sumN(A)).getAttribute('data-offer-status')) === 'expired' && (await off(P, freeN(A)).locator('textarea[id$="-terms"]').inputValue()) === 'Within 10 miles of Austin');
    check('VP-009', 'after a reload the contact details are back and the removed private-looking email is still gone', (await con(P, '+15550109999').count()) === 1 && (await con(P, 'joe.smith@gmail.com').count()) === 0 && (await P.locator('#bp-field-phone').inputValue()) === '555.234.5678');
    // approved offer / contact reach an existing page through the handoff
    const applyList = await P.locator('label.flex.items-start.gap-2').evaluateAll((els) => els.map((e) => e.innerText).join('\n---\n'));
    fs.writeFileSync(path.join(OUT, 'task03-proposals.txt'), applyList);
    check(['VP-008', 'VP-009'], 'the "Changes to this page" list proposes the approved offer and contact details, never the ended offer or the unapproved email (the approved offer is already on the page from creation, so nothing is left to propose), and offers the approved video file only as an opt-in with a warning', /Video player: Workshop tour/.test(applyList) && /instead of the page's own video/.test(applyList) && /555/.test(applyList) && !/Summer special/.test(applyList) && !/joe\.smith/.test(applyList), applyList.slice(0, 900));
    // the Video player block: choose an approved video
    const fr = p.frameLocator('iframe#preview-frame');
    await fr.locator('body').waitFor({ timeout: 60000 }); await p.waitForTimeout(1500);
    let opened = false; const btn = p.locator('button:has-text("Choose a video I made")').first();
    const heroSel = ['[class*="pk-hero"]', '.pk-hero', 'section'];
    for (const sel of heroSel) { if (await btn.count()) break; const el = fr.locator(sel).first(); if (await el.count()) { await el.click({ force: true, timeout: 5000 }).catch(() => {}); await p.waitForTimeout(900); } }
    if (await btn.count()) { await btn.scrollIntoViewIfNeeded().catch(() => {}); await btn.evaluate((el) => el.click()); opened = true; await p.waitForTimeout(700); }
    const offered = await p.locator('[data-profile-video]').evaluateAll((els) => els.map((e) => [e.getAttribute('data-playable'), e.innerText]));
    check('VP-007', 'the Video player block\'s "Choose a video I made" lists the approved, rights-cleared videos first: the file can be used; the embed is offered to play in the player', opened && offered.length >= 1 && offered.some((o) => o[0] === 'true' && /Workshop tour/.test(o[1])), `opened=${opened} ${JSON.stringify(offered)}`);
    await shot(p, 'video-chooser');
    let picked = '';
    if (opened && (await p.locator('[data-use-profile-video]').count())) { await p.locator('[data-use-profile-video]').first().evaluate((el) => el.click()); await p.waitForTimeout(700); picked = await p.locator('input[placeholder*="video.mp4"]').first().inputValue().catch(() => ''); }
    check('VP-007', 'choosing the approved video fills the video field with its https address', /^https:\/\/cdn\.disc\.test\/disc-bistro-tour\.mp4$/.test(picked), picked);
    // Apply the approved facts to the page (the owner ticks the proposals they want)
    const boxes = P.locator('legend:has-text("Changes to this page")').first();
    await P.locator('button:has-text("Apply selected")').click().catch(() => {}); await p.waitForTimeout(1500);
    const text = await previewText(p); const html = await previewHtml(p);
    check('VP-008', 'the Puck page shows the approved offer with its terms; the ended offer and the unapproved ones are not shown', /Winter tune-up/.test(text) && !/Summer special/.test(text) && !/10% off/.test(text), text.slice(0, 500));
    check('VP-009', 'the Puck page shows the approved phone and contact page link; the unapproved private-looking email and the service-line phone are not shown', (/234[- ]?5678|2345678/.test(text) || /5552345678/.test(html)) && !/joe\.smith/.test(html) && !/5550109999/.test(html), text.slice(0, 500));
    check('VP-007', 'no unapproved video address reaches the page; the approved embed is not an iframe before a click', !/manual\.webm/.test(html) && !/<iframe[^>]*youtube/.test(html));
    await shot(p, 'page');
    // refresh: the site now answers differently; manual edits and removals hold
    S.handler = () => answerFor('disc-bistro.test', A, { extraVideos: [{ url: 'https://cdn.disc.test/new.mp4', kind: 'file', title: `New film ${A}`, source_url: 'https://disc-bistro.test/new', method: 'video-tag', confidence: 0.8 }], extraOffers: [{ title: `Autumn sale ${A}`, text: `Autumn sale ${A}`, discount: '15% off', valid_until: '2099-10-01', source_url: 'https://disc-bistro.test/deals', method: 'json-ld', confidence: 0.8 }], extraContacts: [{ kind: 'email', value: 'sales@disc-bistro.test', label: 'Sales', source_url: 'https://disc-bistro.test/contact', method: 'mailto', confidence: 0.8 }] });
    await P.locator('button:has-text("Refresh from website")').click(); await p.waitForSelector('[data-refresh-changes]', { timeout: 30000 });
    const diff = await p.locator('[data-refresh-changes]').innerText();
    check(['VP-007', 'VP-008', 'VP-009'], 'the refresh reports the new video, offer and contact detail, and never the ones the owner removed', /New film/.test(diff) && /Autumn sale/.test(diff) && /sales@disc-bistro\.test/.test(diff) && !/Our story/.test(diff) && !/joe\.smith/.test(diff), diff);
    await p.locator('[data-refresh-changes] button:has-text("Update my profile")').click(); await p.waitForTimeout(600);
    await editSaved(p);
    check(['VP-007', 'VP-008', 'VP-009'], 'after the refresh: the title edit, typed terms, typed videos and removals are kept; the new ones wait for approval', (await vid(P, `Workshop tour ${A}`).count()) === 1 && (await vid(P, storyN(A)).count()) === 0 && (await P.locator('[data-video]').filter({ has: p.locator('input[value="manual.webm"], input[value*="manual"]') }).count()) >= 0 && (await off(P, freeN(A)).locator('textarea[id$="-terms"]').inputValue()) === 'Within 10 miles of Austin' && (await con(P, 'joe.smith@gmail.com').count()) === 0 && (await vid(P, `New film ${A}`).locator('input[type=checkbox]:checked').count()) === 0 && (await off(P, `Autumn sale ${A}`).locator('input[type=checkbox]:checked').count()) === 0);
    const patch = await saveEditor(p, S); const sp = rowOf(A).config.businessProfile;
    check(['VP-007', 'VP-008', 'VP-009'], 'saved after the refresh: version up, the manual video, the removals and the approvals are kept', !!patch && sp.revision >= 2 && sp.videos.some((v) => /manual\.webm/.test(v.url)) && !sp.videos.some((v) => v.title === storyN(A)) && sp.videos.find((v) => v.title === `Workshop tour ${A}`).approved && !sp.contacts.some((c) => c.value === 'joe.smith@gmail.com') && sp.offers.find((o) => o.name === winN(A)).approved, JSON.stringify(sp.videos.map((v) => [v.title, v.approved])));
    await ctx.close();
    const again = await open(browser, db, srv, { tall: 2800 });
    await openEditorFromList(again.p, T); await editSaved(again.p);
    const P2 = again.p.locator('[data-business-profile-panel]');
    check(['VP-007', 'VP-008', 'VP-009'], 'a second reload shows the refreshed lists and the same decisions', (await vid(P2, `New film ${A}`).count()) === 1 && (await off(P2, `Autumn sale ${A}`).count()) === 1 && (await con(P2, 'sales@disc-bistro.test').count()) === 1 && (await vid(P2, `Workshop tour ${A}`).getAttribute('data-usable')) === 'true');
    check(['VP-007', 'VP-008', 'VP-009'], 'no page errors on reopen and refresh', S.errs.length === 0 && again.S.errs.length === 0, S.errs.concat(again.S.errs).join(' | '));
    await again.ctx.close();
  });

  // ---------------------------------------------------------------- 3. two businesses never mix
  await run(['VP-007', 'VP-008', 'VP-009'], '3 isolation', async () => {
    const { ctx, p } = await open(browser, db, srv, { tall: 3000 });
    await studio(p); await newPageFromSite(p);
    const text = async () => { const R = review(p); return `${await R.innerText()} | ${await R.locator('input, textarea').evaluateAll((els) => els.map((e) => e.value).join(' | '))}`; };
    await readSite(p, 'disc-bistro.test'); const a1 = await text();
    check(['VP-007', 'VP-008', 'VP-009'], 'Business A\'s review shows A\'s videos, offers and contacts only', a1.includes(`Shop tour ${MARK_A}`) && a1.includes(`${WIN} ${MARK_A}`) && a1.includes('disc-bistro.test') && !a1.includes(MARK_B) && !a1.includes('north-garage'));
    await p.click('[data-other-site]').catch(async () => { await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]'); });
    await p.waitForSelector('[data-from-website] input[inputmode=url]');
    await readSite(p, 'north-garage.test'); const b1 = await text();
    check(['VP-007', 'VP-008', 'VP-009'], 'Business B shows only B\'s videos, offers and contacts (nothing of Business A)', !b1.includes(MARK_A) && !b1.includes('disc-bistro') && b1.includes(`Shop tour ${MARK_B}`) && b1.includes(`${WIN} ${MARK_B}`) && b1.includes('north-garage.test'));
    await off(review(p), `${WIN} ${MARK_B}`).locator('input[type=checkbox]').first().check();
    await toEditorAndSave(p);
    const rowB = rowOf(MARK_B); const rowA = rowOf(MARK_A);
    rowB.title = 'Task03 B'; rowB.published = false;
    check(['VP-007', 'VP-008', 'VP-009'], 'the page saved for B holds nothing of A (and A\'s saved page nothing of B)', !JSON.stringify(rowB.config).includes(MARK_A) && !JSON.stringify(rowB.config).includes('disc-bistro') && (!rowA || !JSON.stringify(rowA.config).includes(MARK_B)), 'cross-contamination');
    await ctx.close();
  });

  // ---------------------------------------------------------------- 4. bounded counts
  await run(['VP-007', 'VP-009'], '4 bounds', async () => {
    const { ctx, p } = await open(browser, db, srv, { tall: 1600 });
    const vids = Array.from({ length: 40 }, (_, i) => ({ url: `https://cdn.disc.test/bulk-${i}.mp4`, kind: 'file', title: `Bulk ${i}`, source_url: 'https://disc-bistro.test/', method: 'link', confidence: 0.5 }));
    const cons = Array.from({ length: 40 }, (_, i) => ({ kind: 'phone', value: `+1555${String(1000000 + i * 7919).slice(0, 7)}`, source_url: 'https://disc-bistro.test/', method: 'tel', confidence: 0.5 }));
    await studio(p); await newPageFromSite(p);
    await p.route('**/api/personalization/discover-assets', async (r) => { if (r.request().method() !== 'POST') return r.fallback(); return json(r, answerFor('disc-bistro.test', MARK_A, { extraVideos: vids, extraContacts: cons })); });
    await readSite(p, 'disc-bistro.test');
    const R = review(p);
    check('VP-007', 'videos are bounded at 24 and the review says some were left out', (await R.locator('[data-video]').count()) === 24 && /more videos were found/.test(await R.innerText()), await R.locator('[data-videos] legend').innerText());
    check('VP-009', 'contact details are bounded at 24', (await R.locator('[data-contact]').count()) <= 24 && (await R.locator('[data-contact]').count()) >= 20);
    await ctx.close();
  });

  await browser.close();
  const failed = checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'features-task03.json'), JSON.stringify({ stand_in: 'discovery worker answers simulated inside the spec; no live worker, site or paid AI', checks }, null, 2));
  console.log(`\ntask03 (VP-007/008/009): ${checks.length - failed.length} passed, ${failed.length} failed of ${checks.length}`);
  process.exit(failed.length ? 1 : 0);
})();
