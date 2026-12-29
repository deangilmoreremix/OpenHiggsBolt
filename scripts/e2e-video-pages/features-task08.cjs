// Browser checks for Video Pages VP-022 (Automatic Contact Sections), VP-023 (Automatic Logo Import), VP-024 (Logo Variations).
//   E2E_OUT=<dir> PORT=3708 FAKE_PORT=54708 NEXT_BUNDLER_FLAG="" SPECS=task08 bash scripts/e2e-video-pages/run.sh
//
// HONEST LABELS
//  * The discovery worker is a STAND-IN answered from this file in the worker's own snake_case shape. NO live Beam worker, NO live website, NO paid AI.
//  * The logo pictures are SVG files served from a stand-in host (img.t8.test) by the browser route; one of them is served WITHOUT a CORS header on purpose
//    (the "unreadable" case). The media library upload (/api/assets/library) is a stand-in that stores nothing outside this run.
//  * /api/landing-pages is a stand-in route in front of the REAL data layer (src/lib/landingPages/server/pages.js: createPage, updatePage with the publish gate,
//    getOwnedPage, listPages) over the stand-in Supabase REST server, so the page the browser creates is the page the REAL /p/<id> route renders.
//    Clerk is signed out (the owner is a fixed id), Supabase RLS is not exercised.
//  * Everything the browser runs (picker, review, summary, logo panel, Puck editor, studio) is production code.
const { chromium, request } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || '3111'}`; const FAKE = process.env.FAKE || `http://127.0.0.1:${process.env.FAKE_PORT || '54399'}`;
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) }).catch(() => {});
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const IMG = 'https://img.t8.test/';
const A = 'ALPHA' + Date.now(); const B = 'BETA' + Date.now();   // marks that make A's and B's words unmistakable
const SITE_A = 'luna-trattoria.test'; const SITE_B = 'harbor-dental.test';
const USER_A = 'user_a'; const USER_B = 'user_b';
const LEAKS = /ownConfirmed|dismissed|businessProfile|provenance|"confidence"|\\"confidence\\"|sourceUrl|"approved"|\\"approved\\"|"sources"|\\"sources\\"|discoveredAssets|reviewFlag/;



// ------------------------------------------------------------------ pictures: dark glyph on see-through, white glyph on see-through, an opaque square, one with no CORS header
const glyph = (fill, w = 600, h = 150, bg = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ''}<rect x="${w * 0.1}" y="${h * 0.2}" width="${w * 0.8}" height="${h * 0.6}" rx="10" fill="${fill}"/></svg>`;
const imgRoute = (r) => {
  const u = r.request().url();
  // The share image is the "unreadable" case: a plain <img> shows it, but a read that needs the website's permission (fetch, or crossorigin images) is refused, as a website without CORS headers does.
  if (/-og\.jpg/.test(u) && r.request().headers().origin) return r.abort('failed').catch(() => {});
  const open = true;
  const body = /-logo-white/.test(u) ? glyph('#ffffff') : /-logo\.svg|-logo-b/.test(u) ? glyph('#111827') : /-favicon/.test(u) ? glyph('#0e7490', 64, 64) : /-apple-touch/.test(u) ? glyph('#0e7490', 180, 180, '#f59e0b') : /-og\.jpg/.test(u) ? glyph('#444444', 1200, 630, '#dddddd') : svg('#c0392b');
  return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: open ? { 'access-control-allow-origin': '*' } : {}, body }).catch(() => {});
};
const day = (n) => new Date(Date.now() + n * 864e5).toISOString().slice(0, 10);
const answerFor = (host, mark) => {
  const S = `https://${host}/`; const slug = host.split('.')[0]; const dental = host === SITE_B;
  const a = (file, category, extra = {}) => ({ source_url: `${IMG}${slug}-${file}`, preview_url: `${IMG}${slug}-${file}`, category, confidence: 0.9, ...extra });
  return {
    status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 6,
    discoveredAssets: [
      a('logo.svg', 'logo', { width: 600, height: 150, context_text: 'header-logo', alt_text: `${slug} logo` }),
      a('logo-white.svg', 'logo', { width: 600, height: 150, context_text: 'footer-logo', alt_text: `${slug} light logo` }),
      a('favicon-32.svg', 'logo', { width: 64, height: 64, context_text: 'site-icon' }),
      a('apple-touch-icon.svg', 'logo', { width: 180, height: 180, context_text: 'apple-touch-icon' }),
      a('og.jpg', 'logo', { width: 1200, height: 630, context_text: 'opengraph' }),
      a('secret-logo.svg', 'logo', { width: 300, height: 100, alt_text: `SECRETLOGO ${mark}` }),
      a('unlicensed-logo.svg', 'logo', { width: 300, height: 100, alt_text: `UNLICENSEDLOGO ${mark}` }),
      a('gallery-1.jpg', 'gallery', { width: 1200, height: 800, alt_text: `Kitchen ${mark}` }),
    ],
    businessProfile: {
      website: S, name: dental ? `Harbor Dental ${mark}` : `Luna Trattoria ${mark} 寿司`, category: dental ? 'dentist' : 'restaurant', extracted_at: '2026-12-01T09:00:00Z', city: dental ? 'Portland' : 'Austin',
      about_text: dental ? `Gentle family dentistry ${mark}. We see children and adults.` : `A family kitchen in the old town ${mark}. We make pasta by hand every morning.`,
      address: { value: dental ? '5 Pier Rd, Portland, OR 97201' : '1 Main St, Austin, TX 78701', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      phone: { value: dental ? '+1 503 555 0100' : '+1 512 555 0111', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      email: { value: dental ? 'hello@harbor-dental.test' : 'hello@luna-trattoria.test', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      opening_hours: [{ day: 'Monday', open: '09:00', close: '17:00' }, { day: 'Tuesday', open: '09:00', close: '17:00' }, { day: 'Wednesday', open: '09:00', close: '17:00' }],
      social_profiles: { facebook: `https://facebook.com/${slug}`, x: 'http://insecure.test/a' },
      brand: { primary_color: '#c0392b', palette: ['#c0392b'], typography: 'Lato', source_url: S, confidence: 0.8 },
      products: [], services: [{ name: `Dine in ${mark}`, description: 'Lunch and dinner.', source_url: S, confidence: 0.9 }], testimonials: [], faqs: [], offers: [],
      contact_points: dental ? [{ kind: 'phone', value: '+1 503 555 0188', label: 'Front desk', source_url: S, confidence: 0.8 }] : [
        { kind: 'phone', value: '+1 512 555 0199', label: 'Sales', source_url: `${S}contact`, confidence: 0.8 },
        { kind: 'phone', value: '+1 512 555 0777', label: 'SECRETPHONE', source_url: `${S}contact`, confidence: 0.8 },
        { kind: 'email', value: 'secret.sales@acme-secret.test', source_url: `${S}contact`, confidence: 0.8 },
        { kind: 'email', value: 'bookings@luna-trattoria.test', source_url: `${S}contact`, confidence: 0.8 },
      ],
      locations: dental ? [{ location_id: 'l1', name: `Harbor Clinic ${mark}`, address: '5 Pier Rd, Portland, OR 97201', city: 'Portland', phone: '+1 503 555 0100', source_url: `${S}contact`, confidence: 0.85 }] : [
        { location_id: 'l1', name: `Downtown ${mark}`, address: '1 Main St, Austin, TX 78701', city: 'Austin', phone: '+1 512 555 0111', hours: 'Mon-Fri 9am-5pm', source_url: `${S}contact`, method: 'json-ld', confidence: 0.85 },
        { location_id: 'l2', name: `Annex </script><script>window.__pwned=8</script> ${mark}`, address: '3 Side St, Austin, TX 78702', city: 'Austin', phone: '+1 512 555 0122', hours: 'By appointment', source_url: `${S}contact`, confidence: 0.85 },
        { location_id: 'l3', name: `SECRETBRANCH ${mark}`, address: '99 Hidden Rd, Austin, TX 78703', city: 'Austin', phone: '+1 512 555 0666', source_url: `${S}contact`, confidence: 0.85 },
      ],
      video_items: [{ url: `https://www.youtube.com/embed/${dental ? 'dentalVID01' : 'abcDEF12345'}`, kind: 'embed', provider: 'youtube', title: `Our story ${mark}`, source_url: S, method: 'iframe', confidence: 0.85 }],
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
  await p.route(/img\.t8\.test/, imgRoute);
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


/** Approve what the owner wants on the page. Never SECRET* or UNLICENSED*; the unlicensed logo is "approved" but its rights are third party. */
async function approveAll(p, mark) {
  await p.evaluate(() => { document.querySelectorAll('input[type=checkbox]').forEach(() => {}); });
  const labels = await p.evaluate(() => Array.from(document.querySelectorAll('input[type=checkbox]')).map((c) => c.getAttribute('aria-label') || '').filter((l) => /^Use /.test(l)));
  for (const l of labels) {
    if (/SECRET|0777|secret\./i.test(l)) continue;
    await p.evaluate((lab) => { const c = Array.from(document.querySelectorAll('input[type=checkbox]')).find((x) => x.getAttribute('aria-label') === lab); if (c && !c.checked && !c.disabled) c.click(); }, l);
  }
  await p.locator('select[aria-label^="Rights for video"]').first().selectOption('owned').catch(() => {});
  const assets = review(p).locator('[data-asset]'); const n = await assets.count();
  for (let i = 0; i < n; i += 1) {
    const a = assets.nth(i); const src = (await a.locator('img').first().getAttribute('src').catch(() => '')) || '';
    if (/secret-logo|gallery/.test(src)) continue;   // the secret logo stays unapproved; the gallery picture is not a logo
    await a.locator('select').first().selectOption(/unlicensed/.test(src) ? 'third_party' : 'owned').catch(() => {});
    const b = a.locator('button[aria-pressed="false"]').first(); if (await b.count()) await b.click().catch(() => {});
  }
  await p.waitForTimeout(400);
}

const comps = (n, out = []) => { if (Array.isArray(n)) n.forEach((x) => comps(x, out)); else if (n && typeof n === 'object') { if (n.type && n.props) out.push(n); Object.values(n).forEach((x) => comps(x, out)); } return out; };
const snap = async (p, name) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `task08-${name}.png`) }); };
const SECRETS = /SECRETLOGO|UNLICENSEDLOGO|secret-logo|unlicensed-logo|SECRETPHONE|555[ -]?0777|5550777|secret\.sales|acme-secret|SECRETBRANCH|555[ -]?0666|99 Hidden/i;
const LIB = { uploads: [], puts: 0 };
/** The media library stand-in: the real upload path (POST -> PUT -> register) answered locally; nothing leaves this run. */
async function libraryStandIn(p) {
  await p.route('**/api/assets/library/upload', (r) => { const b = JSON.parse(r.request().postData() || '{}'); LIB.uploads.push(b); return json(r, { uploadUrl: `https://store.t8.supabase.co/put/${LIB.uploads.length}`, url: `https://store.t8.supabase.co/files/${encodeURIComponent(b.name || 'f')}`, storagePath: `u/${b.name}` }); });
  await p.route('https://store.t8.supabase.co/**', (r) => { if (r.request().method() === 'PUT') { LIB.puts += 1; return r.fulfill({ status: 200, body: '' }); } return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body: glyph('#111827') }); });
  await p.route(/\/api\/assets\/library$/, (r) => { if (r.request().method() === 'POST') { const b = JSON.parse(r.request().postData() || '{}'); return json(r, { asset: { id: `lib-${LIB.uploads.length}`, kind: 'image', name: b.name, url: b.url } }); } return json(r, { assets: [] }); });
}
const logoPanel = async (p) => { const d = p.locator('[data-logo-variants]'); if (!(await d.getAttribute('open'))) await d.locator('> summary').click(); await p.waitForTimeout(300); return d; };
const kindOf = (puck, kind) => comps(puck).find((c) => c.props?.autoFilled?.kind === kind);
const ALL = ['VP-022', 'VP-023', 'VP-024'];

(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const tplLib = await import(path.join(__dirname, '../../src/lib/landingPages/templates.js'));
  const typesOf = (t) => comps(t.puckData).map((c) => c.type);
  const DESIGN = tplLib.TEMPLATES.find((t) => ['NavBar', 'Hero', 'Footer'].every((x) => typesOf(t).includes(x)) && !typesOf(t).includes('ContactDetails')).id;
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
  const pickDesign = async (p) => { await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 }); await p.locator('[data-show-all-designs]').click(); await p.locator(`[data-pick-design="${DESIGN}"]`).click(); await p.waitForSelector('[data-creation-summary]', { timeout: 30000 }); };

  // ================================================================ 1. discover -> review -> approve -> pick logo / variants / contacts -> create -> save
  await run(ALL, '1 flow', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, height: 1500 });
    await libraryStandIn(p); LIB.uploads.length = 0; LIB.puts = 0;
    await toStudio(p); await readSite(p, SITE_A);
    const rv = await review(p).innerText();
    check('VP-023', 'the review lists every logo the scan found (header, footer, site icon, apple-touch, share image) as pictures to approve', (await review(p).locator('[data-asset]').count()) >= 7 && /logo/i.test(rv), rv.slice(0, 200));
    check('VP-022', 'no contact detail is approved until the owner approves it', !(await p.locator('input[aria-label^="Use phone"]').first().isChecked()));
    await approveAll(p, A);
    await pickDesign(p);
    // ---- the logo panel (VP-023 / VP-024)
    const lp = await logoPanel(p);
    const ids = await lp.locator('[data-logo-candidate]').count(); const lt = await lp.innerText();
    check('VP-023', 'only approved, rights-cleared logos are offered (5 of 7): the unapproved and the third-party-rights logos are absent', ids === 5 && !SECRETS.test(await lp.innerHTML()), `${ids} ${lt.slice(0, 200)}`);
    check('VP-023', 'a logo shown from the website carries the hotlink warning and a Keep a copy button (nothing is copied yet)', (await lp.locator('[data-logo-hotlink]').count()) === 5 && (await lp.locator('[data-logo-keep]').count()) === 5 && LIB.uploads.length === 0);
    await lp.locator('[data-logo-check]').click(); await p.waitForFunction(() => /checked/.test(document.querySelector('[data-logo-message]')?.textContent || ''), null, { timeout: 60000 });
    const msg = await lp.locator('[data-logo-message]').innerText();
    check('VP-024', 'Check logos measures them in the browser and reports the one the website does not allow us to read, with the reason, instead of guessing', /4 of 5/.test(msg) && (await lp.locator('[data-logo-unreadable]').count()) === 1 && /does not allow other sites to read it/.test(await lp.locator('[data-logo-unreadable]').first().innerText()), msg);
    const cl = async (id) => (await lp.locator(`[data-logo-candidate="${id}"]`).innerText());
    const cards = await lp.locator('[data-logo-candidate]').evaluateAll((els) => els.map((e) => ({ id: e.getAttribute('data-logo-candidate'), t: e.innerText, previews: e.querySelectorAll('[data-logo-preview]').length, src: (e.querySelector('img') || {}).src })));
    const head = cards.find((c) => /luna-trattoria-logo\.svg/.test(c.src || '')); const white = cards.find((c) => /logo-white/.test(c.src || '')); const icon = cards.find((c) => /favicon/.test(c.src || '')); const touch = cards.find((c) => /apple-touch/.test(c.src || ''));
    check('VP-024', 'classification from the measured pixels: dark see-through = for light backgrounds, white see-through = for dark backgrounds, square = icon; each says why', !!head && !!white && !!icon && /Dark logo, for light/.test(head.t) && /Measured here/.test(head.t) && /Light logo, for dark/.test(white.t) && /Icon/.test(icon.t) && /Icon/.test(touch.t), JSON.stringify(cards.map((c) => c.t.slice(0, 90))));
    check('VP-024', 'every logo is previewed side by side on a light, a dark and the brand-colour background, with a contrast reading', cards.every((c) => c.previews >= 3) && /Hard to read|Reads well/.test(head.t), JSON.stringify(cards.map((c) => c.previews)));
    check('VP-024', 'the unreadable picture says its contrast is not known (nothing guessed)', /not measured|not known/i.test(cards.find((c) => /og\.jpg/.test(c.src || '')).t));
    const reason = (s) => lp.locator(`[data-logo-slot-reason="${s}"]`).innerText();
    check('VP-024', 'each slot has an automatic suggestion with a reason; hero, tab icon and share image are only used when the owner assigns them', /Suggested/.test(await reason('header')) && /Dark logo/.test(await reason('header')) && /only used if you assign/.test(await reason('hero')) && /Suggested/.test(await reason('favicon')), `${await reason('header')} | ${await reason('hero')}`);
    await lp.locator('[data-logo-use-suggestion="hero"]').click(); await lp.locator('[data-logo-use-suggestion="favicon"]').click();
    check('VP-024', 'the owner assigns a variant to a slot (hero on dark gets the light version; the tab icon gets the square icon)', (await lp.locator('select[data-logo-slot-select="hero"]').inputValue()) !== '' && (await lp.locator('select[data-logo-slot-select="favicon"]').inputValue()) !== '' && /You assigned/.test(await reason('hero')), await reason('hero'));
    await snap(p, 'logo-panel');
    // ---- the contact picker (VP-022)
    const ck = p.locator('[data-catalog-kind="contact"]'); await ck.waitFor({ timeout: 10000 });
    const ct = await ck.innerText();
    check('VP-022', 'the contact pick lists the approved phone, email and branches; the unapproved phone, email and branch are absent', /555-0199|Sales/.test(ct) && /Downtown/.test(ct) && /Annex/.test(ct) && !SECRETS.test(await ck.innerHTML()), ct.slice(0, 400));
    check('VP-022', 'the pick step says in plain words that these are the business\u2019s own details and never change the sender\u2019s booking link, buttons or lead form', /never changed/.test(await ck.locator('[data-contact-sender-note]').innerText()));
    await ck.locator('[data-contact-protect]').check();
    const sum = await p.locator('[data-summary-filled]').innerText(); const sl = await p.locator('[data-summary-logos]').innerText();
    check('VP-022', 'the creation summary lists the contact section among what is filled, and shows the sender note', /contact/i.test(sum) && /never changed/.test(sl) && !SECRETS.test(sum + sl), (sum + ' || ' + sl).slice(0, 900));
    check(['VP-023', 'VP-024'], 'the summary says, per logo slot, which logo is used and why (header: dark logo; hero: the owner\u2019s light logo)', /Header/.test(sl) && /Dark logo/.test(sl) && /Hero/.test(sl) && /Light logo/.test(sl), sl.slice(0, 700));
    await snap(p, 'summary-pick');
    check(ALL, 'nothing is created yet and nothing was uploaded', S.creates.length === 0 && LIB.uploads.length === 0);
    await p.locator('[data-profile-video]').first().click(); await p.waitForSelector('[data-picked-video]'); await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    const cfg = S.creates[0].config; const cs = JSON.stringify({ ...cfg, businessProfile: undefined }); made.A = { body: S.creates[0] };
    const nav = comps(cfg.puck).find((c) => c.type === 'NavBar'); const hero = comps(cfg.puck).find((c) => c.type === 'Hero'); const foot = comps(cfg.puck).find((c) => c.type === 'Footer'); const cd = comps(cfg.puck).find((c) => c.type === 'ContactDetails');
    check('VP-023', 'the header logo is the approved dark logo, alt text = business name, size limits and intrinsic shape set, with a marker', !!nav && nav.props.logo === `${IMG}luna-trattoria-logo.svg` && nav.props.logoAlt.includes(`Luna Trattoria ${A}`) && nav.props.logoW === 600 && nav.props.logoH === 150 && nav.props.logoMax <= 44 && !!nav.props.logoAuto?.sig, JSON.stringify(nav && nav.props).slice(0, 400));
    check('VP-024', 'the hero shows the light logo the owner assigned; the footer logo is the site\u2019s footer logo on a backing chip (light on a light page)', !!hero && /logo-white/.test(hero.props.logo || '') && !!foot && /logo-white/.test(foot.props.logo || '') && !!foot.props.logoBacking, JSON.stringify([hero && hero.props.logo, foot && foot.props.logo, foot && foot.props.logoBacking]));
    check('VP-024', 'the tab icon is saved in the page\u2019s publish settings from the owner\u2019s assignment; the share image is not set because the owner did not assign it', /favicon-32/.test(cfg.publish?.favicon || '') && !cfg.publish?.ogImage, JSON.stringify(cfg.publish));
    check('VP-022', 'the contact section holds the approved details with a marker; email protection is on; every link is tel / mailto / https; no unapproved text', !!cd && cd.props.protect === 'yes' && cd.props.items.some((i) => i.kind === 'phone' && /^tel:\+1\d{10}$/.test(i.to)) && cd.props.items.some((i) => i.kind === 'location') && !!cd.props.autoFilled?.sig && cd.props.items.every((i) => !i.to || /^(https:|tel:|mailto:)/.test(i.to)) && !SECRETS.test(cs), JSON.stringify(cd && cd.props.items).slice(0, 500));
    check('VP-022', 'the sender\u2019s own CTA bar and lead form destinations are exactly the design\u2019s own', (() => { const d0 = tplLib.TEMPLATES.find((t) => t.id === DESIGN).puckData; const dest = (puck) => JSON.stringify(comps(puck).filter((c) => c.type !== 'ContactDetails').map((c) => [c.type, c.props.url, c.props.buttons, c.props.cta, c.props.bookingUrl, c.props.afterSubmitUrl])); return dest(cfg.puck) === dest(d0); })());
    check(ALL, 'no unapproved / unlicensed / rejected text anywhere in the saved page', !SECRETS.test(cs), (cs.match(new RegExp(`.{40}(${SECRETS.source}).{20}`, 'i')) || [''])[0]);
    check('VP-024', 'the saved profile keeps the slot assignments and what was measured', !!cfg.businessProfile?.brand?.logoSlots?.hero && !!cfg.businessProfile?.brand?.logoSlots?.favicon && cfg.businessProfile.assets.some((a) => a.hasTransparency === true && typeof a.meanLuminance === 'number'), JSON.stringify(cfg.businessProfile?.brand));
    for (const r of await srv.listPages(db, USER_A)) { const full = await srv.getOwnedPage(db, USER_A, r.id); if (JSON.stringify(full.config || {}).includes(`Luna Trattoria ${A}`)) { made.A.id = r.id; break; } }
    check(ALL, 'no page errors in the flow', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  // ================================================================ 2. editor: hand edit, Refresh respects it, save, reload, reopen, copy, one-colour
  await run(ALL, '2 editor', async () => {
    if (!made.A?.id) throw new Error('no page from scenario 1');
    const open2 = async () => { const o = await open(browser, srv, db, { user: USER_A, height: 1500, path: `/harness-e2e-cue?page=${made.A.id}` }); await libraryStandIn(o.p); await o.p.waitForSelector('text=Quality check', { timeout: 240000 }); await o.p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await o.p.waitForTimeout(3500); return o; };
    let e = await open2();
    const row0 = await srv.getOwnedPage(db, USER_A, made.A.id); const cd0 = kindOf(row0.config.puck, 'contact');
    check('VP-022', 'the reopened page keeps the contact marker and the saved choice to hide the email until clicked', !!cd0 && cd0.props.protect === 'yes');
    await e.p.locator('[data-business-profile-panel] > button').click(); await e.p.waitForTimeout(500);
    await e.p.locator('[data-sections-panel] > summary').click(); await e.p.waitForTimeout(300);
    const lp = await logoPanel(e.p);
    check('VP-024', 'after save and reopen the owner\u2019s slot assignments are still in the panel (hero, tab icon)', (await lp.locator('select[data-logo-slot-select="hero"]').inputValue()) !== '' && (await lp.locator('select[data-logo-slot-select="favicon"]').inputValue()) !== '');
    check('VP-022', 'the editor panel lists the contact section as filled from approved details, with the sender note', /Filled from your approved details/.test(await e.p.locator('[data-catalog-kind="contact"]').innerText()) && (await e.p.locator('[data-contact-sender-note]').count()) === 1);
    const fr = e.p.frameLocator('iframe#preview-frame');
    // hand edit 1: a branch card row of the contact section removed
    await fr.locator(`[data-puck-component="${cd0.props.id}"]`).first().click(); await e.p.waitForTimeout(1500);
    const del = e.p.locator('[class*="ArrayFieldItem"]:has([class*="ArrayFieldItem-summary"]) button[aria-label="Delete"]').nth(0);
    let edited = false; if (await del.count()) { await del.evaluate((el) => el.click()); edited = true; } await e.p.waitForTimeout(800);
    check('VP-022', 'a detail of the contact section was removed by hand in the editor', edited);
    // hand edit 2: the header logo address typed by hand
    const nav0 = comps(row0.config.puck).find((c) => c.type === 'NavBar');
    await fr.locator(`[data-puck-component="${nav0.props.id}"]`).first().click(); await e.p.waitForTimeout(1500);
    const field = e.p.locator('input[id$="logo"], input[id*="_logo"], input[id*="-logo"]').first();
    await field.evaluate((el, v) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, v); el.dispatchEvent(new Event('input', { bubbles: true })); }, 'https://mine.test/own-logo.png'); await e.p.waitForTimeout(800);
    await e.p.locator('[data-refresh-approved]').click(); await e.p.waitForTimeout(1500);
    const rtxt = await e.p.locator('[data-refresh-result]').innerText();
    check(['VP-022', 'VP-023'], '"Refresh from approved profile" leaves both the hand-edited contact section and the hand-typed logo alone and says so', /by hand/.test(rtxt) && (await e.p.locator('[data-refresh-kept] li').count()) >= 2, rtxt);
    e.S.dialogAnswer = false; e.S.dialogs.length = 0;
    await e.p.locator('[data-refresh-force]').first().click(); await e.p.waitForTimeout(500);
    check(['VP-022', 'VP-023'], 'replacing a hand edit asks first; declining keeps it', e.S.dialogs.some((d) => /by hand/.test(d)));
    e.S.dialogs.length = 0;
    await lp.locator('[data-logo-apply]').click(); await e.p.waitForTimeout(600);
    check('VP-023', '"Apply logos to the page" asks before replacing a logo the owner typed; declining keeps it', e.S.dialogs.some((d) => /put a logo here yourself/.test(d)));
    e.S.dialogAnswer = true;
    await e.p.getByRole('button', { name: 'Save', exact: true }).first().click(); await e.p.waitForTimeout(3000);
    const saved = e.S.patches.at(-1)?.config?.puck; const cdS = saved && kindOf(saved, 'contact'); const navS = saved && comps(saved).find((c) => c.type === 'NavBar');
    check('VP-022', 'save keeps the hand edit (a detail removed) and the original fingerprint', !!cdS && cdS.props.items.length === cd0.props.items.length - 1 && cdS.props.autoFilled.sig === cd0.props.autoFilled.sig, JSON.stringify(cdS && cdS.props.autoFilled));
    check('VP-023', 'save keeps the hand-typed logo address', !!navS && navS.props.logo === 'https://mine.test/own-logo.png', JSON.stringify(navS && navS.props.logo));
    // keep a copy (explicit) on the light logo
    const before = LIB.uploads.length;
    await lp.locator('[data-logo-candidate]').filter({ has: e.p.locator('img[src*="logo-white"]') }).locator('[data-logo-keep]').first().click(); await e.p.waitForTimeout(2500);
    check('VP-023', 'Keep a copy stores the logo in the owner\u2019s library through the real upload path (only on this click); the card then says a copy is kept', LIB.uploads.length === before + 1 && /^image\/(svg\+xml|png)$/.test(LIB.uploads.at(-1).type) && (await lp.locator('[data-logo-hotlink]').count()) === 4, JSON.stringify(LIB.uploads.at(-1)));
    // one-colour version: make, preview, discard, make again, keep, undo
    const headCard = lp.locator('[data-logo-candidate]').filter({ hasText: 'Dark logo, for light' }).first();
    const up0 = LIB.uploads.length;
    await headCard.locator('[data-logo-onecolour="white"]').click(); await e.p.waitForSelector('[data-logo-made]', { timeout: 15000 });
    const mt = await e.p.locator('[data-logo-made]').innerText();
    check('VP-024', 'the one-colour version is previewed on light, dark and brand backgrounds, says nothing is saved until kept, and uploads nothing yet', /Nothing is saved until you keep it/.test(mt) && (await e.p.locator('[data-logo-made] img').count()) >= 2 && LIB.uploads.length === up0, mt);
    await snap(e.p, 'one-colour-preview');
    await e.p.locator('[data-logo-made-discard]').click(); await e.p.waitForTimeout(300);
    check('VP-024', 'discarding the preview leaves no new logo behind', (await e.p.locator('[data-logo-made]').count()) === 0 && (await lp.locator('[data-logo-generated]').count()) === 0);
    await headCard.locator('[data-logo-onecolour="white"]').click(); await e.p.waitForSelector('[data-logo-made]', { timeout: 15000 });
    await e.p.locator('[data-logo-made-keep]').click(); await e.p.waitForSelector('[data-logo-generated]', { timeout: 15000 }).catch(async (err) => { throw new Error(`${err.message.slice(0, 80)} message=${await e.p.locator('[data-logo-message]').innerText().catch(() => 'none')} uploads=${JSON.stringify(LIB.uploads.slice(-2))}`); });
    const gen = lp.locator('[data-logo-candidate]:has([data-logo-generated])');
    check('VP-024', 'keeping it adds a NEW logo labelled "Made from your logo (one colour)", uploaded once as a PNG; the original is untouched', LIB.uploads.length === up0 + 1 && LIB.uploads.at(-1).type === 'image/png' && /Made from your logo/.test(await gen.innerText()) && (await lp.locator('[data-logo-candidate]').count()) === 6, JSON.stringify(LIB.uploads.at(-1)));
    await gen.locator('[data-logo-undo-made]').click(); await e.p.waitForTimeout(400);
    check('VP-024', 'undo removes the generated version again', (await lp.locator('[data-logo-generated]').count()) === 0 && (await lp.locator('[data-logo-candidate]').count()) === 5);
    check(ALL, 'no page errors in the editor', e.S.errs.length === 0, e.S.errs.join('|'));
    await e.ctx.close();
    e = await open2();
    await e.p.locator('[data-business-profile-panel] > button').click(); await e.p.waitForTimeout(500);
    await e.p.locator('[data-sections-panel] > summary').click(); await e.p.waitForTimeout(300);
    const row1 = await srv.getOwnedPage(db, USER_A, made.A.id);
    await e.p.locator('[data-refresh-approved]').click(); await e.p.waitForTimeout(1500);
    check(['VP-022', 'VP-023'], 'after reload and reopen, Refresh still leaves the hand edits alone', /by hand/.test(await e.p.locator('[data-refresh-result]').innerText()));
    check(ALL, 'reopening and refreshing changed nothing on the server', JSON.stringify((await srv.getOwnedPage(db, USER_A, made.A.id)).config.puck) === JSON.stringify(row1.config.puck));
    await e.ctx.close();
  });

  // ================================================================ 3. publish through the real gate, the real /p/ route, in a browser
  await run(ALL, '3 public', async () => {
    if (!made.A?.id) throw new Error('no page from scenario 1');
    const row = await srv.getOwnedPage(db, USER_A, made.A.id);
    // the hand-typed header logo is the owner's own; put the approved one back so the public check covers it
    const cfgNow = JSON.parse(JSON.stringify(made.A.body.config || row.config)); const navN = comps(cfgNow.puck).find((c) => c.type === 'NavBar'); navN.props.logo = `${IMG}luna-trattoria-logo.svg`;
    await srv.updatePage(db, USER_A, made.A.id, { config: cfgNow });
    const pub = await srv.updatePage(db, USER_A, made.A.id, await publishOk(USER_A, made.A.id)).catch((e) => ({ err: e }));
    check(ALL, 'the page publishes through the real gate', pub && pub.published === true, JSON.stringify(pub?.err?.issues || pub?.err?.message));
    const api = await request.newContext({ timeout: 240000 }); await api.get(`${BASE}/p/SparkPage01`);
    const r = await api.get(`${BASE}/p/${made.A.id}`); const html = await r.text();
    check(ALL, 'GET /p/<id> answers 200', r.status() === 200, String(r.status()));
    const txt = html.replace(/<script[\s\S]*?<\/script>/g, ' ').replace(/<[^>]+>/g, ' ');
    check('VP-023', 'the header, hero and footer logos are on the public page as pictures with the business name as alt text; never inline svg code', /<img[^>]*luna-trattoria-logo\.svg[^>]*alt="Luna Trattoria/.test(html.replace(/\n/g, ' ')) && /luna-trattoria-logo-white\.svg/.test(html) && !/<svg[^>]*><rect[^>]*fill="#111827"/.test(html), (html.match(/<img[^>]*logo[^>]*>/g) || []).join('\n').slice(0, 400));
    check('VP-023', 'the unapproved logo and the third-party-rights logo are not in the HTML', !/secret-logo|unlicensed-logo|SECRETLOGO|UNLICENSEDLOGO/.test(html));
    check('VP-024', 'the tab icon is in the page head from the owner\u2019s assignment', /<link[^>]*rel="icon"[^>]*favicon-32|<link[^>]*favicon-32[^>]*rel="icon"/.test(html), (html.match(/<link[^>]*icon[^>]*>/g) || []).join(' '));
    check('VP-022', 'the contact section is on the public page with the approved phone, branches and directions as plain links; the unapproved phone, email and branch are not', /data-contact-details/.test(html) && /tel:\+15125550199|tel:\+15125550111/.test(html) && /Downtown/.test(txt) && !SECRETS.test(html), (html.match(/.{60}(SECRET|0777).{30}/i) || [''])[0]);
    check('VP-022', 'there is no embedded map or third-party frame in the contact section', !/<iframe[^>]*(maps|google)/i.test(html));
    check('VP-022', 'the email option: the business email address is NOT in the public HTML or the page data (only a Show button), the phone is', !/hello@luna-trattoria\.test|bookings@luna-trattoria\.test|mailto:/.test(html) && /data-contact-reveal/.test(html));
    const ld = html.match(/<script type="application\/ld\+json" data-contact-jsonld[^>]*>([\s\S]*?)<\/script>/);
    let parsed = null; try { parsed = JSON.parse(ld[1]); } catch { /* checked below */ }
    check('VP-022', 'LocalBusiness JSON-LD parses, holds the approved phone, branches and (parsed) hours, no protected email, no unapproved detail', !!parsed && parsed['@graph'].some((n) => n['@type'] === 'LocalBusiness' && n.telephone) && parsed['@graph'].some((n) => n.openingHoursSpecification?.length) && !/@/.test(JSON.stringify(parsed).replace(/"@(context|graph|type)"/g, '')) && !SECRETS.test(ld[1]), ld && ld[1].slice(0, 300));
    check('VP-022', 'hostile text in a branch name is escaped: no live script, no "</script>" inside the JSON-LD', !/<script>window\.__pwned/.test(html) && !/<\/script><script>window/.test(html) && !/<\/script>/.test(ld[1]), html.match(/.{30}__pwned.{30}/)?.[0]);
    const bodies = [];
    for (const sub of ['form-settings', 'arm', 'heat', 'events', 'interactions', 'response']) { const x = await api.get(`${BASE}/api/landing-pages/${made.A.id}/${sub}`).catch(() => null); if (x) bodies.push(await x.text()); }
    const apiAll = bodies.join('\n');
    check(ALL, 'public API JSON has no unapproved detail, no business email and no discovery fields', !SECRETS.test(apiAll) && !/hello@luna|bookings@luna|businessProfile|discoveredAssets|provenance/.test(apiAll), apiAll.slice(0, 300));
    check(ALL, 'no discovery-only fields in the public HTML', !/ownConfirmed|businessProfile|provenance|discoveredAssets|"approved"/.test(html));

    for (const [w, h, tag] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (x) => { if (!/Clerk/.test(String(x))) errs.push(String(x).slice(0, 160)); });
      await pg.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|youtube\.com|ytimg\.com/, (x) => x.abort()); await pg.route(/img\.t8\.test/, imgRoute);
      await pg.goto(`${BASE}/p/${made.A.id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await pg.waitForTimeout(3500);
      const bt = await pg.locator('body').innerText();
      check(ALL, `${tag}: the contact section and logos show, nothing unapproved, no page errors, nothing executed`, /Contact us/.test(bt) && /Downtown/.test(bt) && !SECRETS.test(bt) && errs.length === 0 && (await pg.evaluate(() => window.__pwned)) === undefined, errs.join('|') + bt.slice(0, 200));
      const lay = await pg.evaluate(() => { const imgs = Array.from(document.querySelectorAll('img.pk-logo-img')); const r = (i) => { const b = i.getBoundingClientRect(); return b.width && b.height ? Math.round((b.width / b.height) * 100) / 100 : 0; }; return { n: imgs.length, broken: imgs.filter((i) => i.complete && i.naturalWidth === 0).length, noAlt: imgs.filter((i) => !(i.getAttribute('alt') || '').trim() && !i.closest('.pk-hero-logo')).length, ratios: imgs.map(r), maxH: imgs.map((i) => Math.round(i.getBoundingClientRect().height)), overflow: document.documentElement.scrollWidth - window.innerWidth }; });
      check('VP-023', `${tag}: logos render at their own 4:1 shape (not stretched), within their slot\u2019s max height, none broken, all with alt text`, lay.n >= 3 && lay.broken === 0 && lay.noAlt === 0 && lay.ratios.every((x) => Math.abs(x - 4) < 0.25) && lay.maxH.every((x) => x <= 80), JSON.stringify(lay));
      if (tag === 'phone') check(ALL, 'phone width: no horizontal overflow of the page', lay.overflow <= 0, JSON.stringify(lay));
      // click-to-reveal
      const btn = pg.locator('[data-contact-reveal]').first(); await btn.scrollIntoViewIfNeeded(); await btn.focus(); await pg.keyboard.press('Enter'); await pg.waitForTimeout(400);
      const shown = await pg.evaluate(() => Array.from(document.querySelectorAll('[data-contact-details] a[href^="mailto:"]')).map((a) => a.getAttribute('href')));
      check('VP-022', `${tag}: the Show button (keyboard) reveals the real address as a mailto link`, shown.some((h) => /^mailto:[a-z]+@luna-trattoria\.test$/.test(h)), JSON.stringify(shown));
      const links = await pg.evaluate(() => Array.from(document.querySelectorAll('[data-contact-details] a[target=_blank]')).map((a) => [a.getAttribute('href'), a.getAttribute('rel')]));
      check('VP-022', `${tag}: links that open a new tab are https only with noopener`, links.length >= 1 && links.every(([h, rel]) => /^https:/.test(h) && /noopener/.test(rel || '')), JSON.stringify(links));
      await pg.evaluate(axeSrc + '\n;undefined');
      const res = await pg.evaluate(async () => { const targets = { contact: document.querySelector('[data-contact-details]'), nav: document.querySelector('nav.pk-nav'), footer: document.querySelector('footer.pk-footer, .pk-footer') }; const out = {}; for (const [k, el] of Object.entries(targets)) { if (!el) continue; el.setAttribute('data-axe-target', k); const r = await window.axe.run(`[data-axe-target="${k}"]`, { runOnly: { type: 'tag', values: ['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'] } }); out[k] = r.violations.map((v) => `${v.id}:${v.nodes.length}`); } return out; });
      check(ALL, `${tag}: axe-core finds no WCAG 2 A/AA violation in the contact section, the header and the footer (${Object.keys(res).length} regions)`, Object.keys(res).length >= 2 && Object.values(res).every((v) => v.length === 0), JSON.stringify(res));
      await pg.screenshot({ path: path.join(OUT, `task08-public-${tag}.png`), fullPage: true });
      await ctx.close();
    }
  });

  // ================================================================ 4. phone width in the picker
  await run(ALL, '4 mobile', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, width: 390, height: 844 });
    await toStudio(p); await readSite(p, SITE_A); await approveAll(p, A); await pickDesign(p);
    const lp = await logoPanel(p);
    const o = await p.evaluate(() => { const d = document.querySelector('[data-from-website]'); const lim = d ? d.getBoundingClientRect().left + d.clientWidth : window.innerWidth; const wide = d ? Array.from(d.querySelectorAll('*')).filter((e) => e.getBoundingClientRect().right > lim + 1 && e.getBoundingClientRect().width > 0).sort((a, b) => b.getBoundingClientRect().right - a.getBoundingClientRect().right).slice(0, 5).map((e) => `${e.tagName}.${String(e.className).slice(0, 40)}|${(e.getAttribute('data-logo-candidate') || e.id || e.getAttribute('data-summary-logos') || e.textContent || '').slice(0, 30)}|[${Math.round(e.getBoundingClientRect().right - lim)}]${e.tagName === 'DIV' || e.tagName==='P' ? '' : ''}${e.getAttribute('data-logo-candidate') !== null ? 'cand' : ''}${e.getAttribute('data-logo-slot-select') || e.getAttribute('data-logo-role') || ''}`) : []; return { doc: document.documentElement.scrollWidth - window.innerWidth, dlg: d ? d.scrollWidth - d.clientWidth : 0, wide }; });
    check(ALL, 'phone width: the logo panel and the contact pick have no horizontal overflow and their buttons are reachable', o.doc <= 0 && o.dlg <= 1 && (await lp.locator('[data-logo-check]').isVisible()) && (await p.locator('[data-contact-protect]').isVisible()), JSON.stringify(o));
    await snap(p, 'mobile-pick'); check(ALL, 'no page errors at phone width', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  // ================================================================ 5. Business A / Business B isolation
  await run(ALL, '5 isolation', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_B, height: 1500 });
    await libraryStandIn(p);
    await toStudio(p); await readSite(p, SITE_B); await approveAll(p, B); await pickDesign(p);
    const lp = await logoPanel(p);
    const t = await p.locator('[data-creation-summary]').innerText(); const html = await lp.innerHTML();
    check(ALL, 'Business B\'s pick step names only B\'s logos and contact details', /harbor/i.test(html) && !/luna-trattoria/.test(html) && !t.includes(A) && !/Luna|Downtown|Annex/.test(t) && !SECRETS.test(t + html), t.slice(0, 300));
    await p.locator('[data-profile-video]').first().click(); await p.waitForSelector('[data-picked-video]'); await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500);
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 });
    const cfgB = JSON.stringify({ ...S.creates[0].config, businessProfile: undefined });
    check(ALL, 'B\'s saved page carries only B\'s logos and contacts and none of A\'s', /harbor-dental-logo\.svg/.test(cfgB) && !/luna-trattoria|Luna Trattoria|Annex/.test(cfgB) && !cfgB.includes(A) && !SECRETS.test(cfgB), (cfgB.match(/luna-trattoria|Luna Trattoria|Annex/) || [''])[0]);
    check(ALL, 'owner B cannot open owner A\'s page', (await srv.getOwnedPage(db, USER_B, made.A.id).then(() => 'readable', (x) => x.status || 'refused')) === 404);
    check(ALL, 'no page errors for business B', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'results-task08.json'), JSON.stringify({ checks, pages: { A: made.A?.id } }, null, 1));
  const failed = checks.filter((c) => !c.ok); console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('SPEC ERROR', e); process.exit(2); });
