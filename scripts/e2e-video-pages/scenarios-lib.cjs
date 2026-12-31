// Shared helpers for the owner-scenario specs (scenarios-*.cjs). Same harness as the features-*.cjs specs:
// Next dev on :3111 (BASE) + the stand-in Supabase REST server on :54399 (DB). Clerk is signed out (dummy keys), so owner routes
// are answered by Playwright routes inside each spec and are LABELLED stand-ins in the results file.
const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111';
const DB = process.env.SB || 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir();
fs.mkdirSync(OUT, { recursive: true });
const seedJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const SIZES = { desktop: [1500, 1000], tablet: [768, 1024], phone: [390, 844] };
const RUN = Date.now().toString(36);   // fresh addresses per run: the stand-in keeps leads while it runs

/** A results recorder. `standIn` lists everything in the spec that is a stand-in (printed into the results file). */
function recorder(name, scenario, standIn) {
  const checks = [];
  const check = (label, ok, detail = '', tag = '') => {
    checks.push({ scenario, name: label, tag, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 600) });
    console.log(`${ok ? 'PASS' : 'FAIL'}  [${scenario}${tag ? ' ' + tag : ''}] ${label}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`);
  };
  const save = () => {
    const failed = checks.filter((c) => !c.ok).length;
    fs.writeFileSync(path.join(OUT, `results-scenarios-${name}.json`), JSON.stringify({ generatedAt: new Date().toISOString(), scenario, standIn, total: checks.length, failed, checks }, null, 2));
    console.log(`\n${checks.length - failed}/${checks.length} passed -> results-scenarios-${name}.json`);
    return failed;
  };
  return { check, save, checks };
}

const state = async () => (await fetch(`${DB}/__state`)).json();
async function seed(pages = {}, contacts = {}, extra = {}) {
  const r = await fetch(`${DB}/__seed`, { method: 'POST', body: JSON.stringify({ pages, contacts, ...extra }) });
  if (!r.ok) throw new Error('seed failed ' + r.status);
}
const stamp = new Date().toISOString();
/** A published page row built from the seeded StartPage01 shell (video, owner, config defaults) with the given puck. */
function pageRow(id, puck, over = {}) {
  const base = clone(seedJson.pages.StartPage01);
  return { ...base, id, title: `Scenario ${id}`, published: true, view_count: 0, created_at: stamp, updated_at: stamp, ...over, config: { ...base.config, ...(over.config || {}), puck } };
}
const contactRow = (id, pageId, fields, owner) => ({ id, page_id: pageId, fields, created_at: stamp, ...(owner ? { clerk_user_id: owner } : {}) });

let ipCounter = 0;
/** One browser context, signed out, with the CDN stand-ins (clip, svg pictures) and per-context rate-limit identity. */
async function context(browser, { size = 'desktop', clip = null, dnt = false, mobile = false, init = null } = {}) {
  const [w, h] = Array.isArray(size) ? size : SIZES[size];
  const ctx = await browser.newContext({ viewport: { width: w, height: h }, ...(mobile ? { isMobile: true, hasTouch: true, deviceScaleFactor: 2 } : {}), extraHTTPHeaders: { 'x-forwarded-for': `10.${process.env.E2E_IP_OCTET || 77}.${Math.floor(ipCounter / 250)}.${ipCounter++ % 250}`, ...(dnt ? { DNT: '1' } : {}) } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  if (init) await ctx.addInitScript(init);
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  await ctx.route(/^https:\/\/(example\.com|calendly\.com)\b/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
  const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="${c}"/></svg>`;
  await ctx.route('https://img.test/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#0a7') }));
  if (clip) {
    const bytes = fs.readFileSync(clip);
    await ctx.route('https://cdn.test/**', (r) => {
      const rg = /bytes=(\d*)-(\d*)/.exec(r.request().headers().range || ''); const n = bytes.length;
      if (!rg) return r.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-length': String(n) }, body: bytes });
      const a = rg[1] === '' ? Math.max(0, n - Number(rg[2])) : Number(rg[1]); const z = rg[1] === '' || rg[2] === '' ? n - 1 : Math.min(Number(rg[2]), n - 1);
      return r.fulfill({ status: 206, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${n}`, 'content-length': String(z - a + 1) }, body: bytes.subarray(a, z + 1) });
    });
  } else await ctx.route('https://cdn.test/**', (r) => r.fulfill({ status: 200, contentType: 'video/webm', body: Buffer.alloc(16) }));
  return ctx;
}
async function newPage(ctx) {
  const p = await ctx.newPage(); p.errs = []; p.api = [];
  p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  p.on('request', (r) => { if (/\/api\/landing-pages\//.test(r.url()) && r.method() !== 'GET') p.api.push({ method: r.method(), url: r.url().replace(BASE, ''), body: r.postData() || '' }); });
  return p;
}
/** Open a public page and wait until React has hydrated it. Returns the raw server HTML as well (what a crawler or view-source sees). */
async function openPublic(p, idOrPath, qs = '', { video = false, waitHydrate = true } = {}) {
  const res = await p.goto(`${BASE}/p/${idOrPath}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
  if (!res || res.status() !== 200) return { status: res ? res.status() : 0, html: res ? await res.text().catch(() => '') : '' };
  const html = await res.text();
  await p.waitForSelector('.pk-page', { timeout: 90000 });
  if (waitHydrate) await p.waitForFunction(() => [...document.querySelectorAll('.pk-page *')].slice(0, 400).some((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))), null, { timeout: 90000 });
  if (video) await p.waitForSelector('video', { timeout: 60000 });
  await p.waitForTimeout(800);
  return { status: 200, html };
}
const waitFor = async (fn, ms = 12000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await wait(300); } return null; };
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
const puckComps = (data) => { const out = []; const walk = (l) => (Array.isArray(l) ? l : []).forEach((c) => { if (!c || typeof c.type !== 'string') return; out.push(c); Object.values(c.props || {}).forEach((v) => { if (Array.isArray(v) && v.length && v.every((x) => x && typeof x === 'object' && typeof x.type === 'string')) walk(v); }); }); walk(data.content); return out; };

module.exports = { BASE, DB, OUT, RUN, SIZES, seedJson, clone, wait, recorder, state, seed, pageRow, contactRow, context, newPage, openPublic, waitFor, overflow, json, puckComps, stamp };
