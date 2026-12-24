#!/usr/bin/env node
// LOCAL STAND-IN MEASUREMENTS (not production numbers). Real Chromium (Playwright) against the app served locally (`next start` of a production build,
// or `next dev` with BASE pointing at it) and the stand-in Supabase (scripts/e2e-video-pages/fake-supabase.cjs on :54399).
//   node scripts/perf/browser-bench.cjs [public|editor|all]     writes docs/video-pages/browser-results/perf-public-page.json / perf-editor.json
// env: BASE (default http://127.0.0.1:3113)  SB (default http://127.0.0.1:54399)  RUNS (default 5)  EDITOR_PATH (default /harness-perf-editor)
// What is measured on the published page (a Spark-free "Starter" page: Hero with video + lead form, text, a 12-picture gallery, a second video far down):
//   bytes and request counts by resource type (counted from the responses the browser received; the stand-in CDN is a Playwright route that serves local files with Range support),
//   load / DOMContentLoaded / TTFB / FCP / LCP / CLS / INP (PerformanceObserver inside the page), bytes before scroll vs after scroll vs after play,
//   lazy behaviour per image and per video, a warm (cached) second load. Desktop 1280x800 (no throttling) and phone 390x844 (4x CPU slowdown).
// The pictures and clips are generated here (not real customer media), so bytes are a property of THIS test page, not of any real page.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const os = require('os'); const { execFileSync } = require('child_process');
const BASE = process.env.BASE || 'http://127.0.0.1:3113'; const SB = process.env.SB || 'http://127.0.0.1:54399'; const RUNS = Number(process.env.RUNS || 5);
const OUT = path.resolve(__dirname, '../../docs/video-pages/browser-results'); fs.mkdirSync(OUT, { recursive: true });
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, '../e2e-video-pages/seed.json'), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v)); const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const med = (a) => { const s = [...a].sort((x, y) => x - y); const m = s.length >> 1; return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2; };
const stat = (a) => (a.length ? { median: +med(a).toFixed(1), min: +Math.min(...a).toFixed(1), max: +Math.max(...a).toFixed(1), runs: a.length } : null);
const ASSETS = path.join(os.tmpdir(), 'vp-perf-assets');

// ------------------------------------------------------------------------------------------------ generated media (stand-in CDN content)
function makeAssets() {
  fs.mkdirSync(ASSETS, { recursive: true });
  const meta = {};
  const clip = (name, secs, size) => { const f = path.join(ASSETS, name); if (!fs.existsSync(f)) execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc2=duration=${secs}:size=${size}:rate=24`, '-c:v', 'libvpx', '-b:v', '900k', '-an', f]); return f; };
  meta.hero = clip('hero.webm', 12, '854x480'); meta.far = clip('far.webm', 12, '854x480');
  let sharp = null; for (const p of ['sharp', ...fs.readdirSync(path.join(__dirname, '../../node_modules/.pnpm')).filter((d) => /^sharp@/.test(d)).map((d) => path.join(__dirname, '../../node_modules/.pnpm', d, 'node_modules/sharp'))]) { try { sharp = require(p); break; } catch { /* next */ } }
  meta.images = [];
  for (let i = 0; i < 12; i++) {
    const f = path.join(ASSETS, `g${i}.jpg`);
    if (!fs.existsSync(f)) { // a photographic-ish picture: smooth gradients + noise, 1600x1067, saved at a camera-like quality (92)
      if (sharp) { const w = 1600; const h = 1067; const noise = Buffer.alloc(w * h * 3); for (let k = 0; k < noise.length; k++) { const x = (k / 3) % w; const y = Math.floor(k / 3 / w); noise[k] = Math.max(0, Math.min(255, ((x * (3 + i) + y * 2 + (k % 3) * 60) % 256) * 0.7 + Math.random() * 60)); } await0(sharp(noise, { raw: { width: w, height: h, channels: 3 } }).blur(1.2).jpeg({ quality: 92 }).toFile(f)); }
      else execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', `testsrc2=size=1600x1067:rate=1,noise=alls=40:allf=t`, '-frames:v', '1', '-q:v', '2', f]);
    }
    meta.images.push(f);
  }
  return meta;
}
const pending = []; const await0 = (p) => pending.push(p);

const HERO = { id: 'hero-perf', variant: 'copy-video-form', eyebrow: 'A video made for you', headline: 'Hi {{firstname|there}}, here is a [[smarter way]] to grow.', subhead: 'Press play for a short video, then tell us what you think.', bullets: [{ text: 'Takes two minutes' }], buttons: [], chip: '', photo: '', slotImage: '', slotVideo: 'https://cdn.test/hero.webm', bakedPlay: 'no', showForm: 'yes', formTitle: 'Want to talk it through?', formSubtitle: 'Leave your details and we will be in touch.', formFields: [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }], submitLabel: 'Send', privacy: '' };
function perfPuck() {
  const text = (i) => ({ type: 'TextBlock', props: { id: `TextBlock-p${i}`, eyebrow: '', title: `Section ${i + 1}`, text: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(40), align: 'center' } });
  return { content: [{ type: 'Hero', props: HERO }, text(0), text(1), { type: 'ImageGallery', props: { id: 'ImageGallery-p', title: 'Our work', images: Array.from({ length: 12 }, (_, i) => ({ src: `https://img.test/g${i}.jpg`, alt: `Picture ${i + 1}`, caption: '' })) } }, text(2), text(3), { type: 'Hero', props: { ...HERO, id: 'hero-far', headline: 'A second video', showForm: 'no', slotVideo: 'https://cdn.test/far.webm', slotImage: 'https://img.test/far-poster.jpg' } }], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} };
}
const stamp = new Date().toISOString();
const PAGE = 'PerfPage0001';
const pageRow = () => { const base = clone(seed.pages.StartPage01); const config = { ...base.config, puck: perfPuck() }; return { ...base, id: PAGE, title: 'Perf test page', published: true, config, created_at: stamp, updated_at: stamp }; };
const seedDb = async (pages) => { const r = await fetch(SB + '/__seed', { method: 'POST', body: JSON.stringify({ pages }) }); if (!r.ok) throw new Error('seed ' + r.status); };

// serve the stand-in CDN locally with Range support, counting bytes served per URL
async function cdnRoutes(ctx, assets, served) {
  const rec = (url, n) => { served[url] = (served[url] || 0) + n; };
  await ctx.route('https://cdn.test/**', (r) => {
    const u = r.request().url(); const f = /far\.webm/.test(u) ? assets.far : assets.hero; const bytes = fs.readFileSync(f); const n = bytes.length;
    const rg = /bytes=(\d*)-(\d*)/.exec(r.request().headers().range || '');
    if (!rg) { rec(u, n); return r.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-length': String(n) }, body: bytes }); }
    const a = rg[1] === '' ? Math.max(0, n - Number(rg[2])) : Number(rg[1]); const z = rg[1] === '' || rg[2] === '' ? n - 1 : Math.min(Number(rg[2]), n - 1);
    const part = bytes.subarray(a, z + 1); rec(u, part.length);
    return r.fulfill({ status: 206, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${n}`, 'content-length': String(part.length) }, body: part });
  });
  await ctx.route('https://img.test/**', (r) => {
    const u = r.request().url(); const m = /g(\d+)\.jpg/.exec(u); const body = m ? fs.readFileSync(assets.images[Number(m[1])]) : fs.readFileSync(assets.images[0]);
    rec(u, body.length); return r.fulfill({ status: 200, contentType: 'image/jpeg', headers: { 'content-length': String(body.length), 'cache-control': 'public, max-age=3600' }, body });
  });
}

const VITALS_INIT = () => {
  window.__v = { lcp: 0, cls: 0, fcp: 0, inp: 0, longTasks: 0, longTaskMs: 0, events: 0 };
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) window.__v.lcp = e.startTime; }).observe({ type: 'largest-contentful-paint', buffered: true }); } catch { /* */ }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (!e.hadRecentInput) window.__v.cls += e.value; }).observe({ type: 'layout-shift', buffered: true }); } catch { /* */ }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) if (e.name === 'first-contentful-paint') window.__v.fcp = e.startTime; }).observe({ type: 'paint', buffered: true }); } catch { /* */ }
  try { new PerformanceObserver((l) => { for (const e of l.getEntries()) { window.__v.longTasks += 1; window.__v.longTaskMs += e.duration; } }).observe({ type: 'longtask', buffered: true }); } catch { /* */ }
  try { // INP: the worst interaction (by interactionId) of the visit; with few interactions this equals the longest one (the standard's p98 rule)
    const by = new Map(); new PerformanceObserver((l) => { for (const e of l.getEntries()) { if (!e.interactionId) continue; window.__v.events += 1; const cur = by.get(e.interactionId) || 0; if (e.duration > cur) by.set(e.interactionId, e.duration); window.__v.inp = Math.max(...by.values()); } }).observe({ type: 'event', durationThreshold: 16, buffered: true });
  } catch { /* */ }
};

const typeOf = (rt, url) => (rt === 'media' || /\.webm|\.mp4/.test(url) ? 'media' : rt === 'image' ? 'image' : rt === 'script' ? 'script' : rt === 'stylesheet' ? 'style' : rt === 'font' ? 'font' : rt === 'document' ? 'document' : rt === 'fetch' || rt === 'xhr' ? 'fetch' : 'other');

async function measureOnce(browser, assets, { name, size, mobile, cpu, warm }) {
  const ctx = await browser.newContext({ viewport: { width: size[0], height: size[1] }, ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}), extraHTTPHeaders: { 'x-forwarded-for': `10.88.${Math.floor(Math.random() * 250)}.${Math.floor(Math.random() * 250)}` } }); // fresh client address per run: the lead route rate-limits one address
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  await ctx.addInitScript(VITALS_INIT); await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|challenges\.cloudflare/, (r) => r.abort());
  await ctx.route(/^https:\/\/(example\.com|calendly\.com)\b/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
  const served = {}; await cdnRoutes(ctx, assets, served);
  const p = await ctx.newPage(); const cdp = await ctx.newCDPSession(p); if (cpu > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
  const res = []; const stage = { s: 'load' };
  p.on('response', async (r) => { const rq = r.request(); let n = 0; try { const h = r.headers(); n = Number(h['content-length']) || (await r.body()).length; } catch { n = 0; } res.push({ url: rq.url(), t: typeOf(rq.resourceType(), rq.url()), n, status: r.status(), stage: stage.s, fromCache: r.fromServiceWorker() }); });
  const errs = []; p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) errs.push(String(e).slice(0, 160)); });
  let first = true; const go = async () => { stage.s = 'load'; if (first) await p.goto(`${BASE}/p/${PAGE}`, { waitUntil: 'load', timeout: 120000 }); else await p.reload({ waitUntil: 'load', timeout: 120000 }); first = false; await p.waitForSelector('.pk-page', { state: 'attached', timeout: 60000 }); await p.waitForLoadState('networkidle').catch(() => {}); await wait(1500); };
  if (warm) { await go(); res.length = 0; for (const k of Object.keys(served)) delete served[k]; }
  const t0 = Date.now(); await go(); const loadWall = Date.now() - t0;
  const nav = await p.evaluate(() => { const n = performance.getEntriesByType('navigation')[0]; return n ? { ttfb: n.responseStart, dcl: n.domContentLoadedEventEnd, load: n.loadEventEnd, transfer: n.transferSize, decoded: n.decodedBodySize } : null; });
  const sumBy = (arr) => { const o = {}; arr.forEach((r) => { o[r.t] = o[r.t] || { requests: 0, bytes: 0 }; o[r.t].requests += 1; o[r.t].bytes += r.n; }); return o; };
  const lazy = await p.evaluate(() => ({ imgs: [...document.querySelectorAll('.pk-gallery img')].map((i) => ({ loading: i.getAttribute('loading'), done: i.complete && i.naturalWidth > 0, top: Math.round(i.getBoundingClientRect().top + scrollY) })), videos: [...document.querySelectorAll('video')].map((v) => ({ preload: v.getAttribute('preload'), poster: !!v.getAttribute('poster'), readyState: v.readyState, top: Math.round(v.getBoundingClientRect().top + scrollY) })), docH: document.documentElement.scrollHeight, vh: innerHeight }));
  const atLoad = res.slice(); const beforeScroll = { total: atLoad.reduce((s, r) => s + r.n, 0), requests: atLoad.length, byType: sumBy(atLoad), galleryImagesLoaded: lazy.imgs.filter((i) => i.done).length, galleryImagesTotal: lazy.imgs.length, farVideoRequests: Object.keys(served).filter((u) => /far\.webm/.test(u)).length, heroVideoBytes: served['https://cdn.test/hero.webm'] || 0 };
  const vitalsAtLoad = await p.evaluate(() => ({ ...window.__v }));
  // scroll in steps like a reader, then to the bottom
  stage.s = 'scroll'; const H = lazy.docH; for (let y = 0; y < H; y += Math.round(lazy.vh * 0.8)) { await p.evaluate((yy) => window.scrollTo(0, yy), y); await wait(250); } await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await wait(1500);
  const lazyAfter = await p.evaluate(() => ({ imgs: [...document.querySelectorAll('.pk-gallery img')].filter((i) => i.complete && i.naturalWidth > 0).length, videos: [...document.querySelectorAll('video')].map((v) => ({ preload: v.getAttribute('preload'), readyState: v.readyState })) }));
  const afterScroll = { total: res.reduce((s, r) => s + r.n, 0), requests: res.length, byType: sumBy(res), galleryImagesLoaded: lazyAfter.imgs, farVideoBytes: served['https://cdn.test/far.webm'] || 0, videoPreloadAfter: lazyAfter.videos.map((v) => v.preload) };
  // interactions for INP: play the hero video, type in the lead form, submit
  await p.evaluate(() => window.scrollTo(0, 0)); await wait(400);
  stage.s = 'play'; const play = p.locator('video').first(); const bx = await play.boundingBox(); if (bx) await p.mouse.click(bx.x + bx.width / 2, bx.y + bx.height / 2).catch(() => {});
  await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play().catch(() => {}); }); await wait(2500);
  const heroVideoBytesAfterPlay = served['https://cdn.test/hero.webm'] || 0;
  stage.s = 'form'; const form = p.locator('form').first();
  const nameIn = form.locator('input[name="name"], input[type=text]').first(); const mailIn = form.locator('input[type=email]').first();
  const tForm0 = Date.now(); await nameIn.click().catch(() => {}); await nameIn.fill('Perf Tester').catch(() => {}); await mailIn.fill('perf@example.com').catch(() => {}); await form.locator('button[type=submit]').first().click().catch(() => {}); await p.waitForSelector('text=/Thanks|thank/i', { timeout: 10000 }).catch(() => {}); const formMs = Date.now() - tForm0; await wait(800);
  const v = await p.evaluate(() => ({ ...window.__v }));
  const jsHeap = await p.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null));
  const total = res.reduce((s, r) => s + r.n, 0);
  await ctx.close();
  return { name, loadWallMs: loadWall, nav, vitalsAtLoad, vitals: { lcp: v.lcp, cls: +v.cls.toFixed(4), fcp: v.fcp, inp: v.inp, interactions: v.events, longTasks: v.longTasks, longTaskMs: Math.round(v.longTaskMs) }, formFlowMs: formMs, beforeScroll, afterScroll, afterPlay: { heroVideoBytes: heroVideoBytesAfterPlay }, finalTotalBytes: total, finalRequests: res.length, byType: sumBy(res), jsHeapMB: jsHeap, pageErrors: errs, lazyAtLoad: { imgLoading: [...new Set(lazy.imgs.map((i) => i.loading))], videoPreload: lazy.videos.map((x) => x.preload), farVideoPoster: lazy.videos[1] && lazy.videos[1].poster, docHeightPx: lazy.docH }, failedRequests: res.filter((r) => r.status >= 400).map((r) => `${r.status} ${r.url.slice(0, 90)}`) };
}

async function publicPage(browser, assets) {
  await seedDb({ [PAGE]: pageRow() });
  const out = { label: 'LOCAL STAND-IN MEASUREMENTS (not production)', base: BASE, node: process.version, chromium: browser.version(), cpus: os.cpus().length, runsPerProfile: RUNS, when: new Date().toISOString(), page: { id: PAGE, blocks: 'Hero(video + lead form), 4 text blocks, 12-picture gallery (1600x1067 JPEG q92, generated), second Hero with video + poster far down', heroClipBytes: fs.statSync(assets.hero).size, farClipBytes: fs.statSync(assets.far).size, galleryJpegBytes: assets.images.map((f) => fs.statSync(f).size) }, profiles: {} };
  const profiles = [{ name: 'desktop-cold', size: [1280, 800], mobile: false, cpu: 1, warm: false }, { name: 'phone-cold-cpu4x', size: [390, 844], mobile: true, cpu: 4, warm: false }];
  for (const prof of profiles) {
    const runs = []; for (let i = 0; i < RUNS; i++) { const r = await measureOnce(browser, assets, prof); runs.push(r); console.log(prof.name, i + 1, JSON.stringify({ load: Math.round(r.nav && r.nav.load), lcp: Math.round(r.vitals.lcp), cls: r.vitals.cls, inp: r.vitals.inp, kb: Math.round(r.finalTotalBytes / 1024), req: r.finalRequests })); }
    const g = (f) => runs.map(f).filter((x) => typeof x === 'number');
    out.profiles[prof.name] = { summary: { loadMs: stat(g((r) => r.nav && r.nav.load)), domContentLoadedMs: stat(g((r) => r.nav && r.nav.dcl)), ttfbMs: stat(g((r) => r.nav && r.nav.ttfb)), fcpMs: stat(g((r) => r.vitals.fcp)), lcpMs: stat(g((r) => r.vitalsAtLoad.lcp)), cls: stat(g((r) => r.vitals.cls)), inpMs: stat(g((r) => r.vitals.inp)), longTaskMsDuringVisit: stat(g((r) => r.vitals.longTaskMs)), formFlowMs: stat(g((r) => r.formFlowMs)), bytesBeforeScroll: stat(g((r) => r.beforeScroll.total)), bytesAfterScroll: stat(g((r) => r.afterScroll.total)), requestsBeforeScroll: stat(g((r) => r.beforeScroll.requests)), requestsAfterScroll: stat(g((r) => r.afterScroll.requests)) }, firstRun: runs[0], allRuns: runs.map((r) => ({ load: r.nav && r.nav.load, lcp: r.vitalsAtLoad.lcp, cls: r.vitals.cls, inp: r.vitals.inp, bytes: r.finalTotalBytes })) };
  }
  // warm repeat (second load in the same context: browser cache)
  const warmRuns = []; for (let i = 0; i < Math.min(RUNS, 3); i++) warmRuns.push(await measureOnce(browser, assets, { name: 'desktop-warm', size: [1280, 800], mobile: false, cpu: 1, warm: true }));
  out.profiles['desktop-warm-second-load'] = { summary: { loadMs: stat(warmRuns.map((r) => r.nav && r.nav.load).filter(Boolean)), lcpMs: stat(warmRuns.map((r) => r.vitalsAtLoad.lcp)), bytesBeforeScroll: stat(warmRuns.map((r) => r.beforeScroll.total)), requestsBeforeScroll: stat(warmRuns.map((r) => r.beforeScroll.requests)) }, note: 'second navigation in the same browser context; responses reported by Playwright include cache hits only when the browser re-requests them', firstRun: warmRuns[0] };
  fs.writeFileSync(path.join(OUT, 'perf-public-page.json'), JSON.stringify(out, null, 2)); console.log('wrote perf-public-page.json');
  return out;
}

// ------------------------------------------------------------------------------------------------ editor
async function editorBench(browser) {
  const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
  const out = { label: 'LOCAL STAND-IN MEASUREMENTS (not production)', base: BASE, editorPath: process.env.EDITOR_PATH || '/harness-perf-editor', note: 'The studio is mounted by a harness page without sign-in; the page API (/api/landing-pages) and the media library are Playwright routes serving a local page row, so network and database time of the real API are NOT included. What is measured is the browser: loading the studio bundle, opening a page in the visual editor (Puck) and the first edit.', when: new Date().toISOString(), chromium: browser.version(), runs: [] };
  for (let i = 0; i < RUNS; i++) {
    const ctx = await browser.newContext({ viewport: { width: 1500, height: 1000 } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]); await ctx.addInitScript(VITALS_INIT);
    const p = await ctx.newPage(); const errs = []; p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) errs.push(String(e).slice(0, 160)); });
    await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|img\.test/, (r) => r.abort());
    const row = { ...pageRow(), id: 'ExistPage01', title: 'Existing page', published: true, view_count: 9 };
    await p.route('**/api/assets/library**', (r) => json(r, { assets: [] })); await p.route('**/api/landing-pages/*/stats', (r) => json(r, { stats: { views: 12, plays: 7, completes: 3, ctaClicks: 2, leads: 1, uniqueContacts: 2, likes: 4 } }));
    await p.route(/\/api\/landing-pages(\/[A-Za-z0-9_-]+)?$/, async (r) => { const req = r.request(); const id = new URL(req.url()).pathname.split('/')[3]; if (req.method() === 'GET') return id ? json(r, { page: row }) : json(r, { pages: [row] }); return json(r, { ok: true }); });
    await p.route(/\/api\/landing-pages\/[A-Za-z0-9_-]+\/contacts/, (r) => json(r, { contacts: [] })); await p.route('**/api/landing-pages/sync', (r) => json(r, { connected: false, masked: '' }));
    const bytes = { n: 0, req: 0, js: 0 }; p.on('response', async (r) => { try { const n = Number(r.headers()['content-length']) || (await r.body()).length; bytes.n += n; bytes.req += 1; if (/javascript/.test(r.headers()['content-type'] || '')) bytes.js += n; } catch { /* */ } });
    const t0 = Date.now(); await p.goto(`${BASE}${out.editorPath}`, { waitUntil: 'load', timeout: 180000 }); const tLoad = Date.now() - t0;
    await p.waitForSelector('text=Existing page', { timeout: 90000 }); const tList = Date.now() - t0;
    const t1 = Date.now(); await p.click('button:has(div:text-is("Existing page"))'); await p.waitForSelector('input[aria-label="Page title"]', { timeout: 60000 }); const tTitle = Date.now() - t1; await p.waitForSelector('iframe', { timeout: 60000 });
    const frame = p.frameLocator('iframe').first(); await frame.locator('.pk-page, h1').first().waitFor({ timeout: 60000 }).catch(() => {}); const tEditor = Date.now() - t1; await wait(800);
    // first interaction: edit the title, time until Save is enabled; then click a block in the preview and time until the side panel shows its fields
    const t2 = Date.now(); await p.fill('input[aria-label="Page title"]', 'Perf edit'); await p.waitForFunction(() => { const b = [...document.querySelectorAll('button')].find((x) => /^Save/.test(x.textContent.trim())); return b && !b.disabled; }, null, { timeout: 15000 }).catch(() => {}); const tSaveEnabled = Date.now() - t2;
    const t3 = Date.now(); let tBlock = null; try { await frame.locator('h1, h2').first().click({ timeout: 8000 }); await p.waitForSelector('[data-testid="puck-fields"], .hb-puck input, .hb-puck textarea', { timeout: 8000 }); tBlock = Date.now() - t3; } catch { tBlock = null; }
    const t4 = Date.now(); await p.locator('button:has-text("Save")').first().click().catch(() => {}); await p.waitForSelector('text=Saved', { timeout: 15000 }).catch(() => {}); const tSave = Date.now() - t4;
    const v = await p.evaluate(() => ({ ...window.__v })); const heap = await p.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : null));
    out.runs.push({ studioLoadMs: tLoad, studioListVisibleMs: tList, openPageToTitleMs: tTitle, openPageToPreviewMs: tEditor, titleEditToSaveEnabledMs: tSaveEnabled, clickBlockToFieldsMs: tBlock, saveRoundTripMs: tSave, inpMs: v.inp, longTaskMs: Math.round(v.longTaskMs), cls: +v.cls.toFixed(4), transferKB: Math.round(bytes.n / 1024), jsKB: Math.round(bytes.js / 1024), requests: bytes.req, jsHeapMB: heap, pageErrors: errs });
    console.log('editor', i + 1, JSON.stringify(out.runs[i])); await ctx.close();
  }
  const g = (k) => out.runs.map((r) => r[k]).filter((x) => typeof x === 'number');
  out.summary = Object.fromEntries(['studioLoadMs', 'studioListVisibleMs', 'openPageToTitleMs', 'openPageToPreviewMs', 'titleEditToSaveEnabledMs', 'clickBlockToFieldsMs', 'saveRoundTripMs', 'inpMs', 'transferKB', 'jsKB'].map((k) => [k, stat(g(k))]));
  fs.writeFileSync(path.join(OUT, 'perf-editor.json'), JSON.stringify(out, null, 2)); console.log('wrote perf-editor.json'); return out;
}

(async () => {
  const what = process.argv[2] || 'all'; const assets = makeAssets(); await Promise.all(pending);
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  try { if (what === 'public' || what === 'all') await publicPage(browser, assets); if (what === 'editor' || what === 'all') await editorBench(browser); } finally { await browser.close(); }
})().catch((e) => { console.error(e); process.exit(1); });
