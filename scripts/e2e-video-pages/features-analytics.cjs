// Browser checks for Video Pages VP-091..104 (advanced analytics) and VP-115..124 (bulk campaign automation).
// Run: E2E_OUT=<dir> node scripts/e2e-video-pages/features-analytics.cjs     (dev server on :3111 and fake Supabase on :54399 must be running)
//
// Two ways in, both through the REAL React components in a real Chromium:
//  - /harness-e2e (the studio, no sign-in): the editor's Analytics and Personal links tabs, driven with mocked API data.
//  - /harness-e2e-analytics (copied from harness-analytics.tsx): AnalyticsTab with `fetchInteractions` / `videoSeconds` and
//    ContactsTab with `videos`. The studio does not pass those props yet, so this is the only way to put detailed event rows
//    and approved videos in front of the components.
// A check is only recorded as ok when its assertions hold; a failing assertion is a real finding, never weakened.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
const BASE = process.env.BASE || 'http://localhost:3111'; const FAKE = 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const VIEWS = [['desktop', 1500, 1000], ['tablet', 768, 1024], ['mobile', 390, 844]];

// ------------------------------------------------------------------------------------------------ plumbing
const results = { checks: [], notTestable: [] };
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
async function check(vp, name, fn) {
  const ids = Array.isArray(vp) ? vp : [vp];
  try { await fn(); results.checks.push({ vp: ids, name, ok: true, detail: '' }); console.log(`PASS  [${ids.join(',')}] ${name}`); }
  catch (e) { const detail = String(e && e.message || e).slice(0, 600); results.checks.push({ vp: ids, name, ok: false, detail }); console.log(`FAIL  [${ids.join(',')}] ${name}\n      ${detail}`); }
}
const notTestable = (vp, reason) => results.notTestable.push({ vp, reason });
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const shot = (p, name, opts = {}) => p.screenshot({ path: path.join(OUT, name + '.png'), ...opts });
const eq = (a, b, what) => assert(JSON.stringify(a) === JSON.stringify(b), `${what}: expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`);

async function newCtx(b, w, h) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, acceptDownloads: true });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|img\.test|example-bistro/, (r) => r.abort());
  return ctx;
}
async function newPage(ctx) { const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.errors = []; p.on('pageerror', (e) => { if (!/Clerk|failed_to_load_clerk/.test(String(e))) p.errors.push(String(e).slice(0, 200)); }); return p; }

// Horizontal overflow of a tab's content: the document, the scroll container around the tab, and any element that sticks out of
// the viewport without a clipping/scrolling ancestor inside the tab (an intentional overflow-x container is fine).
async function overflowProblems(p, rootSel) {
  return p.evaluate((sel) => {
    const el = document.querySelector(sel); if (!el) return ['content not found'];
    const root = el.closest('[data-tab-root], .custom-scrollbar') || document.body; const W = window.innerWidth; const bad = [];
    if (document.documentElement.scrollWidth > W + 1) bad.push(`document ${document.documentElement.scrollWidth}>${W}`);
    if (root.scrollWidth > root.clientWidth + 1) bad.push(`tab scroller ${root.scrollWidth}>${root.clientWidth}`);
    for (const e of root.querySelectorAll('*')) {
      const r = e.getBoundingClientRect(); if (!r.width || r.right <= W + 1) continue;
      let clipped = false;
      for (let a = e.parentElement; a && a !== root; a = a.parentElement) { if (getComputedStyle(a).overflowX !== 'visible' && a.getBoundingClientRect().right <= W + 1) { clipped = true; break; } }
      if (!clipped) bad.push(`${e.tagName.toLowerCase()}.${String(e.getAttribute('class') || '').slice(0, 40)} right=${Math.round(r.right)}`);
      if (bad.length > 5) break;
    }
    return bad;
  }, rootSel);
}
const tableRows = (loc) => loc.evaluate((t) => [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim())));
const tableBy = (scope, caption) => scope.locator('table').filter({ has: scope.page().locator('caption', { hasText: caption }) }).first();
async function download(p, clickSel) {
  const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), p.click(clickSel)]);
  return { name: d.suggestedFilename(), text: fs.readFileSync(await d.path(), 'utf8') };
}
function parseCsv(t) {
  const rows = []; let row = []; let cur = ''; let q = false;
  for (let i = 0; i < t.length; i += 1) { const ch = t[i];
    if (q) { if (ch === '"') { if (t[i + 1] === '"') { cur += '"'; i += 1; } else q = false; } else cur += ch; }
    else if (ch === '"') q = true; else if (ch === ',') { row.push(cur); cur = ''; } else if (ch === '\r') { /* skip */ } else if (ch === '\n') { row.push(cur); rows.push(row); row = []; cur = ''; } else cur += ch; }
  if (cur || row.length) { row.push(cur); rows.push(row); }
  return rows;
}
const wilsonRef = (s, n) => { const z = 1.96; const p = s / n; const d = 1 + z * z / n; const c = p + z * z / (2 * n); const m = z * Math.sqrt(p * (1 - p) / n + z * z / (4 * n * n)); return [Math.round((c - m) / d * 1000) / 10, Math.round((c + m) / d * 1000) / 10]; };

// ------------------------------------------------------------------------------------------------ editor mocks (/harness-e2e)
function pageRow(id, title, extra = {}) {
  const { config: cfg, ...rest } = extra;
  return { ...seed.pages.StartPage01, id, title, published: true, view_count: 120, ...rest, config: { ...seed.pages.StartPage01.config, ...(cfg || {}) } };
}
const contactRow = (st, pageId, fields) => { st.n = (st.n || 0) + 1; return { id: `anaContact${String(st.n).padStart(4, '0')}`, page_id: pageId, fields, created_at: new Date(Date.UTC(2026, 0, 1, 0, st.n)).toISOString() }; };
function newState(o = {}) {
  return { pages: {}, stats: { views: 0, plays: 0, completes: 0, ctaClicks: 0, leads: 0, uniqueContacts: 0, likes: 0 }, contacts: [], contactStats: [], leads: [], customers: [], projects: [], heat: null, calls: [], log: [], delay: 0, failWhen: null, ...o };
}
function installApi(ctx, st) {
  return ctx.route(/\/api\//, async (route) => {
    const req = route.request(); const u = new URL(req.url()); const m = req.method(); const pth = u.pathname;
    st.log.push({ m, path: pth, q: u.search });
    if (pth === '/api/assets/library') return json(route, { assets: [] });
    if (pth === '/api/personalization/leads') return json(route, { leads: st.customers });
    if (pth === '/api/personalization/project') return json(route, { projects: st.projects });
    const mm = pth.match(/^\/api\/landing-pages(?:\/([^/]+))?(?:\/(.+))?$/);
    if (!mm) return json(route, {});
    const [, id, sub] = mm;
    if (id === 'sync') return json(route, { connected: false, groups: [] });
    if (!id) return json(route, { pages: Object.values(st.pages) });
    if (!sub) return json(route, { page: st.pages[id] });
    if (sub === 'stats') return json(route, { stats: st.stats });
    if (sub === 'contacts/stats') return json(route, { stats: st.contactStats });
    if (sub === 'leads') return json(route, { leads: st.leads });
    if (sub === 'form-settings') return json(route, { settings: {} });
    if (sub === 'heat' && m === 'GET') return json(route, { heat: st.heat ? st.heat(u.searchParams) : { clicks: [], scroll: [], watch: [], contacts: [] } });
    if (sub === 'contacts') {
      if (m === 'GET') return json(route, { contacts: st.contacts });
      if (m === 'DELETE') { const cid = u.searchParams.get('contactId'); st.contacts = st.contacts.filter((c) => c.id !== cid); return json(route, { ok: true }); }
      if (m === 'POST') {
        const body = JSON.parse(req.postData() || '{}'); const list = Array.isArray(body.contacts) ? body.contacts : [];
        const call = { n: list.length, companies: list.map((c) => c.fields.company), fields: list.map((c) => c.fields), at: Date.now() }; st.calls.push(call);
        const verdict = st.failWhen ? st.failWhen(call, st.calls.length) : null;
        let added = [];
        if (!verdict) { added = list.map((c) => contactRow(st, id, c.fields)); st.contacts.push(...added); }   // the server accepts at arrival
        if (st.delay) await sleep(st.delay);
        try { return verdict ? json(route, { error: verdict }, 500) : json(route, { contacts: added }); } catch { return undefined; }
      }
    }
    return json(route, {});
  });
}
async function openEditor(p, title, tab) {
  await p.goto(`${BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await p.waitForSelector(`text=${title}`, { timeout: 180000 }); await p.waitForTimeout(2500);
  await p.click(`text=${title}`); await p.waitForSelector('text=Quality check', { timeout: 180000 });
  if (tab) await p.locator('button', { hasText: tab }).first().click();
}

// ------------------------------------------------------------------------------------------------ harness mocks (/harness-e2e-analytics)
async function openHarness(ctx, setup, rows, stats, { rowsStatus = 200 } = {}) {
  const p = await newPage(ctx);
  await p.route('**/__e2e/setup**', (r) => json(r, setup));
  await p.route('**/__e2e/interactions**', (r) => (rowsStatus === 200 ? json(r, rows) : json(r, { error: 'not found' }, rowsStatus)));
  const st = newState({ stats: stats || newState().stats, heat: () => ({ clicks: [], scroll: [], watch: [], contacts: [] }) });
  await p.route(/\/api\//, async (route) => {
    const u = new URL(route.request().url());
    if (/\/stats$/.test(u.pathname) && !/contacts/.test(u.pathname)) return json(route, { stats: st.stats });
    if (/\/heat$/.test(u.pathname)) return json(route, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
    if (/\/contacts\/stats$/.test(u.pathname)) return json(route, { stats: [] });
    if (/\/contacts$/.test(u.pathname)) return json(route, { contacts: [] });
    return json(route, {});
  });
  await p.goto(`${BASE}/harness-e2e-analytics`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  return p;
}

// ------------------------------------------------------------------------------------------------ fixtures
const ZERO = { views: 0, plays: 0, completes: 0, ctaClicks: 0, leads: 0, uniqueContacts: 0, likes: 0 };
const TOTALS = { views: 200, plays: 80, completes: 30, ctaClicks: 25, leads: 10, uniqueContacts: 3, likes: 5 };

// Detailed event rows with hand-computed expected results (see the expectations in the checks).
function buildEvents() {
  let seq = 0; const T0 = 1700000000000; const rows = []; const sid = (n) => `s${String(n).padStart(3, '0')}`;
  const add = (session, kind, ts, x = {}) => { const r = { eventId: `ev${String(++seq).padStart(7, '0')}`, session, kind, ts: T0 + ts, ...x }; rows.push(r); return r; };
  const G1 = [1, 2, 3, 4, 5, 6]; const G2 = [7, 8, 9, 10]; const G3 = [11, 12, 13, 14, 15]; const G4 = [16, 17, 18, 19];
  for (let n = 1; n <= 60; n += 1) {
    const t = n * 10000; const device = n <= 33 ? 'mobile' : n <= 47 ? 'desktop' : n <= 57 ? 'tablet' : '';
    const source = n <= 25 ? 'google' : n <= 40 ? 'newsletter' : '';
    const v = add(sid(n), 'view', t, { device, source });
    if (n <= 5) rows.push({ ...v });                                                       // duplicate delivery of the same view event
    if (G1.includes(n) || G2.includes(n) || G3.includes(n)) add(sid(n), 'play', t + 1000);
    if (G1.includes(n) || G2.includes(n)) add(sid(n), 'progress_50', t + 2000);
    if (G1.includes(n)) { add(sid(n), 'complete', t + 3000); const c = add(sid(n), 'cta_click', t + 4000, { componentId: 'cta-main', revision: 3 }); if (n === 1) rows.push({ ...c }); }
    if (G4.includes(n)) add(sid(n), 'cta_click', t + 1000, { componentId: 'cta-main', revision: 3 });
    if (n === 20 || n === 21) add(sid(n), 'cta_click', t + 1000, { componentId: 'cta-main', revision: 2 });
    if (n >= 20 && n <= 31) add(sid(n), 'cue_shown', t + 500, { componentId: 'cta-footer', revision: 3 });
    if (n >= 22 && n <= 24) add(sid(n), 'cta_click', t + 1500, { componentId: 'cta-footer', revision: 3 });
    if (G1.includes(n) || (n >= 20 && n <= 27)) add(sid(n), 'form_start', t + 4500, { typed: 'jane.doe@secret.test' });   // `typed` must never be shown
    if (G1.includes(n)) add(sid(n), 'lead', t + 5000);
    if (n <= 30) add(sid(n), 'scroll_25', t + 6000);
    if (n <= 12) add(sid(n), 'scroll_50', t + 6100);
    if (n <= 6) add(sid(n), 'scroll_75', t + 6200);
    if (n <= 3) add(sid(n), 'scroll_100', t + 6300);
    if (n === 58 || n === 59 || n === 60) add(sid(n), 'booking_click', t + 700);      // a click on a booking button is never a booking
  }
  // watched intervals for sessions 1..20 (video is 40 s); session 1 replays, session 20 skips 10 -> 30
  const ends = { 1: 10, 2: 10, 3: 10, 4: 10, 5: 10, 6: 20, 7: 20, 8: 20, 9: 20, 10: 20, 11: 30, 12: 30, 13: 30, 14: 30, 15: 30, 16: 30, 17: 40, 18: 40, 19: 40 };
  for (let n = 1; n <= 19; n += 1) add(sid(n), 'watch', n * 10000 + 800, { from: 0, to: ends[n] });
  add(sid(1), 'watch', 1 * 10000 + 900, { from: 0, to: 10 });                          // replay of the same stretch
  add(sid(20), 'watch', 20 * 10000 + 800, { from: 0, to: 10 }); add(sid(20), 'seek', 20 * 10000 + 850, { value: 30 }); add(sid(20), 'watch', 20 * 10000 + 900, { from: 30, to: 40 });
  // three sessions with no view (a script or a blocked page): they must not enter any cohort
  ['g001', 'g002', 'g003'].forEach((g, i) => { add(g, 'play', 900000 + i); add(g, 'scroll_25', 900100 + i); });
  // A/B experiments on their own sessions (goal: finished the video)
  const ab = (exp, arm, n, conv) => { for (let i = 0; i < n; i += 1) { const s = `${exp}${arm}${String(i).padStart(4, '0')}`; add(s, 'ab_exposure', 2000000 + i, { variant: `${exp}${arm}` }); if (i < conv) add(s, 'complete', 2000500 + i); } };
  ab('exA', 'a', 200, 20); ab('exA', 'b', 200, 50); ab('exB', 'a', 150, 15); ab('exB', 'b', 150, 21); ab('exC', 'a', 20, 3); ab('exC', 'b', 20, 6);
  return rows;
}
// Event rows carry only a variant id (no experiment id), so every experiment here has its own arm ids.
const armsOf = (x) => [{ id: `${x}a`, label: 'Original', weight: 50 }, { id: `${x}b`, label: 'Bold headline', weight: 50 }];
function expConfig() { return { experiments: [{ id: 'exA', name: 'Headline test', goal: 'complete', arms: armsOf('exA') }] }; }

function buildSmallEvents() {
  const rows = []; let seq = 0; const T0 = 1700000000000; const add = (session, kind, ts, x = {}) => rows.push({ eventId: `sm${String(++seq).padStart(6, '0')}`, session, kind, ts: T0 + ts, ...x });
  const m = (n) => `m${String(n).padStart(6, '0')}`;
  for (let n = 1; n <= 12; n += 1) { add(m(n), 'view', n * 1000, { device: 'mobile' }); if (n <= 2) add(m(n), 'play', n * 1000 + 100); if (n <= 8) add(m(n), 'watch', n * 1000 + 200, { from: 0, to: 10 }); }
  for (let i = 0; i < 8; i += 1) add(`xa${String(i).padStart(5, '0')}`, 'ab_exposure', 50000 + i, { variant: 'sma' });
  for (let i = 0; i < 7; i += 1) add(`xb${String(i).padStart(5, '0')}`, 'ab_exposure', 50100 + i, { variant: 'smb' });
  add('xa00000', 'complete', 50500); add('xb00000', 'complete', 50600);
  return rows;
}

function buildFormEvents() {
  // 10 visitors start the page form: 10 reach box 1, 7 reach box 2, 4 reach box 3; 2 of those 4 send it. Plus a cue shown to 8 visits, clicked by 2.
  const rows = []; let seq = 0; const T0 = 1700000000000; const add = (session, kind, ts, x = {}) => rows.push({ eventId: `fm${String(++seq).padStart(6, '0')}`, session, kind, ts: T0 + ts, ...x });
  const f = (n) => `f${String(n).padStart(6, '0')}`; const reach = [1, 1, 1, 2, 2, 2, 3, 3, 3, 3];
  reach.forEach((r, i) => { const n = i + 1; add(f(n), 'view', n * 1000); for (let k = 1; k <= r; k += 1) add(f(n), 'form_start', n * 1000 + 100 * k, { componentId: 'form-1', value: k, typed: 'secret@words.test' }); if (i >= 8) add(f(n), 'lead', n * 1000 + 900); });
  for (let n = 1; n <= 8; n += 1) add(f(n), 'cue_shown', n * 1000 + 50, { componentId: 'cue-b1' });
  add(f(1), 'cue_click', 1700, { componentId: 'cue-b1' }); add(f(2), 'cue_click', 2700, { componentId: 'cue-b1' });
  return rows;
}

// ================================================================================================ main
(async () => {
  const harnessDir = path.join(__dirname, '..', '..', 'app', 'harness-e2e-analytics');
  fs.mkdirSync(harnessDir, { recursive: true }); fs.copyFileSync(path.join(__dirname, 'harness-analytics.tsx'), path.join(harnessDir, 'page.tsx'));
  const seedPage = async (id, patch = {}) => fetch(`${FAKE}/__seed`, { method: 'POST', body: JSON.stringify({ pages: { [id]: { ...seed.pages.SparkPage01, id, ...patch } } }) });
  await seedPage('anaPub0001', { video_url: 'https://cdn.test/clip.webm' }); await seedPage('anaHeat001');
  const CLIP = path.join(OUT, 'ana-clip.webm');
  try { execSync(`ffmpeg -y -loglevel error -f lavfi -i testsrc=duration=4:size=320x180:rate=15 -c:v libvpx -b:v 200k "${CLIP}"`); } catch { /* the public-page playback check then fails honestly */ }
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });

  try {
    // ============================================================================ A. editor Analytics tab, totals only (the shipped wiring)
    for (const [tag, w, h] of VIEWS) {
      const ctx = await newCtx(browser, w, h); const st = newState({ stats: TOTALS });
      st.pages.anaTotal01 = pageRow('anaTotal01', 'Ana totals page', { config: { experiments: [{ id: 'exA', name: 'Headline test', goal: 'lead', arms: armsOf('exA') }] } });
      await installApi(ctx, st); const p = await newPage(ctx);
      await openEditor(p, 'Ana totals page', 'Analytics'); await p.waitForSelector('section[aria-label="Insights"]'); await p.waitForTimeout(1500);
      const ins = p.locator('section[aria-label="Insights"]'); const text = await ins.innerText(); const body = await p.locator('body').innerText();
      if (tag === 'desktop') {
        await check(['VP-102', 'VP-091'], 'editor Analytics: stat cards show exactly the numbers the stats API returned', async () => {
          for (const [label, v] of [['Views', 200], ['Plays', 80], ['Completed', 30], ['Button clicks', 25], ['Leads', 10], ['Likes', 5], ['People (personal links)', 3]]) {
            const card = p.locator('div.text-2xl').locator('xpath=..').filter({ hasText: label }).first();
            const val = (await card.innerText()).split('\n').map((x) => x.trim()).filter(Boolean).pop(); assert(val === String(v), `${label} card should show ${v}, shows ${val}`);
          }
          assert(/play rate\s*40%/i.test(body.replace(/\n/g, ' ')), 'Play rate should be 80/200 = 40%');
        });
        await check(['VP-102'], 'totals funnel is labelled as totals (not different visitors) and gives per-100-views, never a share of the previous step', async () => {
          assert(/Funnel \(totals\)/i.test(text), 'heading should say totals');
          assert(/totals, not counts of different visitors/.test(text), 'totals-not-visitors note missing');
          assert(/One person who watches twice counts twice/.test(text), 'double counting note missing');
          const t = tableBy(ins, 'Funnel totals'); const rows = await tableRows(t);
          eq(rows, [['Views', '200', '100'], ['Plays', '80', '40'], ['Completed plays', '30', '15'], ['Button clicks', '25', '12.5'], ['Leads', '10', '5']], 'funnel totals table');
          const head = await t.locator('thead th').allInnerTexts(); eq(head.map((x) => x.trim().toLowerCase()), ['step', 'total', 'per 100 views'], 'funnel columns');
          assert(!/of the step before|of previous/i.test(text), 'totals funnel must not show step-to-step conversion');
        });
        await check(['VP-091', 'VP-092', 'VP-093', 'VP-094', 'VP-096', 'VP-098', 'VP-099', 'VP-100'], 'without detailed events the tab says so and shows no retention, button, form, scroll, device or source numbers (nothing invented)', async () => {
          assert(/Detailed visit events are not collected yet/.test(text), 'honest not-collected note missing');
          assert(/Nothing here is estimated/.test(text), '"nothing is estimated" missing');
          for (const h of ['Video retention', 'Buttons', 'Form', 'Scroll depth', 'Devices', 'Sources']) assert(!(await ins.locator('div', { hasText: new RegExp(`^${h}$`) }).count()), `${h} section must not appear without events`);
          assert((await ins.locator('svg').count()) === 1, `only the totals funnel chart is expected, found ${await ins.locator('svg').count()}`);
        });
        await check(['VP-104'], 'recommendations: with 200 views and a 40% play rate there is no invented problem', async () => {
          const lis = await ins.locator('[aria-label="Recommendations"] li').allInnerTexts(); assert(lis.length === 1 && /No clear problems found/.test(lis[0]), `got ${JSON.stringify(lis)}`);
        });
        await check(['VP-103'], 'A/B experiment configured on the page: the tab says results need detailed events and names no winner', async () => {
          const exp = ins.locator('[aria-label="Experiments"]'); const t = await exp.innerText();
          assert(/Headline test: results need detailed visit events, which are not collected yet/.test(t), t);
          assert(!/Ahead:|winner|wins/i.test(t), 'no winner may be named');
        });
      }
      await check(['VP-102', 'VP-104'], `${tag}: Analytics tab has no horizontal overflow (totals state)`, async () => { const bad = await overflowProblems(p, 'section[aria-label="Insights"]'); assert(!bad.length, bad.join(' | ')); });
      await check(['VP-102'], `${tag}: no page errors on the Analytics tab`, async () => assert(!p.errors.length, p.errors.join(' | ')));
      await shot(p, `ana-editor-analytics-totals-${tag}`, { fullPage: tag !== 'desktop' ? true : false });
      await ctx.close();
    }

    // ============================================================================ B. totals edge states in the same real component
    {
      const ctx = await newCtx(browser, 1500, 1000);
      const open = async (stats) => { const p = await openHarness(ctx, { view: 'analytics', pageId: 'anaEdge001', withInteractions: false, config: {} }, [], stats); await p.waitForSelector('section[aria-label="Insights"]', { timeout: 120000 }); await p.waitForTimeout(800); return p; };
      let p = await open(ZERO);
      await check(['VP-091', 'VP-102', 'VP-104'], 'zero views: rates show a dash, no NaN/undefined/Infinity, and the sample-size note appears', async () => {
        const t = await p.locator('body').innerText(); assert(!/NaN|undefined|Infinity/.test(t), 'bad number text');
        assert(/play rate\s*–/i.test(t.replace(/\n/g, ' ')), 'play rate should be a dash with no views');
        const rows = await tableRows(tableBy(p.locator('section[aria-label="Insights"]'), 'Funnel totals')); assert(rows.every((r) => r[2] === '–'), `per-100 should be dashes: ${JSON.stringify(rows)}`);
        assert(/Only 0 views so far\. Reports become useful around 30 or more\./.test(t), 'low-data observation missing');
      });
      await p.close();
      p = await open({ ...ZERO, views: 12, plays: 4, completes: 1 });
      await check(['VP-104'], 'low data (12 views): the only observation is the sample-size warning', async () => {
        const lis = await p.locator('[aria-label="Recommendations"] li').allInnerTexts(); eq(lis, ['Only 12 views so far. Reports become useful around 30 or more.'], 'recommendations');
      });
      await p.close();
      p = await open({ ...ZERO, views: 200, plays: 20, completes: 5 });
      await check(['VP-104', 'VP-102'], 'low play rate (20 of 200 views): the observation cites 10 plays per 100 views and the sample, and promises no lift', async () => {
        const lis = await p.locator('[aria-label="Recommendations"] li').allInnerTexts(); assert(lis.length === 1 && /Only 10 plays per 100 views/.test(lis[0]), JSON.stringify(lis));
        assert(!/(increase|boost|lift|improve)\s.*\d+%|will (increase|improve)|guarantee/i.test(lis[0]), `promises a lift: ${lis[0]}`);
      });
      await check(['VP-102', 'VP-104'], 'totals mode wording: the observation must not call views "visitors" while the same panel says totals are not different visitors', async () => {
        const lis = await p.locator('[aria-label="Recommendations"] li').allInnerTexts();
        assert(!/visitors/i.test(lis[0]), `totals-only text claims a per-visitor share: "${lis[0]}"`);
      });
      await p.close();
      p = await openHarness(ctx, { view: 'analytics', pageId: 'anaEdge002', withInteractions: true, config: expConfig() }, [], TOTALS, { rowsStatus: 404 });
      await p.waitForSelector('section[aria-label="Insights"]'); await p.waitForTimeout(800);
      await check(['VP-091', 'VP-103'], 'events endpoint fails (404): falls back to the honest totals state, not an empty per-visitor report', async () => {
        const t = await p.locator('section[aria-label="Insights"]').innerText(); assert(/Detailed visit events are not collected yet/.test(t) && /Funnel \(totals\)/i.test(t), t.slice(0, 300));
        assert(/results need detailed visit events/.test(t), 'A/B should say it needs events');
      });
      await p.close();
      p = await openHarness(ctx, { view: 'analytics', pageId: 'anaEdge003', withInteractions: true, config: {} }, [], TOTALS);
      await p.waitForSelector('section[aria-label="Insights"]'); await p.waitForTimeout(800);
      await check(['VP-091'], 'events endpoint returns an empty list: still the honest totals state (an empty report is never presented as zero visits)', async () => {
        const t = await p.locator('section[aria-label="Insights"]').innerText(); assert(/Detailed visit events are not collected yet/.test(t), t.slice(0, 200));
      });
      await p.close(); await ctx.close();
    }

    // ============================================================================ C. detailed events through the real components
    const EVENTS = buildEvents();
    for (const [tag, w, h] of VIEWS) {
      const ctx = await newCtx(browser, w, h);
      const p = await openHarness(ctx, { view: 'analytics', pageId: 'anaEvents01', withInteractions: true, videoSeconds: 40, config: expConfig() }, EVENTS, { ...TOTALS, views: 75 });
      await p.waitForSelector('section[aria-label="Insights"]', { timeout: 180000 }); await p.waitForSelector('text=Based on', { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(1200);
      const ins = p.locator('section[aria-label="Insights"]'); const text = await ins.innerText();
      if (tag === 'desktop') {
        await check(['VP-091', 'VP-102'], 'funnel by visit uses only sessions that viewed (60), counts a duplicated event once, and ignores 3 sessions that never viewed', async () => {
          assert(/Based on 60 visits with detailed events\./.test(text), `cohort text: ${text.slice(0, 160)}`);
          assert(!/Detailed visit events are not collected yet/.test(text), 'should not show the not-collected note');
          const rows = await tableRows(tableBy(ins, 'Funnel by visit'));
          eq(rows, [['Viewed the page', '60', '100%', '–'], ['Started the video', '15', '25%', '25%'], ['Watched half', '10', '16.7%', '66.7%'], ['Finished the video', '6', '10%', '60%'], ['Clicked a button', '6', '10%', '100%'], ['Submitted the form', '6', '10%', '100%']], 'funnel by visit');
        });
        await check(['VP-102'], 'per-visitor funnel is worded per visit (not "totals"), is ordered, and never shows a booking or purchase step from booking_click events', async () => {
          assert(/Funnel by visit/i.test(text) && !/Funnel \(totals\)/i.test(text), 'heading');
          assert(!/totals, not counts of different visitors/.test(text), 'totals note must be gone');
          assert(!/booking|purchase|booked/i.test(text), 'no booking/purchase step may appear without integration-confirmed events');
          // the 4 sessions that clicked a button without playing are not in the ordered funnel (10 clicks exist, funnel shows 6)
          assert((await tableRows(tableBy(ins, 'Funnel by visit')))[4][1] === '6', 'ordered funnel must exclude clicks without earlier steps');
        });
        await check(['VP-092', 'VP-093'], 'retention counts only actually watched seconds: a seek/skip is not watching, a replay is not a second viewer; 20 viewers, biggest drop-off named', async () => {
          const rows = await tableRows(ins.locator('table').filter({ has: p.locator('caption', { hasText: 'Viewers still watching' }) }).first());
          eq(rows.map((r) => [r[0], r[1], r[2]]), [['0–5', '20', '100%'], ['5–10', '20', '100%'], ['10–15', '14', '70%'], ['15–20', '14', '70%'], ['20–25', '9', '45%'], ['25–30', '9', '45%'], ['30–35', '4', '20%'], ['35–40', '4', '20%']], 'retention table');
          assert(/Biggest drop-off: around 10 seconds \(30 points fewer viewers than the part before\)\./.test(text), 'drop-off sentence');
          assert((await ins.locator('svg[role=img] title', { hasText: 'Video retention' }).count()) === 1, 'retention chart title');
        });
        await check(['VP-094'], 'button table: per button id and page version, duplicate delivery counted once, click rate only where impressions were tracked', async () => {
          const rows = await tableRows(tableBy(ins, 'Button performance'));
          eq(rows, [['cta-main', '3', '10', '10', 'not tracked'], ['cta-footer', '3', '3', '3', '25%'], ['cta-main', '2', '2', '2', 'not tracked']], 'button rows');
        });
        await check(['VP-095', 'VP-096'], 'form report: counts only, started 14, sent 6, abandoned 8 (57.1%), 10% of viewers sent; typed text in the events never shown', async () => {
          const rows = await tableRows(tableBy(ins, 'Form completion'));
          eq(rows, [['Started the form', '14'], ['Sent the form', '6'], ['Started but did not send', '8'], ['Abandonment of those who started', '57.1%'], ['Visitors who sent it', '10%']], 'form rows');
          assert(/Counts only\. What people typed is never part of this report\./.test(text), 'privacy note');
          assert(!(await p.content()).includes('jane.doe@secret.test'), 'a typed value leaked into the page');
        });
        await check(['VP-098'], 'scroll depth: milestone shares of the 60 viewing visits (sessions without a view excluded)', async () => {
          eq(await tableRows(tableBy(ins, 'Scroll depth')), [['25%', '30', '50%'], ['50%', '12', '20%'], ['75%', '6', '10%'], ['100%', '3', '5%']], 'scroll table');
        });
        await check(['VP-099'], 'device report counts views per coarse class and keeps "Unknown" for missing', async () => {
          eq(await tableRows(tableBy(ins, 'Views by device')), [['mobile', '33'], ['desktop', '14'], ['tablet', '10'], ['Unknown', '3']], 'devices');
        });
        await check(['VP-100'], 'source report counts views per source and labels the rest "Direct or unknown"', async () => {
          eq(await tableRows(tableBy(ins, 'Views by source')), [['google', '25'], ['Direct or unknown', '20'], ['newsletter', '15']], 'sources');
        });
        await check(['VP-104'], 'recommendations are rule based and cite their numbers and sample size; none promises a lift', async () => {
          const lis = await ins.locator('[aria-label="Recommendations"] li').allInnerTexts();
          eq(lis, ['Only 25% of visitors start the video. Try a clearer picture or a shorter first line above it.', 'Most viewers stop around 10s (30 points fewer than the slot before). Look at what happens there.', '57.1% of people who start the form do not finish it. Try fewer required boxes.', 'Only 20% scroll halfway down. Put the most important section higher up.', '55% of visits are on phones. Check the page in the mobile preview.'], 'recommendations');
          assert(/Based on 60 visits/.test(text), 'sample size shown');
          assert(!lis.some((l) => /guarantee|will (increase|improve)|more (leads|sales)/i.test(l)), 'promised lift');
        });
        await check(['VP-103'], 'A/B with enough data and separated 95% ranges names the winner and says to review; shows visitors, results, rate and range per variant', async () => {
          const blocks = ins.locator('[aria-label="Experiments"] > div'); const t = await blocks.nth(1).innerText();
          const rows = await tableRows(tableBy(ins, 'Results for Headline test'));
          const [la, ha] = wilsonRef(20, 200); const [lb, hb] = wilsonRef(50, 200);
          eq(rows, [['Original', '200', '20', '10%', `${la}% to ${ha}%`], ['Bold headline', '200', '50', '25%', `${lb}% to ${hb}%`]], 'A/B rows');
          assert(/Ahead: Bold headline\. The ranges do not overlap\. Review the result before you switch\./.test(t), t);
        });
      }
      await check(['VP-091', 'VP-102', 'VP-104'], `${tag}: detailed Analytics view has no horizontal overflow`, async () => { const bad = await overflowProblems(p, 'section[aria-label="Insights"]'); assert(!bad.length, bad.join(' | ')); });
      await check(['VP-093', 'VP-098'], `${tag}: every chart has a title/description and a table with the same numbers`, async () => {
        const n = await ins.locator('svg[role=img]').count(); assert(n === 3, `expected funnel, retention and scroll charts, found ${n}`);
        assert((await ins.locator('svg[role=img] title').count()) === n && (await ins.locator('svg[role=img] desc').count()) === n, 'each chart needs title and desc');
        assert((await ins.locator('table').count()) >= n, 'a table for each chart');
      });
      await check(['VP-091'], `${tag}: no page errors with detailed events`, async () => assert(!p.errors.length, p.errors.join(' | ')));
      await shot(p, `ana-analytics-detailed-${tag}`, { fullPage: true });
      await ctx.close();
    }
    {   // the A/B cases that must not name a winner
      const ctx = await newCtx(browser, 1500, 1000);
      const cfg = { experiments: [{ id: 'exB', name: 'Close test', goal: 'complete', arms: armsOf('exB') }, { id: 'exC', name: 'Tiny test', goal: 'complete', arms: armsOf('exC') }] };
      const p = await openHarness(ctx, { view: 'analytics', pageId: 'anaEvents02', withInteractions: true, videoSeconds: 40, config: cfg }, EVENTS, TOTALS);
      await p.waitForSelector('[aria-label="Experiments"]', { timeout: 180000 }); await p.waitForTimeout(800);
      const ins = p.locator('section[aria-label="Insights"]');
      await check(['VP-103'], 'A/B with overlapping ranges (14% vs 10%, 150 each): "too close to call", no winner', async () => {
        const t = await ins.locator('[aria-label="Experiments"] > div').nth(1).innerText();
        const rows = await tableRows(tableBy(ins, 'Results for Close test')); const [la, ha] = wilsonRef(15, 150); const [lb, hb] = wilsonRef(21, 150);
        eq(rows.map((r) => r[4]), [`${la}% to ${ha}%`, `${lb}% to ${hb}%`], 'ranges'); assert(/too close to call/.test(t) && !/Ahead:/.test(t), t);
      });
      await check(['VP-103'], 'A/B with a tiny sample (20 visitors per variant, 30% vs 15%): "not enough data", no winner, no "Ahead"', async () => {
        const t = await ins.locator('[aria-label="Experiments"] > div').nth(2).innerText();
        assert(/Not enough data yet: each variant needs 100 visitors and 10 results\./.test(t) && !/Ahead:/.test(t), t);
      });
      await shot(p, 'ana-ab-no-winner-desktop', { fullPage: true });
      await p.close();
      // small dataset
      const q = await openHarness(ctx, { view: 'analytics', pageId: 'anaEvents03', withInteractions: true, videoSeconds: 20, config: { experiments: [{ id: 'exC', name: 'Small test', goal: 'complete', arms: armsOf('sm') }] } }, buildSmallEvents(), { ...ZERO, views: 12, plays: 2 });
      await q.waitForSelector('text=Based on 12 visits', { timeout: 120000 }); await q.waitForTimeout(500);
      const si = q.locator('section[aria-label="Insights"]');
      await check(['VP-091', 'VP-093', 'VP-104'], 'small sample (12 visits): sample-size note only, drop-off not named below 20 viewers, retention still shown', async () => {
        const lis = await si.locator('[aria-label="Recommendations"] li').allInnerTexts(); eq(lis, ['Only 12 visits so far. Reports become useful around 30 or more.'], 'recs');
        const t = await si.innerText(); assert(/A biggest drop-off is named once at least 20 viewers have watched \(8 so far\)\./.test(t), t.slice(0, 600));
        assert(!/Biggest drop-off: around/.test(t), 'must not name a drop-off');
      });
      await check(['VP-103'], 'small A/B sample (8 vs 7 visitors): not enough data, no winner', async () => {
        const t = await si.locator('[aria-label="Experiments"]').innerText(); assert(/Not enough data yet/.test(t) && !/Ahead:/.test(t), t);
      });
      await check(['VP-096'], 'form report with no form starts shows zero counts and dashes (no division by zero)', async () => {
        const rows = await tableRows(tableBy(si, 'Form completion')); eq(rows.map((r) => r[1]), ['0', '0', '0', '–', '0%'], 'form'); assert(!/NaN|Infinity/.test(await si.innerText()), 'NaN text');
      });
      const fm = await openHarness(ctx, { view: 'analytics', pageId: 'anaForm00001', withInteractions: true, videoSeconds: 20, config: {} }, buildFormEvents(), { ...ZERO, views: 10 });
      await fm.waitForSelector('text=Based on 10 visits', { timeout: 120000 }); await fm.waitForTimeout(500);
      const fi = fm.locator('section[aria-label="Insights"]');
      await check(['VP-096'], 'where visitors stop in the form: bars and a table by box (reached 10, 7, 4; stopped 3, 3, 2), in plain words, with no typed text anywhere', async () => {
        const blk = fi.locator('[aria-label="Where visitors stop in the form"]');
        assert(/10 visits started it, 2 sent it, 8 stopped part way/.test(await blk.innerText()), await blk.innerText());
        eq(await tableRows(tableBy(blk, 'Where visitors stopped')), [['Box 1', '10', '3'], ['Box 2', '7', '3'], ['Box 3', '4', '2']], 'stops');
        assert((await blk.locator('svg[role=img] rect').count()) === 3, 'three bars'); assert(!/secret@words/.test(await fm.locator('body').innerText()), 'typed text shown');
        await shot(fm, 'ana-form-stops-desktop', { fullPage: true });
      });
      await check(['VP-094'], 'click rate when shown comes from cue_shown and cue_click (2 of 8 visits = 25%)', async () => {
        eq(await tableRows(tableBy(fi, 'Button performance')), [['cue-b1', '0', '2', '2', '25%']], 'cue row');
      });
      await shot(q, 'ana-analytics-small-sample-desktop', { fullPage: true });
      await q.close(); await ctx.close();
    }

    // ============================================================================ D. heat maps (VP-097, VP-099 viewport, VP-101 per link)
    for (const [tag, w, h] of VIEWS) {
      const ctx = await newCtx(browser, w, h);
      const heatFor = (q) => {
        const vp = q.get('viewport'); const days = Number(q.get('days'));
        const all = { clicks: [{ cx: 10, cy: 20, clicks: 12, sessions: 5 }, { cx: 30, cy: 20, clicks: 6, sessions: 3 }], scroll: [{ depth: 10, sessions: 50, totalSessions: 50 }, { depth: 50, sessions: 20, totalSessions: 50 }, { depth: 90, sessions: 5, totalSessions: 50 }], watch: [{ sec: 0, plays: 30, sessions: 30 }, { sec: 1, plays: 20, sessions: 20 }, { sec: 2, plays: 10, sessions: 10 }], contacts: [{ contactId: 'anaContactM1', sessions: 3, clicks: 2, maxScroll: 80, watchedSeconds: 42, lastSeen: '2026-02-01T10:00:00Z' }] };
        if (vp === 'mobile') return { ...all, clicks: [{ cx: 5, cy: 5, clicks: 4, sessions: 3 }] };
        if (vp === 'desktop' && days === 7) return { clicks: [], scroll: [], watch: [], contacts: [] };
        return all;
      };
      const st = newState({ heat: heatFor, stats: TOTALS, contacts: [{ id: 'anaContactM1', page_id: 'anaHeat001', fields: { firstname: 'Maya', lastname: 'Chen', company: 'Brightline', email: 'maya@example.com' }, created_at: '2026-01-01T00:00:00Z' }], contactStats: [{ contactId: 'anaContactM1', views: 3, plays: 2, maxProgress: 75, completes: 1, ctaClicks: 2, leads: 1, lastSeen: '2026-02-01T10:00:00Z' }] });
      st.pages.anaHeat001 = pageRow('anaHeat001', 'Ana heat page'); await installApi(ctx, st); const p = await newPage(ctx);
      await openEditor(p, 'Ana heat page', 'Analytics'); await p.waitForSelector('text=Heat maps'); await p.waitForTimeout(1500);
      const hp = p.locator('section:has(h3:text("Heat maps"))');
      if (tag === 'desktop') {
        await check(['VP-097'], 'heat map first loads with the default range and all devices (days=30, viewport=all)', async () => {
          const calls = st.log.filter((l) => l.path.endsWith('/heat')); assert(calls.length >= 1 && /days=30/.test(calls[0].q) && /viewport=all/.test(calls[0].q), JSON.stringify(calls));
        });
        await check(['VP-097'], 'click map shows exactly the returned hot spots (18 clicks in 2 spots), the iframe is the live page, and each spot states clicks and visitors', async () => {
          await hp.locator('text=18 clicks in 2 hot spots').waitFor();
          assert(await hp.locator('text=Only spots with 3 or more visitors are shown').count(), 'privacy threshold stated');
          assert((await hp.locator('div[title$="visitors"]').count()) === 2, 'two hot spots');
          assert(await hp.locator('div[title="12 clicks from 5 visitors"]').count(), 'tooltip numbers');
          assert((await hp.locator('iframe').getAttribute('src')).includes('/p/anaHeat001?embed=1'), 'iframe src');
          assert((await hp.locator('iframe').evaluate((f) => f.getBoundingClientRect().width)) === 1280, 'all devices = 1280 wide');
        });
        await check(['VP-099', 'VP-097'], 'choosing Mobile calls the API with viewport=mobile and shows the mobile data at phone width (390)', async () => {
          const n = st.log.length; await hp.locator('select[aria-label="Device"]').selectOption('mobile'); await hp.locator('text=4 clicks in 1 hot spot.').waitFor();
          const calls = st.log.slice(n).filter((l) => l.path.endsWith('/heat')); assert(calls.length === 1 && /viewport=mobile/.test(calls[0].q) && /days=30/.test(calls[0].q), JSON.stringify(calls));
          assert((await hp.locator('iframe').evaluate((f) => f.getBoundingClientRect().width)) === 390, 'iframe should be 390 wide');
          await hp.locator('select[aria-label="Device"]').selectOption('tablet'); await p.waitForTimeout(600);
          assert((await hp.locator('iframe').evaluate((f) => f.getBoundingClientRect().width)) === 768, 'tablet 768');
        });
        await check(['VP-097'], 'choosing 7 days keeps the device and calls the API with days=7; an empty answer shows the privacy-threshold explanation, not a blank map', async () => {
          await hp.locator('select[aria-label="Device"]').selectOption('desktop'); await p.waitForTimeout(500);
          const n = st.log.length; await hp.locator('select[aria-label="Time range"]').selectOption('7'); await hp.locator('text=Not enough visits yet').waitFor();
          const calls = st.log.slice(n).filter((l) => l.path.endsWith('/heat')); assert(calls.length === 1 && /days=7/.test(calls[0].q) && /viewport=desktop/.test(calls[0].q), JSON.stringify(calls));
          assert(/at least 3 different visitors/.test(await hp.innerText()), 'threshold explanation');
          assert(!(await hp.locator('div[title$="visitors"]').count()), 'no spots when none returned');
          await hp.locator('select[aria-label="Time range"]').selectOption('30'); await hp.locator('select[aria-label="Device"]').selectOption('all'); await p.waitForTimeout(500);
        });
        await check(['VP-098', 'VP-097'], 'scroll depth bars equal sessions / total visitors from the API (100%, 40%, 10% of 50)', async () => {
          await hp.locator('button', { hasText: 'Scroll depth' }).click(); await hp.locator('text=50 visitors.').waitFor();
          const rows = await hp.locator('div.flex.items-center.gap-2.text-xs').evaluateAll((els) => els.map((e) => [...e.children].map((c) => c.textContent.trim()).filter(Boolean)));
          eq(rows.map((r) => [r[0], r[1]].filter(Boolean)), [['10%', '100%'], ['50%', '40%'], ['90%', '10%']], 'scroll bars');
        });
        await check(['VP-092', 'VP-093'], 'video-watched heat map: one bar per second with the real visitor count in its tooltip', async () => {
          await hp.locator('button', { hasText: 'Video watched' }).click(); await hp.locator('div[title="0s: 30 visitors"]').waitFor();
          const t = await hp.locator('div[title$="visitors"]').evaluateAll((els) => els.map((e) => e.getAttribute('title'))); eq(t, ['0s: 30 visitors', '1s: 20 visitors', '2s: 10 visitors'], 'watch bars');
        });
        await check(['VP-101'], 'per-link table: one row per personal link with names, views, plays, seconds, scroll, clicks, completed and leads (and no email addresses)', async () => {
          await hp.locator('button', { hasText: 'Personal links' }).click(); await hp.locator('table').waitFor();
          const rows = await tableRows(hp.locator('table')); assert(rows.length === 1, JSON.stringify(rows));
          eq(rows[0].slice(0, 8), ['Maya Chen', '3', '2', '42', '80%', '2', '1', '1'], 'row'); assert(!/@/.test(await hp.innerText()), 'heat table must not show emails');
        });
        await shot(p, 'ana-heat-maps-desktop', { fullPage: true });
        await check(['VP-097'], 'the click map iframe really renders the public page (heat is drawn over the real page)', async () => {
          await hp.locator('button', { hasText: 'Clicks' }).click(); await hp.locator('iframe').waitFor();
          await p.frameLocator('section:has(h3:text("Heat maps")) iframe').locator('.pk-page').waitFor({ timeout: 90000 });
        });
        await check(['VP-097', 'VP-101'], 'per-contact engagement from the Personal links tab: views, % watched, clicks and "lead"; contacts not opened show "Not opened yet"', async () => {
          st.contacts.push({ id: 'anaContactJ1', page_id: 'anaHeat001', fields: { firstname: 'Joe', company: "Joe's Pizza" }, created_at: '2026-01-02T00:00:00Z' });
          await p.locator('button', { hasText: 'Personal links' }).first().click(); await p.waitForSelector('text=Maya Chen'); await p.waitForTimeout(800);
          const body = await p.locator('body').innerText(); assert(/3 views · 75% watched · 2 clicks · lead/.test(body), 'Maya activity line'); assert(/Not opened yet/.test(body), 'Joe never opened');
        });
      }
      await check(['VP-097'], `${tag}: heat map panel has no horizontal overflow (the wide preview scrolls inside its own box)`, async () => { await p.locator('button', { hasText: 'Analytics' }).first().click().catch(() => {}); await p.waitForSelector('text=Heat maps'); await p.waitForTimeout(800); const bad = await overflowProblems(p, 'section[aria-label="Insights"]'); assert(!bad.length, bad.join(' | ')); });
      if (tag !== 'desktop') await shot(p, `ana-heat-maps-${tag}`, { fullPage: true });
      await ctx.close();
    }
    {   // unpublished page
      const ctx = await newCtx(browser, 1500, 1000); const st = newState({ stats: ZERO }); st.pages.anaDraft001 = pageRow('anaDraft001', 'Ana draft page', { published: false });
      await installApi(ctx, st); const p = await newPage(ctx); await openEditor(p, 'Ana draft page', 'Analytics'); await p.waitForSelector('section[aria-label="Insights"]'); await p.waitForTimeout(800);
      await check(['VP-097'], 'unpublished page: heat maps are not requested and the tab says to publish first', async () => {
        assert(/Publish the page to start collecting heat maps/.test(await p.locator('body').innerText()), 'publish note'); assert(!st.log.some((l) => l.path.endsWith('/heat')), 'heat API must not be called');
      });
      await ctx.close();
    }

    // ============================================================================ E. campaign readiness, export, revocation, CSV import (Personal links tab)
    const lead = (name, extra = {}) => ({ id: `lead-${name.toLowerCase().replace(/[^a-z0-9]+/g, '')}`, business: { name, city: 'Austin', ...extra.business } });
    const projectFor = (name) => ({ client: { id: `lead-${name.toLowerCase().replace(/[^a-z0-9]+/g, '')}` }, generation: { outputUrls: [`https://img.test/${name.replace(/[^A-Za-z0-9]/g, '')}.png`], outputGeneratedAt: '2026-01-01T00:00:00Z' }, output_type: 'image' });
    const mkCampState = (over = {}) => {
      const names = ['Acme Bakery', 'Beta Cafe', 'Gamma Gym', '=Evil Co', '+Plus Inc'];
      const st = newState({ stats: TOTALS, customers: names.map((n) => lead(n)), projects: ['Acme Bakery', 'Beta Cafe', '=Evil Co', '+Plus Inc'].map(projectFor), ...over });
      st.pages.anaCamp001 = pageRow('anaCamp001', 'Ana campaign page');
      [{ firstname: 'Maya', lastname: 'Chen', company: 'Acme Bakery', email: 'maya@example.com' }, { firstname: 'Joe', company: 'Beta Cafe', email: 'joe@example.com' }, { firstname: 'Sam', company: 'Gamma Gym', email: 'sam@example.com' }, { firstname: 'Zed', company: 'Zed Corp' },
        { firstname: '=cmd|calc', lastname: '@boss', company: '=Evil Co', email: '-admin@x.com' }, { firstname: 'Pat', company: '+Plus Inc', email: '+pat@x.com' }, { firstname: 'Nia' }].forEach((f) => st.contacts.push(contactRow(st, 'anaCamp001', f)));
      return st;
    };
    for (const [tag, w, h] of VIEWS) {
      const ctx = await newCtx(browser, w, h); const st = mkCampState(); await installApi(ctx, st); const p = await newPage(ctx);
      await openEditor(p, 'Ana campaign page', 'Personal links'); await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(2000);
      const cp = p.locator('section[aria-label="Campaign preparation"]');
      if (tag === 'desktop') {
        await check(['VP-120', 'VP-116'], 'readiness per contact: 4 of 7 complete (71% average completeness); each contact only gets its own business\'s picture', async () => {
          const t = await cp.innerText(); assert(/4 of 7 personal pages are complete \(71% average completeness\)\./.test(t), t.slice(0, 500));
          const rows = await tableRows(tableBy(cp, 'Completeness for each contact'));
          const by = Object.fromEntries(rows.map((r) => [r[0].split(' · ')[0], r]));
          eq([by['Maya Chen'][1], by['Maya Chen'][2], by['Maya Chen'][3]], ['Complete', '100%', '–'], 'Maya');
          eq([by['Sam'][1], by['Sam'][2], by['Sam'][3]], ['Needs attention', '50%', 'hero picture or video, No approved pictures'], 'Sam (profile but no picture)');
          eq([by['Zed'][1], by['Zed'][2], by['Zed'][3]], ['Needs attention', '50%', 'hero picture or video, No business profile found for this company'], 'Zed (no profile)');
          eq([by['Nia'][1], by['Nia'][2], by['Nia'][3]], ['Needs attention', '0%', 'headline, hero picture or video, No business profile found for this company'], 'Nia (no company)');
        });
        await check(['VP-120'], 'readiness explains what is missing across contacts and says completeness is not reply likelihood; no buying-intent claims', async () => {
          const t = await cp.innerText(); const miss = await tableRows(tableBy(cp, 'Missing items across contacts'));
          eq(miss, [['hero picture or video', '3'], ['headline', '1']], 'missing table');
          assert(/says nothing about whether someone will reply/.test(t), 'caveat'); assert(!/likely to (reply|buy|convert)|buying intent|hot lead|predict|probability|score of/i.test(t.replace(/Completeness measures what is filled in\. It says nothing about whether someone will reply\./, '')), 'prediction wording');
        });
        await check(['VP-116', 'VP-117'], 'preparing the readiness report makes no discovery/worker/publish request (cached profiles only, nothing published)', async () => {
          const bad = st.log.filter((l) => /discover|crawl|research|worker|publish|rewrite/i.test(l.path) || (l.m !== 'GET' && !/contacts/.test(l.path)));
          assert(!bad.length, JSON.stringify(bad));
        });
        await check(['VP-124', 'VP-119'], 'export (default): only ready contacts, columns firstname,lastname,company,link,status, no email column or address anywhere', async () => {
          assert((await cp.locator('button', { hasText: 'Export 4 approved links (CSV)' }).count()) === 1, 'button label');
          const d = await download(p, 'button:has-text("Export 4 approved links")'); assert(d.name === 'approved-links.csv', d.name);
          const rows = parseCsv(d.text); eq(rows[0], ['firstname', 'lastname', 'company', 'link', 'status'], 'header'); assert(rows.length === 5, `rows ${rows.length}`);
          assert(!/[\w.+'-]+@[\w-]+\.[a-z]{2,}/i.test(d.text), 'an email address is in the file'); assert(rows.slice(1).every((r) => r[4] === 'ready'), 'status');
          const names = rows.slice(1).map((r) => r[2].replace(/^'/, '')); eq(names.sort(), ['+Plus Inc', '=Evil Co', 'Acme Bakery', 'Beta Cafe'], 'only ready contacts');
          assert(!/Zed|Sam|Nia/.test(d.text), 'not-ready contacts exported');
          st.export1 = d.text;
        });
        await check(['VP-124'], 'export is formula-safe: cells starting with = + - @ are prefixed with an apostrophe (checked after CSV parsing, with and without emails)', async () => {
          const bad = (txt) => parseCsv(txt).flat().filter((c) => /^[=+\-@\t\r]/.test(c));
          assert(!bad(st.export1).length, `dangerous cells: ${JSON.stringify(bad(st.export1))}`);
          const rows = parseCsv(st.export1); const evil = rows.find((r) => /Evil/.test(r[2])); eq([evil[0], evil[1], evil[2]], ["'=cmd|calc", "'@boss", "'=Evil Co"], 'neutralised text');
          await cp.getByRole('checkbox', { name: 'Include email addresses in the file (off by default)' }).check();
          const d = await download(p, 'button:has-text("Export 4 approved links")'); const r2 = parseCsv(d.text);
          eq(r2[0], ['firstname', 'lastname', 'company', 'email', 'link', 'status'], 'header with email'); assert(!bad(d.text).length, `dangerous cells with email: ${JSON.stringify(bad(d.text))}`);
          const emails = r2.slice(1).map((r) => r[3]).sort(); eq(emails, ["'+pat@x.com", "'-admin@x.com", 'joe@example.com', 'maya@example.com'], 'emails (formula-looking ones neutralised)');
          st.export2 = d.text; await cp.getByRole('checkbox', { name: 'Include email addresses in the file (off by default)' }).uncheck();
        });
        await check(['VP-119'], 'export is stable and idempotent (same file twice), and every link is the opaque /p/<page>?c=<contactId> of an existing contact, with no name or email in it', async () => {
          const again = await download(p, 'button:has-text("Export 4 approved links")'); assert(again.text === st.export1, 'two exports differ');
          const rows = parseCsv(again.text).slice(1); const ids = new Set(st.contacts.map((c) => c.id));
          rows.forEach((r) => { const u = new URL(r[3]); assert(u.pathname === '/p/anaCamp001' && ids.has(u.searchParams.get('c')) && [...u.searchParams.keys()].join() === 'c', `bad link ${r[3]}`); assert(!/maya|joe|acme|evil|@/i.test(r[3]), `identifying link ${r[3]}`); });
          assert(!/sk_|secret|token|password|apikey/i.test(again.text), 'private-looking text in export');
        });
        await check(['VP-119'], 'revocation: removing a contact deletes it on the server, drops it from the readiness count and from the next export', async () => {
          p.once('dialog', (d) => d.accept());
          await p.locator('div.py-2', { hasText: 'Zed' }).first().locator('button[aria-label="Remove contact"]').click(); await p.waitForTimeout(1500);
          assert(st.log.some((l) => l.m === 'DELETE' && /contactId=anaContact0004/.test(l.q)), 'DELETE for Zed missing');
          assert(/4 of 6 personal pages are complete/.test(await cp.innerText()), 'count after removal');
          p.once('dialog', (d) => d.accept()); await p.locator('div.py-2', { hasText: 'Maya Chen' }).first().locator('button[aria-label="Remove contact"]').click(); await p.waitForTimeout(1200);
          const d = await download(p, 'button:has-text("Export 3 approved links")'); assert(!/Chen|Maya/.test(d.text) && parseCsv(d.text).length === 4, d.text);
        });
        await check(['VP-115'], 'CSV import of businesses: columns are matched, duplicate / invalid / empty rows are reported as skipped, only valid rows are sent', async () => {
          const csvPath = path.join(OUT, 'ana-import.csv');
          fs.writeFileSync(csvPath, 'First Name,Company,Email\nAnn,Import One,ann@one.test\nBob,Import Two,bob@two.test\nAnn Again,Import Dup,ann@one.test\nNoMail,Import Bad,not-an-email\n,,\n');
          await p.locator('input[type=file]').setInputFiles(csvPath); await p.waitForSelector('text=ready to import');
          const prev = await p.locator('text=ready to import').first().innerText(); assert(/2 ready to import, \d skipped \(duplicate, invalid email(, empty)?\)/.test(prev), prev);
          const n = st.calls.length; await p.click('button:has-text("Import 2")'); await p.waitForSelector('text=Added 2 contacts');
          const call = st.calls[n]; assert(st.calls.length === n + 1 && call.n === 2, JSON.stringify(call)); eq(call.fields.map((f) => f.company), ['Import One', 'Import Two'], 'imported'); assert(/Added 2 contacts, each with a personal link/.test(await p.locator('body').innerText()), 'ok note');
        });
      }
      await check(['VP-120', 'VP-124'], `${tag}: Personal links tab / campaign panel has no horizontal overflow`, async () => { const bad = await overflowProblems(p, 'section[aria-label="Campaign preparation"]'); assert(!bad.length, bad.join(' | ')); });
      await check(['VP-120'], `${tag}: no page errors on the Personal links tab`, async () => assert(!p.errors.length, p.errors.join(' | ')));
      if (tag !== 'desktop') await shot(p, `ana-campaign-readiness-${tag}`, { fullPage: true });
      await ctx.close();
    }
    {   // desktop screenshot after the destructive checks, on a fresh state
      const ctx = await newCtx(browser, 1500, 1000); const st = mkCampState(); await installApi(ctx, st); const p = await newPage(ctx);
      await openEditor(p, 'Ana campaign page', 'Personal links'); await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(2000); await shot(p, 'ana-campaign-readiness-desktop', { fullPage: true }); await ctx.close();
    }

    // ============================================================================ F. bulk add: chunks with progress, cancel/resume, retry
    const bulkCustomers = (n) => Array.from({ length: n }, (_, i) => lead(`Biz ${String(i + 1).padStart(2, '0')}`));
    const bulkState = (over = {}, existing = true) => {
      const st = newState({ stats: TOTALS, customers: bulkCustomers(14), projects: bulkCustomers(14).filter((c) => !/Biz 02|Biz 07/.test(c.business.name)).map((c) => projectFor(c.business.name)), delay: 700, ...over });
      st.customers[3].business.email = 'owner4@private.test'; st.customers[2].business.email = 'owner3@private.test';
      st.pages.anaBulk0001 = pageRow('anaBulk0001', 'Ana bulk page');
      if (existing) {
        st.contacts.push(contactRow(st, 'anaBulk0001', { company: 'Biz 01' }));                                              // same business already a contact
        st.contacts.push(contactRow(st, 'anaBulk0001', { firstname: 'Old', company: 'Whatever Ltd', email: 'owner3@private.test' }));   // same email as Biz 03's owner
      }
      return st;
    };
    const status = (p) => p.locator('section[aria-label="Campaign preparation"] p[role=status]', { hasText: /of \d+ added/ });
    const waitText = async (p, re, ms = 30000) => { const t0 = Date.now(); let t = ''; while (Date.now() - t0 < ms) { t = await status(p).first().innerText().catch(() => ''); if (re.test(t)) return t; await sleep(100); } throw new Error(`timed out waiting for ${re}; last: ${t}`); };
    {
      const ctx = await newCtx(browser, 1500, 1000); const st = bulkState(); await installApi(ctx, st); const p = await newPage(ctx);
      await openEditor(p, 'Ana bulk page', 'Personal links'); await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(2000);
      const cp = p.locator('section[aria-label="Campaign preparation"]');
      await check(['VP-115', 'VP-119'], 'customers already contacts (same business, same email) are not offered again: 14 customers, 12 to add', async () => {
        assert(await cp.locator('text=12 customers not yet contacts.').count(), (await cp.innerText()).slice(0, 400)); assert(await cp.locator('button', { hasText: 'Add 12 as contacts' }).count(), 'button');
      });
      const seen = []; let poll = true; const watcher = (async () => { while (poll) { const v = await cp.locator('[role=progressbar]').getAttribute('aria-valuenow', { timeout: 500 }).catch(() => null); if (v !== null && seen[seen.length - 1] !== v) seen.push(v); await sleep(60); } })();
      await cp.locator('button', { hasText: 'Add 12 as contacts' }).click();
      const final = await waitText(p, /12 of 12 added/, 40000); await sleep(400); poll = false; await watcher;
      await check(['VP-121', 'VP-117'], 'bulk add runs in chunks of 5 (5, 5, 2) with real progress: the bar moves 0 -> 5 -> 10 -> 12 and the text reads "N of 12 added"', async () => {
        eq(st.calls.map((c) => c.n), [5, 5, 2], 'chunk sizes'); eq(seen.map(Number), [0, 5, 10, 12], `progressbar values over time (${JSON.stringify(seen)})`);
        assert(/12 of 12 added · 0 failed · 0 waiting · finished/.test(final), final);
        assert((await cp.locator('[role=progressbar]').getAttribute('aria-valuemax')) === '12', 'valuemax');
      });
      await check(['VP-117', 'VP-119'], 'each chunk is sent once per customer, without the owner\'s own email, and the server ends with 12 new unique contacts (no duplicates)', async () => {
        assert(st.calls.every((c) => c.fields.every((f) => !('email' in f))), 'email was sent'); const added = st.contacts.slice(2); eq(added.length, 12, 'new contacts'); eq(new Set(added.map((c) => c.fields.company)).size, 12, 'unique companies');
        assert(!added.some((c) => 'email' in c.fields), 'stored emails');
      });
      await check(['VP-117'], 'bulk add never publishes: no page PATCH/publish, no sync, no AI or discovery request during the whole batch', async () => {
        const bad = st.log.filter((l) => /discover|rewrite|publish|crawl/.test(l.path) || (l.m !== 'GET' && !/\/contacts/.test(l.path))); assert(!bad.length, JSON.stringify(bad));
      });
      await check(['VP-115', 'VP-116', 'VP-120'], 'after the batch the contact list is refreshed and readiness reflects it: 11 of 14 complete (89%), the two customers with no picture need attention; re-running offers nothing', async () => {
        await p.waitForTimeout(1500); const t = await cp.innerText(); assert(/11 of 14 personal pages are complete \(89% average completeness\)/.test(t), t.slice(0, 700));
        await cp.locator('button', { hasText: 'Dismiss' }).click(); assert(await cp.locator('text=Every customer is already a contact').count(), 'nothing left to add');
      });
      await shot(p, 'ana-campaign-batch-done-desktop', { fullPage: true });
      await ctx.close();
    }
    { // cancel then resume, including a reload
      const ctx = await newCtx(browser, 1500, 1000); const st = bulkState({ delay: 1500, customers: bulkCustomers(12) }, false); st.pages.anaBulk0001 = pageRow('anaBulk0001', 'Ana bulk page'); await installApi(ctx, st); const p = await newPage(ctx);
      await openEditor(p, 'Ana bulk page', 'Personal links'); await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(2000);
      const cp = p.locator('section[aria-label="Campaign preparation"]');
      await cp.locator('button', { hasText: 'Add 12 as contacts' }).click(); while (!st.calls.length) await sleep(50);
      await cp.locator('button', { hasText: 'Cancel' }).click(); const cancelled = await waitText(p, /5 of 12 added .*cancelled/, 20000);
      await check(['VP-122', 'VP-121'], 'cancel while the first chunk is in flight: that chunk finishes, the rest stops ("5 of 12 added", 7 stopped), no further requests', async () => {
        assert(/5 of 12 added · 0 failed · 0 waiting · 7 stopped · cancelled \(finished work is kept\)/.test(cancelled), cancelled); await sleep(1200); eq(st.calls.length, 1, 'requests after cancel'); eq(st.contacts.length, 5, 'server contacts');
        assert(await cp.locator('button', { hasText: 'Resume' }).count(), 'Resume offered'); assert(!(await cp.locator('button', { hasText: /^Cancel/ }).count()), 'Cancel hidden when not running');
      });
      await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('text=Ana bulk page'); await p.waitForTimeout(2500); await p.click('text=Ana bulk page'); await p.waitForSelector('text=Quality check'); await p.locator('button', { hasText: 'Personal links' }).first().click();
      await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(1500);
      await check(['VP-121', 'VP-122'], 'reload: the cancelled batch is restored from this browser with its counts and a Resume button (never restarts on its own)', async () => {
        const t = await status(p).first().innerText(); assert(/5 of 12 added/.test(t) && /cancelled/.test(t), t); await sleep(1500); eq(st.calls.length, 1, 'no automatic requests after reload');
      });
      st.delay = 100; await cp.locator('button', { hasText: 'Resume' }).click(); const done = await waitText(p, /12 of 12 added/, 30000);
      await check(['VP-122', 'VP-123'], 'resume continues from the checkpoint: only the 7 stopped items are sent (5 + 2), finished ones are untouched, end state 12 of 12 with 12 unique contacts', async () => {
        eq(st.calls.map((c) => c.n), [5, 5, 2], 'chunks overall'); assert(/12 of 12 added · 0 failed · 0 waiting · finished/.test(done), done); eq(new Set(st.contacts.map((c) => c.fields.company)).size, 12, 'unique'); eq(st.contacts.length, 12, 'total contacts');
      });
      await ctx.close();
    }
    { // reload while a chunk is in flight (the server accepted it), then resume
      const ctx = await newCtx(browser, 1500, 1000); const st = bulkState({ delay: 4000, customers: bulkCustomers(12) }, false); st.pages.anaBulk0001 = pageRow('anaBulk0001', 'Ana bulk page'); await installApi(ctx, st); const p = await newPage(ctx);
      await openEditor(p, 'Ana bulk page', 'Personal links'); await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(2000);
      await p.locator('section[aria-label="Campaign preparation"] button', { hasText: 'Add 12 as contacts' }).click(); while (!st.calls.length) await sleep(50); await sleep(300);
      await p.reload({ waitUntil: 'domcontentloaded' }); st.delay = 100; await p.waitForSelector('text=Ana bulk page'); await p.waitForTimeout(2500); await p.click('text=Ana bulk page'); await p.waitForSelector('text=Quality check'); await p.locator('button', { hasText: 'Personal links' }).first().click();
      await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(2000); const cp = p.locator('section[aria-label="Campaign preparation"]');
      await check(['VP-122', 'VP-121'], 'closed tab mid-chunk: the interrupted batch is offered for Resume (interrupted), not restarted silently', async () => {
        const t = await status(p).first().innerText(); assert(/interrupted/.test(t), t); assert(await cp.locator('button', { hasText: 'Resume' }).count(), 'Resume button');
      });
      await cp.locator('button', { hasText: 'Resume' }).click(); await sleep(6000); const t = await status(p).first().innerText().catch(() => '');
      await check(['VP-122', 'VP-123'], 'resume after a closed tab: items the server already accepted must not be reported failed or added twice (12 of 12, 0 failed, 12 contacts)', async () => {
        assert(/12 of 12 added · 0 failed/.test(t), `status after resume: "${t}"; server contacts ${st.contacts.length}, unique ${new Set(st.contacts.map((c) => c.fields.company)).size}`);
        eq(st.contacts.length, 12, 'server contacts');
      });
      await shot(p, 'ana-campaign-resume-after-reload-desktop', { fullPage: true });
      await ctx.close();
    }
    { // failure then retry
      const ctx = await newCtx(browser, 1500, 1000); let failed = false;
      const st = bulkState({ delay: 200, customers: bulkCustomers(12), failWhen: (call) => (!failed && call.companies.includes('Biz 07') ? ((failed = true), 'Server busy') : null) }, false); st.pages.anaBulk0001 = pageRow('anaBulk0001', 'Ana bulk page');
      await installApi(ctx, st); const p = await newPage(ctx);
      await openEditor(p, 'Ana bulk page', 'Personal links'); await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(2000); const cp = p.locator('section[aria-label="Campaign preparation"]');
      await cp.locator('button', { hasText: 'Add 12 as contacts' }).click(); const t1 = await waitText(p, /7 of 12 added · 5 failed/, 30000); await p.waitForTimeout(800);
      await check(['VP-117', 'VP-121', 'VP-123'], 'partial success is reported truthfully: one chunk fails ("7 of 12 added · 5 failed"), the others still complete, each failure lists its customer, reason and attempt', async () => {
        assert(/7 of 12 added · 5 failed · 0 waiting · finished/.test(t1), t1); const li = await cp.locator('ul.text-red-400 li').allInnerTexts(); eq(li.length, 5, 'failure list');
        assert(li.every((x) => /Server busy \(attempt 1 of 3\)/.test(x)), JSON.stringify(li)); assert(await cp.locator('button', { hasText: 'Retry failed (5)' }).count(), 'retry button'); eq(st.contacts.length, 7, 'server contacts');
      });
      const before = st.calls.length; const failedNames = (await cp.locator('ul.text-red-400 li').allInnerTexts()).map((x) => x.split(':')[0]).sort();
      await cp.locator('button', { hasText: 'Retry failed (5)' }).click(); const t2 = await waitText(p, /12 of 12 added/, 30000);
      await check(['VP-123'], 'retry sends only the 5 failed customers (finished ones are not re-sent), then the batch is 12 of 12 with 12 unique contacts', async () => {
        const retried = st.calls.slice(before); eq(retried.length, 1, 'retry requests'); eq([...retried[0].companies].sort(), failedNames, 'retried names'); assert(/12 of 12 added · 0 failed/.test(t2), t2);
        eq(st.contacts.length, 12, 'server contacts'); eq(new Set(st.contacts.map((c) => c.fields.company)).size, 12, 'unique');
      });
      await ctx.close();
    }
    { // retries are bounded
      const ctx = await newCtx(browser, 1500, 1000);
      const st = bulkState({ delay: 100, customers: bulkCustomers(12), failWhen: (call) => (call.companies.includes('Biz 07') ? 'Server busy' : null) }, false); st.pages.anaBulk0001 = pageRow('anaBulk0001', 'Ana bulk page');
      await installApi(ctx, st); const p = await newPage(ctx);
      await openEditor(p, 'Ana bulk page', 'Personal links'); await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(2000); const cp = p.locator('section[aria-label="Campaign preparation"]');
      await cp.locator('button', { hasText: 'Add 12 as contacts' }).click(); await waitText(p, /7 of 12 added · 5 failed/, 20000); await p.waitForTimeout(500);
      for (let i = 0; i < 2; i += 1) { await cp.locator('button', { hasText: /Retry failed/ }).click(); await p.waitForTimeout(1200); }
      await check(['VP-123'], 'retries are bounded: after 3 attempts the 5 items stay failed, no Retry button, the panel says they will not be retried automatically; finished items unchanged', async () => {
        const t = await cp.innerText(); assert(/5 items failed 3 times and will not be retried automatically\./.test(t), t.slice(0, 600)); assert(!(await cp.locator('button', { hasText: /Retry failed/ }).count()), 'retry button should be gone');
        assert(/7 of 12 added · 5 failed/.test(t), 'counts'); assert((await cp.locator('ul.text-red-400 li').first().innerText()).includes('attempt 3 of 3'), 'attempt label'); eq(st.contacts.length, 7, 'server contacts unchanged');
        eq(st.calls.length, 5, 'requests: 3 chunks + 2 retries');
      });
      await shot(p, 'ana-campaign-retry-exhausted-desktop', { fullPage: true });
      await ctx.close();
    }
    { // 205 customers -> bounded batch
      const ctx = await newCtx(browser, 1500, 1000); const st = newState({ stats: TOTALS, customers: bulkCustomers(205) }); st.pages.anaBulk0001 = pageRow('anaBulk0001', 'Ana bulk page');
      await installApi(ctx, st); const p = await newPage(ctx); await openEditor(p, 'Ana bulk page', 'Personal links'); await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(2500); const cp = p.locator('section[aria-label="Campaign preparation"]');
      await check(['VP-117', 'VP-121'], 'a batch is bounded: 205 customers offer "Add 200 as contacts" and say only the first 200 go in one batch', async () => {
        const t = await cp.innerText(); assert(/205 customers not yet contacts \(the first 200 per batch\)/.test(t), t.slice(0, 400)); assert(await cp.locator('button', { hasText: 'Add 200 as contacts' }).count(), 'button label');
        assert(/Batches hold up to 200 contacts/.test(t), 'limit stated');
      });
      await ctx.close();
    }
    for (const [tag, w, h] of VIEWS.slice(1)) {
      const ctx = await newCtx(browser, w, h); const st = bulkState({ delay: 300 }); await installApi(ctx, st); const p = await newPage(ctx);
      await openEditor(p, 'Ana bulk page', 'Personal links'); await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(1500); const cp = p.locator('section[aria-label="Campaign preparation"]');
      await cp.locator('button', { hasText: 'Add 12 as contacts' }).click(); await waitText(p, /12 of 12 added/, 30000); await p.waitForTimeout(1000);
      await check(['VP-121', 'VP-122'], `${tag}: batch progress / finished state has no horizontal overflow`, async () => { const bad = await overflowProblems(p, 'section[aria-label="Campaign preparation"]'); assert(!bad.length, bad.join(' | ')); });
      await shot(p, `ana-campaign-batch-done-${tag}`, { fullPage: true }); await ctx.close();
    }

    // ============================================================================ G. per-business video matching (component harness)
    for (const [tag, w, h] of VIEWS) {
      const ctx = await newCtx(browser, w, h);
      const videos = [{ id: 'vidAcme', url: 'https://videos.test/acme.mp4', businessKey: 'acmebakery', label: 'Acme video' }, { id: 'vidBeta', url: 'https://videos.test/beta.mp4', businessKey: 'betacafe', label: 'Beta video' }, { id: 'vidHttp', url: 'http://videos.test/insecure.mp4', businessKey: 'gammagym', label: 'Gamma insecure video' }, { id: 'vidOrphan', url: 'https://videos.test/orphan.mp4', businessKey: 'orphanco', label: 'Orphan video' }];
      const p = await newPage(ctx); const st = mkCampState({ contacts: [] }); st.contacts = [];
      [{ firstname: 'Maya', company: 'Acme Bakery' }, { firstname: 'Joe', company: 'Beta Cafe' }, { firstname: 'Sam', company: 'Gamma Gym' }].forEach((f) => st.contacts.push(contactRow(st, 'anaVid00001', f)));
      await installApi(ctx, st);
      await p.route('**/__e2e/setup**', (r) => json(r, { view: 'contacts', pageId: 'anaVid00001', videos }));
      await p.goto(`${BASE}/harness-e2e-analytics`, { waitUntil: 'domcontentloaded', timeout: 240000 }); await p.waitForSelector('section[aria-label="Campaign preparation"]', { timeout: 180000 }); await p.waitForTimeout(2000);
      const cp = p.locator('section[aria-label="Campaign preparation"]'); const sel = (n) => cp.locator(`select[aria-label="Video for ${n}"]`);
      if (tag === 'desktop') {
        await check(['VP-118'], 'videos are matched by business: Acme and Beta get their own, Gamma (insecure video) and unmatched stay on "No video"; nobody gets another business\'s video', async () => {
          eq(await sel('Acme Bakery').inputValue(), '', 'acme value'); assert(/Matched by company/.test(await sel('Acme Bakery').locator('option').first().innerText()), 'Acme matched');
          assert(/Matched by company/.test(await sel('Beta Cafe').locator('option').first().innerText()), 'Beta matched'); assert(/No video/.test(await sel('Gamma Gym').locator('option').first().innerText()), 'Gamma has no usable video');
        });
        await check(['VP-118', 'VP-120'], 'mismatch rejection: a video for a business with no contact and a video whose link is not https are listed as not assigned with a reason', async () => {
          const li = await cp.locator('ul[aria-label="Videos not assigned"] li').allInnerTexts(); assert(li.some((x) => /Orphan video: No contact for this video's business/.test(x)), JSON.stringify(li));
          assert(!li.some((x) => /Acme video|Beta video/.test(x)), 'matched videos must not be listed as rejected'); assert(/personal pages are complete/.test(await cp.innerText()), 'readiness shown');
          const miss = await tableRows(tableBy(cp, 'Missing items across contacts')); assert(miss.some((r) => r[0] === 'video'), `video should be listed as missing: ${JSON.stringify(miss)}`);
        });
        await check(['VP-118'], 'manual override: choosing another video for a contact is accepted, and an unusable (insecure) video chosen by hand is rejected with a reason', async () => {
          await sel('Gamma Gym').selectOption('vidBeta'); await p.waitForTimeout(400);
          const rowsAfter = await tableRows(tableBy(cp, 'Completeness for each contact')); const gamma = rowsAfter.find((r) => r[0].startsWith('Sam')); assert(gamma[1] === 'Complete' && !/\bvideo\b/.test(gamma[3]), `Gamma should be complete once a video is chosen: ${JSON.stringify(gamma)}`);
          await sel('Gamma Gym').selectOption('vidHttp'); await p.waitForTimeout(400);
          const li = await cp.locator('ul[aria-label="Videos not assigned"] li').allInnerTexts(); assert(li.some((x) => /Gamma Gym: (That video is not available|the video link is not secure \(https\))/.test(x)), JSON.stringify(li));
        });
        await check(['VP-118', 'VP-124'], 'matched videos are not written into the exported links (export columns stay firstname,lastname,company,link,status)', async () => {
          await sel('Gamma Gym').selectOption(''); const btn = cp.locator('button', { hasText: /Export \d+ approved link/ });
          if (await btn.isDisabled()) return;   // nothing ready: nothing to export
          const d = await download(p, 'button:has-text("approved link")'); eq(parseCsv(d.text)[0], ['firstname', 'lastname', 'company', 'link', 'status'], 'header');
        });
      }
      await check(['VP-118'], `${tag}: video matching section has no horizontal overflow`, async () => { const bad = await overflowProblems(p, 'section[aria-label="Campaign preparation"]'); assert(!bad.length, bad.join(' | ')); });
      await shot(p, `ana-campaign-videos-${tag}`, { fullPage: true });
      await ctx.close();
    }

    // ============================================================================ H. public page: what the server really records
    {
      const events = async () => (await (await fetch(`${FAKE}/__state`)).json());
      const ctx = await newCtx(browser, 1500, 1000); const p = await newPage(ctx);
      await p.route('https://cdn.test/**', (r) => (fs.existsSync(CLIP) ? r.fulfill({ status: 200, contentType: 'video/webm', body: fs.readFileSync(CLIP) }) : r.abort()));
      const heatBodies = []; p.on('request', (r) => { if (/\/anaPub0001\/heat$/.test(r.url()) && r.method() === 'POST') { try { heatBodies.push(JSON.parse(r.postData())); } catch { /* ignore */ } } });
      const before = (await events()).events.filter((e) => e.p_page_id === 'anaPub0001').length;
      await p.goto(`${BASE}/p/anaPub0001`, { waitUntil: 'domcontentloaded', timeout: 240000 }); await p.waitForSelector('video', { timeout: 120000 }); await p.waitForTimeout(2500);
      await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); });
      await p.waitForFunction(() => { const v = document.querySelector('video'); return v.ended || v.currentTime > 3.5; }, null, { timeout: 30000 }).catch(() => {}); await p.waitForTimeout(2500);
      await p.mouse.click(300, 400); await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(800); await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await p.waitForTimeout(1500);
      const mine = (await events()).events.filter((e) => e.p_page_id === 'anaPub0001'); const kinds = mine.map((e) => e.p_kind);
      await check(['VP-092'], 'public page records play, progress milestones and completion when the video is really played', async () => {
        for (const k of ['view', 'play', 'progress_25', 'progress_50', 'progress_75', 'complete']) assert(kinds.includes(k), `missing ${k}; recorded ${JSON.stringify(kinds)}`);
        assert(kinds.includes('view'), 'a view'); assert(mine.length > before, 'events recorded');
      });
      await check(['VP-091', 'VP-092', 'VP-093'], 'honesty: the server stores only aggregate event kinds (no session id, clip id or watched seconds), so per-visitor reports cannot yet be fed', async () => {
        const keys = new Set(mine.flatMap((e) => Object.keys(e))); assert(![...keys].some((k) => /^p_(session|clip|from|to|seconds|device|source|variant)/i.test(k)), `unexpected detail keys: ${[...keys].join(',')}`);
        assert(!kinds.some((k) => /^(watch|seek|form_start|scroll_\d+|ab_exposure|cue_shown|booking)/.test(k)), 'detail kinds recorded?');
      });
      await check(['VP-097', 'VP-098', 'VP-099'], 'desktop heat samples carry only coordinates (0-1000), depth steps and seconds plus the device class; no text, element names or values', async () => {
        const ev = heatBodies.flatMap((b) => b.events || []); assert(ev.length > 0, 'no heat samples sent'); assert(ev.every((e) => e.vp === 'desktop'), `vp: ${JSON.stringify([...new Set(ev.map((e) => e.vp))])}`);
        const click = ev.find((e) => e.t === 'click'); assert(click && Number.isInteger(click.x) && click.x >= 0 && click.x <= 1000 && Number.isInteger(click.y), JSON.stringify(click));
        assert(ev.every((e) => Object.keys(e).every((k) => ['t', 'x', 'y', 'd', 's', 'vp'].includes(k))), `extra keys: ${JSON.stringify(ev.find((e) => Object.keys(e).some((k) => !['t', 'x', 'y', 'd', 's', 'vp'].includes(k))))}`);
        assert(ev.some((e) => e.t === 'scroll' && e.d % 10 === 0 && e.d >= 10), 'scroll depth step'); assert(ev.some((e) => e.t === 'watch' && Number.isInteger(e.s)), 'watched seconds');
      });
      await check(['VP-095'], 'a lead the server rejects (invalid email, empty form) records no lead row and no lead event', async () => {
        const s0 = await events(); const l0 = s0.leads.filter((l) => l.page_id === 'anaPub0001').length; const e0 = s0.events.filter((e) => e.p_page_id === 'anaPub0001' && e.p_kind === 'lead').length;
        const r = await p.evaluate(async () => [await fetch('/api/landing-pages/anaPub0001/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: { email: 'not-an-email' } }) }).then((x) => x.status), await fetch('/api/landing-pages/anaPub0001/lead', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ data: {} }) }).then((x) => x.status)]);
        assert(r[0] === 400 && r[1] === 400, `statuses ${r}`); await p.waitForTimeout(800); const s1 = await events();
        eq(s1.leads.filter((l) => l.page_id === 'anaPub0001').length, l0, 'lead rows'); eq(s1.events.filter((e) => e.p_page_id === 'anaPub0001' && e.p_kind === 'lead').length, e0, 'lead events');
      });
      await check(['VP-095', 'VP-102'], 'a lead the server accepts records exactly one lead row and one lead event', async () => {
        const s0 = await events(); const l0 = s0.leads.filter((l) => l.page_id === 'anaPub0001').length; const e0 = s0.events.filter((e) => e.p_page_id === 'anaPub0001' && e.p_kind === 'lead').length;
        const form = p.locator('form').first(); await form.scrollIntoViewIfNeeded().catch(() => {}); await form.locator('input[name="name"], input[type=text]').first().fill('Ana Lead').catch(() => {}); await form.locator('input[type=email]').first().fill('ana.lead@example.com'); await form.locator('button[type=submit]').first().click(); await p.waitForTimeout(3000);
        const s1 = await events(); eq(s1.leads.filter((l) => l.page_id === 'anaPub0001').length, l0 + 1, 'lead rows'); eq(s1.events.filter((e) => e.p_page_id === 'anaPub0001' && e.p_kind === 'lead').length, e0 + 1, 'lead events');
      });
      await ctx.close();
      const mctx = await newCtx(browser, 390, 844); const mp = await newPage(mctx); const mb = [];
      mp.on('request', (r) => { if (/\/anaPub0001\/heat$/.test(r.url()) && r.method() === 'POST') { try { mb.push(JSON.parse(r.postData())); } catch { /* ignore */ } } });
      await mp.goto(`${BASE}/p/anaPub0001`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await mp.waitForSelector('.pk-page'); await mp.waitForTimeout(2500); await mp.mouse.click(100, 300); await mp.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await mp.waitForTimeout(1500);
      await check(['VP-099'], 'phone-width visits are classed "mobile" in the heat samples (layout-specific reports)', async () => { const ev = mb.flatMap((b) => b.events || []); assert(ev.length && ev.every((e) => e.vp === 'mobile'), JSON.stringify(ev).slice(0, 200)); });
      await check(['VP-097'], 'mobile public page has no horizontal overflow (the page the heat map is drawn on)', async () => { eq(await mp.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) <= 0, true, 'overflow'); });
      await shot(mp, 'ana-public-page-mobile', { fullPage: false }); await mctx.close();
    }

    // ============================================================================ I. access control
    {
      const ctx = await newCtx(browser, 1500, 1000); const p = await newPage(ctx);
      await p.goto(`${BASE}/p/anaPub0001`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await p.waitForSelector('.pk-page');
      await check(['VP-101', 'VP-091'], 'owner-only data is refused to a signed-out browser: stats, per-contact stats, contacts, leads and heat all return 401', async () => {
        const r = await p.evaluate(async () => { const out = {}; for (const s of ['stats', 'contacts/stats', 'contacts', 'leads', 'heat?days=30&viewport=all']) { const x = await fetch(`/api/landing-pages/anaHeat001/${s}`); out[s] = x.status; } return out; });
        assert(Object.values(r).every((s) => s === 401), JSON.stringify(r));
      });
      await ctx.close();
    }
  } finally {
    await browser.close();
    if (!process.env.KEEP_HARNESS) fs.rmSync(harnessDir, { recursive: true, force: true });
  }

  // ------------------------------------------------------------------------------------------------ what cannot be browser-tested
  notTestable('VP-091', '[Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot observe with mocked rows.] The server does not record visit sessions: landing_page_record_event stores only a kind and an optional contact (verified above on a real page load). Views vs eligible sessions and de-duplication are therefore asserted on the real UI with mocked event rows; the live collection path cannot be exercised.');
  notTestable('VP-092', '[Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot observe with mocked rows.] (part) Clip ids, session ids and watched intervals are not collected by the server yet, so a real viewing cannot produce them; the real play/progress/complete events are tested above and retention/seek/replay is tested from mocked rows.');
  notTestable('VP-093', '[Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot observe with mocked rows.] (part) Same reason as VP-092: no watch-interval events exist server-side, only the heat "watch second" samples (tested as the Video watched heat map). The retention chart is tested with mocked rows.');
  notTestable('VP-094', '[Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot observe with mocked rows.] (part) Stable CTA ids and page revisions are not sent by the public page (it records a bare cta_click), so per-button reports are only testable with mocked rows.');
  notTestable('VP-095', '[Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot observe with mocked rows.] (part) Per-form detail needs form events that are not collected; the server-side rule "no lead event without an accepted submission" is tested against the real routes.');
  notTestable('VP-096', '[Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot observe with mocked rows.] form_start events are not collected by the public page and the server has no table for them; only the counts-only report and its privacy note are testable with mocked rows. "Unsubmitted values are never logged" cannot be shown end to end.');
  notTestable('VP-097', '(part) "Version-aware overlay" is not implemented in HeatPanel (no page revision is requested or shown); the 40x40 cells, viewport/range filters, privacy threshold wording and iframe overlay are tested. The 3-visitor threshold itself is enforced in SQL (page_heat_*_for), not reachable through the stand-in Supabase.');
  notTestable('VP-098', '[Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot observe with mocked rows.] (part) scroll_25/50/75/100 analytics events are not sent by the public page; real scroll tracking exists only as heat samples (tested: depth steps of 10, no content). The analytics scroll table is tested with mocked rows.');
  notTestable('VP-099', '[Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot observe with mocked rows.] (part) The public page does not send a device on view events; only the heat samples carry a viewport class (tested for desktop and phone). The device table is tested with mocked rows.');
  notTestable('VP-100', '[Update: a collector, the landing_page_interactions table and the /interactions route now exist (see features-events.cjs); the rest of this note is what this spec still cannot observe with mocked rows.] No collector sends a traffic source and nothing sanitises attribution on the view event, so allow-listing and private-query-string stripping cannot be observed. Only the display of sources, with "Direct or unknown", is tested with mocked rows.');
  notTestable('VP-101', '(part) Consent and retention rules are not part of the product yet and cannot be tested; per-contact activity (Personal links tab, heat table) and refusal to a signed-out browser are tested. Refusal for a signed-in non-owner needs real Clerk sessions.');
  notTestable('VP-103', '(part) Setting up arms and assigning visitors on the live page is not built (reporting only), so stable random assignment and ab_exposure recording cannot be exercised in a browser.');
  notTestable('VP-104', '(part) Rules are tested from totals and from mocked events; the "evidence" object each rule carries is not rendered, only the numbers inside the sentence.');
  notTestable('VP-115', '(part) There is no "spreadsheet of businesses" importer or Business Finder feed in this tab; CSV contacts import and the saved-customers source are tested. Cross-owner isolation is enforced by Clerk + RLS and cannot be shown with the stand-in backend.');
  notTestable('VP-116', '(part) Cached public profiles and approved private profiles are not wired into the tab: profiles come only from each saved customer\'s own record. "Cache scope" cannot be tested; the no-borrowing and no-discovery-request behaviour is.');
  notTestable('VP-117', '(part) Per-contact page variants are computed in memory only; nothing stores them (no variant is written to the contacts), so preparation can be checked as a readiness report, bounded batches and no publishing, not as stored patches.');
  notTestable('VP-118', '(part) PageEditor does not pass `videos` to ContactsTab, so the video section is invisible in the real editor; it is tested only through the component harness. Matches are also not stored or exported.');
  notTestable('VP-122', '(part) Scale-to-zero/restart of a server job and ownership of a durable job are not applicable: the checkpoint lives in this browser\'s localStorage (reload and closed-tab cases are tested; another browser or device cannot resume).');

  fs.writeFileSync(path.join(OUT, 'results-analytics.json'), JSON.stringify(results, null, 2));
  const ok = results.checks.filter((c) => c.ok).length; console.log(`\n${ok}/${results.checks.length} checks passed`);
  const wanted = []; for (let i = 91; i <= 104; i += 1) wanted.push(`VP-${String(i).padStart(3, '0')}`); for (let i = 115; i <= 124; i += 1) wanted.push(`VP-${i}`);
  const covered = new Set([...results.checks.flatMap((c) => c.vp), ...results.notTestable.map((n) => n.vp)]); const missing = wanted.filter((v) => !covered.has(v)); if (missing.length) console.log('NOT COVERED:', missing.join(', '));
  process.exit(ok === results.checks.length ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
