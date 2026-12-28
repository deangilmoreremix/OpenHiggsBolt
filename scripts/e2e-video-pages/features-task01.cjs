// Browser checks for Video Pages VP-001 (Find My Business), VP-002 (Deep Website Discovery), VP-003 (Complete Business Profile).
//   E2E_OUT=<dir> PORT=3601 FAKE_PORT=54701 node scripts/e2e-video-pages/features-task01.cjs   (dev server + stand-in Supabase must be running)
//
// HONEST LABELS
//  * The discovery worker is a STAND-IN: /api/personalization/discover-assets (POST), /status and /cancel are answered by a small stateful
//    job simulator in THIS file (jobs, progress counters, partial pictures, cancel -> the job becomes cancelled). It records every call, so
//    the specs assert on what the real UI sent (body, limits, job id, the cancel call) and on what the stand-in job ended up as.
//    NO live Beam worker, NO live site and NO paid AI is used. What is tested is the real browser code; live crawl quality is not.
//  * /api/landing-pages is a stand-in route in front of the REAL data layer (src/lib/landingPages/server/pages.js, real sanitizers) over an
//    in-memory table. Clerk is signed out, so the owner-scoped IndexedDB recovery runs in a harness with a fixed owner id
//    (harness-task01.tsx: the real hook, status panel and banner); RLS and sign-in are not exercised.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const PORT = process.env.PORT || '3601';
const BASE = process.env.BASE || `http://localhost:${PORT}`; const OUT = process.env.E2E_OUT || require('node:os').tmpdir();
fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); };
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) }).catch(() => {});   // a request the page already abandoned (cancel, switch) cannot be answered: that is fine
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="400" height="300"><rect width="400" height="300" fill="${c}"/></svg>`;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const until = async (fn, ms = 20000, step = 150) => { const t = Date.now(); while (Date.now() - t < ms) { try { if (await fn()) return true; } catch { /* keep waiting */ } await sleep(step); } return false; };
const MARK_A = 'ALPHAMARK' + Date.now(); const MARK_B = 'BETAMARK' + Date.now();

// ------------------------------------------------------------------ two stand-in businesses
const biz = (host, mark, extra = {}) => ({
  name: `${extra.name || host} ${mark}`, tagline: `Tagline of ${host}`, description: `We are ${host}.`, industry: 'restaurant',
  phone: { value: extra.phone || '+1 555 010 2030', source_url: `https://${host}/contact`, method: 'json-ld', confidence: 0.9 },
  email: { value: `hello@${host}`, source_url: `https://${host}/contact`, method: 'json-ld', confidence: 0.9 },
  address: `12 Market Street ${mark}`,
  products: [{ name: `Product of ${host}`, description: 'A product', price: '24.00' }],
  services: extra.noServices ? [] : [{ name: `Catering ${mark}`, description: 'Events' }],
  testimonials: [{ quote: `${mark} loved it`, by: 'Maya' }],
  ...(extra.profile || {}),
});
const assetsFor = (host, n) => Array.from({ length: n }, (_, i) => ({ url: `https://img.disc.test/${host.split('.')[0]}-${i}.jpg`, category: i === 0 ? 'logo' : 'product', isSiteLogo: i === 0, altText: `${host} picture ${i}` }));
const BUSINESSES = { 'disc-bistro.test': { mark: MARK_A, build: (o) => biz('disc-bistro.test', MARK_A, o) }, 'north-garage.test': { mark: MARK_B, build: (o) => biz('north-garage.test', MARK_B, o) } };
const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };

// ------------------------------------------------------------------ the stand-in worker (jobs, progress, cancel)
function newStandIn() {
  const W = { disc: [], status: [], cancels: [], jobs: {}, n: 0, cursor: 0, plan: null, edits: {}, startGate: null, failStart: null, failStatus: null };
  // steps of a normal job: [pagesDone, assets]; the last step is the complete answer. W.cursor (set by the test) is the step the NEXT status call returns.
  W.steps = [[2, 3], [7, 8], [12, 10]];
  W.profileFor = (site) => { const h = hostOf(site); const b = BUSINESSES[h]; return b ? b.build(W.edits[h] || {}) : { name: 'Other Co' }; };
  W.runningAnswer = (job, i) => { const [pages, assets] = W.steps[Math.min(i, W.steps.length - 1)]; return { id: job.id, status: 'running', websiteUrl: job.site, telemetry: { pagesCompleted: pages, pagesDiscovered: Math.max(pages + 4, 10) }, pagesCrawled: pages, partialAssets: assetsFor(hostOf(job.site), assets) }; };
  W.completeAnswer = (job) => { const [pages, assets] = W.steps[W.steps.length - 1]; return { id: job.id, status: 'complete', websiteUrl: job.site, pagesCrawled: pages, telemetry: { pagesCompleted: pages }, result: { discoveredAssets: assetsFor(hostOf(job.site), assets), business_profile: W.profileFor(job.site) } }; };
  return W;
}

// ------------------------------------------------------------------ the real data layer over an in-memory table (as features-profile-persist.cjs)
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
    const api = { select: () => api, order: () => api, limit: () => api, insert: (x) => { op = 'insert'; payload = x; return api; }, update: (x) => { op = 'update'; payload = x; return api; }, eq: (k, v) => { filters.push([k, v]); return api; }, single: () => { single = true; return Promise.resolve(run()); }, maybeSingle: () => { maybe = true; return Promise.resolve(run()); }, then: (res, rej) => Promise.resolve(run()).then(res, rej) };
    return api;
  };
  return { tables, from: builder, rpc: async () => ({ data: null, error: null }) };
}
const USER = 'user_x';
const VIEWS = { desktop: [1280, 900], mobile: [390, 844] };

async function open(browser, db, srv, W, { tag = 'desktop', tall = 0 } = {}) {
  const [w, h] = VIEWS[tag];
  const ctx = await browser.newContext({ viewport: { width: w, height: tall || h } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const p = await ctx.newPage();
  const S = { errs: [], patches: [], creates: [] };
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) S.errs.push(String(e).slice(0, 200)); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|insecure\.test/, (r) => r.abort());
  await p.route(/img\.disc\.test/, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#c0392b') }));
  await p.route('**/api/assets/library**', (r) => json(r, { assets: new URL(r.request().url()).searchParams.get('kind') === 'video' ? [{ id: 'a1', kind: 'video', name: 'Launch video', url: 'https://cdn.test/launch.mp4' }] : [] }));
  // --- stand-in worker
  await p.route('**/api/personalization/discover-assets/cancel', async (r) => {
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* keep */ }
    W.cancels.push(body.jobId); const job = W.jobs[body.jobId];
    if (!job) return json(r, { error: 'Job not found' }, 404);
    if (job.state === 'complete') return json(r, W.completeAnswer(job));
    job.state = 'cancelled'; const a = W.runningAnswer(job, W.cursor);
    return json(r, { id: job.id, status: 'error', errorCode: 'CANCELLED', errorMessage: 'Cancelled by the user', telemetry: a.telemetry, pagesCrawled: a.pagesCrawled, result: { discoveredAssets: a.partialAssets } });
  });
  await p.route('**/api/personalization/discover-assets/status**', async (r) => {
    const id = new URL(r.request().url()).searchParams.get('jobId'); W.status.push(id); const job = W.jobs[id];
    if (W.failStatus) return json(r, { error: 'The worker restarted' }, W.failStatus);
    if (!job) return json(r, { error: 'Job not found' }, 404);
    if (job.state === 'cancelled') { const a = W.runningAnswer(job, W.cursor); return json(r, { id, status: 'error', errorCode: 'CANCELLED', telemetry: a.telemetry, result: { discoveredAssets: a.partialAssets } }); }
    if (job.failAt !== undefined && W.cursor >= job.failAt) { job.state = 'error'; const a = W.runningAnswer(job, Math.max(0, job.failAt - 1)); return json(r, { id, status: 'error', errorCode: 'BEAM_ERROR', errorMessage: 'Deep discovery failed', telemetry: a.telemetry, result: { discoveredAssets: job.salvage ? a.partialAssets : [] } }); }
    if (W.cursor >= W.steps.length - 1 && job.state !== 'cancelled') { job.state = 'complete'; return json(r, W.completeAnswer(job)); }
    return json(r, W.runningAnswer(job, W.cursor));
  });
  await p.route('**/api/personalization/discover-assets', async (r) => {
    if (r.request().method() !== 'POST') return r.fallback();
    let body = {}; try { body = JSON.parse(r.request().postData() || '{}'); } catch { /* keep */ }
    W.disc.push(body); const n = W.disc.length;
    if (W.startGate) { const g = W.startGate; W.startGate = null; await g; }
    if (W.failStart) return json(r, { error: W.failStart.message || 'The discovery worker is not reachable' }, W.failStart.status || 502);
    if (W.plan === 'instant') { const job = { id: `inst-${n}`, site: body.websiteUrl, state: 'complete' }; W.jobs[job.id] = job; return json(r, { ...W.completeAnswer(job), jobId: job.id, cached: false, ok: true }, 200); }
    const job = { id: `job-${++W.n}`, site: body.websiteUrl, state: 'running', body, ...(W.nextJob || {}) }; W.nextJob = null; W.jobs[job.id] = job;
    return json(r, { ok: true, cached: false, status: 'pending', jobId: job.id, discoveredAssets: [], pagesCrawled: 0 }, 202);
  });
  // --- the real data layer
  const fail = (r, e) => json(r, { error: e.message, code: e.code }, e.status || 500);
  await p.route('**/api/landing-pages', async (r) => { try { if (r.request().method() === 'GET') return json(r, { pages: await srv.listPages(db, USER) }); const body = JSON.parse(r.request().postData() || '{}'); S.creates.push(body); return json(r, { page: await srv.createPage(db, USER, body) }); } catch (e) { return fail(r, e); } });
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
async function openSite(p) {
  await p.click('text=New page'); await p.waitForSelector('text=Create from website', { timeout: 200000 }); await p.waitForTimeout(1200);
  await p.click('button:has-text("Launch video")'); await p.waitForSelector('[data-picked-media]', { timeout: 15000 });
  await p.click('button:has-text("Create from website")'); await p.waitForSelector('[data-from-website]', { timeout: 15000 });
}
const siteInput = (p) => p.locator('[data-from-website] input[inputmode=url]');
const st = (p) => p.locator('[data-discovery-status]');
const phase = async (p) => (await st(p).getAttribute('data-discovery-phase').catch(() => null)) || '';
const attr = async (p, a) => (await st(p).getAttribute(a).catch(() => null)) || '';
async function startRead(p, url, mode) {
  if (mode) await p.locator(`[data-mode="${mode}"] input`).check();
  await siteInput(p).fill(url); await p.click('button:has-text("Read my website")');
}
const field = (p, k) => p.locator(`#bp-field-${k}`);
const shot = async (p, name) => { await p.waitForTimeout(400); await p.screenshot({ path: path.join(OUT, `task01-${name}.png`) }); };
const overflow = (p) => p.evaluate(() => { const d = document.documentElement.scrollWidth - window.innerWidth; const m = document.querySelector('[data-from-website]'); return Math.max(d, m ? m.scrollWidth - m.clientWidth : 0); });
async function closeModal(p) { await p.click('button[aria-label="Close"]'); await p.waitForTimeout(500); }

// ======================================================================================================
(async () => {
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const lib = await import(path.join(__dirname, '../../src/lib/landingPages/enhance/discoveryModes.js'));
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
  const db = fakeDb();
  const run = async (vps, name, fn) => { if (ONLY.length && !ONLY.includes(name.split(' ')[0])) return; try { await fn(); } catch (e) { check(vps, `${name}: scenario completed`, false, String(e && e.stack || e).split('\n').slice(0, 4).join(' | ')); } };

  // ---------------------------------------------------------------- A. valid site: Deep read with real progress, partial results, completion, edit and handoff (desktop 1280)
  await run(['VP-001', 'VP-002', 'VP-003'], 'A deep', async () => {
    const W = newStandIn(); const { ctx, p, S } = await open(browser, db, srv, W, { tall: 1700 });
    await studio(p); await openSite(p);
    check('VP-002', 'the three modes are offered with their real budgets and Deep is the default', (await p.locator('[data-mode="deep"] input').isChecked()) && /Up to 4 pages, 40 pictures/.test(await p.locator('[data-mode="quick"]').innerText()) && /Up to 15 pages, 100 pictures/.test(await p.locator('[data-mode="deep"]').innerText()) && /Up to 30 pages, 200 pictures/.test(await p.locator('[data-mode="complete_profile"]').innerText()));
    await shot(p, 'modes-desktop');
    W.cursor = 0;
    await startRead(p, 'disc-bistro.test');
    check('VP-001', 'Start sends one request with only the address and the clamped Deep budget', await until(() => W.disc.length === 1) && JSON.stringify(W.disc[0]) === JSON.stringify({ websiteUrl: 'https://disc-bistro.test', depth: 'complete_profile', maxPages: 15, maxAssets: 100 }), JSON.stringify(W.disc));
    check('VP-002', 'the sent budget never exceeds the server limits', W.disc[0].maxPages <= lib.DISCOVERY_SERVER_LIMITS.maxPages && W.disc[0].maxAssets <= lib.DISCOVERY_SERVER_LIMITS.maxAssets);
    const gotPartial = await until(async () => (await phase(p)) === 'partial' && (await attr(p, 'data-pages-done')) === '2' && (await attr(p, 'data-assets-found')) === '3', 20000);
    const t1 = await st(p).innerText();
    check('VP-002', 'real progress from the status values: phase "partial", pages read 2 of up to 15, pictures found 3 (no timers)', gotPartial && /Pages read: 2 of up to 15/.test(t1) && /Pictures found: 3/.test(t1), t1);
    check('VP-002', 'partial results are already reviewable while the read continues, and Cancel is offered', (await p.locator('[data-business-profile-review] [data-asset]').count()) === 3 && (await st(p).locator('button:has-text("Cancel")').count()) === 1);
    await shot(p, 'deep-partial-desktop');
    W.cursor = 1;
    check('VP-002', 'counters follow the server: 7 pages, 8 pictures', await until(async () => (await attr(p, 'data-pages-done')) === '7' && (await attr(p, 'data-assets-found')) === '8', 15000), await st(p).innerText());
    W.cursor = 2;
    const done = await until(async () => (await phase(p)) === 'completed', 15000);
    check(['VP-001', 'VP-002'], 'the read completes: Finished, with the final counters (12 pages, 10 pictures), and it is labelled complete', done && (await attr(p, 'data-result-kind')) === 'complete' && /Pages read: 12\. Pictures found: 10/.test(await st(p).innerText()), await st(p).innerText());
    const polls = W.status.length; await sleep(5000);
    check('VP-002', 'polling stops once the job is complete', W.status.length === polls, `${polls} -> ${W.status.length}`);
    check('VP-001', 'results are editable fields filled from the read (name, tagline, phone, address, email, description, industry)', (await field(p, 'name').inputValue()) === `disc-bistro.test ${MARK_A}` && (await field(p, 'phone').inputValue()) === '+1 555 010 2030' && (await field(p, 'address').inputValue()) === `12 Market Street ${MARK_A}` && !!(await field(p, 'email').inputValue()) && !!(await field(p, 'industry').inputValue()), '');
    // edit + approve + continue with the approved profile
    await field(p, 'name').fill(`Bistro EDITED ${MARK_A}`); await field(p, 'name').blur();
    await p.locator('input[aria-label="Use business name"]').check(); await p.locator('input[aria-label="Use phone"]').check();
    await p.locator('[data-add-item="service"] input').fill(`Wine pairing ${MARK_A}`); await p.locator('[data-add-item="service"] button:has-text("Add")').click();
    check('VP-003', 'a service the site did not list can be typed in, and it starts approved', (await p.locator(`input[value="Wine pairing ${MARK_A}"]`).count()) === 1 && (await p.locator('input[aria-label="Use Wine pairing ' + MARK_A + '"]').isChecked()));
    await shot(p, 'deep-complete-desktop');
    const ov = await overflow(p); check('VP-001', 'no horizontal overflow at 1280', ov <= 1, String(ov));
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]', { timeout: 30000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-create-page]:not([disabled])', { timeout: 30000 }); await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 90000 }); await p.waitForTimeout(2500);
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 30000 });
    const row = db.tables.landing_pages[0]; const sp = row && row.config && row.config.businessProfile;
    check(['VP-003', 'VP-001'], 'handoff: the approved profile goes into the new page (config.businessProfile) with the edited name, the typed service, the Deep scope and the job it came from', !!sp && sp.business.name.value === `Bistro EDITED ${MARK_A}` && sp.manual && sp.manual['business.name'] === true && sp.services.some((s) => s.name === `Wine pairing ${MARK_A}` && s.approved) && sp.scope === 'deep' && /^job-/.test(sp.jobId || '') && sp.website === 'https://disc-bistro.test', JSON.stringify(sp && { scope: sp.scope, jobId: sp.jobId, manual: sp.manual }));
    check('VP-003', 'only approved items are approved: the phone is, the unticked email is not', sp && sp.approvedFields.includes('business.phone') && !sp.approvedFields.includes('business.email') && sp.business.email && sp.business.email.value.includes('hello@'), JSON.stringify(sp && sp.approvedFields));
    check('VP-003', 'provenance is kept: the phone carries its source page and method, the read has a time', sp && /disc-bistro\.test\/contact/.test(sp.business.phone.sourceUrl) && sp.business.phone.method === 'structured-data' && !!sp.business.phone.observedAt && !!sp.discoveredAt, JSON.stringify(sp && sp.business.phone));
    db.tables.landing_pages[0].title = 'Page A';
    check('VP-001', 'no page errors in the Deep scenario', S.errs.length === 0, S.errs.join(' | '));
    await ctx.close();
  });

  // ---------------------------------------------------------------- B. invalid addresses: refused with a message, nothing sent
  await run(['VP-001'], 'B invalid', async () => {
    const W = newStandIn(); const { ctx, p } = await open(browser, db, srv, W, { tall: 1400 });
    await studio(p); await openSite(p);
    const bad = [['not a site', /web address|full address|valid/i], ['localhost', /full address|not a public/i], ['http://192.168.1.5/admin', /not a public website/i], ['ftp://files.example.com', /normal web address/i], ['javascript:alert(1)', /normal web address/i], ['https://user:pw@example.com', /username or password/i], ['http://127.0.0.1:8080', /not a public website|standard web/i], ['http://169.254.169.254/latest', /not a public website/i], ['https://example.com:8443', /standard web address/i]];
    const seen = []; let all = true;
    for (const [v, re] of bad) { await siteInput(p).fill(v); await p.click('button:has-text("Read my website")'); await p.waitForTimeout(250); const txt = await p.locator('[role=dialog]').innerText(); const ok = re.test(txt) && !(await st(p).count()); seen.push(`${v}=>${ok}`); if (!ok) all = false; }
    check('VP-001', 'invalid addresses (text, localhost, private IP, ftp, javascript:, credentials, loopback port, cloud metadata, odd port) show a message, start nothing and send nothing', all && W.disc.length === 0, `${seen.join('; ')} calls=${W.disc.length}`);
    await shot(p, 'invalid-url-desktop');
    await siteInput(p).fill('HTTP://WWW.Disc-Bistro.TEST/?utm_source=x#top'); await p.click('button:has-text("Read my website")'); await until(() => W.disc.length === 1, 15000);
    check('VP-001', 'an http address with www, capitals, a query and a fragment is normalised to one https identity before it is sent', W.disc.length === 1 && W.disc[0].websiteUrl === 'https://www.disc-bistro.test', JSON.stringify(W.disc));
    await ctx.close();
  });

  // ---------------------------------------------------------------- C. the three modes send their own budgets
  await run(['VP-002'], 'C modes', async () => {
    const W = newStandIn(); W.plan = 'instant'; const { ctx, p } = await open(browser, db, srv, W, { tall: 1400 });
    await studio(p); await openSite(p);
    const bodies = {};
    for (const m of ['quick', 'deep', 'complete_profile']) {
      if (m !== 'quick') { await p.click('[data-other-site]').catch(async () => { await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]'); }); await p.waitForSelector('[data-from-website] input[inputmode=url]'); }
      await startRead(p, 'disc-bistro.test', m); await until(() => W.disc.length > Object.keys(bodies).length, 15000); bodies[m] = W.disc[W.disc.length - 1];
      await until(async () => (await phase(p)) === 'completed', 15000);
    }
    check('VP-002', 'Quick sends 4/40, Deep 15/100, Complete 30/200 (each inside the limits, all with the one depth that returns business facts)', JSON.stringify(bodies) === JSON.stringify({ quick: { websiteUrl: 'https://disc-bistro.test', depth: 'complete_profile', maxPages: 4, maxAssets: 40 }, deep: { websiteUrl: 'https://disc-bistro.test', depth: 'complete_profile', maxPages: 15, maxAssets: 100 }, complete_profile: { websiteUrl: 'https://disc-bistro.test', depth: 'complete_profile', maxPages: 30, maxAssets: 200 } }), JSON.stringify(bodies));
    check('VP-002', 'a deeper request is not answered from a shallower saved read (3 requests for 3 modes)', W.disc.length === 3, String(W.disc.length));
    await ctx.close();
  });

  // ---------------------------------------------------------------- D. cancel: browser abort + server call + real result; then retry
  await run(['VP-002'], 'D cancel', async () => {
    const W = newStandIn(); const { ctx, p, S } = await open(browser, db, srv, W, { tall: 1700 });
    await studio(p); await openSite(p);
    W.cursor = 1; await startRead(p, 'disc-bistro.test', 'deep');
    await until(async () => (await attr(p, 'data-pages-done')) === '7', 25000);
    const jobId = Object.keys(W.jobs)[0]; const aborts = []; p.on('requestfailed', (rq) => { if (/discover-assets\/status/.test(rq.url())) aborts.push(rq.failure() && rq.failure().errorText); });
    await st(p).locator('button:has-text("Cancel")').click();
    check('VP-002', 'Cancel calls the authorised server cancel endpoint with the job id, and the stand-in job is cancelled', await until(() => W.cancels.length === 1) && W.cancels[0] === jobId && W.jobs[jobId].state === 'cancelled', JSON.stringify([W.cancels, W.jobs[jobId] && W.jobs[jobId].state]));
    check('VP-002', 'the real result is shown: Stopped, 7 pages read, 8 pictures kept, labelled Partial (Quick), never "Finished"', await until(async () => (await phase(p)) === 'canceled', 15000) && (await attr(p, 'data-result-kind')) === 'partial' && /Partial result \(Quick\)/.test(await st(p).innerText()) && /Pages read: 7\. Pictures found: 8/.test(await st(p).innerText()) && !/Finished/.test(await st(p).innerText()), await st(p).innerText());
    const polls = W.status.length; await sleep(4500);
    check('VP-002', 'polling stopped for good after Cancel', W.status.length === polls, `${polls} -> ${W.status.length}`);
    check('VP-002', 'the partial pictures stay reviewable after a stop', (await p.locator('[data-business-profile-review] [data-asset]').count()) === 8);
    await shot(p, 'cancelled-desktop');
    // retry
    W.cursor = 2; const n0 = W.disc.length;
    await st(p).locator('[data-retry]').click();
    check('VP-002', 'Read again starts a new request for the same site and mode', await until(() => W.disc.length === n0 + 1) && W.disc[n0].websiteUrl === 'https://disc-bistro.test' && W.disc[n0].maxPages === 15);
    check('VP-002', 'and the second read completes (complete label, 12 pages)', await until(async () => (await phase(p)) === 'completed', 25000) && (await attr(p, 'data-result-kind')) === 'complete' && (await attr(p, 'data-pages-done')) === '12');
    check('VP-002', 'no page errors around cancel and retry', S.errs.length === 0, S.errs.join(' | '));
    await ctx.close();
  });

  // ---------------------------------------------------------------- E. Quick succeeds, Deep fails: Quick is kept, labelled partial, never complete; then retry works
  await run(['VP-002'], 'E partial', async () => {
    const W = newStandIn(); W.plan = 'instant'; const { ctx, p } = await open(browser, db, srv, W, { tall: 1700 });
    await studio(p); await openSite(p);
    await startRead(p, 'disc-bistro.test', 'quick'); await until(async () => (await phase(p)) === 'completed', 20000);
    await p.locator('[data-read-again] summary').click(); await p.locator('[data-mode="deep"] input').check();
    W.plan = null; W.failStart = { status: 502, message: 'The worker is down' };
    await p.click('[data-read-deeper]');
    const failed = await until(async () => (await phase(p)) === 'failed', 20000); const t = await st(p).innerText();
    check('VP-002', 'a failed Deep read reports Could not finish and the worker\'s message (non-2xx handled explicitly)', failed && /Could not finish/.test(t) && /The worker is down/.test(t), t);
    check('VP-002', 'the Quick result is preserved and labelled Partial (Quick) - not the full Deep read - and is not called Finished', (await attr(p, 'data-result-kind')) === 'partial' && /Partial result \(Quick\)/.test(t) && /not the full Deep read/.test(t) && !/Finished/.test(t), t);
    check('VP-002', 'the Quick review is still on screen to use', (await p.locator('[data-business-profile-review]').count()) === 1 && (await p.locator('button:has-text("Approve this partial result and see designs")').count()) === 1);
    await shot(p, 'deep-failed-quick-kept-desktop');
    W.failStart = null; W.cursor = 2; const n = W.disc.length;
    await st(p).locator('[data-retry]').click();
    check('VP-002', 'Try again runs the Deep read again and, when it finishes, the label becomes complete', await until(() => W.disc.length === n + 1) && await until(async () => (await phase(p)) === 'completed' && (await attr(p, 'data-result-kind')) === 'complete', 25000));
    // status errors (non-2xx while polling) and a job that fails with salvage
    await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]'); await p.waitForSelector('[data-from-website] input[inputmode=url]');
    W.cursor = 1; W.nextJob = { failAt: 2, salvage: true }; await startRead(p, 'north-garage.test', 'complete_profile');
    await until(async () => (await attr(p, 'data-pages-done')) === '7', 25000); W.cursor = 2;
    const f2 = await until(async () => (await phase(p)) === 'failed', 25000); const t2 = await st(p).innerText();
    check('VP-002', 'a job that fails after finding pictures keeps them, labelled Partial (Quick), and says it could not finish', f2 && (await attr(p, 'data-result-kind')) === 'partial' && /Partial result \(Quick\)/.test(t2) && /not the full Complete read/.test(t2) && !/Finished/.test(t2), t2);
    W.cursor = 0; W.failStatus = 500; await st(p).locator('[data-retry]').click(); await until(async () => (await phase(p)) === 'failed' && /HTTP 500|worker restarted/.test(await st(p).innerText()), 25000);
    check('VP-002', 'a 500 from the status route ends polling with a readable failure', (await phase(p)) === 'failed' && /worker restarted|HTTP 500/.test(await st(p).innerText()), await st(p).innerText());
    const polls = W.status.length; await sleep(4500);
    check('VP-002', 'and polling does not continue after the failure', W.status.length === polls, `${polls} -> ${W.status.length}`);
    await ctx.close();
  });

  // ---------------------------------------------------------------- F. cache reuse: a second discovery makes no new crawl call; Read again does
  await run(['VP-001', 'VP-002'], 'F cache', async () => {
    const W = newStandIn(); W.plan = 'instant'; const { ctx, p } = await open(browser, db, srv, W, { tall: 1500 });
    await studio(p); await openSite(p);
    await startRead(p, 'disc-bistro.test', 'deep'); await until(async () => (await phase(p)) === 'completed', 20000);
    await field(p, 'name').fill(`Typed ${MARK_A}`); await field(p, 'name').blur();
    await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]'); await p.waitForSelector('[data-from-website] input[inputmode=url]');
    const n = W.disc.length; const s0 = W.status.length;
    await startRead(p, 'https://www.disc-bistro.test/', 'quick');   // same business written differently; Quick is covered by the Deep read
    await until(async () => /Reused your earlier read/.test(await p.locator('[data-from-website]').innerText()), 15000);
    check(['VP-001', 'VP-002'], 'the second discovery of the same business makes no new crawl or status call and says it reused the earlier read', W.disc.length === n && W.status.length === s0 && (await attr(p, 'data-result-kind')) === 'complete' && /Reused your earlier read/.test(await p.locator('[data-cache-note]').innerText()), `${W.disc.length} vs ${n}`);
    await p.locator('[data-cache-note] [data-reread]').click();
    check('VP-002', '"Read again" skips the saved read and crawls again', await until(() => W.disc.length === n + 1, 15000));
    await ctx.close();
  });

  // ---------------------------------------------------------------- G. stale responses: A's late answer never reaches B; double Start sends once
  await run(['VP-002', 'VP-003'], 'G stale', async () => {
    const W = newStandIn(); W.plan = 'instant'; const { ctx, p } = await open(browser, db, srv, W, { tall: 1500 });
    await studio(p); await openSite(p);
    let release; W.startGate = new Promise((r) => { release = r; });
    await startRead(p, 'disc-bistro.test', 'deep');      // A: the answer is held back by the stand-in
    await until(() => W.disc.length === 1);
    await st(p).locator('button:has-text("Cancel")').click(); await p.waitForTimeout(300);
    await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]'); await p.waitForSelector('[data-from-website] input[inputmode=url]');
    await startRead(p, 'north-garage.test', 'deep');     // B starts and completes
    await until(async () => (await phase(p)) === 'completed', 20000);
    const before = await field(p, 'name').inputValue();
    release();                                           // A's late response arrives now
    await sleep(2500);
    const after = await p.locator('[data-from-website]').innerText(); const nameNow = await field(p, 'name').inputValue();
    check(['VP-002', 'VP-003'], 'start A, switch to B: A\'s late response is ignored - the review stays B\'s and shows nothing of A', nameNow === `north-garage.test ${MARK_B}` && !after.includes(MARK_A) && !(await p.content()).includes(MARK_A) && before.includes(MARK_B), `${nameNow} | A-in-text=${after.includes(MARK_A)} A-in-html=${(await p.content()).includes(MARK_A)} B-in-before=${before.includes(MARK_B)}`);
    check('VP-002', 'two clicks on Start while a read runs send only one request', await (async () => {
      await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]'); await p.waitForSelector('[data-from-website] input[inputmode=url]');
      W.plan = null; W.cursor = 0; const n = W.disc.length; await siteInput(p).fill('disc-bistro.test'); await p.locator('[data-mode="complete_profile"] input').check();
      await p.locator('button:has-text("Read my website")').dblclick({ delay: 20 }).catch(() => {}); await sleep(1200);
      return W.disc.length === n + 1;
    })(), String(W.disc.length));
    await ctx.close();
  });

  // ---------------------------------------------------------------- H. persistence: save the page, reload, reopen, edits intact, refresh does not overwrite manual edits
  await run(['VP-003'], 'H persist', async () => {
    const row = db.tables.landing_pages[0]; if (!row) throw new Error('no page from scenario A');
    const W = newStandIn(); const { ctx, p, S } = await open(browser, db, srv, W, { tall: 2600 });
    await studio(p); await p.waitForSelector('text=Page A', { timeout: 90000 }); await p.click('text=Page A'); await p.waitForSelector('text=Quality check', { timeout: 200000 }); await p.waitForTimeout(2500);
    const btn = p.locator('[data-business-profile-panel] > button').first(); if ((await btn.getAttribute('aria-expanded')) !== 'true') await btn.click(); await p.waitForTimeout(500);
    const panel = p.locator('[data-business-profile-panel]');
    await panel.locator('summary:has-text("Edit saved details")').click(); await p.waitForTimeout(800);
    check('VP-003', 'after a reload the saved page reopens with the edited name, the typed service and the saved version', (await panel.locator('#bp-field-name').inputValue()) === `Bistro EDITED ${MARK_A}` && (await panel.locator(`input[value="Wine pairing ${MARK_A}"]`).count()) === 1 && /Saved profile for https:\/\/disc-bistro\.test \(version \d+\)/.test(await panel.innerText()), (await panel.innerText()).slice(0, 200));
    await panel.locator('#bp-field-address').fill(`1 Edited Road ${MARK_A}`); await panel.locator('#bp-field-address').blur();
    await p.click('button:has-text("Save")'); await until(() => S.patches.length >= 1, 20000); await p.waitForTimeout(500);
    check('VP-003', 'an edit made on the saved page is saved with the page and marked as typed by the owner', row.config.businessProfile.business.address.value === `1 Edited Road ${MARK_A}` && row.config.businessProfile.manual['business.address'] === true);
    await ctx.close();
    // second visit + refresh with changed website data
    const W2 = newStandIn(); W2.edits['disc-bistro.test'] = { name: `Website Renamed`, phone: '+1 555 999 0000' }; W2.cursor = 2;
    const b = await open(browser, db, srv, W2, { tall: 2600 });
    await studio(b.p); await b.p.click('text=Page A'); await b.p.waitForSelector('text=Quality check', { timeout: 200000 }); await b.p.waitForTimeout(2500);
    const btn2 = b.p.locator('[data-business-profile-panel] > button').first(); if ((await btn2.getAttribute('aria-expanded')) !== 'true') await btn2.click(); await b.p.waitForTimeout(500);
    const panel2 = b.p.locator('[data-business-profile-panel]');
    const n = W2.disc.length;
    await panel2.locator('button:has-text("Refresh from website")').click(); await b.p.waitForSelector('[data-refresh-changes]', { timeout: 30000 });
    const diff = await b.p.locator('[data-refresh-changes]').innerText();
    check('VP-003', 'Refresh reads the saved address with the saved depth and shows a visible diff: the website\'s new phone is offered, the owner\'s typed name and address are marked "Kept your edit"', W2.disc.length === n + 1 && W2.disc[n].websiteUrl === 'https://disc-bistro.test' && /Changed: phone/.test(diff) && /555 999 0000/.test(diff) && /Kept your edit: business name/.test(diff) && /Kept your edit: address/.test(diff), diff);
    check('VP-003', 'nothing was overwritten before the owner chose: the saved profile still has the typed name', row.config.businessProfile.business.name.value === `Bistro EDITED ${MARK_A}`);
    await shot(b.p, 'refresh-diff-desktop');
    await b.p.locator('[data-refresh-changes] button:has-text("Update my profile")').click(); await b.p.waitForTimeout(500);
    await b.p.click('button:has-text("Save")'); await until(() => b.S.patches.length >= 1, 20000); await b.p.waitForTimeout(500);
    const sp = row.config.businessProfile;
    check('VP-003', 'after accepting the refresh: the typed name and address survive, the phone is the website\'s, the version went up, the typed service is still there', sp.business.name.value === `Bistro EDITED ${MARK_A}` && sp.business.address.value === `1 Edited Road ${MARK_A}` && sp.business.phone.value === '+1 555 999 0000' && sp.revision >= 2 && sp.services.some((s) => s.name === `Wine pairing ${MARK_A}`), JSON.stringify([sp.business.name.value, sp.business.address && sp.business.address.value, sp.business.phone.value, sp.revision, sp.services.map((s) => s.name)]));
    check('VP-003', 'a refresh never writes into the page content itself', !JSON.stringify(row.config.puck).includes('Website Renamed') && !JSON.stringify(row.config.puck).includes('555 999 0000'));
    await b.ctx.close();
  });

  // ---------------------------------------------------------------- I. Business A / B isolation
  await run(['VP-003', 'VP-001'], 'I isolation', async () => {
    const W = newStandIn(); W.plan = 'instant'; const { ctx, p } = await open(browser, db, srv, W, { tall: 2200 });
    await studio(p); await openSite(p);
    await startRead(p, 'disc-bistro.test', 'deep'); await until(async () => (await phase(p)) === 'completed', 20000);
    await p.locator('input[aria-label="Use business name"]').check(); await p.locator('[data-asset] button:has-text("Approve")').first().click();
    await p.locator('[data-read-again] summary').click(); await p.click('[data-other-site]'); await p.waitForSelector('[data-from-website] input[inputmode=url]');
    await startRead(p, 'north-garage.test', 'deep'); await until(async () => (await phase(p)) === 'completed' && (await field(p, 'name').inputValue()).includes(MARK_B), 20000);
    const review = await p.locator('[data-business-profile-review]').innerText(); const html = await p.locator('[data-business-profile-review]').innerHTML();
    check(['VP-003'], 'reading business B right after A shows only B: none of A\'s text, pictures or addresses', !review.includes(MARK_A) && !html.includes('disc-bistro') && html.includes('north-garage'), review.slice(0, 200));
    check(['VP-003'], 'and none of the ticks made on A carry over to B (nothing is approved on B)', (await p.locator('input[aria-label="Use business name"]').isChecked()) === false && (await p.locator('[data-asset][data-usable="true"]').count()) === 0);
    await p.locator('input[aria-label="Use business name"]').check();
    await p.click('button:has-text("Approve and see designs")'); await p.waitForSelector('[data-recommended]', { timeout: 30000 });
    await p.locator('[data-recommended]').first().click(); await p.waitForSelector('[data-create-page]:not([disabled])', { timeout: 30000 }); await p.click('[data-create-page]'); await p.waitForSelector('button:has-text("Save as my page")', { timeout: 90000 }); await p.waitForTimeout(2500);
    await p.click('button:has-text("Save as my page")'); await p.waitForSelector('text=Page saved', { timeout: 30000 });
    const pages = db.tables.landing_pages; const a = pages.find((r) => r.title === 'Page A'); const bRow = pages.find((r) => r !== a);
    pages.find((r) => r === bRow).title = 'Page B';
    const sa = JSON.stringify(a.config.businessProfile); const sb = JSON.stringify(bRow.config.businessProfile);
    check(['VP-003', 'VP-001'], 'two businesses stay fully separate in storage: page A\'s profile has none of B\'s data and B\'s has none of A\'s (assets, variables, text)', pages.length === 2 && !sa.includes(MARK_B) && !sa.includes('north-garage') && !sb.includes(MARK_A) && !sb.includes('disc-bistro') && !JSON.stringify(bRow.config.puck).includes(MARK_A) && !JSON.stringify(a.config.puck).includes(MARK_B), `${pages.length}`);
    check('VP-003', 'owner-only: both pages belong to the signed-in owner id only', pages.every((r) => r.clerk_user_id === USER));
    await ctx.close();
    const c2 = await open(browser, db, srv, newStandIn(), { tall: 2600 });
    await studio(c2.p); await c2.p.waitForSelector('text=Page B', { timeout: 90000 }); await c2.p.click('text=Page B'); await c2.p.waitForSelector('text=Quality check', { timeout: 200000 }); await c2.p.waitForTimeout(2500);
    const bt = c2.p.locator('[data-business-profile-panel] > button').first(); if ((await bt.getAttribute('aria-expanded')) !== 'true') await bt.click(); await c2.p.waitForTimeout(600);
    const ptxt = await c2.p.locator('[data-business-profile-panel]').innerText(); const phtml = await c2.p.locator('[data-business-profile-panel]').innerHTML();
    check('VP-003', 'reopening page B shows B\'s profile only (no trace of A in the panel text or markup)', /north-garage/.test(ptxt) && !ptxt.includes(MARK_A) && !phtml.includes('disc-bistro'), ptxt.slice(0, 200));
    await c2.ctx.close();
  });

  // ---------------------------------------------------------------- J. reload recovery (fixed-owner harness: the real hook, panel and banner)
  await run(['VP-002'], 'J recovery', async () => {
    const W = newStandIn(); const { ctx, p } = await open(browser, db, srv, W, { tall: 1500 });
    const url = (o) => `${BASE}/harness-e2e-task01?owner=${o}`;
    const idb = (owner) => p.evaluate((o) => new Promise((resolve) => { const rq = indexedDB.open('vp-discovery-recovery', 1); rq.onerror = () => resolve('error'); rq.onupgradeneeded = () => { rq.transaction.abort(); resolve('none'); }; rq.onsuccess = () => { const db0 = rq.result; if (!db0.objectStoreNames.contains('sessions')) { db0.close(); resolve('none'); return; } const g = db0.transaction('sessions').objectStore('sessions').get(o); g.onsuccess = () => { db0.close(); resolve(g.result ? JSON.stringify(g.result) : 'none'); }; g.onerror = () => { db0.close(); resolve('error'); }; }; }), owner);
    await p.goto(url('user_a'), { waitUntil: 'domcontentloaded', timeout: 200000 }); await p.waitForSelector('text=Discovery recovery harness', { timeout: 200000 }); await p.waitForTimeout(800);
    W.cursor = 1; await p.click('button:has-text("Start discovery")'); await until(async () => (await attr(p, 'data-pages-done')) === '7', 25000);
    const jobId = Object.keys(W.jobs)[0]; await sleep(500);
    check('VP-002', 'while a read runs the job reference is stored for this user in IndexedDB (no cookies, tokens or credentials in it)', await until(async () => { const r = await idb('user_a'); return r !== 'none' && r !== 'error' && JSON.parse(r).jobId === jobId; }, 8000) && !/token|cookie|secret|authorization|bearer|password/i.test(await idb('user_a')), await idb('user_a'));
    const polls0 = W.status.length; const posts0 = W.disc.length;
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-recovered-read]', { timeout: 30000 });
    check('VP-002', 'after a reload the banner offers to resume the read that was running', /still running/.test(await p.locator('[data-recovered-read]').innerText()));
    await p.click('[data-resume-read]');
    check('VP-002', 'Resume polls the SAME server job (the server stays authoritative) and starts no new crawl', await until(async () => W.status.length > polls0 && W.status.every((id) => id === jobId) && W.disc.length === posts0, 15000), JSON.stringify([W.status.slice(-3), W.disc.length, posts0]));
    W.cursor = 2; check('VP-002', 'the resumed read finishes with the real counters', await until(async () => (await phase(p)) === 'completed' && (await attr(p, 'data-pages-done')) === '12', 20000));
    check('VP-002', 'a finished read leaves no job reference behind to resume', await until(async () => { const r = await idb('user_a'); return r === 'none' || !JSON.parse(r).jobId; }, 6000));
    // unsaved edits
    await p.locator('input[aria-label="Business name"]').fill(`Edited before reload ${MARK_A}`); await p.waitForTimeout(1200);
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-recovered-read]', { timeout: 30000 });
    check('VP-002', 'unsaved profile edits are offered back after a reload', /unsaved edits/.test(await p.locator('[data-recovered-read]').innerText()));
    await p.click('[data-resume-read]'); await until(async () => (await p.locator('[data-profile-name]').innerText()).includes('Edited before reload'), 10000);
    check('VP-003', 'Restore brings the owner\'s edit back intact', (await p.locator('[data-profile-name]').innerText()) === `Edited before reload ${MARK_A}`, await p.locator('[data-profile-name]').innerText());
    // another user on the same browser never sees it
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-recovered-read]', { timeout: 30000 });
    await p.goto(url('user_b'), { waitUntil: 'domcontentloaded' }); await p.waitForSelector('text=Discovery recovery harness'); await p.waitForTimeout(1500);
    check('VP-002', 'another signed-in user in the same browser sees no banner and cannot read this user\'s record', (await p.locator('[data-recovered-read]').count()) === 0 && (await idb('user_b')) === 'none');
    // sign-out clears
    await p.goto(url('user_a'), { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-recovered-read]', { timeout: 30000 });
    await p.click('button:has-text("Sign out")'); await p.waitForTimeout(1500);
    check('VP-002', 'signing out clears that user\'s recovery record', (await idb('user_a')) === 'none', await idb('user_a'));
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForTimeout(1200);
    check('VP-002', 'and a signed-out browser recovers nothing', (await p.locator('[data-recovered-read]').count()) === 0);
    await ctx.close();
  });

  // ---------------------------------------------------------------- K. phone width (390): modes, progress, cancel, review
  await run(['VP-001', 'VP-002', 'VP-003'], 'K phone', async () => {
    const W = newStandIn(); const { ctx, p, S } = await open(browser, db, srv, W, { tag: 'mobile', tall: 3200 });
    await studio(p); await openSite(p);
    const o1 = await overflow(p); await shot(p, 'modes-phone');
    W.cursor = 1; await startRead(p, 'disc-bistro.test', 'deep'); await until(async () => (await attr(p, 'data-pages-done')) === '7', 25000);
    const o2 = await overflow(p); await shot(p, 'progress-phone');
    const cancelBox = await st(p).locator('button:has-text("Cancel")').boundingBox();
    check('VP-002', 'at 390 px the progress panel and Cancel fit on screen with no horizontal overflow', o1 <= 1 && o2 <= 1 && !!cancelBox && cancelBox.x >= 0 && cancelBox.x + cancelBox.width <= 390 && cancelBox.height >= 24, JSON.stringify([o1, o2, cancelBox]));
    await st(p).locator('button:has-text("Cancel")').click(); await until(async () => (await phase(p)) === 'canceled', 15000);
    const o3 = await overflow(p); await shot(p, 'cancelled-phone');
    check('VP-002', 'the stopped state with its partial label and Read again also fits at 390 px', o3 <= 1 && (await st(p).locator('[data-retry]').count()) === 1 && (await attr(p, 'data-result-kind')) === 'partial', String(o3));
    W.cursor = 2; await st(p).locator('[data-retry]').click(); await until(async () => (await phase(p)) === 'completed', 25000); await p.waitForTimeout(500);
    const o4 = await overflow(p); await shot(p, 'review-phone');
    check('VP-003', 'the editable profile review fits at 390 px (fields reachable, no overflow)', o4 <= 1 && (await field(p, 'name').isVisible()), String(o4));
    check('VP-001', 'no page errors on the phone', S.errs.length === 0, S.errs.join(' | '));
    await ctx.close();
  });

  await browser.close();
  const failed = checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'features-task01.json'), JSON.stringify({ stand_in: 'discovery worker simulated inside the spec; no live worker, site or paid AI', checks }, null, 2));
  console.log(`\ntask01 (VP-001/002/003): ${checks.length - failed.length} passed, ${failed.length} failed of ${checks.length}`);
  process.exit(failed.length ? 1 : 0);
})();
