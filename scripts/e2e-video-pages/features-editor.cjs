// Real-browser checks for VP-033..056 (visual editor enhancements and dynamic personalization).
//   E2E_OUT=<dir> node scripts/e2e-video-pages/features-editor.cjs
// Needs: Next dev on :3111, the stand-in Supabase on :54399 (run.sh), and app/harness-e2e/ + app/harness-e2e-editor/
// (copies of harness-page.tsx and harness-editor.tsx). Every published page it needs is seeded at run time (ids edit*).
// Writes $E2E_OUT/results-editor.json = { checks:[{vp:[..],name,ok,detail}], notTestable:[{vp,reason}] } and screenshots.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const SB = process.env.SB || 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir();
fs.mkdirSync(OUT, { recursive: true });
const seed = JSON.parse(fs.readFileSync(__dirname + '/seed.json', 'utf8'));
const checks = []; const notTestable = [];
const check = (vp, name, ok, detail = '') => {
  const ids = [].concat(vp); checks.push({ vp: ids, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 600) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${ids.join(',')}] ${name}${!ok && detail ? '  [' + String(detail).slice(0, 300) + ']' : ''}`);
};
const skip = (vp, reason, extra = {}) => { notTestable.push({ vp, reason, ...extra }); console.log(`SKIP  [${vp}] ${reason.slice(0, 140)}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="#e11"/><rect width="100" height="400" fill="#00f"/></svg>';
const SIZES = [[1500, 1000, 'desktop'], [768, 1024, 'tablet'], [390, 844, 'mobile']];
const clone = (v) => JSON.parse(JSON.stringify(v));
const shot = async (p, name, opts = {}) => { await p.waitForTimeout(600); await p.screenshot({ path: path.join(OUT, 'ed-' + name + '.png'), ...opts }).catch(() => {}); };
const seedPages = async (pages, contacts = {}) => { const r = await fetch(SB + '/__seed', { method: 'POST', body: JSON.stringify({ pages, contacts }) }); if (!r.ok) throw new Error('seed failed ' + r.status); };
const stamp = new Date().toISOString();

// ---------------------------------------------------------------------------------------------------------------
// page builders
const baseRow = (id, config, extra = {}) => ({ ...clone(seed.pages.StartPage01), id, title: 'Edit ' + id, published: true, view_count: 0, config, created_at: stamp, updated_at: stamp, ...extra });
const starterPuck = () => clone(seed.pages.StartPage01.config.puck);
const withPuck = (puck) => { const cfg = clone(seed.pages.StartPage01.config); cfg.puck = puck; return cfg; };
const heroOf = (puck) => puck.content.find((c) => c.type === 'Hero');
const tb = (id, title, showWhen, text = 'Section body text.') => ({ type: 'TextBlock', props: { id, eyebrow: '', title, text, align: 'center', ...(showWhen ? { showWhen } : {}) } });
const contact = (id, pageId, fields) => ({ id, page_id: pageId, fields, created_at: stamp });

const visibilityPuck = () => {
  const p = starterPuck(); p.content = [heroOf(p)];
  heroOf(p).props.headline = 'Visibility page'; heroOf(p).props.showForm = 'no';
  p.content.push(
    tb('v-all', 'ALWAYS-MARK'),
    tb('v-m', 'ONLY-MOBILE-MARK', { mobile: true, tablet: false, desktop: false }),
    tb('v-t', 'ONLY-TABLET-MARK', { mobile: false, tablet: true, desktop: false }),
    tb('v-d', 'ONLY-DESKTOP-MARK', { mobile: false, tablet: false, desktop: true }),
    tb('v-p', 'PERSONAL-ONLY-MARK', { personal: 'yes' }),
    tb('v-n', 'ANON-ONLY-MARK', { personal: 'no' }),
    tb('v-c', 'BRIGHTLINE-OFFER-SECRET', { key: 'company', op: 'equals', value: 'Brightline' }),
    tb('v-in', 'CITY-IN-MARK', { key: 'city', op: 'in', value: 'Austin, Denver' }),
    tb('v-ct', 'CONTAINS-MARK', { key: 'company', op: 'contains', value: 'pizza' }),
    tb('v-ne', 'NO-ROLE-MARK', { key: 'role', op: 'notExists' }),
    tb('v-da', 'ACTIVE-DATE-MARK', { after: '2020-01-01', before: '2099-01-01' }),
    tb('v-db', 'ENDED-OFFER-MARK', { before: '2021-01-01' }),
    tb('v-dc', 'FUTURE-DATE-MARK', { after: '2099-01-01' }),
  );
  return p;
};
const tokensPuck = () => {
  const p = starterPuck(); const h = heroOf(p);
  h.props.headline = 'Hi {{firstname|there}}, welcome {{company|friend}}';
  h.props.subhead = 'Greetings from {{city|your city}}';
  h.props.showForm = 'no';
  h.props.buttons = [{ label: 'Book a call, {{firstname|friend}}', url: 'https://example.com/book', style: 'primary' }];
  h.props.slotVideo = '{{custom2}}'; h.props.slotImage = '{{custom3}}';
  const nav = p.content.find((c) => c.type === 'NavBar'); nav.props.logo = '{{companylogo}}';
  return p;
};

// ---------------------------------------------------------------------------------------------------------------
// browser helpers
async function newCtx(b, w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  return ctx;
}
async function newPage(ctx) {
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|insecure\.test|evil\.test/, (r) => r.abort());
  await p.route('https://img.test/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }));
  return p;
}
const ovf = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const vis = async (p, text) => p.locator(`text=${text}`).first().isVisible().catch(() => false);

/** Opens the studio editor for one page (every API call is mocked). Returns { ctx, p, fr, patches, contactsRef }. */
async function openEditor(b, { cfg, w = 1500, h = 1000, contacts = [], title = 'Edit page', id = 'EditPage001', published = false, discover = null }) {
  const ctx = await newCtx(b, w, h); const p = await newPage(ctx);
  const patches = []; const state = { contacts: clone(contacts), deleted: [] };
  const row = { ...clone(seed.pages.StartPage01), id, title, published, view_count: 0, config: cfg, updated_at: stamp };
  p.on('dialog', (d) => d.accept());
  await p.route('**/api/assets/library**', (r) => json(r, { assets: [] }));
  if (discover) await p.route('**/api/personalization/discover-assets', (r) => json(r, discover));
  await p.route('**/api/landing-pages', (r) => json(r, { pages: [row] }));
  await p.route(`**/api/landing-pages/${id}`, (r) => {
    if (r.request().method() === 'GET') return json(r, { page: row });
    const body = JSON.parse(r.request().postData() || '{}'); patches.push(body);
    return json(r, { page: { ...row, ...body, config: body.config || row.config, published: body.published ?? row.published, updated_at: new Date().toISOString() } });
  });
  await p.route(`**/api/landing-pages/${id}/**`, (r) => {
    const u = new URL(r.request().url());
    if (u.pathname.endsWith('/contacts')) {
      if (r.request().method() === 'DELETE') { const cid = u.searchParams.get('contactId'); state.deleted.push(cid); state.contacts = state.contacts.filter((c) => c.id !== cid); return json(r, { ok: true }); }
      return json(r, { contacts: state.contacts });
    }
    if (u.pathname.endsWith('/contacts/stats')) return json(r, { stats: [] });
    return json(r, { stats: {}, leads: [] });
  });
  await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await p.waitForSelector(`text=${title}`, { timeout: 120000 }); await p.waitForTimeout(1500);
  await p.click(`text=${title}`); await p.waitForSelector('text=Quality check', { timeout: 180000 });
  await p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await p.waitForTimeout(3500);
  const fr = p.frameLocator('iframe#preview-frame');
  return { ctx, p, fr, patches, state, row };
}
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const field = (p, labelStart) => p.locator('[class*="_InputWrapper_"]:visible', { hasText: new RegExp('^\\s*' + esc(labelStart)) }).first();
const undoBtn = (p) => p.locator('button[title="undo"]:visible, button[aria-label="undo"]:visible').first();
const redoBtn = (p) => p.locator('button[title="redo"]:visible, button[aria-label="redo"]:visible').first();
const select = async (e, id) => { await e.fr.locator(`[data-puck-component="${id}"]`).first().click(); await e.p.waitForTimeout(700); };
const compIds = (e) => e.fr.locator('[data-puck-component]').evaluateAll((els) => els.map((x) => x.getAttribute('data-puck-component')));
const setViewport = async (e, name) => { const ok = await e.p.locator(`button[title="Switch to ${name} viewport"]:visible, button[aria-label="Switch to ${name} viewport"]:visible`).first().click({ timeout: 6000 }).then(() => true).catch(() => false); await e.p.waitForTimeout(1200); return ok; };
const frameInfo = (e) => e.fr.locator('body').evaluate(() => ({ w: window.innerWidth, sw: document.documentElement.scrollWidth }));
const allIds = (node, out = []) => { if (Array.isArray(node)) node.forEach((n) => allIds(n, out)); else if (node && typeof node === 'object') { if (typeof node.id === 'string' && node.id) out.push(node.id); Object.values(node).forEach((n) => allIds(n, out)); } return out; };
const norm = (s) => String(s || '').replace(/\s+/g, ' ').trim();

async function section(vps, name, fn) {
  if (process.env.ONLY && !new RegExp(process.env.ONLY, 'i').test(name)) return;   // dev aid: ONLY="editor|quality" runs just those sections
  try { await fn(); } catch (e) { check(vps, `${name}: the check itself crashed`, false, e.message.split('\n')[0]); }
}

// ===============================================================================================================
(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    // ---------------- seed everything public up front ----------------
    const visPuck = visibilityPuck(); const tokPuck = tokensPuck();
    const parityPuck = starterPuck();
    await seedPages({
      editVisib001: baseRow('editVisib001', withPuck(visPuck)),
      editTokens001: baseRow('editTokens001', withPuck(tokPuck)),
      editOther001: baseRow('editOther001', withPuck(starterPuck())),
      editParity001: baseRow('editParity001', withPuck(parityPuck)),
    }, {
      editMaya0001: contact('editMaya0001', 'editVisib001', { firstname: 'Maya', company: 'Brightline', city: 'Austin', email: 'maya-private@example.com', notes: 'SECRET-NOTE-MAYA', variant: { headline: 'VARIANT-HEADLINE-MAYA', accent: '#ff0000' } }),
      editJoe00001: contact('editJoe00001', 'editVisib001', { firstname: 'Joe', company: "Joe's Pizza", city: 'Denver', role: 'CEO', email: 'joe-private@example.com' }),
      editTMaya001: contact('editTMaya001', 'editTokens001', { firstname: 'Maya', lastname: 'Chen', company: 'Brightline', city: 'Austin', email: 'maya-private@example.com', notes: 'SECRET-NOTE-MAYA', custom2: 'https://cdn.test/maya.mp4', custom3: 'https://img.test/maya-pic.svg', companylogo: 'https://img.test/maya-logo.svg' }),
      editTVar00001: contact('editTVar00001', 'editTokens001', { firstname: 'Vera', company: 'Variant Co', variant: { headline: 'VARIANT-HEADLINE-MAYA' } }),
      editTJoe0001: contact('editTJoe0001', 'editTokens001', { firstname: 'Joe', company: "Joe's Pizza", custom2: 'https://cdn.test/joe.mp4', companylogo: 'javascript:alert(1)', email: 'joe-private@example.com' }),
      editTXss0001: contact('editTXss0001', 'editTokens001', { firstname: '<img src=x onerror=window.__xss=1>', company: 'Evil <b>Co</b>', custom2: 'http://insecure.test/a.mp4', custom3: 'http://insecure.test/p.png' }),
      editTUrl0001: contact('editTUrl0001', 'editTokens001', { firstname: 'https://evil.test/steal', company: 'Url Co' }),
      editPMaya001: contact('editPMaya001', 'editParity001', { firstname: 'Maya', lastname: 'Chen', company: 'Brightline', city: 'Austin' }),
    });

    // =============================================================================================================
    // PUBLIC PAGES: VP-040 (visibility at 3 widths), VP-054 (conditional content), VP-045..053 (token personalization)
    // =============================================================================================================
    await section(['VP-040', 'VP-054'], 'visibility on the public page', async () => {
      const MARKS = { m: 'ONLY-MOBILE-MARK', t: 'ONLY-TABLET-MARK', d: 'ONLY-DESKTOP-MARK', all: 'ALWAYS-MARK' };
      for (const [w, h, tag] of SIZES) {
        const ctx = await newCtx(b, w, h); const p = await newPage(ctx);
        await p.goto(`${BASE}/p/editVisib001`, { waitUntil: 'domcontentloaded', timeout: 180000 });
        await p.waitForSelector('text=ALWAYS-MARK', { timeout: 60000 }); await p.waitForTimeout(800);
        const v = { m: await vis(p, MARKS.m), t: await vis(p, MARKS.t), d: await vis(p, MARKS.d), all: await vis(p, MARKS.all) };
        const want = { m: tag === 'mobile', t: tag === 'tablet', d: tag === 'desktop', all: true };
        check(['VP-040'], `${tag} (${w}px): only the sections meant for this device are visible`, JSON.stringify(v) === JSON.stringify(want), `got ${JSON.stringify(v)} want ${JSON.stringify(want)}`);
        check(['VP-040'], `${tag}: no horizontal overflow and no page errors`, (await ovf(p)) <= 0 && p.errs.length === 0, `${await ovf(p)} ${p.errs.join('|')}`);
        await shot(p, `public-visibility-${tag}`, { fullPage: true });
        await ctx.close();
      }
      // the CSS breakpoints are 640 and 1024: check both sides of each
      const ctx = await newCtx(b, 1500, 900); const p = await newPage(ctx);
      await p.goto(`${BASE}/p/editVisib001`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('text=ALWAYS-MARK', { timeout: 60000 });
      const edge = {};
      for (const w of [639, 640, 1023, 1024]) { await p.setViewportSize({ width: w, height: 900 }); await p.waitForTimeout(250); edge[w] = (await vis(p, MARKS.m) ? 'm' : '') + (await vis(p, MARKS.t) ? 't' : '') + (await vis(p, MARKS.d) ? 'd' : ''); }
      check(['VP-040'], 'device rules switch exactly at 640px and 1024px', edge[639] === 'm' && edge[640] === 't' && edge[1023] === 't' && edge[1024] === 'd', JSON.stringify(edge));
      await ctx.close();

      // personal link, token and date rules, as seen on the real page
      const MAR = { p: 'PERSONAL-ONLY-MARK', n: 'ANON-ONLY-MARK', c: 'BRIGHTLINE-OFFER-SECRET', in: 'CITY-IN-MARK', ct: 'CONTAINS-MARK', ne: 'NO-ROLE-MARK', da: 'ACTIVE-DATE-MARK', db: 'ENDED-OFFER-MARK', dc: 'FUTURE-DATE-MARK' };
      const seen = async (url) => { const c2 = await newCtx(b, 1500, 900); const p2 = await newPage(c2); await p2.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p2.waitForSelector('text=ALWAYS-MARK', { timeout: 60000 }); await p2.waitForTimeout(500); const r = {}; for (const [k, t] of Object.entries(MAR)) r[k] = await vis(p2, t); await c2.close(); return r; };
      const anon = await seen(`${BASE}/p/editVisib001`); const maya = await seen(`${BASE}/p/editVisib001?c=editMaya0001`); const joe = await seen(`${BASE}/p/editVisib001?c=editJoe00001`);
      const on = (r) => Object.keys(r).filter((k) => r[k]).sort().join(',');
      check(['VP-040', 'VP-054'], 'no personal link: personal-only hidden, not-personal shown, company/city rules hidden, "role is empty" and the open date window shown, ended/future windows hidden', on(anon) === 'da,n,ne', on(anon));
      check(['VP-040', 'VP-054'], 'personal link for Maya (Brightline, Austin, no role): the Brightline section, city "one of" and "role empty" show', on(maya) === 'c,da,in,ne,p', on(maya));
      check(['VP-040', 'VP-054'], 'personal link for Joe (Joe\'s Pizza, Denver, CEO): "contains pizza" and city "one of" show, Brightline and "role empty" do not', on(joe) === 'ct,da,in,p', on(joe));
      check(['VP-054'], 'date rules: a window that has ended and one not started yet stay hidden, the open window shows (checked against the browser clock)', !anon.db && !anon.dc && anon.da, JSON.stringify(anon));

      // hidden content must not reach the HTML a visitor who should not see it receives
      const html = async (u) => (await fetch(u)).text();
      const hAnon = await html(`${BASE}/p/editVisib001`); const hJoe = await html(`${BASE}/p/editVisib001?c=editJoe00001`);
      const leakAnon = ['PERSONAL-ONLY-MARK', 'BRIGHTLINE-OFFER-SECRET', 'CITY-IN-MARK', 'CONTAINS-MARK', 'ENDED-OFFER-MARK', 'FUTURE-DATE-MARK'].filter((m) => hAnon.includes(m));
      const leakJoe = ['BRIGHTLINE-OFFER-SECRET', 'ENDED-OFFER-MARK', 'FUTURE-DATE-MARK'].filter((m) => hJoe.includes(m));
      check(['VP-040', 'VP-054'], 'content hidden by a personal-link, token or date rule is NOT in the HTML sent to an anonymous visitor', leakAnon.length === 0, `the page HTML (server render and the data the page ships with) still contains: ${leakAnon.join(', ')}`);
      check(['VP-040', 'VP-054'], 'content hidden from Joe (another company, ended and future windows) is NOT in the HTML sent for Joe\'s personal link', leakJoe.length === 0, `still contains: ${leakJoe.join(', ')}`);
      check(['VP-054'], 'rule values compared per contact are not exposed: Maya\'s email, private notes and stored variant are in nobody\'s HTML', !['maya-private@example.com', 'SECRET-NOTE-MAYA', 'VARIANT-HEADLINE-MAYA'].some((s) => hAnon.includes(s) || hJoe.includes(s)), 'private contact data found in HTML');
      const hMaya = await html(`${BASE}/p/editVisib001?c=editMaya0001`);
      check(['VP-054', 'VP-045'], 'a contact\'s own page never carries their email or notes (their approved variant headline is now applied there, and only there: see the check above)', !['maya-private@example.com', 'SECRET-NOTE-MAYA'].some((s) => hMaya.includes(s)) && hMaya.includes('VARIANT-HEADLINE-MAYA'), 'private field in HTML, or variant not applied on her own page');
      console.log('note: device-hidden sections are in the HTML by design (hidden by CSS); contains DESKTOP mark:', hAnon.includes('ONLY-DESKTOP-MARK'));
    });

    await section(['VP-045', 'VP-046', 'VP-048', 'VP-049', 'VP-053', 'VP-054'], 'token personalization on the public page', async () => {
      const open = async (qs, w = 1500, h = 900) => { const ctx = await newCtx(b, w, h); const p = await newPage(ctx); await p.goto(`${BASE}/p/editTokens001${qs}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('h1', { timeout: 60000 }); await p.waitForTimeout(900); return { ctx, p }; };
      const h1 = (p) => p.locator('h1').first().innerText().then(norm);
      const a = await open(''); const m = await open('?c=editTMaya001'); const j = await open('?c=editTJoe0001');
      const hA = await h1(a.p); const hM = await h1(m.p); const hJ = await h1(j.p);
      check(['VP-045'], 'two contacts get different headlines from one page ("Hi Maya, welcome Brightline" / "Hi Joe, welcome Joe\'s Pizza")', hM.startsWith('Hi Maya, welcome Brightline') && hJ.startsWith("Hi Joe, welcome Joe's Pizza") && hM !== hJ, `${hM} | ${hJ}`);
      check(['VP-045'], 'a visitor without a personal link sees the safe fallbacks ("Hi there, welcome friend", "your city")', hA.startsWith('Hi there, welcome friend') && (await a.p.locator('text=Greetings from your city').count()) > 0, hA);
      check(['VP-045'], 'the subhead token uses the contact\'s city', (await m.p.locator('text=Greetings from Austin').count()) > 0);
      // unsafe values
      const x = await open('?c=editTXss0001'); const xssFired = await x.p.evaluate(() => window.__xss === 1); const xh = await x.p.locator('h1').first().innerHTML();
      check(['VP-045', 'VP-054'], 'a contact value containing HTML is shown as text, never run (no script/onerror, no injected image or tag)', !xssFired && !/<img|<b>/.test(xh) && (await x.p.locator('h1').innerText()).includes('<img'), `fired=${xssFired} html=${xh.slice(0, 120)}`);
      const unknown = await open('?c=editNoSuchContact1');
      check(['VP-056', 'VP-045'], 'revocation: a personal link whose contact no longer exists shows the generic page (fallbacks), not anyone\'s name', (await h1(unknown.p)).startsWith('Hi there, welcome friend') && (await unknown.p.locator('video').first().getAttribute('src')) === 'https://cdn.test/clip.webm', await h1(unknown.p));
      // CTA: text personalised, destination never
      const hrefOf = (p) => p.locator('a.pk-btn:has-text("Book a call")').first().getAttribute('href');
      const u = await open('?c=editTUrl0001');
      const ctas = { a: await hrefOf(a.p), m: await hrefOf(m.p), j: await hrefOf(j.p), u: await hrefOf(u.p) };
      const txtM = await m.p.locator('a.pk-btn:has-text("Book a call")').first().innerText();
      check(['VP-053'], 'CTA text follows the contact ("Book a call, Maya") while the destination stays the sender\'s link for everyone', /Book a call, Maya/.test(txtM) && Object.values(ctas).every((h) => h === 'https://example.com/book'), `${txtM} ${JSON.stringify(ctas)}`);
      check(['VP-053'], 'a contact whose first name is a URL cannot change where the button goes', ctas.u === 'https://example.com/book' && (await u.p.locator('a.pk-btn:has-text("Book a call")').first().innerText()).includes('https://evil.test/steal'), JSON.stringify(ctas));
      // logo (VP-046) via {{companylogo}}: the hero picture slot resolves it; the nav-bar logo field does not
      const poster0 = (p) => p.locator('video').first().getAttribute('poster').catch(() => null);
      const logoSrc = (p) => p.locator('.pk-brand img').first().getAttribute('src').catch(() => null);
      const lM = await logoSrc(m.p); const lJ = await logoSrc(j.p); const lA = await logoSrc(a.p);
      check(['VP-046'], 'business logo token in the nav-bar logo field: Maya\'s own https logo ({{companylogo}}) is shown', lM === 'https://img.test/maya-logo.svg', `nav logo src=${lM}: NavBar passes the raw field to safeImageUrl, so the token is never filled in`);
      check(['VP-046'], 'business logo token: a missing logo, or an invalid one (javascript: link), shows no image and no broken element', !lA && !lJ, `anon=${lA} joe=${lJ}`);
      // hero picture (VP-048) via {{custom3}}
      const poster = (p) => p.locator('video').first().getAttribute('poster').catch(() => null);
      const pM = await poster(m.p); const pJ = await poster(j.p); const pX = await poster(x.p);
      check(['VP-048'], 'per-contact hero picture ({{custom3}}): Maya sees her own, Joe (none) and a visitor see the page poster/fallback, an http (insecure) link is refused', pM === 'https://img.test/maya-pic.svg' && pJ !== 'https://img.test/maya-pic.svg' && pX !== 'http://insecure.test/p.png' && !(await a.p.content()).includes('maya-pic'), `maya=${pM} joe=${pJ} xss=${pX}`);
      // per-contact video (VP-049) via {{custom2}}
      const src = (p) => p.locator('video').first().getAttribute('src').catch(() => null);
      const sM = await src(m.p); const sJ = await src(j.p); const sA = await src(a.p); const sX = await src(x.p);
      check(['VP-049'], 'per-contact video: Maya\'s link plays her video and Joe\'s plays his ({{custom2}} in the video slot)', sM === 'https://cdn.test/maya.mp4' && sJ === 'https://cdn.test/joe.mp4', `maya=${sM} joe=${sJ}`);
      check(['VP-049'], 'per-contact video fallback: no contact, or an insecure/invalid link, plays the page video', sA === 'https://cdn.test/clip.webm' && sX === 'https://cdn.test/clip.webm', `anon=${sA} xss=${sX}`);
      for (const [w, h, tag] of SIZES) { const t = await open('?c=editTMaya001', w, h); await shot(t.p, `public-personalized-${tag}`); check(['VP-045'], `${tag}: personalized page has no horizontal overflow or page errors`, (await ovf(t.p)) <= 0 && t.p.errs.length === 0, `${await ovf(t.p)} ${t.p.errs.join('|')}`); await t.ctx.close(); }
      for (const o of [a, m, j, x, unknown, u]) await o.ctx.close();
    });

    await section(['VP-046', 'VP-047', 'VP-048', 'VP-050', 'VP-051', 'VP-052', 'VP-053', 'VP-056'], 'variant overrides are applied to that contact only', async () => {
      // Variants are now applied on the server (app/p/[slug]/page.tsx -> getContactVariant -> applyVariantToPuck). Full coverage is in features-variants.cjs;
      // this is the cross-check on the pages seeded here: Maya's stored variant shows on her link and nowhere else.
      const c2 = await newCtx(b, 1500, 900); const p2 = await newPage(c2);
      await p2.goto(`${BASE}/p/editTokens001?c=editTVar00001`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p2.waitForSelector('h1');
      const applied = (await p2.content()).includes('VARIANT-HEADLINE-MAYA');
      const p3 = await newPage(c2); await p3.goto(`${BASE}/p/editTokens001`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p3.waitForSelector('h1');
      const generic = !(await p3.content()).includes('VARIANT-HEADLINE-MAYA');
      await c2.close(); global.__variantApplied = applied;
      check(['VP-046', 'VP-056'], 'a contact\'s stored variant headline is rendered on their own link and absent from the plain page', applied && generic, `ownLink=${applied} plainPageClean=${generic}`);
    });

    // =============================================================================================================
    // EDITOR: VP-033/034/037/040/041 (and 055)
    // =============================================================================================================
    const editorPuck = () => {
      const p = starterPuck();
      p.content.splice(2, 0, tb('tb-vis', 'VISIBILITY TEST HEADING', null, 'body'), { type: 'PageImage', props: { id: 'img-1', src: 'https://img.test/pic.svg', alt: 'Test pic', rounded: 'yes', fit: 'cover', focusX: 50, focusY: 50, ratio: '', optimise: 'no' } });
      return p;
    };
    const maya = [contact('cm1', 'EditPage001', { firstname: 'Maya', lastname: 'Chen', company: 'Brightline', city: 'Austin', email: 'maya-private@example.com' })];

    let e = null;
    await section(['VP-033', 'VP-034', 'VP-037', 'VP-040', 'VP-041'], 'editor session', async () => {
      e = await openEditor(b, { cfg: withPuck(editorPuck()), contacts: maya });
      const { p, fr } = e; await p.locator('.hb-puck').scrollIntoViewIfNeeded();
      await shot(p, 'editor-design-desktop');

      // ---- VP-033 responsive preview
      const widths = {};
      for (const [name, key] of [['Small', 'small'], ['Medium', 'medium'], ['Large', 'large']]) { await setViewport(e, name); const f = await frameInfo(e); widths[key] = f; }
      check(['VP-033'], 'the editor preview switches between small, medium and large viewports (frame width follows)', widths.small.w < widths.medium.w && widths.medium.w < widths.large.w && widths.small.w <= 480, JSON.stringify(widths));
      check(['VP-033'], 'no horizontal overflow inside the preview at any of the three sizes', Object.values(widths).every((f) => f.sw <= f.w + 1), JSON.stringify(widths));
      await setViewport(e, 'Small'); await shot(p, 'editor-preview-small-desktop');
      const smallHeadings = await fr.locator('h1,h2,h3').allInnerTexts();
      await setViewport(e, 'Medium'); await shot(p, 'editor-preview-medium-desktop');
      const preview = { w: (await frameInfo(e)).w, smallHeadings: smallHeadings.map(norm) };

      // parity with the public page rendered at the same width
      const pc = await newCtx(b, preview.w, 900); const pp = await newPage(pc);
      await pp.goto(`${BASE}/p/editParity001?c=editPMaya001`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await pp.waitForSelector('h1'); await pp.waitForTimeout(800);
      const pubHeadings = (await pp.locator('h1,h2,h3').allInnerTexts()).map(norm);
      await pc.close();
      // the editor page has two extra blocks (the heading and image added for this test): compare only the headings both have
      const common = pubHeadings.filter((t) => preview.smallHeadings.includes(t));
      check(['VP-033'], 'editor and public page show the same headings in the same order (parity, same contact)', pubHeadings.length > 2 && common.length === pubHeadings.length && JSON.stringify(preview.smallHeadings.filter((t) => pubHeadings.includes(t))) === JSON.stringify(pubHeadings), `public=${JSON.stringify(pubHeadings)} editor=${JSON.stringify(preview.smallHeadings)}`);

      // ---- VP-034 undo/redo (text edit and theme)
      await setViewport(e, 'Large');
      await select(e, 'tb-vis');
      const title = field(p, 'Heading (wrap words').locator('input').first();
      await title.fill('CHANGED HEADING'); await p.waitForTimeout(700);
      const t1 = await fr.locator('[data-puck-component="tb-vis"]').innerText();
      await undoBtn(p).click(); await p.waitForTimeout(700);
      const t2 = await fr.locator('[data-puck-component="tb-vis"]').innerText();
      await redoBtn(p).click(); await p.waitForTimeout(700);
      const t3 = await fr.locator('[data-puck-component="tb-vis"]').innerText();
      check(['VP-034'], 'a text edit shows on the page, Undo brings the old text back, Redo reapplies it', t1.includes('CHANGED HEADING') && t2.includes('VISIBILITY TEST HEADING') && t3.includes('CHANGED HEADING'), `${norm(t1)} | ${norm(t2)} | ${norm(t3)}`);
      await undoBtn(p).click(); await p.waitForTimeout(500);
      // theme: Page (root) panel
      await p.locator('button[class*="Breadcrumbs-breadcrumbLabel"]:visible', { hasText: /^Page$/ }).first().click().catch(() => {}); await p.waitForTimeout(700);
      const accentField = field(p, 'Accent colour');
      if (await accentField.count()) {
        const accent = () => fr.locator('.pk-page').first().evaluate((el) => el.style.getPropertyValue('--pk-accent'));
        const a0 = await accent(); await accentField.locator('input').first().fill('#ff0000'); await p.waitForTimeout(700); const a1 = await accent();
        await undoBtn(p).click(); await p.waitForTimeout(700); const a2 = await accent();
        check(['VP-034'], 'a theme change (accent colour) is applied to the page and Undo reverts it', a0 === '#2563eb' && a1 === '#ff0000' && a2 === '#2563eb', `${a0} ${a1} ${a2}`);
      } else check(['VP-034'], 'a theme change (accent colour) is applied to the page and Undo reverts it', false, 'the Page (root) fields did not open');

      // ---- VP-037 duplicate
      await select(e, 'tb-vis');
      const before = await compIds(e);
      await fr.locator('button[title="Duplicate"]').first().click(); await p.waitForTimeout(900);
      const after = await compIds(e);
      const dupHeads = await fr.locator('h2', { hasText: 'VISIBILITY TEST HEADING' }).count();
      check(['VP-037'], 'Duplicate on a section adds a second copy with a fresh id', after.length === before.length + 1 && dupHeads === 2 && new Set(after).size === after.length, `${before.length}->${after.length} copies=${dupHeads} ids=${after.join(',')}`);
      // duplicate a section with nested slots (the card grid)
      const beforeGrid = await compIds(e);
      await p.locator('.hb-puck :text-is("Outline"):visible').first().click().catch(() => {}); await p.waitForTimeout(600);
      await p.locator('.hb-puck :text-is("Card grid"):visible').first().click().catch(() => {}); await p.waitForTimeout(800);
      let dupDone = false;
      const dupBtn = fr.locator('button[title="Duplicate"]');
      if (await dupBtn.count()) { await dupBtn.first().click(); await p.waitForTimeout(1000); dupDone = true; }
      const afterGrid = await compIds(e);
      check(['VP-037'], 'duplicating a card grid (nested slots) copies the cards inside it too, every id stays unique', dupDone && afterGrid.length === beforeGrid.length + 4 && new Set(afterGrid).size === afterGrid.length, `${beforeGrid.length}->${afterGrid.length} unique=${new Set(afterGrid).size} dup=${dupDone}`);

      // ---- VP-040 (editor side): set the rules through the real controls
      await select(e, 'tb-vis'); await p.waitForTimeout(500);
      await p.locator('#tb-vis_object_showWhen_mobile label:has-text("Hide"):visible').click();
      await p.locator('#tb-vis_object_showWhen_tablet label:has-text("Hide"):visible').click(); await p.waitForTimeout(700);
      const badge = await fr.locator('[data-puck-component="tb-vis"] .pk-vis-badge, .pk-vis-badge').first().innerText().catch(() => '');
      check(['VP-040'], 'in the editor a hidden section is still drawn, with a badge that says when it is hidden', /Hidden when.*phone.*tablet/i.test(badge), badge);

      // ---- VP-041 image positioning through the real controls
      await select(e, 'img-1'); await p.waitForTimeout(500);
      const img = () => fr.locator('[data-puck-component="img-1"] img').first().evaluate((i) => { const c = getComputedStyle(i); return { pos: c.objectPosition, fit: c.objectFit, ar: c.aspectRatio, cls: i.className }; });
      const i0 = await img();
      await field(p, 'Focal point, from the left').locator('input').first().fill('0'); await p.waitForTimeout(400);
      await field(p, 'Focal point, from the top').locator('input').first().fill('100'); await p.waitForTimeout(400);
      await field(p, 'How it fills its box').locator('label:has-text("Contain")').click(); await p.waitForTimeout(400);
      await field(p, 'Shape (aspect ratio)').locator('select').first().selectOption('1/1').catch(async () => { await field(p, 'Shape (aspect ratio)').locator('select, [role=combobox]').first().selectOption({ label: '1:1' }); }); await p.waitForTimeout(800);
      const i1 = await img();
      check(['VP-041'], 'focal point, fit and shape controls change the picture in the preview (position 0% 100%, contain, 1:1)', /^0(%|px)\s+100%/.test(i1.pos) && i1.fit === 'contain' && /^1\s*\/\s*1$/.test(i1.ar) && i0.pos !== i1.pos, `${JSON.stringify(i0)} -> ${JSON.stringify(i1)}`);
      await setViewport(e, 'Small'); const i2 = await img();
      check(['VP-041'], 'the same positioning holds in the phone-size preview', /^0(%|px)\s+100%/.test(i2.pos) && i2.fit === 'contain', JSON.stringify(i2));
      await shot(p, 'editor-image-positioning-desktop');
      await setViewport(e, 'Large');

      // ---- save, then check what was persisted and what the public page does with it
      await p.locator('button:has-text("Save")').first().click(); await p.waitForTimeout(1500);
      const last = e.patches[e.patches.length - 1]; const saved = last && last.config && last.config.puck;
      const ids = saved ? allIds(saved.content) : [];
      check(['VP-037'], 'the saved page has unique ids for every section and nested card (after the duplicates)', !!saved && ids.length > 8 && new Set(ids).size === ids.length, `n=${ids.length} unique=${new Set(ids).size}`);
      const savedTb = saved && saved.content.find((c) => c.props.id === 'tb-vis'); const savedImg = saved && saved.content.find((c) => c.props.id === 'img-1');
      check(['VP-040'], 'the saved page keeps the rule (hide on phones and tablets)', !!savedTb && savedTb.props.showWhen && savedTb.props.showWhen.mobile === false && savedTb.props.showWhen.tablet === false, JSON.stringify(savedTb && savedTb.props.showWhen));
      check(['VP-041'], 'the saved page keeps the image fit, focal point and shape', !!savedImg && savedImg.props.fit === 'contain' && Number(savedImg.props.focusX) === 0 && Number(savedImg.props.focusY) === 100 && savedImg.props.ratio === '1/1', JSON.stringify(savedImg && savedImg.props));
      check(['VP-034'], 'Undo/Redo and duplicates did not publish anything: Save sent no "published" change', !!last && last.published === undefined, JSON.stringify(Object.keys(last || {})));
      if (saved) {
        await seedPages({ editSaved0001: baseRow('editSaved0001', withPuck(saved)) });
        for (const [w, h, tag] of SIZES) {
          const ctx = await newCtx(b, w, h); const pg = await newPage(ctx);
          await pg.goto(`${BASE}/p/editSaved0001`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await pg.waitForSelector('text=Test pic, img[alt="Test pic"]', { timeout: 5000 }).catch(() => {}); await pg.waitForSelector('img[alt="Test pic"]', { timeout: 60000 });
          const heading = await vis(pg, 'VISIBILITY TEST HEADING');
          const im = await pg.locator('img[alt="Test pic"]').first().evaluate((i) => { const c = getComputedStyle(i); return { pos: c.objectPosition, fit: c.objectFit, ar: c.aspectRatio, w: i.getBoundingClientRect().width, vw: innerWidth }; });
          check(['VP-040'], `${tag} (${w}px): the section saved as "hidden on phones and tablets" is ${tag === 'desktop' ? 'shown' : 'hidden'} on the public page`, heading === (tag === 'desktop'), `visible=${heading}`);
          check(['VP-041'], `${tag}: the published page draws the picture with the saved position and fit and no overflow`, /^0(%|px)\s+100%/.test(im.pos) && im.fit === 'contain' && im.w <= im.vw && (await ovf(pg)) <= 0, JSON.stringify(im));
          if (tag !== 'desktop') await shot(pg, `public-image-positioning-${tag}`); else await shot(pg, 'public-image-positioning-desktop');
          await ctx.close();
        }
      }
      check(['VP-033', 'VP-034', 'VP-037'], 'no page errors in the editor session', p.errs.length === 0, p.errs.join(' | '));
    });
    if (e) await e.ctx.close();

    // ---- editor at tablet and mobile browser sizes (screenshots, and the page itself must not scroll sideways)
    for (const [w, h, tag] of SIZES.slice(1)) {
      await section(['VP-033'], `editor at ${tag}`, async () => {
        const ed = await openEditor(b, { cfg: withPuck(editorPuck()), w, h, contacts: maya });
        await shot(ed.p, `editor-design-${tag}`);
        await ed.p.locator('.hb-puck').scrollIntoViewIfNeeded(); await setViewport(ed, 'Small').catch(() => {}); await shot(ed.p, `editor-preview-small-${tag}`);
        const f = await frameInfo(ed).catch(() => ({ w: 0, sw: 0 }));
        check(['VP-033'], `${tag} browser (${w}px): the editor opens and the small preview frame does not overflow`, f.w > 0 && f.sw <= f.w + 1, JSON.stringify(f));
        await ed.ctx.close();
      });
    }

    // =============================================================================================================
    // VP-055 prospect preview in the editor
    // =============================================================================================================
    await section(['VP-055', 'VP-045'], 'editor prospect preview', async () => {
      const heroHeadline = (ed) => ed.fr.locator('h1').first().innerText().then(norm);
      const e1 = await openEditor(b, { cfg: withPuck(starterPuck()), contacts: maya });
      const hMaya = await heroHeadline(e1); const madeFor = await e1.fr.locator('text=Made for Brightline').count();
      const bodyText = await e1.fr.locator('body').innerText();
      check(['VP-055', 'VP-045'], 'with personal links the editor previews the page as the first prospect ("Hi Maya", "Made for Brightline")', /^Hi Maya, here is a smarter way/.test(hMaya) && madeFor > 0, hMaya);
      check(['VP-055'], 'the prospect preview never shows the contact\'s email', !bodyText.includes('maya-private@example.com'), 'email visible in the preview');
      await shot(e1.p, 'editor-prospect-preview-desktop'); await e1.ctx.close();
      const e2 = await openEditor(b, { cfg: withPuck(starterPuck()), contacts: [contact('cj1', 'EditPage001', { company: 'Zed Co' })] });
      const h2 = await heroHeadline(e2);
      check(['VP-055', 'VP-045'], 'a prospect with no first name shows the written fallback ("Hi there") and their company elsewhere', /^Hi there, here is/.test(h2) && (await e2.fr.locator('text=Made for Zed Co').count()) > 0, h2);
      await e2.ctx.close();
      const e3 = await openEditor(b, { cfg: withPuck(starterPuck()), contacts: [] });
      const h3 = await heroHeadline(e3);
      check(['VP-055'], 'with no personal links the editor previews the sample person ("Hi Alex")', /^Hi Alex, here is/.test(h3), h3);
      await e3.ctx.close();
    });

    // =============================================================================================================
    // Personal links tab: VP-056 (campaign readiness, per-contact links, revocation)
    // =============================================================================================================
    await section(['VP-056'], 'personal links tab', async () => {
      const three = [contact('c1abcdef', 'EditPage001', { firstname: 'Maya', company: 'Brightline', email: 'maya-private@example.com' }), contact('c2abcdef', 'EditPage001', { firstname: 'Joe', company: "Joe's Pizza" }), contact('c3abcdef', 'EditPage001', { firstname: 'Sam', company: 'Sam Autos' })];
      for (const [w, h, tag] of SIZES) {
        const ed = await openEditor(b, { cfg: withPuck(starterPuck()), contacts: three, published: true, w, h });
        await ed.p.click('button:has-text("Personal links")'); await ed.p.waitForSelector('text=Prepare a campaign', { timeout: 30000 }); await ed.p.waitForTimeout(1500);
        const txt = await ed.p.locator('[aria-label="Campaign preparation"]').innerText();
        check(['VP-056'], `${tag}: the campaign panel lists every recipient and says how many pages are complete ("0 of 3")`, /0 of 3 personal pages are complete/.test(txt) && /Maya/.test(txt) && /Joe/.test(txt) && /Sam/.test(txt), txt.slice(0, 200));
        const hrefs = await ed.p.locator('a:has-text("Preview")').evaluateAll((as) => as.map((a) => a.getAttribute('href')));
        check(['VP-056'], `${tag}: each recipient has their own opaque link on the same page design (/p/<page>?c=<contact>)`, hrefs.length === 3 && hrefs.every((u, i) => u === `/p/EditPage001?c=c${i + 1}abcdef`), JSON.stringify(hrefs));
        await shot(ed.p, `editor-personal-links-${tag}`, { fullPage: false });
        if (tag === 'desktop') {
          await ed.p.locator('button[aria-label="Remove contact"]').first().click(); await ed.p.waitForTimeout(1200);
          check(['VP-056'], 'removing a recipient sends the revoke request for exactly that contact and drops their link', ed.state.deleted.join() === 'c1abcdef' && (await ed.p.locator('a:has-text("Preview")').count()) === 2, `deleted=${ed.state.deleted} left=${await ed.p.locator('a:has-text("Preview")').count()}`);
        }
        await ed.ctx.close();
      }
    });

    // =============================================================================================================
    // QUALITY: VP-042 layout checker, VP-043 accessibility checker, VP-044 prepublication checklist
    // =============================================================================================================
    const qualityPuck = () => {
      const p = starterPuck(); p.root.props.text = '#c8c8c8';
      p.content.splice(2, 0, tb('tb-over', 'Wide section', null, 'body'), { type: 'PageImage', props: { id: 'img-noalt', src: 'https://img.test/pic.svg', alt: '', rounded: 'yes', fit: 'cover', focusX: 50, focusY: 50, ratio: '', optimise: 'no' } });
      return p;
    };
    // The page CSS now wraps long words, so a 140-letter word no longer overflows. A real overflow is made another way: a
    // fixed-width element, 240px wider than the preview frame (like an embed or table a visitor could paste in) inside the section, wider than the phone frame.
    const WIDE = 'wide-embed-mark';
    const makeWide = (ed) => ed.fr.locator('[data-puck-component="tb-over"]').first().evaluate((sec, id) => { const d = sec.ownerDocument.createElement('div'); d.id = id; d.style.cssText = `width:${sec.ownerDocument.defaultView.innerWidth + 240}px;height:40px;background:#0af`; sec.appendChild(d); }, WIDE);
    const removeWide = (ed) => ed.fr.locator(`#${WIDE}`).evaluateAll((els) => els.forEach((e) => e.remove()));
    const issuesText = (p) => p.locator('[aria-label="Page quality"]').innerText();
    await section(['VP-042', 'VP-043', 'VP-044'], 'quality panel', async () => {
      const ed = await openEditor(b, { cfg: withPuck(qualityPuck()), contacts: maya });
      const { p } = ed; await p.locator('summary:has-text("Quality check")').click(); await p.waitForTimeout(800);
      await setViewport(ed, 'Small'); await p.waitForTimeout(800);
      await makeWide(ed); await p.waitForTimeout(500);
      await p.locator('button:has-text("Check again")').click(); await p.waitForTimeout(2500);
      const q1 = await issuesText(p);
      const f = await frameInfo(ed);
      check(['VP-042'], 'the layout checker finds the real overflow created at phone width (a fixed-width element wider than the frame in a section) and reports it', f.sw > f.w + 1 ? /wider than the screen|sticks out past the screen/i.test(q1) : false, `frame ${JSON.stringify(f)} panel: ${q1.slice(0, 300)}`);
      await shot(p, 'editor-quality-overflow-desktop');
      // the button that belongs to the overflowing section (matched by its message), not just the first one on the panel (that is the contrast issue on the page settings)
      const go = p.locator('[aria-label="Page quality"] li', { hasText: /sticks out past the screen|wider than the screen/i }).locator('button:has-text("Go to section")').first();
      const hasGo = await go.count();
      let navigated = false;
      if (hasGo) { await go.click(); await p.waitForTimeout(900); navigated = /Heading and text/.test(await p.locator('.hb-puck').innerText()) && (await field(p, 'Heading (wrap words').count()) > 0; }
      check(['VP-042'], 'the checker offers "Go to section" for the problem and it selects that block in the editor', hasGo > 0 && navigated, hasGo ? 'button present but did not select the block' : 'no "Go to section" button is shown for any issue (the panel supports it, PageEditor does not pass onFix)');
      // fix it (take the wide element out) and re-check
      await removeWide(ed); await p.waitForTimeout(700);
      await p.locator('button:has-text("Check again")').click(); await p.waitForTimeout(2500);
      const q2 = await issuesText(p);
      check(['VP-042'], 'after removing the wide element the overflow warning is gone (the check responds to the real layout)', !/wider than the screen|sticks out past the screen/i.test(q2) && /wider than the screen|sticks out past the screen/i.test(q1), q2.slice(0, 300));

      // ---- VP-043 accessibility
      check(['VP-043'], 'missing picture description is reported (picture with no alt text)', /no description for screen readers|no alt/i.test(q2), q2.slice(0, 300));
      check(['VP-043'], 'low-contrast text is reported with its ratio (light grey text on white)', /hard to read \(\d/.test(q2), q2.slice(0, 300));
      await select(ed, 'img-noalt');
      await field(p, 'Description for screen readers').locator('input').first().fill('A red and blue banner'); await p.waitForTimeout(600);
      await p.locator('button:has-text("Check again")').click(); await p.waitForTimeout(2500);
      const q3 = await issuesText(p);
      check(['VP-043'], 'writing the alt text clears the picture warnings', !/no description for screen readers|no alt attribute/i.test(q3) && /no description for screen readers|no alt/i.test(q2), q3.slice(0, 300));
      const hasHints = /How to fix:/.test(q2);
      check(['VP-043'], 'each finding says in plain words how to fix it', hasHints, q2.slice(0, 200));
      await shot(p, 'editor-quality-a11y-desktop');
      await ed.ctx.close();
    });
    for (const [w, h, tag] of SIZES.slice(1)) {
      await section(['VP-042'], `quality at ${tag}`, async () => {
        const ed = await openEditor(b, { cfg: withPuck(qualityPuck()), w, h, contacts: maya });
        await ed.p.locator('summary:has-text("Quality check")').click(); await ed.p.waitForTimeout(800);
        await setViewport(ed, 'Small'); await makeWide(ed); await ed.p.locator('button:has-text("Check again")').click(); await ed.p.waitForTimeout(2500);
        const q = await issuesText(ed.p);
        check(['VP-042'], `${tag} browser: the checker still reports the overflow`, /wider than the screen|sticks out past the screen/i.test(q), q.slice(0, 200));
        await shot(ed.p, `editor-quality-${tag}`); await ed.ctx.close();
      });
    }

    // ---- VP-044 prepublication checklist: gate
    await section(['VP-044'], 'publish gate', async () => {
      const p0 = starterPuck(); p0.content.splice(2, 0, tb('tb-bad', 'Hello', null, 'Dear {{firstname|there, welcome'));
      const ed = await openEditor(b, { cfg: withPuck(p0), contacts: maya });
      const { p } = ed; await p.locator('summary:has-text("Quality check")').click(); await p.waitForTimeout(600);
      await p.locator('button:has-text("Check again")').click(); await p.waitForTimeout(1500);
      const panel = await issuesText(p);
      check(['VP-044'], 'the checklist lists a broken {{token}} as a "must fix" item with the fix', /must fix/i.test(panel) && /broken \{\{token\}\}/.test(panel) && /problem to fix before publishing/.test(panel), panel.slice(0, 300));
      await p.locator('button:has-text("Publish")').first().click(); await p.waitForTimeout(1200);
      const note = await p.locator('text=/Fix before publishing/').count();
      check(['VP-044'], 'Publish is blocked while a critical problem exists: a message names it and nothing is sent to the server', note > 0 && !ed.patches.some((x) => x.published === true), `msg=${note} patches=${JSON.stringify(ed.patches.map((x) => x.published))}`);
      await shot(p, 'editor-publish-blocked-desktop');
      await select(ed, 'tb-bad');
      await field(p, 'Text').locator('textarea, input').first().fill('Dear {{firstname|there}}, welcome');
      await p.waitForTimeout(600);
      await p.locator('button:has-text("Publish")').first().click(); await p.waitForTimeout(2500);
      check(['VP-044'], 'once fixed, Publish goes through (a confirm for the remaining sample content, then the publish request)', ed.patches.some((x) => x.published === true), `patches=${JSON.stringify(ed.patches.map((x) => x.published))}`);
      await ed.ctx.close();
      skip('VP-044', 'The matching server-side refusal of critical issues is not in the code (no API route calls checkPage/criticalIssues) and the owner routes need a signed-in Clerk session, so it cannot be driven from this browser.', { part: 'server-side enforcement' });
    });

    // =============================================================================================================
    // VP-035 / VP-036: real autosave hook + version history in a harness with a fixed owner
    // =============================================================================================================
    await section(['VP-035', 'VP-036'], 'autosave and versions', async () => {
      const ctx = await newCtx(b, 1100, 1000); const p = await newPage(ctx); let apiCalls = 0;
      p.on('request', (r) => { if (/\/api\/landing-pages/.test(r.url()) && r.method() !== 'GET') apiCalls += 1; });
      const url = (q = '') => `${BASE}/harness-e2e-editor?owner=owner_a&page=pgAuto1${q}`;
      await p.goto(url(), { waitUntil: 'domcontentloaded', timeout: 180000 }); await p.waitForSelector('[data-live]', { timeout: 90000 });
      const status = () => p.locator('[data-autosave-status]').innerText().then(norm);
      check(['VP-035'], 'before any edit there is no draft status', (await status()) === '');
      await p.fill('input[aria-label="Draft headline"]', 'Draft one'); await p.waitForTimeout(300);
      check(['VP-035'], 'a visible status appears straight away ("Unsaved changes (kept on this device)")', /Unsaved changes/.test(await status()), await status());
      await p.waitForFunction(() => /Saved on this device only/.test(document.querySelector('[data-autosave-status]')?.textContent || ''), null, { timeout: 12000 }).catch(() => {});
      check(['VP-035'], 'about four seconds later it autosaves and says where ("Saved on this device only")', /Saved on this device only/.test(await status()), await status());
      const stored = await p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('vp-draft:'))));
      check(['VP-035'], 'the draft is stored privately under this owner and page, and holds the edited text', Object.keys(stored).join() === 'vp-draft:owner_a:pgAuto1' && /Draft one/.test(Object.values(stored)[0]), Object.keys(stored).join());
      check(['VP-035'], 'autosave never publishes: the live page still shows the old text and no server write was made', (await p.locator('[data-live]').innerText()) === 'Original headline' && apiCalls === 0, `live=${await p.locator('[data-live]').innerText()} calls=${apiCalls}`);
      await p.fill('input[aria-label="Draft headline"]', 'Draft two'); await p.waitForTimeout(300);
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-live]');
      const rec1 = await p.locator('[data-recovery]').count();
      check(['VP-035'], 'after a reload (before the second autosave) the last autosaved draft is offered back', rec1 === 1 && /your last session/.test(await p.locator('[data-recovery]').innerText()), String(rec1));
      await shot(p, 'harness-autosave-recovery-desktop');
      await p.click('button:has-text("Restore them")'); await p.waitForTimeout(500);
      check(['VP-035'], 'Restore puts the recovered text back into the editor and the live page is still unchanged', (await p.inputValue('input[aria-label="Draft headline"]')) === 'Draft one' && (await p.locator('[data-live]').innerText()) === 'Original headline', await p.inputValue('input[aria-label="Draft headline"]'));
      await p.click('button:has-text("Save")'); await p.waitForTimeout(500);
      const after = await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('vp-draft:')));
      check(['VP-035'], 'a real Save makes the recovery copy go away and updates the live page', after.length === 0 && (await p.locator('[data-live]').innerText()) === 'Draft one', `${after} ${await p.locator('[data-live]').innerText()}`);
      await p.fill('input[aria-label="Draft headline"]', 'Draft three'); await p.waitForFunction(() => /Saved on this device only/.test(document.querySelector('[data-autosave-status]')?.textContent || ''), null, { timeout: 12000 }).catch(() => {});
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-live]');
      await p.click('button:has-text("Discard")'); await p.waitForTimeout(400);
      check(['VP-035'], 'Discard removes the offer and the stored copy', (await p.locator('[data-recovery]').count()) === 0 && (await p.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('vp-draft:')).length)) === 0);
      // another owner on the same browser sees none of it
      await p.fill('input[aria-label="Draft headline"]', 'Owner A secret draft'); await p.waitForFunction(() => /Saved on this device only/.test(document.querySelector('[data-autosave-status]')?.textContent || ''), null, { timeout: 12000 }).catch(() => {});
      await p.goto(`${BASE}/harness-e2e-editor?owner=owner_b&page=pgAuto1`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-live]');
      check(['VP-035'], 'another owner in the same browser is not offered the first owner\'s draft', (await p.locator('[data-recovery]').count()) === 0);
      // concurrent change: the page was saved elsewhere after this draft started
      await p.goto(`${BASE}/harness-e2e-editor?owner=owner_c&page=pgAuto1&base=2026-01-01T00:00:00.000Z&server=2026-06-01T00:00:00.000Z`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-live]');
      await p.fill('input[aria-label="Draft headline"]', 'Edited in a stale tab'); await p.waitForTimeout(300);
      await p.waitForFunction(() => /changed somewhere else/.test(document.querySelector('[data-autosave-status]')?.textContent || ''), null, { timeout: 12000 }).catch(() => {});
      check(['VP-035'], 'concurrent tab: when the saved page is newer than the draft was based on, the status says so ("This page changed somewhere else")', /changed somewhere else/.test(await status()), await status());
      check(['VP-035'], 'concurrent tab: the stale edit is kept locally, never written over the live page', (await p.locator('[data-live]').innerText()) === 'Original headline' && (await p.evaluate(() => Object.keys(localStorage).some((k) => k === 'vp-draft:owner_c:pgAuto1'))), '');
      await p.goto(`${BASE}/harness-e2e-editor?owner=owner_c&page=pgAuto1&base=2026-01-01T00:00:00.000Z&server=2026-06-01T00:00:00.000Z`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-live]');
      check(['VP-035'], 'concurrent tab: on return the offer says the saved page is newer', /saved page is newer/.test(await p.locator('[data-recovery]').innerText().catch(() => '')), await p.locator('[data-recovery]').innerText().catch(() => 'no offer'));

      // ---- VP-036 version history
      await p.goto(`${BASE}/harness-e2e-editor?owner=owner_v&page=pgVer1`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-live]');
      check(['VP-036'], 'a page with no history says so', (await p.locator('text=No saved versions yet').count()) === 1);
      for (const t of ['Version A', 'Version B', 'Version C']) { await p.fill('input[aria-label="Draft headline"]', t); await p.click('button:has-text("Save")'); await p.waitForTimeout(150); await p.waitForTimeout(1100); }
      check(['VP-036'], 'each Save adds a version to the list (3 saves = "Versions (3/20)")', (await p.locator('text=Versions (3/20)').count()) === 1, await p.locator('section[aria-label="Version history"]').innerText());
      await p.click('button:has-text("Save")'); await p.waitForTimeout(300);
      check(['VP-036'], 'saving the same content again does not add a duplicate version', (await p.locator('text=Versions (3/20)').count()) === 1);
      await p.fill('input[aria-label="Draft headline"]', 'Version D (draft only)'); await p.waitForTimeout(300);
      const restoreBtns = p.locator('button[aria-label^="Restore version from"]');
      await restoreBtns.last().click(); await p.waitForTimeout(300);
      check(['VP-036'], 'Restore asks for confirmation first', (await p.locator('[aria-label="Confirm restore"]').count()) === 1 && (await p.inputValue('input[aria-label="Draft headline"]')) === 'Version D (draft only)');
      await shot(p, 'harness-version-history-desktop');
      await p.click('button:has-text("Yes, restore")'); await p.waitForTimeout(500);
      check(['VP-036'], 'restoring the oldest version loads it as a draft and the published page stays as it was until you publish', (await p.inputValue('input[aria-label="Draft headline"]')) === 'Version A' && (await p.locator('[data-live]').innerText()) === 'Version C', `draft=${await p.inputValue('input[aria-label="Draft headline"]')} live=${await p.locator('[data-live]').innerText()}`);
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-live]');
      check(['VP-036'], 'the history is still there after a reload', (await p.locator('text=Versions (3/20)').count()) === 1);
      // bounded
      await p.evaluate(() => { const key = 'vp-versions:owner_v:pgVer1'; const base = JSON.parse(localStorage.getItem(key)); const many = []; for (let i = 0; i < 30; i++) many.push({ ...base[0], label: 'bulk ' + i, at: new Date(Date.UTC(2026, 0, 1, 0, i)).toISOString(), puck: { content: [{ type: 'TextBlock', props: { id: 'tb1', title: 'bulk ' + i } }], root: { props: {} }, zones: {} } }); localStorage.setItem(key, JSON.stringify(many)); });
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-live]');
      check(['VP-036'], 'history is bounded: 30 stored versions show as at most 20 ("Versions (20/20)")', (await p.locator('text=Versions (20/20)').count()) === 1, await p.locator('section[aria-label="Version history"] h3').innerText());
      await p.goto(`${BASE}/harness-e2e-editor?owner=owner_w&page=pgVer1`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-live]');
      check(['VP-036'], 'another owner does not see this owner\'s versions', (await p.locator('text=No saved versions yet').count()) === 1);
      check(['VP-035', 'VP-036'], 'no page errors in the harness session', p.errs.length === 0, p.errs.join(' | '));
      for (const [w, h, tag] of SIZES.slice(1)) { await p.setViewportSize({ width: w, height: h }); await p.goto(`${BASE}/harness-e2e-editor?owner=owner_v&page=pgVer1`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-live]'); await shot(p, `harness-version-history-${tag}`); check(['VP-036'], `${tag}: history list has no horizontal overflow`, (await ovf(p)) <= 0, String(await ovf(p))); }
      await ctx.close();
    });

    // keyboard path on the public page (accessibility, real focus)
    await section(['VP-043'], 'keyboard focus on the public page', async () => {
      const ctx = await newCtx(b, 1280, 900); const p = await newPage(ctx);
      await p.goto(`${BASE}/p/editParity001`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('h1'); await p.waitForTimeout(800);
      await p.keyboard.press('Tab');
      const first = await p.evaluate(() => ({ t: document.activeElement?.textContent?.trim(), cls: document.activeElement?.className }));
      check(['VP-043'], 'the first Tab stop on a published page is the "Skip to content" link', /Skip to content/.test(first.t || ''), JSON.stringify(first));
      await p.keyboard.press('Enter'); await p.waitForTimeout(300);
      check(['VP-043'], 'Enter on it moves focus to the main content', await p.evaluate(() => document.activeElement?.id === 'pk-main'));
      // every control reached by Tab has an accessible name
      const unnamed = [];
      for (let i = 0; i < 25; i++) { await p.keyboard.press('Tab'); const r = await p.evaluate(() => { const e = document.activeElement; if (!e || e === document.body || /^NEXTJS-PORTAL$/i.test(e.tagName)) return null; const n = (e.getAttribute('aria-label') || e.textContent || e.getAttribute('placeholder') || e.getAttribute('title') || '').trim(); return { tag: e.tagName, n }; }); if (r && !r.n) unnamed.push(r.tag); }
      check(['VP-043'], 'the first 25 keyboard stops on the page all have a readable name', unnamed.length === 0, unnamed.join(','));
      await ctx.close();
    });
  } finally { await b.close(); }

  // ---------------------------------------------------------------------------------------------------------------
  // what cannot be browser-tested (or only partly), with the concrete reason
  const wiring = 'Per-contact variant overrides are applied on the public route since getContactVariant was added (browser-tested in features-variants.cjs). What remains is only the editor side: nothing in the studio writes contact.fields.variant yet, so a variant cannot be created from the UI, only stored by an API/seed.';
  skip('VP-046', `${wiring} A {{companylogo}} token in the nav-bar logo is browser-tested above; the variant logo is unit-tested (applyVariantToPuck).`);
  skip('VP-047', `${wiring} Rendering a variant accent is browser-tested in features-variants.cjs; creating one from the studio is not possible yet. Contrast clamping (contrastRatio >= 3) is unit-tested.`);
  skip('VP-048', `${wiring} Hero picture/video from a variant is browser-tested in features-variants.cjs; picking approved assets in the studio is the open part.`);
  skip('VP-050', `${wiring} Product cards render per contact (features-variants.cjs); no studio control writes them.`);
  skip('VP-051', `${wiring} Service cards render per contact (features-variants.cjs); no studio control writes them.`);
  skip('VP-052', `${wiring} An ended offer is suppressed on the public page (features-variants.cjs); a live offer needs a design with a button bar (CtaBar), which none of the seeded pages has, so it is unit-tested only.`);
  skip('VP-053', `${wiring} Button text through {{tokens}} and link isolation are browser-tested above; the variant ctaLabel needs a CtaBar design (unit-tested only).`);
  skip('VP-056', `${wiring} The campaign panel (readiness, per-contact links, revocation) is browser-tested above; applying a contact's variant on the public page is browser-tested in features-variants.cjs.`);
  skip('VP-056', 'Page scoping of a personal link (a contact id belonging to page A must not personalise page B) is enforced by .eq("page_id") in getContactTokens; the stand-in Supabase ignores that filter (observed: it personalised page B with page A\'s contact), so it can only be verified against a real database.', { part: 'cross-page isolation' });
  skip('VP-038', 'COVERED ELSEWHERE: browser-tested in scripts/e2e-video-pages/library.cjs (save, reload, add to page, owner isolation, delete); not duplicated here. Needs the signed-in owner id, so it runs in harness-e2e-library.');
  skip('VP-039', 'COVERED ELSEWHERE: browser-tested in scripts/e2e-video-pages/library.cjs (template saved without publish settings, video link or contacts; shown in the picker list); the picker tab inside the real signed-in modal is component-test only.');

  const wanted = []; for (let n = 33; n <= 56; n++) wanted.push('VP-0' + n);
  const covered = new Set([...checks.flatMap((c) => c.vp), ...notTestable.map((n) => n.vp)]);
  const missing = wanted.filter((v) => !covered.has(v));
  if (missing.length) console.log('NOT COVERED:', missing.join(','));
  fs.writeFileSync(path.join(OUT, 'results-editor.json'), JSON.stringify({ checks, notTestable }, null, 2));
  const pass = checks.filter((c) => c.ok).length;
  console.log(`\n${pass}/${checks.length} checks passed, ${notTestable.length} notTestable entries, uncovered VP ids: ${missing.join(',') || 'none'}`);
  process.exit(pass === checks.length && !missing.length ? 0 : 1);
})().catch((e) => { console.error('FAILED', e); process.exit(2); });
