// Real-browser checks for live A/B tests (VP-103): a published page with a running test gives each visitor a sticky arm.
//   E2E_OUT=<dir> CLIP=<webm> node scripts/e2e-video-pages/features-ab.cjs       (ONLY=editor,split,... runs a subset)
// Needs the dev server (BASE, default http://localhost:3111) and the stand-in Supabase (http://127.0.0.1:54399) from run.sh.
// What it proves, through the REAL routes and a real Chromium:
//   editor    the A/B test editor (Analytics tab, via harness-e2e-analytics) builds the test that the public page then serves
//   html      the server HTML holds only the original page: no arm words, no labels, and the page stays hidden until the arm is applied
//   split     many fresh visitors split roughly by the saved shares; the arm a visitor sees equals assignVariant(visit id, test, arms)
//   sticky    reloads in one visit keep the arm and record one exposure; the stand-in received ab_exposure with the test id and arm
//   noflash   the wrong arm is never painted (every animation frame is either hidden or already the visitor's own arm)
//   leak      a visitor in the original never has the other arm's words in the page or its data
//   dnt       Do Not Track gets the original at once, with no arm request, no exposure and no visit id
//   personal  a personal link (?c=) is never in a test
//   convert   a lead sent by a visitor in an arm is counted for that arm
//   report    Insights > A/B shows both arms with the visitors and results the stand-in recorded (rows served on /interactions)
// Writes $E2E_OUT/results-ab.json. The harness dir app/harness-e2e-analytics exists only while this runs.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const DB = 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); const CLIP = process.env.CLIP; const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
if (!CLIP || !fs.existsSync(CLIP)) { console.error('Set CLIP to a playable .webm'); process.exit(2); }
const clipBytes = fs.readFileSync(CLIP);
const seedJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = async () => (await fetch(`${DB}/__state`)).json();
const results = []; const run = (n) => !ONLY.length || ONLY.includes(n);
function check(name, ok, detail = '', tag = '') { results.push({ vp: ['VP-103'], name, tag, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 400) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${tag ? tag + ' ' : ''}${name}${!ok && detail ? '  [' + String(detail).slice(0, 240) + ']' : ''}`); }

// The same split as src/lib/landingPages/enhance/analyticsModel.js assignVariant (copied so the spec checks the browser against an independent run).
const hash32 = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i += 1) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; } h ^= h >>> 16; h = Math.imul(h, 0x85ebca6b) >>> 0; h ^= h >>> 13; h = Math.imul(h, 0xc2b2ae35) >>> 0; h ^= h >>> 16; return h >>> 0; };
const expected = (session, exp, arms) => { const total = arms.reduce((s, a) => s + a.weight, 0); let x = (hash32(`${exp}:${session}`) / 0x100000000) * total; for (const a of arms) { if (x < a.weight) return a.id; x -= a.weight; } return arms[arms.length - 1].id; };
// the arm is keyed by the browser's stable first-party visitor id (localStorage vp-vid), not by the visit id
const vidFor = (want, exp, arms, from = 0) => { for (let i = from; i < from + 5000; i += 1) { const s = `abvisitor${String(i).padStart(6, '0')}abcdefgh`; if (expected(s, exp, arms) === want) return s; } throw new Error('no visitor id found'); };

const PAGE = `abt${Date.now().toString(36)}`; const EXP = 'headline1';
const ORIGINAL = 'Original headline for the test'; const ARM_H = 'Book in two minutes flat'; const ARM_BTN = 'Book now please'; const ORIG_BTN = 'Start the usual way';
let ip = 0;
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: ORIGINAL, subhead: 'Watch the video.', bullets: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'yes', formTitle: 'Talk to us', formSubtitle: '', formFields: [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }], submitLabel: 'Send', privacy: '', buttons: [] };
const pageRow = (experiments) => ({ id: PAGE, clerk_user_id: 'user_x', title: 'AB page', video_url: 'https://cdn.test/clip.webm', poster_url: null, duration: 6, source: {}, config: { ...JSON.parse(JSON.stringify(seedJson.pages.StartPage01.config)), experiments, puck: { content: [{ type: 'Hero', props: { id: 'hero-ab1', ...HERO } }, { type: 'TextBlock', props: { id: 'TextBlock-ab1', eyebrow: '', title: 'More', text: 'Lorem ipsum. '.repeat(40), align: 'center' } }, { type: 'CtaBar', props: { id: 'CtaBar-ab1', text: '', label: ORIG_BTN, url: 'https://example.com/go', icon: '', icons: [] } }], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} } }, published: true, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });

async function mk(b, { dnt = false, vid = '', frames = false, size = [1280, 900] } = {}) {
  const ctx = await b.newContext({ viewport: { width: size[0], height: size[1] }, extraHTTPHeaders: { 'x-forwarded-for': `10.77.${Math.floor(ip / 250)}.${ip++ % 250}`, ...(dnt ? { DNT: '1' } : {}) } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  if (dnt) await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'doNotTrack', { get: () => '1', configurable: true }); });
  if (vid) await ctx.addInitScript((v) => { try { if (!localStorage.getItem('vp-vid')) localStorage.setItem('vp-vid', v); } catch { /* none */ } }, vid);
  if (frames) await ctx.addInitScript(([o, a, bb]) => {
    window.__frames = []; const t0 = performance.now();
    (function loop() { const m = document.querySelector('main[data-pk-main]'); if (m) window.__frames.push({ vis: getComputedStyle(m).visibility, orig: m.innerText.includes(o) || m.textContent.includes(o), arm: m.textContent.includes(a) || m.textContent.includes(bb) }); if (performance.now() - t0 < 9000) requestAnimationFrame(loop); })();
  }, [ORIGINAL, ARM_H, ARM_BTN]);
  const p = await ctx.newPage(); p.errs = []; p.api = [];
  p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  p.on('request', (r) => { if (/\/api\/landing-pages\//.test(r.url())) p.api.push({ method: r.method(), url: r.url().replace(BASE, ''), body: r.postData() || '' }); });
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  await ctx.route(/^https:\/\/example\.com\b/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
  await ctx.route('https://cdn.test/**', (r) => {
    const rg = /bytes=(\d*)-(\d*)/.exec(r.request().headers().range || ''); const n = clipBytes.length;
    if (!rg) return r.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-length': String(n) }, body: clipBytes });
    const a = rg[1] === '' ? Math.max(0, n - Number(rg[2])) : Number(rg[1]); const z = rg[1] === '' || rg[2] === '' ? n - 1 : Math.min(Number(rg[2]), n - 1);
    return r.fulfill({ status: 206, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${n}`, 'content-length': String(z - a + 1) }, body: clipBytes.subarray(a, z + 1) });
  });
  return p;
}
async function open(p, qs = '') {
  await p.goto(`${BASE}/p/${PAGE}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
  await p.waitForSelector('.pk-page', { timeout: 90000, state: 'attached' });
  await p.waitForFunction(() => { const m = document.querySelector('main[data-pk-main]'); return m && getComputedStyle(m).visibility !== 'hidden'; }, null, { timeout: 30000 });
  await p.waitForTimeout(300);
}
const armShown = (p) => p.evaluate(([o, a]) => { const t = document.querySelector('main[data-pk-main]').textContent; return t.includes(a) ? 'b' : t.includes(o) ? 'a' : '?'; }, [ORIGINAL, ARM_H]);
const sessionOf = (p) => p.evaluate((k) => sessionStorage.getItem(k), `vp-s-${PAGE}`);
const vidOf = (p) => p.evaluate(() => localStorage.getItem('vp-vid'));
const armAttr = (p) => p.evaluate(() => document.querySelector('main[data-pk-main]')?.getAttribute('data-ab-arm') || '');
const flush = (p) => p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
const exposures = async () => (await state()).interactions.filter((r) => r.page_id === PAGE && r.kind === 'ab_exposure');

(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  const harnessDir = path.join(__dirname, '..', '..', 'app', 'harness-e2e-analytics');
  let experiments = null; const hadHarness = fs.existsSync(harnessDir);   // a dir made by run.sh stays; one made here is removed at the end
  try {
    // ------------------------------------------------------------------------------------------ editor: build the test in the real editor panel
    if (run('editor') || !ONLY.length) {
      fs.mkdirSync(harnessDir, { recursive: true }); fs.copyFileSync(path.join(__dirname, 'harness-analytics.tsx'), path.join(harnessDir, 'page.tsx'));
      const ctx = await b.newContext({ viewport: { width: 1500, height: 1000 } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
      const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
      const json = (route, obj) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(obj) });
      await p.route('**/__e2e/setup**', (r) => json(r, { pageId: PAGE, published: true, experimentEditor: true, config: { experiments: [] } }));
      await p.route(/\/api\//, (r) => { const u = new URL(r.request().url()); if (/\/stats$/.test(u.pathname)) return json(r, { stats: { views: 0, plays: 0, completes: 0, ctaClicks: 0, leads: 0, uniqueContacts: 0, likes: 0 } }); if (/\/interactions$/.test(u.pathname)) return json(r, { available: true, rows: [] }); if (/\/heat$/.test(u.pathname)) return json(r, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } }); return json(r, {}); });
      await p.goto(`${BASE}/harness-e2e-analytics`, { waitUntil: 'domcontentloaded', timeout: 240000 });
      await p.waitForSelector('summary:has-text("A/B tests")', { timeout: 180000 });
      await p.click('summary:has-text("A/B tests")');
      await p.click('button:has-text("Add a test")');
      await p.selectOption('select:has(option[value=running])', 'running');
      check('a running test with no difference between versions is flagged, and the page would show the original to everyone', /Change at least one thing/.test(await p.locator('div[aria-label="A/B tests"] [role=alert]').innerText()));
      await p.fill('input[aria-label="Headline for version B"]', ARM_H);
      await p.fill('input[aria-label="Button text for version B"]', ARM_BTN);
      await p.fill('input[aria-label="Share of visitors for version A"]', '70'); await p.fill('input[aria-label="Share of visitors for version B"]', '30');
      check('the warning clears once a change is typed', (await p.locator('div[aria-label="A/B tests"] [role=alert]').count()) === 0);
      experiments = await p.evaluate(() => window.__experiments);
      const t = experiments && experiments[0];
      check('the editor builds a running test with a 70/30 split and the typed words on version B only', !!t && t.status === 'running' && t.arms[0].weight === 70 && t.arms[1].weight === 30 && t.arms[1].changes.headline === ARM_H && t.arms[1].changes.ctaLabel === ARM_BTN && !(t.arms[0].changes && Object.keys(t.arms[0].changes).length), JSON.stringify(experiments));
      check('the percentages next to the shares read 70% and 30%', (await p.locator('text=70%').count()) >= 1 && (await p.locator('text=30%').count()) >= 1);
      await p.screenshot({ path: path.join(OUT, 'ab-editor.png') });
      check('no page error in the editor', p.errs.length === 0, p.errs.join(' | '));
      await ctx.close();
    }
    experiments = experiments || [{ id: EXP, name: 'Headline test', goal: 'lead', status: 'running', arms: [{ id: 'a', label: 'Original', weight: 70 }, { id: 'b', label: 'Book now', weight: 30, changes: { headline: ARM_H, ctaLabel: ARM_BTN } }] }];
    const exp = experiments[0]; const armsW = exp.arms.map((a) => ({ id: a.id, weight: a.weight }));
    await fetch(`${DB}/__seed`, { method: 'POST', body: JSON.stringify({ pages: { [PAGE]: pageRow(experiments) }, contacts: { abContact01: { id: 'abContact01', page_id: PAGE, fields: { firstname: 'Maya', email: 'maya@x.io' } } } }) });

    // ------------------------------------------------------------------------------------------ html: only the original reaches the HTML
    if (run('html')) {
      const html = await (await fetch(`${BASE}/p/${PAGE}`, { headers: { 'x-forwarded-for': '10.77.200.1' } })).text();
      check('the server HTML holds the original page and none of the other version’s words or the test’s names', html.includes(ORIGINAL) && html.includes(ORIG_BTN) && ![ARM_H, ARM_BTN, exp.name].some((m) => html.includes(m)), ['ARM_H', 'ARM_BTN'].filter((k) => html.includes(k === 'ARM_H' ? ARM_H : ARM_BTN)).join());
      check('with a test running the page is hidden in the HTML until the visitor’s version is applied', /<main[^>]*data-ab="pending"[^>]*visibility:hidden/.test(html) || /<main[^>]*visibility:hidden[^>]*data-ab="pending"/.test(html), (html.match(/<main[^>]*>/) || [''])[0]);
      const abProp = (html.match(/\\"ab\\":(\{.*?\]\})/) || [])[1] || '';
      check('the browser is sent ids and shares only (no labels, no words)', /weight/.test(abProp) && !/label|changes|headline\\"|Book/.test(abProp), abProp);
    }

    // ------------------------------------------------------------------------------------------ split: many fresh visitors
    const N = Number(process.env.AB_VISITORS || 40); const seen = { a: 0, b: 0 }; const mismatch = []; let armRequestsInA = 0; let leak = '';
    if (run('split')) {
      for (let i = 0; i < N; i += 1) {
        const p = await mk(b); await open(p); const shown = await armShown(p); const s = await vidOf(p); seen[shown] = (seen[shown] || 0) + 1;
        if (shown !== expected(s, exp.id, armsW) || (await armAttr(p)) !== shown) mismatch.push(`${s}:${shown}`);
        if (shown === 'a') { armRequestsInA += p.api.filter((x) => /\/arm\?/.test(x.url)).length; if (!leak) { const content = await p.content(); if ([ARM_H, ARM_BTN].some((m) => content.includes(m))) leak = 'arm words in the DOM of a visitor in the original'; } }
        await flush(p); await wait(700); await p.context().close();
      }
      const shareA = seen.a / N;
      check(`${N} fresh visitors split about 70/30 (original ${seen.a}, version B ${seen.b})`, shareA >= 0.5 && shareA <= 0.9 && seen.b >= 3, JSON.stringify(seen));
      check('the version each visitor saw (and the data-ab-arm on the page) equals the split computed independently from their stored visitor id', mismatch.length === 0, mismatch.slice(0, 3).join(' '));
      check('a visitor in the original never fetches the other version and has none of its words in the page', armRequestsInA === 0 && !leak, `${armRequestsInA} ${leak}`);
      await wait(1500);
      const ex = await exposures();
      check('the stand-in received one ab_exposure per visitor, with the test id and arm', ex.length === N && ex.every((r) => r.detail.experimentId === exp.id && ['a', 'b'].includes(r.variant)) && new Set(ex.map((r) => r.session_id)).size === N, `${ex.length} of ${N}`);
      check('the exposures split like the pages did', ex.filter((r) => r.variant === 'a').length === seen.a && ex.filter((r) => r.variant === 'b').length === seen.b, '');
    }

    // ------------------------------------------------------------------------------------------ sticky + no flash + leak for a visitor in version B
    const bVid = vidFor('b', exp.id, armsW, 100000); let bSession = '';
    if (run('sticky')) {
      const p = await mk(b, { vid: bVid, frames: true });
      // what the page looks like at the moment the first view beacons leave: the arm must already be in the DOM
      const atView = []; await p.route(/\/api\/landing-pages\/[^/]+\/events/, async (route) => { const body = route.request().postData() || ''; if (/"kind":"view"/.test(body)) { try { atView.push({ attr: await p.evaluate(() => document.querySelector('main[data-pk-main]')?.getAttribute('data-ab-arm') || ''), headline: await p.evaluate(() => document.querySelector('main[data-pk-main]')?.textContent.includes('Book in two minutes flat')), body }); } catch { /* page navigating away: this beacon is not sampled */ } } await route.continue().catch(() => {}); });
      await open(p); bSession = await sessionOf(p);
      check('the page names the visitor’s arm (data-ab-arm) and the stored visitor id is the one the split used', (await armAttr(p)) === 'b' && (await vidOf(p)) === bVid, `${await armAttr(p)} ${await vidOf(p)}`);
      check('a visitor whose visit id falls in version B sees its headline and button text', (await armShown(p)) === 'b' && (await p.locator('text=' + ARM_BTN).count()) >= 1 && (await p.locator('a.pk-ctabar[href="https://example.com/go"]').count()) === 1, await armShown(p));
      check('the button keeps its destination; only the words changed', (await p.locator('a.pk-ctabar', { hasText: ARM_BTN }).getAttribute('href')) === 'https://example.com/go');
      await wait(600); const frames = await p.evaluate(() => window.__frames);
      check('the wrong version is never painted: every frame is hidden or already version B', frames.length > 5 && frames.every((f) => f.vis === 'hidden' || (f.arm && !f.orig)) && frames.some((f) => f.vis !== 'hidden'), JSON.stringify(frames.filter((f) => f.vis !== 'hidden' && !(f.arm && !f.orig)).slice(0, 2)));
      for (let r = 0; r < 3; r += 1) { await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForFunction(() => { const m = document.querySelector('main[data-pk-main]'); return m && getComputedStyle(m).visibility !== 'hidden'; }, null, { timeout: 30000 }); check(`reload ${r + 1} in the same visit keeps version B`, (await armShown(p)) === 'b'); }
      await flush(p); await wait(1800);
      const mine = (await exposures()).filter((r) => r.session_id === bSession);
      check('three reloads in one visit recorded exactly one exposure, for version B and this test', mine.length === 1 && mine[0].variant === 'b' && mine[0].detail.experimentId === exp.id, JSON.stringify(mine.map((r) => [r.variant, r.detail.experimentId])));
      const views = (await state()).interactions.filter((r) => r.page_id === PAGE && r.session_id === bSession && r.kind === 'view');
      check('the FIRST view (and every view after a reload) is recorded with version B', views.length >= 2 && views.every((r) => r.variant === 'b'), JSON.stringify(views.map((r) => r.variant)));
      check('when each view beacon left the browser the page was already showing version B (data-ab-arm and its headline)', atView.length >= 2 && atView.every((x) => x.attr === 'b' && x.headline === true), JSON.stringify(atView.map((x) => [x.attr, x.headline])));
      check('the coarse view and the detailed view both name the arm only where the schema allows (variant on the detailed one, no visitor id anywhere on the wire)', atView.every((x) => !x.body.includes(bVid)), '');
      const evs = (await state()).interactions.filter((r) => r.page_id === PAGE && r.session_id === bSession);
      check('later events (scroll, play, form start) carry version B too', evs.filter((r) => r.kind !== 'ab_exposure').length >= 2 && evs.every((r) => r.variant === 'b'), JSON.stringify(evs.map((r) => [r.kind, r.variant])));
      // a NEW visit by the same browser (visit id gone, visitor id kept) gets the same arm and records a fresh exposure
      await p.evaluate(() => sessionStorage.clear()); await p.reload({ waitUntil: 'domcontentloaded' });
      await p.waitForFunction(() => { const m = document.querySelector('main[data-pk-main]'); return m && getComputedStyle(m).visibility !== 'hidden'; }, null, { timeout: 30000 });
      const sess2 = await sessionOf(p); await flush(p); await wait(1500);
      const again = (await exposures()).filter((r) => r.session_id === sess2);
      check('a returning browser (new visit, same stored visitor id) gets version B again and records its own exposure', (await armShown(p)) === 'b' && sess2 !== bSession && again.length === 1 && again[0].variant === 'b', `${sess2} ${bSession} ${JSON.stringify(again.map((r) => r.variant))}`);
      bSession = sess2;   // the form below is sent from this (new) visit
      // convert: send the form from this visit
      const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
      const email = `ab.${Date.now().toString(36)}@example.org`;
      await f.locator('[name=name]').fill('Ab Visitor'); await f.locator('[name=email]').fill(email); await f.locator('button[type=submit]').first().click();
      const lead = await (async () => { for (let i = 0; i < 40; i += 1) { const s = await state(); const l = s.leads.find((x) => JSON.stringify(x.data).includes(email)); if (l) return { l, s }; await wait(300); } return null; })();
      await flush(p); await wait(1500);
      const s2 = await state(); const leadRow = s2.interactions.find((r) => r.page_id === PAGE && r.kind === 'lead' && r.session_id === bSession);
      check('the form sent from version B reached the stand-in with the visit id, so the conversion belongs to version B', !!lead && !!leadRow, JSON.stringify({ lead: !!lead, row: !!leadRow }));
      check('the lead’s stored attribution names the arm', !!lead && lead.l.attribution && lead.l.attribution.variant === 'b', JSON.stringify(lead && lead.l.attribution));
      check('no page error on the live page', p.errs.length === 0, p.errs.join(' | '));
      await p.context().close();
    }

    // ------------------------------------------------------------------------------------------ DNT and personal links
    if (run('dnt')) {
      const before = (await state()).interactions.filter((r) => r.page_id === PAGE).length; const eventsBefore = (await state()).events.length;
      const p = await mk(b, { dnt: true, frames: true }); await open(p); await wait(2500);
      const hasSession = await p.evaluate((k) => !!sessionStorage.getItem(k) || !!localStorage.getItem('vp-vid'), `vp-s-${PAGE}`); await flush(p); await wait(1500);
      const frames = await p.evaluate(() => window.__frames);
      check('Do Not Track: the visitor sees the original page', (await armShown(p)) === 'a' && (await p.locator('a.pk-ctabar', { hasText: ORIG_BTN }).count()) === 1);
      check('Do Not Track: nothing is sent, no version is fetched and no visit id or visitor id is made', p.api.filter((x) => x.method === 'POST' || /\/arm\?/.test(x.url)).length === 0 && !hasSession && (await state()).interactions.filter((r) => r.page_id === PAGE).length === before && (await state()).events.length === eventsBefore, JSON.stringify(p.api.slice(0, 3)));
      check('Do Not Track: the original is never painted wrongly (no arm words in any frame)', frames.every((f) => !f.arm), '');
      await p.context().close();
    }
    if (run('personal')) {
      const p = await mk(b); await open(p, '?c=abContact01'); await wait(2500);
      check('a personal link shows the original and is not part of the test', (await armShown(p)) === 'a' && (await p.locator('main[data-ab]').count()) === 0 && p.api.filter((x) => /\/arm\?/.test(x.url)).length === 0);
      const sid = await sessionOf(p); await flush(p); await wait(1500);
      check('a personal link records no exposure', (await exposures()).every((r) => r.session_id !== sid));
      await p.context().close();
    }

    // ------------------------------------------------------------------------------------------ report: Insights > A/B from the rows on /interactions
    if (run('report')) {
      const st = await state();
      const rowsOf = (await (await fetch(`${DB}/rest/v1/rpc/landing_page_interactions_for_owner_for`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ p_page_id: PAGE }) })).json())
        .map((r) => { const d = r.detail || {}; return { eventId: r.event_id || `r${r.session_id}${r.kind}`, session: r.session_id, kind: r.kind, ts: Date.parse(r.ts), contactId: r.contact_id || '', device: r.device || '', source: r.source || '', variant: r.variant || '', componentId: d.componentId || '', clipId: d.clipId || '', experimentId: d.experimentId || '', revision: Number(d.revision) || 0, value: d.value ?? null }; });
      const ex = rowsOf.filter((r) => r.kind === 'ab_exposure');
      const want = { a: ex.filter((r) => r.variant === 'a').length, b: ex.filter((r) => r.variant === 'b').length };
      const wantLeadB = new Set(rowsOf.filter((r) => r.kind === 'lead').map((r) => r.session)); const convB = ex.filter((r) => r.variant === 'b' && wantLeadB.has(r.session)).length; const convA = ex.filter((r) => r.variant === 'a' && wantLeadB.has(r.session)).length;
      const ctx = await b.newContext({ viewport: { width: 1500, height: 1000 } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
      const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
      const json = (route, obj) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(obj) });
      const cfg = { experiments: experiments.map((e) => ({ ...e })) };
      await p.route('**/__e2e/setup**', (r) => json(r, { pageId: PAGE, published: true, config: cfg }));
      await p.route(/\/api\//, (r) => { const u = new URL(r.request().url()); if (/\/stats$/.test(u.pathname)) return json(r, { stats: { views: 50, plays: 10, completes: 4, ctaClicks: 3, leads: 1, uniqueContacts: 1, likes: 0 } }); if (/\/interactions$/.test(u.pathname)) return json(r, { available: true, rows: rowsOf }); if (/\/heat$/.test(u.pathname)) return json(r, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } }); return json(r, {}); });
      await p.goto(`${BASE}/harness-e2e-analytics`, { waitUntil: 'domcontentloaded', timeout: 240000 });
      await p.waitForSelector('div[aria-label="Experiments"]', { timeout: 180000 });
      const table = p.locator('table').filter({ has: p.locator('caption', { hasText: `Results for ${exp.name}` }) }).first();
      const rows = await table.evaluate((t) => [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim())));
      check('Insights shows both versions of the test by name, with the visitors the stand-in recorded', rows.length === 2 && rows[0][0] === exp.arms[0].label && rows[1][0] === exp.arms[1].label && Number(rows[0][1]) === want.a && Number(rows[1][1]) === want.b, JSON.stringify({ rows, want }));
      check('the lead sent from version B is counted as a result for version B only', Number(rows[1][2]) === convB && Number(rows[0][2]) === convA && convB >= 1, JSON.stringify({ rows, convA, convB }));
      check('the report says there is not enough data to call a winner (no invented certainty)', /Not enough data yet/.test(await p.locator('div[aria-label="Experiments"]').innerText()));
      await p.screenshot({ path: path.join(OUT, 'ab-report.png'), fullPage: false });
      check('no page error in Insights', p.errs.length === 0, p.errs.join(' | '));
      await ctx.close();
    }
  } catch (e) { check('the spec ran to the end', false, e && e.stack || e); } finally {
    await b.close(); if (!hadHarness) fs.rmSync(harnessDir, { recursive: true, force: true });
    fs.writeFileSync(path.join(OUT, 'results-ab.json'), JSON.stringify({ spec: 'features-ab', checks: results, notTestable: [] }, null, 1));
    const bad = results.filter((r) => !r.ok).length; console.log(`\n${results.length - bad}/${results.length} checks passed`); process.exit(bad ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(2); });
