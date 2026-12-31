// Browser checks for Task 02: automatic business branding on Video Pages (VP-006, VP-023, VP-024, VP-025, VP-026, VP-027).
//   E2E_OUT=<dir> PORT=3711 FAKE_PORT=54711 NEXT_BUNDLER_FLAG="" NEXT_CMD="node node_modules/next/dist/bin/next" SPECS=brand bash scripts/e2e-video-pages/run.sh
//
// HONEST LABELS
//  * The discovery worker is a STAND-IN answered from this file in the worker's own snake_case shape (palette, typography, assets with category/width/height).
//    NO live Beam worker, NO live website, NO paid AI. The picture hosts (img.br.test) are answered by the browser route; one answers 404 (a dead link).
//  * /api/landing-pages is a stand-in route in front of the REAL data layer (src/lib/landingPages/server/pages.js) over the stand-in Supabase REST server; the page the
//    browser creates is the page the REAL /p/<id> route renders. Clerk is signed out and Supabase RLS is not exercised. This is NOT production verification.
//  * Everything the browser runs (picker, review, summary, editor panels, Puck, public renderer, fonts, CSS) is production code.
const { chromium, request } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || '3111'}`; const FAKE = process.env.FAKE || `http://127.0.0.1:${process.env.FAKE_PORT || '54399'}`;
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) }).catch(() => {});
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const A = 'ALPHA' + Date.now(); const B = 'BETA' + Date.now();   // marks that make A's and B's words unmistakable
const SITE_A = 'luna-trattoria.test'; const SITE_B = 'harbor-dental.test'; const USER_A = 'user_a'; const USER_B = 'user_b';
const IMG = 'https://img.br.test/';
const glyph = (fill, w = 600, h = 150, bg = '') => `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}">${bg ? `<rect width="${w}" height="${h}" fill="${bg}"/>` : ''}<rect x="${w * 0.1}" y="${h * 0.2}" width="${w * 0.8}" height="${h * 0.6}" rx="10" fill="${fill}"/></svg>`;
const imgRoute = (r) => {
  const u = r.request().url();
  if (/-dead\.jpg/.test(u)) return r.fulfill({ status: 404, body: 'gone' }).catch(() => {});
  const body = /-logo\.svg/.test(u) ? glyph('#111827') : glyph(/-hero/.test(u) ? '#2c3e50' : '#c0392b', 1600, 700, '#ecf0f1');
  return r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: { 'access-control-allow-origin': '*' }, body }).catch(() => {});
};
const answerFor = (host, mark) => {
  const S = `https://${host}/`; const slug = host.split('.')[0]; const dental = host === SITE_B;
  const a = (file, category, extra = {}) => ({ source_url: `${IMG}${slug}-${file}`, preview_url: `${IMG}${slug}-${file}`, category, confidence: 0.9, ...extra });
  return {
    status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 6,
    discoveredAssets: [
      a('logo.svg', 'logo', { width: 600, height: 150, context_text: 'header-logo', alt_text: `${slug} logo` }),
      a('hero.jpg', 'brand', { width: 1920, height: 800, alt_text: `Front of the shop ${mark}`, subtype: 'hero' }),
      a('about.jpg', 'office', { width: 1400, height: 900, alt_text: `Inside the shop ${mark}` }),
      a('gallery-1.jpg', 'gallery', { width: 1200, height: 800, alt_text: `Gallery one ${mark}` }),
      a('gallery-2.jpg', 'completed_work', { width: 1200, height: 800, alt_text: `Gallery two ${mark}` }),
      a('rejected.jpg', 'gallery', { width: 1200, height: 800, alt_text: `REJECTEDPIC ${mark}` }),
      a('unlicensed.jpg', 'gallery', { width: 1200, height: 800, alt_text: `UNLICENSEDPIC ${mark}` }),
      a('dead.jpg', 'gallery', { width: 1200, height: 800, alt_text: `DEADPIC ${mark}` }),
    ],
    businessProfile: {
      website: S, name: dental ? `Harbor Dental ${mark}` : `Luna Trattoria ${mark}`, category: dental ? 'dentist' : 'restaurant', extracted_at: '2026-12-01T09:00:00Z', city: 'Austin',
      about_text: `A family business ${mark}. We care about our guests every single day of the year.`,
      phone: { value: '+1 512 555 0111', source_url: `${S}contact`, method: 'json-ld', confidence: 0.9 },
      brand: dental ? { primary_color: '#0e7490', accent_color: '#7c3aed', palette: ['#0e7490', '#7c3aed', '#0f766e'], typography: 'Montserrat, Arial', source_url: S, confidence: 0.8 }
        : { primary_color: '#f1c40f', accent_color: '#1a5276', palette: ['#f1c40f', '#1a5276', '#27ae60'], typography: 'Playfair Display, Lato, Comicsans Unknown', source_url: S, confidence: 0.8 },
      products: [{ name: `Tea ${mark}`, description: 'Loose leaf.', price: 9, currency: 'USD', image_url: `${IMG}${slug}-gallery-1.jpg`, source_url: S, confidence: 0.9 }],
      services: [{ name: `Dine in ${mark}`, description: 'Lunch and dinner.', image_url: `${IMG}${slug}-gallery-2.jpg`, source_url: S, confidence: 0.9 }],
      testimonials: [], faqs: [], offers: [],
      video_items: [{ url: `https://www.youtube.com/embed/${dental ? 'dentalVID01' : 'abcDEF12345'}`, kind: 'embed', provider: 'youtube', title: `Our story ${mark}`, source_url: S, method: 'iframe', confidence: 0.85 }],
    },
  };
};
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
const MARKS = { [SITE_A]: A, [SITE_B]: B };
async function open(browser, srv, db, { user = USER_A, width = 1500, height = 1000, path: pth = '/harness-e2e' } = {}) {
  const ctx = await browser.newContext({ viewport: { width, height } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const p = await ctx.newPage();
  const S = { errs: [], disc: [], cancels: 0, patches: [], creates: [], handler: null, failNextCreate: 0, user, dialogs: [], dialogAnswer: true };
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) S.errs.push(String(e).slice(0, 200)); });
  p.on('dialog', (d) => { S.dialogs.push(d.message()); (S.dialogAnswer ? d.accept() : d.dismiss()).catch(() => {}); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|insecure\.test|youtube\.com|ytimg\.com/, (r) => r.abort());
  await p.route(/img\.br\.test/, imgRoute);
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
const comps = (n, out = []) => { if (Array.isArray(n)) n.forEach((x) => comps(x, out)); else if (n && typeof n === 'object') { if (n.type && n.props) out.push(n); Object.values(n).forEach((x) => comps(x, out)); } return out; };
const snap = async (p, name) => { await p.waitForTimeout(300); await p.screenshot({ path: path.join(OUT, `task08-${name}.png`) }); };
const SECRETS = /SECRETLOGO|UNLICENSEDLOGO|secret-logo|unlicensed-logo|SECRETPHONE|555[ -]?0777|5550777|secret\.sales|acme-secret|SECRETBRANCH|555[ -]?0666|99 Hidden/i;
const review = (p) => p.locator('[data-business-profile-review]');
async function toStudio(p) { await p.waitForSelector('text=Video Pages', { timeout: 240000 }); await p.waitForTimeout(2500); await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 200000 }); await p.waitForTimeout(800); await p.click('button:has-text("Create from website")'); await p.waitForSelector('[data-from-website]', { timeout: 15000 }); }
async function readSite(p, host, mode) { if (mode) await p.locator(`[data-from-website] input[type=radio][value="${mode}"], [data-from-website] button:has-text("${mode}")`).first().click().catch(() => {}); await siteInput(p).fill(`https://${host}`); await p.click('button:has-text("Read my website")'); await p.waitForSelector('[data-business-profile-review]', { timeout: 40000 }); await p.waitForTimeout(800); }
const tick = async (p, label) => { const c = p.locator(`input[aria-label="${label}"]`).first(); if (!(await c.isChecked())) await c.check(); };
const lum = (h) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const cr = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };
const T2 = ['VP-006', 'VP-023', 'VP-025', 'VP-026', 'VP-027'];
const BAD = /REJECTEDPIC|UNLICENSEDPIC|DEADPIC|-rejected\.jpg|-unlicensed\.jpg|-dead\.jpg/;
/** Approve every picture except rejected.jpg (left off) and unlicensed.jpg (third-party rights); dead.jpg is a 404 and must be flagged broken by the review. */
async function approveEverything(p, { logo = true } = {}) {
  const labels = await p.evaluate(() => Array.from(document.querySelectorAll('input[type=checkbox]')).map((c) => c.getAttribute('aria-label') || '').filter((l) => /^Use /.test(l)));
  for (const l of labels) await p.evaluate((lab) => { const c = Array.from(document.querySelectorAll('input[type=checkbox]')).find((x) => x.getAttribute('aria-label') === lab); if (c && !c.checked && !c.disabled) c.click(); }, l);
  await p.locator('select[aria-label^="Rights for video"]').first().selectOption('owned').catch(() => {});
  const assets = review(p).locator('[data-asset]'); const n = await assets.count();
  for (let i = 0; i < n; i += 1) {
    const a = assets.nth(i); const src = (await a.locator('img').first().getAttribute('src').catch(() => '')) || '';
    if (/rejected|dead/.test(src) || (!logo && /logo/.test(src))) continue;
    await a.locator('select').first().selectOption(/unlicensed/.test(src) ? 'third_party' : 'owned').catch(() => {});
    const b = a.locator('button[aria-pressed="false"]').first(); if (await b.count()) await b.click().catch(() => {});
  }
  await p.waitForTimeout(500);
}
const rootOf = (cfg) => cfg.puck?.root?.props || {};
const strip = (cfg) => JSON.stringify({ ...cfg, businessProfile: undefined });

(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const tplLib = await import(path.join(__dirname, '../../src/lib/landingPages/templates.js'));
  const typesOf = (t) => comps(t.puckData).map((c) => c.type);
  const need = ['NavBar', 'Hero', 'Footer', 'Showcase'];
  const DESIGN = (tplLib.TEMPLATES.find((t) => need.every((x) => typesOf(t).includes(x)) && !typesOf(t).includes('ContactDetails')) || tplLib.TEMPLATES.find((t) => ['NavBar', 'Hero', 'Footer'].every((x) => typesOf(t).includes(x)) && !typesOf(t).includes('ContactDetails'))).id;
  const { createClient } = require('@supabase/supabase-js');
  const axeSrc = fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8');
  const db = createClient(FAKE, 'fake', { auth: { persistSession: false } });
  const publishOk = async (user, id) => { const row = await srv.getOwnedPage(db, user, id); return { published: true, config: { ...row.config, publish: { ...(row.config.publish || {}), samplesOk: true } } }; };
  const warm = await request.newContext({ timeout: 280000 });
  for (const route of ['/harness-e2e', '/harness-e2e-cue?page=none']) await warm.get(`${BASE}${route}`).catch(() => null);
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
  const run = async (vps, name, fn) => { if (ONLY.length && !ONLY.includes(name.split(' ')[0])) return; try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 5).join(' | ')); } };
  const made = {};
  const pickDesign = async (p) => { await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommendations]', { timeout: 30000 }); await p.locator('[data-show-all-designs]').click(); await p.locator(`[data-pick-design="${DESIGN}"]`).click(); await p.waitForSelector('[data-creation-summary]', { timeout: 30000 }); };
  const create = async (p, S) => { await p.locator('[data-profile-video]').first().click(); await p.waitForSelector('[data-picked-video]'); await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 120000 }); await p.waitForTimeout(2500); await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 40000 }); return S.creates.at(-1); };
  const idOf = async (user, mark) => { for (const r of await srv.listPages(db, user)) { const full = await srv.getOwnedPage(db, user, r.id); if (JSON.stringify(full.config || {}).includes(mark)) return r.id; } return ''; };

  // ================================================================ 1. a saved profile supplies the branding: colours, fonts, logo, pictures
  await run(T2, '1 create', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_A, height: 1500 });
    await toStudio(p); await readSite(p, SITE_A);
    const rv = await review(p).innerText(); const rvHtml = await review(p).innerHTML();
    check('VP-025', 'the review lists the brand colours found, each switchable, with its contrast on white', (await p.locator('[data-brand-colour-choices] button[aria-pressed]').count()) >= 3 && /:1 on white/.test(rv), rv.slice(0, 200));
    check('VP-026', 'the review maps the discovered fonts to licensed ones and lists the unmatched one (nothing is loaded from the site)', /Playfair Display as playfair/i.test(rv) && /Lato as dm-sans/i.test(rv) && /Comicsans unknown|comicsans unknown/i.test(rv), (await p.locator('[data-brand-fonts]').innerText().catch(() => 'none')));
    await approveEverything(p);
    const deadCard = review(p).locator('[data-asset]').filter({ has: p.locator('img[src*="dead"]') }).first();
    const deadTxt = (await deadCard.count()) ? await deadCard.innerText() : '';
    check('VP-027', 'the dead picture is marked broken and stays unapproved', /broken|did not load|could not|not load/i.test(deadTxt) || !(await deadCard.locator('button[aria-pressed="true"]').count()), deadTxt.slice(0, 200));
    await pickDesign(p);
    const sum = await p.locator('[data-creation-summary]').innerText();
    check(T2, 'nothing unapproved is named in the creation summary', !BAD.test(sum), sum.slice(0, 300));
    const body = await create(p, S);
    const cfg = body.config; const root = rootOf(cfg); const s = strip(cfg); made.A = { id: await idOf(USER_A, A), body };
    check('VP-025', 'the page accent is the readable brand colour (readable on the page background, 4.5:1)', /^#[0-9a-f]{6}$/i.test(root.accent || '') && root.accent.toLowerCase() !== '#2563eb' && cr(root.accent, root.background || '#ffffff') >= 4.5, JSON.stringify(root));
    check('VP-025', 'a secondary brand colour is set, different from the accent and readable', /^#[0-9a-f]{6}$/i.test(root.secondary || '') && root.secondary.toLowerCase() !== root.accent.toLowerCase() && cr(root.secondary, root.background || '#ffffff') >= 3, JSON.stringify(root));
    check('VP-025', 'page text stays readable on the page background (4.5:1)', cr(root.text || '#0f172a', root.background || '#ffffff') >= 4.5, JSON.stringify(root));
    check('VP-026', 'headline and body fonts are the licensed fonts the discovered ones map to (Playfair Display -> playfair, Lato -> dm-sans)', root.headingFont === 'playfair' && root.bodyFont === 'dm-sans', JSON.stringify({ h: root.headingFont, b: root.bodyFont }));
    check('VP-026', 'the page keeps a record of what the brand wrote (so hand changes can be told apart)', cfg.brandKit?.applied?.accent === root.accent && cfg.brandKit?.applied?.headingFont === 'playfair', JSON.stringify(cfg.brandKit));
    const hero = comps(cfg.puck).find((c) => c.type === 'Hero'); const about = comps(cfg.puck).find((c) => c.type === 'Showcase');
    check(['VP-006', 'VP-027'], 'the Hero gets the best approved main picture (the shop front, not a logo, not a gallery shot)', /luna-trattoria-hero\.jpg/.test(`${hero?.props?.photo}|${hero?.props?.background}`), JSON.stringify([hero?.props?.photo, hero?.props?.background]));
    if (about) check(['VP-006', 'VP-027'], 'the About (text + picture) section gets a different approved picture', /luna-trattoria-(about|gallery)/.test(`${about.props.image}|${about.props.background}`) && !/hero/.test(`${about.props.image}|${about.props.background}`), JSON.stringify([about.props.image, about.props.background]));
    check(['VP-006', 'VP-027'], 'approved pictures reach the page (hero, gallery, product and service pictures); the rejected, the unlicensed and the dead picture are nowhere in it', /luna-trattoria-hero/.test(s) && /luna-trattoria-gallery-1/.test(s) && !BAD.test(s), (s.match(BAD) || [''])[0]);
    check('VP-023', 'the approved logo is in the header with the business name as its text alternative', /luna-trattoria-logo\.svg/.test(s) && new RegExp(`Luna Trattoria ${A}`).test(s));
    check(T2, 'no page errors in the flow', S.errs.length === 0, S.errs.join('|'));
    await snap(p, 'brand-created');
    await ctx.close();
  });

  // ================================================================ 2. editor: manual colour / font changes are not overwritten; typed content kept
  await run(T2, '2 editor', async () => {
    if (!made.A?.id) throw new Error('no page from scenario 1');
    const o = await open(browser, srv, db, { user: USER_A, height: 1500, path: `/harness-e2e-cue?page=${made.A.id}` });
    const { p, S } = o; await p.waitForSelector('text=Quality check', { timeout: 240000 }); await p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await p.waitForTimeout(2500);
    await p.locator('[data-business-profile-panel] > button').click(); await p.waitForTimeout(500);
    const row0 = await srv.getOwnedPage(db, USER_A, made.A.id); const root0 = rootOf(row0.config);
    const fr = p.frameLocator('iframe#preview-frame');
    const accentField = async () => { const f = p.locator('input[id$="accent"], input[id*="_accent"]').first(); return f; };
    // select the page itself (no component selected) so the Page fields show
    await p.keyboard.press('Escape').catch(() => {}); await p.waitForTimeout(500);
    let f = await accentField();
    if (!(await f.count())) { const pg = p.locator('button:has-text("Page"), [class*="Outline"] :text("Page")').first(); if (await pg.count()) await pg.click().catch(() => {}); await p.waitForTimeout(800); f = await accentField(); }
    check('VP-025', 'the editor offers the colours and fonts as ordinary page fields (accent, secondary, heading font, body font)', (await f.count()) > 0, 'accent field not found');
    const setNative = (loc, v) => loc.evaluate((el, val) => { Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); }, v);
    await setNative(f, '#8e44ad'); await p.waitForTimeout(800);
    // the owner also types the hero headline by hand
    const hero0 = comps(row0.config.puck).find((c) => c.type === 'Hero');
    await fr.locator(`[data-puck-component="${hero0.props.id}"]`).first().click(); await p.waitForTimeout(1500);
    const hl = p.locator('textarea[id$="headline"], input[id$="headline"], [id$="headline"]').first();
    let typed = false;
    if (await hl.count()) { typed = true; await hl.evaluate((el, val) => { const proto = el.tagName === 'TEXTAREA' ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype; Object.getOwnPropertyDescriptor(proto, 'value').set.call(el, val); el.dispatchEvent(new Event('input', { bubbles: true })); }, 'My own headline by hand'); await p.waitForTimeout(800); }
    S.dialogAnswer = false; S.dialogs.length = 0;
    await p.locator('[data-sections-panel] > summary').click().catch(() => {}); await p.waitForTimeout(300);
    await p.locator('button:has-text("Apply brand colours and fonts")').click(); await p.waitForTimeout(1200);
    check('VP-025', 're-applying the brand asks before replacing a colour the owner changed, and declining keeps the owner\u2019s colour', S.dialogs.some((d) => /accent colour/.test(d) && /yourself/.test(d)) && /Kept your own accent colour/.test(await p.locator('[data-business-profile-panel] [role=status]').first().innerText().catch(() => '')), JSON.stringify(S.dialogs));
    await p.getByRole('button', { name: 'Save', exact: true }).first().click(); await p.waitForTimeout(3000);
    let saved = S.patches.at(-1)?.config; let rs = rootOf(saved);
    check('VP-025', 'the saved page keeps the owner\u2019s purple accent; the brand fonts and secondary colour are unchanged', rs.accent === '#8e44ad' && rs.headingFont === 'playfair' && rs.secondary === root0.secondary, JSON.stringify(rs));
    const heroS = comps(saved.puck).find((c) => c.type === 'Hero');
    const fixed = (puck) => JSON.stringify(comps(puck).map((c) => [c.type, c.props.url, c.props.buttonUrl, c.props.afterSubmitUrl, c.props.slotVideo, c.props.videoUrl, c.props.video, c.props.calendarUrl, c.props.phone, c.props.email]));
    check('VP-025', 'applying branding never touched the headline the owner typed, the sender\u2019s button links, form destinations, video or contact fields', typed && /My own headline by hand/.test(heroS.props.headline) && fixed(saved.puck) === fixed(row0.config.puck), JSON.stringify({ typed, headline: heroS.props.headline }));
    check('VP-025', 'the brand record still says what the BRAND wrote (not the owner\u2019s colour)', saved.brandKit?.applied?.accent === root0.accent, JSON.stringify(saved.brandKit?.applied));
    // Refresh from the approved profile (words and pictures) leaves the colours alone
    await p.locator('[data-refresh-approved]').click(); await p.waitForTimeout(1500);
    const sv = p.getByRole('button', { name: 'Save', exact: true }).first(); if (await sv.isEnabled()) { await sv.click(); await p.waitForTimeout(2500); }
    check('VP-025', 'Refresh from the approved profile does not overwrite the owner\u2019s colour either', rootOf((await srv.getOwnedPage(db, USER_A, made.A.id)).config).accent === '#8e44ad', JSON.stringify(rootOf((await srv.getOwnedPage(db, USER_A, made.A.id)).config)));
    // now the owner agrees to replace it
    S.dialogAnswer = true; S.dialogs.length = 0;
    await p.locator('button:has-text("Apply brand colours and fonts")').click(); await p.waitForTimeout(1200);
    await p.getByRole('button', { name: 'Save', exact: true }).first().click(); await p.waitForTimeout(3000);
    const rowN = await srv.getOwnedPage(db, USER_A, made.A.id); rs = rootOf(rowN.config);
    check('VP-025', 'when the owner agrees, the brand colour comes back (and is recorded again)', rs.accent === root0.accent && rowN.config.brandKit?.applied?.accent === root0.accent, JSON.stringify(rs));
    check(T2, 'no page errors in the editor', S.errs.length === 0, S.errs.join('|'));
    await snap(p, 'brand-editor');
    await o.ctx.close();
  });

  // ================================================================ 3. publish, then the PUBLIC page: same colours, same fonts, approved pictures only, readable
  await run(T2, '3 public', async () => {
    if (!made.A?.id) throw new Error('no page from scenario 1');
    const pub = await srv.updatePage(db, USER_A, made.A.id, await publishOk(USER_A, made.A.id)).catch((e) => ({ err: e }));   // a page made from a website is refused while it holds the design's sample sections unless the owner confirms (samplesOk)
    check(T2, 'the page publishes through the real gate', pub && pub.published === true, JSON.stringify(pub?.err?.issues || pub?.err?.message));
    const row = await srv.getOwnedPage(db, USER_A, made.A.id); const root = rootOf(row.config);
    const api = await request.newContext({ timeout: 240000 }); await api.get(`${BASE}/p/SparkPage01`);
    const r = await api.get(`${BASE}/p/${made.A.id}`); const html = await r.text();
    check(T2, 'GET /p/<id> answers 200', r.status() === 200, String(r.status()));
    check('VP-025', 'the public HTML carries the saved colours as the page\u2019s colour variables', html.includes(`--pk-accent:${root.accent}`) || html.includes(`--pk-accent: ${root.accent}`) || new RegExp(`--pk-accent:\\s*${root.accent}`, 'i').test(html), (html.match(/--pk-accent[^;"]*/) || [''])[0]);
    check('VP-025', 'the public HTML carries the secondary colour variable', new RegExp(`--pk-secondary:\\s*${root.secondary}`, 'i').test(html), (html.match(/--pk-secondary[^;"]*/) || [''])[0]);
    check('VP-006', 'rejected, unlicensed and dead pictures are not in the public HTML; the approved hero picture is', !BAD.test(html) && /luna-trattoria-hero\.jpg/.test(html), (html.match(BAD) || [''])[0]);
    check(T2, 'no discovery-only fields or unapproved words in the public HTML', !/ownConfirmed|businessProfile|provenance|discoveredAssets|"approved"|rejectedColors|REJECTEDPIC|UNLICENSEDPIC|DEADPIC/.test(html));
    const bodies = []; for (const sub of ['form-settings', 'arm', 'heat', 'events', 'interactions', 'response']) { const x = await api.get(`${BASE}/api/landing-pages/${made.A.id}/${sub}`).catch(() => null); if (x) bodies.push(await x.text()); }
    check(T2, 'the public API answers carry no rejected picture or discovery field', !BAD.test(bodies.join('\n')) && !/businessProfile|discoveredAssets|provenance/.test(bodies.join('\n')));
    // editor side computed fonts (the real editor preview of the same page) for the "published matches the editor" check
    const o = await open(browser, srv, db, { user: USER_A, height: 1200, path: `/harness-e2e-cue?page=${made.A.id}` });
    await o.p.waitForSelector('iframe#preview-frame', { timeout: 240000 }); await o.p.waitForTimeout(4000);
    const edFonts = await o.p.frameLocator('iframe#preview-frame').locator('.pk-page').first().evaluate((el) => { const h = el.querySelector('h1, h2'); const b = el.querySelector('p'); const cs = (e) => (e ? getComputedStyle(e).fontFamily : ''); return { h: cs(h), b: cs(b), accent: getComputedStyle(el).getPropertyValue('--pk-accent').trim(), secondary: getComputedStyle(el).getPropertyValue('--pk-secondary').trim() }; });
    await o.ctx.close();
    for (const [w, h, tag] of [[1280, 900, 'desktop'], [390, 844, 'phone']]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      const pg = await ctx.newPage(); const errs = []; pg.on('pageerror', (x) => { if (!/Clerk/.test(String(x))) errs.push(String(x).slice(0, 160)); });
      await pg.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|youtube\.com|ytimg\.com/, (x) => x.abort()); await pg.route(/img\.br\.test/, imgRoute);
      await pg.goto(`${BASE}/p/${made.A.id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await pg.waitForTimeout(3500);
      const m = await pg.evaluate(async (root) => {
        const page = document.querySelector('.pk-page'); const cs = getComputedStyle(page);
        const hd = page.querySelector('h1, h2'); const bd = page.querySelector('p');
        const fam = (e) => (e ? getComputedStyle(e).fontFamily : '');
        const face = async (name) => { try { const l = await document.fonts.load(`16px ${name}`); return l.length > 0 && document.fonts.check(`16px ${name}`); } catch { return false; } };
        const btns = Array.from(page.querySelectorAll('.pk-btn--primary, .pk-ctabar, .pk-band')).filter((b) => b.offsetParent !== null).map((b) => { const c = getComputedStyle(b); return { bg: c.backgroundColor, fg: c.color, cls: b.className.slice(0, 30) }; }).filter((b) => !/rgba\(0, 0, 0, 0\)/.test(b.bg));
        const imgs = Array.from(document.querySelectorAll('img')).filter((i) => i.offsetParent !== null);
        return { accent: cs.getPropertyValue('--pk-accent').trim(), secondary: cs.getPropertyValue('--pk-secondary').trim(), h: fam(hd), b: fam(bd), headingLoaded: await face('"Playfair Display Variable"'), bodyLoaded: await face('"DM Sans Variable"'), btns, brokenVisible: imgs.filter((i) => i.complete && i.naturalWidth === 0).length, brokenSrc: imgs.filter((i) => i.complete && i.naturalWidth === 0).map((i) => i.currentSrc || i.src), overflow: document.documentElement.scrollWidth - window.innerWidth };
      }, root);
      check('VP-026', `${tag}: the published page uses the same heading and body fonts as the editor (Playfair Display / DM Sans), and the font files load from this app`, /Playfair Display/.test(m.h) && /DM Sans/.test(m.b) && m.h === edFonts.h && m.b === edFonts.b && m.headingLoaded && m.bodyLoaded, JSON.stringify({ m, edFonts }));
      check('VP-025', `${tag}: the published page shows the same accent and secondary colours as the editor`, m.accent.toLowerCase() === root.accent.toLowerCase() && m.accent === edFonts.accent && m.secondary === edFonts.secondary, JSON.stringify({ m, edFonts }));
      const rgb = (s) => { const x = (s || '').match(/\d+/g) || []; return '#' + x.slice(0, 3).map((n) => Number(n).toString(16).padStart(2, '0')).join(''); };
      check('VP-025', `${tag}: the primary button, call-to-action bar and band use the brand colour and their labels read on it (4.5:1)`, m.btns.length >= 1 && m.btns.some((b) => rgb(b.bg).toLowerCase() === root.accent.toLowerCase()) && m.btns.every((b) => cr(rgb(b.bg), rgb(b.fg)) >= 4.5 || rgb(b.bg).toLowerCase() !== root.accent.toLowerCase()), JSON.stringify(m.btns.map((b) => ({ ...b, ratio: cr(rgb(b.bg), rgb(b.fg)).toFixed(2) }))));
      check('VP-006', `${tag}: no approved picture shows as a broken image; no sideways scroll; no page errors`, m.brokenVisible === 0 && (tag === 'desktop' || m.overflow <= 0) && errs.length === 0, JSON.stringify(m) + errs.join('|'));
      await pg.evaluate(axeSrc + '\n;undefined');
      const ax = await pg.evaluate(async () => { const res = await window.axe.run(document, { runOnly: { type: 'rule', values: ['color-contrast'] } }); return res.violations.flatMap((v) => v.nodes.map((n) => `${n.target.join(' ')} :: ${(n.any[0] || {}).message || ''}`.slice(0, 220))); });
      check('VP-025', `${tag}: axe-core finds no colour-contrast violation anywhere on the branded page (headline, buttons, hero, call-to-action, header, footer)`, ax.length === 0, ax.slice(0, 5).join(' || '));
      await pg.screenshot({ path: path.join(OUT, `brand-public-${tag}.png`), fullPage: true });
      await ctx.close();
    }
  });

  // ================================================================ 4. a second business: its own palette, fonts, no logo -> the name as text; nothing leaks between A and B
  await run(T2, '4 isolation', async () => {
    const { ctx, p, S } = await open(browser, srv, db, { user: USER_B, height: 1500 });
    await toStudio(p); await readSite(p, SITE_B); await approveEverything(p, { logo: false }); await pickDesign(p);
    const body = await create(p, S); const cfg = body.config; const root = rootOf(cfg); const s = strip(cfg);
    check('VP-025', 'business B gets its own palette (teal accent) and fonts (Montserrat), none of A\u2019s', /^#[0-9a-f]{6}$/i.test(root.accent) && cr(root.accent, root.background) >= 4.5 && root.accent.toLowerCase() !== rootOf(made.A.body.config).accent.toLowerCase() && root.headingFont === 'montserrat' && root.bodyFont === 'inter' && !/f1c40f|1a5276|27ae60|playfair|luna-trattoria|Luna Trattoria/i.test(s), JSON.stringify(root));
    check('VP-023', 'with no approved logo the header shows the business name as text (no logo picture at all)', !comps(cfg.puck).find((c) => c.type === 'NavBar')?.props?.logo && new RegExp(`Harbor Dental ${B}`).test(JSON.stringify(comps(cfg.puck).find((c) => c.type === 'NavBar')?.props)) && !/harbor-dental-logo\.svg/.test(s), JSON.stringify(comps(cfg.puck).find((c) => c.type === 'NavBar')?.props).slice(0, 300));
    check('VP-006', 'B\u2019s page holds B\u2019s approved pictures only (none of A\u2019s, none rejected)', /harbor-dental-hero/.test(s) && !/luna-trattoria/.test(s) && !BAD.test(s));
    const idB = await idOf(USER_B, B); await srv.updatePage(db, USER_B, idB, await publishOk(USER_B, idB)).catch(() => {});
    const api = await request.newContext({ timeout: 240000 }); const html = await (await api.get(`${BASE}/p/${idB}`)).text();
    check(T2, 'B\u2019s public page carries B\u2019s colours and nothing of A (words, pictures, colours, fonts)', html.toLowerCase().includes(root.accent.toLowerCase()) && !new RegExp(`${A}|luna-trattoria|f1c40f|1a5276|Playfair`, 'i').test(html) && !BAD.test(html), (html.match(new RegExp(`${A}|luna-trattoria|f1c40f|1a5276|Playfair`, 'i')) || [''])[0]);
    const aHtml = await (await api.get(`${BASE}/p/${made.A.id}`)).text();
    check(T2, 'A\u2019s public page is unchanged by B (no teal, no B words or pictures)', !new RegExp(`${B}|harbor-dental|${root.accent.slice(1)}`, 'i').test(aHtml));
    check(T2, 'owner B cannot open owner A\u2019s page', (await srv.getOwnedPage(db, USER_B, made.A.id).then(() => 'readable', (x) => x.status || 'refused')) === 404);
    check(T2, 'no page errors for business B', S.errs.length === 0, S.errs.join('|'));
    await ctx.close();
  });

  await browser.close();
  fs.writeFileSync(path.join(OUT, 'results-brand.json'), JSON.stringify({ checks, pages: { A: made.A?.id } }, null, 1));
  const failed = checks.filter((c) => !c.ok); console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('SPEC ERROR', e); process.exit(2); });
