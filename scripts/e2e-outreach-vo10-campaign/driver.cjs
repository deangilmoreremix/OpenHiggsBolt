// VO-10 campaign verification driver: drives the BUILT Video Outreach studio in real headless Chromium through the whole chain, with every external service a stand-in.
// Called by campaign.vt.test.ts (which supplies the Node side: the real Video Pages server code over an in-memory database). See README in docs/video-outreach/IMPLEMENTATION.md.
const fs = require('fs'); const path = require('path'); const { execSync } = require('child_process');
const L = require('../e2e-outreach/lib.cjs');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const OUT = process.env.CAMPAIGN_OUT; const T = new Date().toISOString(); // read time = now (a researched price expires after a while, VO-10 B)
const CHROME = process.env.CHROME || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome';

// ---- the research service stand-in (contract-shaped like the VO-05 fixtures; not worker output). Product, price, headline and booking link differ per business.
const idxOf = (website) => Number((/biz(\d+)\.example/.exec(website) || [])[1]);
function researchBody(website) {
  const k = idxOf(website); const o = `https://biz${k}.example`;
  const profile = {
    name: `Standin Biz ${k}`, website: `${o}/`, extracted_at: T, extraction_method: 'scrapling_static',
    products: [{ name: `Gadget ${k}`, description: `Gadget ${k} is made-up.`, price: `$${100 + k}.00`, image_url: `${o}/img/g.jpg`, item_url: `${o}/products/g`, purchase_url: `${o}/cart/g`, source_url: `${o}/products/g`, confidence: 0.9 }],
    services: [{ name: `Visit ${k}`, description: 'A made-up service.', price: 'From $49', item_url: `${o}/services/v`, booking_url: `https://cal.com/biz${k}/visit`, source_url: `${o}/services/v`, confidence: 0.85 }],
    offers: [], ctas: [{ url: `https://cal.com/biz${k}/visit`, text: `Book a visit ${k}`, intent: 'booking', source_url: `${o}/`, confidence: 0.8 }],
    headlines: [{ text: `Headline ${k} for you`, source_url: `${o}/`, confidence: 0.8 }],
    phone: { value: `+1 813 555 ${String(1000 + k)}`, source_url: `${o}/contact`, method: 'tel', confidence: 0.9 },
    brand: { primary_color: '#0a5cff', logo_variants: [`${o}/img/logo-dark.png`], source_url: `${o}/`, confidence: 0.75 },
  };
  return { jobId: `standin-${k}`, status: 'complete', cached: false, providerAttempts: ['scrapling_beam'], pagesCrawled: 9,
    result: { job_id: `standin-${k}`, status: 'complete', depth: 'complete_profile', provider_used: 'scrapling_beam', pages_crawled: 9, business_profile: profile,
      discovered_assets: [{ id: `a${k}`, source_url: `${o}/img/g.jpg`, preview_url: `${o}/img/g.jpg`, category: 'product', source_page: `${o}/products/g`, extraction_method: 'scrapling_static', extracted_at: T }] } };
}

// ---- process memory: the test process + the whole Chromium tree (RSS, MB)
function rssTree(rootPid) {
  try {
    const rows = execSync('ps -eo pid=,ppid=,rss=', { encoding: 'utf8' }).trim().split('\n').map((l) => l.trim().split(/\s+/).map(Number));
    const kids = new Map(); for (const [pid, ppid, rss] of rows) { if (!kids.has(ppid)) kids.set(ppid, []); kids.get(ppid).push([pid, rss]); }
    let sum = 0; const stack = [...(kids.get(rootPid) || [])]; // descendants of the test process only (the browser and its helpers), not the test process itself
    while (stack.length) { const [pid, rss] = stack.pop(); sum += rss; for (const c of kids.get(pid) || []) stack.push(c); }
    return Math.round(sum / 1024);
  } catch { return 0; }
}

exports.run = async function run(ctx) {
  const { N, host, pub, routes } = ctx;
  const label = process.env.CAMPAIGN_LABEL || `n${N}`; const dir = path.join(OUT, label); fs.mkdirSync(dir, { recursive: true });
  const contacts = JSON.parse(fs.readFileSync(path.join(OUT, `contacts-${N}.json`), 'utf8'));
  const FAIL_VOICE = (process.env.FAIL_VOICE || (N >= 100 ? '7,41,83' : '2')).split(',').filter(Boolean).map(Number); // prospects whose FIRST speech request is refused
  const LAT = Number(process.env.LAT || (N > 5 ? 60 : 0));
  const rows = []; let cur = null; let pass = 0; let failN = 0; const facts = {};
  const check = (name, ok, detail = '') => { if (ok) pass++; else failN++; const r = { name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 400) }; cur.checks.push(r); console.log(`${ok ? 'PASS' : 'FAIL'}  [${cur.name}] ${name}${ok ? '' : '  [' + r.detail + ']'}`); };
  const step = async (name, fn) => { cur = { name, checks: [], secs: 0, notes: {} }; rows.push(cur); const t = Date.now(); try { await fn(); } catch (e) { check('step completed without an exception', false, e && e.stack || e); } cur.secs = Math.round((Date.now() - t) / 100) / 10; cur.pass = cur.checks.filter((c) => c.ok).length; cur.fail = cur.checks.filter((c) => !c.ok).length; };
  const note = (k, v) => { cur.notes[k] = v; console.log('FACT', k, '=', typeof v === 'string' ? v : JSON.stringify(v)); };

  const exe = fs.existsSync(CHROME) ? CHROME : undefined;
  const browser = await L.chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--no-proxy-server', '--ignore-certificate-errors', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  const bpid = process.pid; const mem = { peakBrowser: 0, peakNode: 0, samples: 0 };
  const memTimer = setInterval(() => { mem.peakBrowser = Math.max(mem.peakBrowser, rssTree(bpid)); mem.peakNode = Math.max(mem.peakNode, Math.round(process.memoryUsage().rss / 1048576)); mem.samples++; }, 1000);
  const log = { worker: [], tts: [], ttsOk: [], shots: [], publishes: [], hostCalls: [], dialogs: [], videoRpc: [] };
  const failOnce = new Set(FAIL_VOICE.map((i) => `Hi Pat${i},`)); // text of the greeting starts "Hi PatN, ..."
  let ttsLatency = LAT; let failNow = new Set();
  const t0 = Date.now();
  try {
    const research = async (route) => {
      const req = route.request(); if (req.method() !== 'POST') return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
      const { websiteUrl } = JSON.parse(req.postData() || '{}'); log.worker.push(websiteUrl); if (ttsLatency) await sleep(20);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(researchBody(websiteUrl)) });
    };
    const draft0 = L.baseDraft({ contacts, name: `VO-10 campaign ${N} (synthetic)`, greeting: 'Hi {{firstname}}, about {{product}} at {{businessname}}.', background: { mode: 'website', fallbackSite: contacts[0].website, onMissing: 'fallback', scroll: true, bubble: { mode: 'fixed', corner: 'bottom-left' } } });
    const s = await L.openStudio(browser, { draft: draft0, research });
    const F = () => s.frame; const sp = s.page;
    sp.on('dialog', (d) => log.dialogs.push(d.message().slice(0, 160)));
    await sp.evaluate(() => localStorage.setItem('muapi_key', btoa('muapi_2024_standin-key-0123456789')));
    // ---- stand-ins registered after openStudio (later routes win)
    await s.ctx.route('**/api/agent-audio', async (route) => {
      const text = (JSON.parse(route.request().postData() || '{}').text) || ''; log.tts.push(text); if (ttsLatency) await sleep(ttsLatency);
      const bad = [...failNow].some((n) => text.includes(n)) || [...failOnce].some((n) => text.includes(n) && failOnce.delete(n));
      if (bad) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'stand-in voice failure' }) });
      log.ttsOk.push(text);
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, status: 'done', url: `https://cdn.standin.test/greet-${encodeURIComponent(text).slice(0, 40)}.wav` }) });
    });
    await s.ctx.route('**/api/outreach/site-shot', async (route) => { const b = JSON.parse(route.request().postData() || '{}'); log.shots.push(b.url || b.map || ''); if (ttsLatency) await sleep(20); return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ imageUrl: 'https://cdn.standin.test/logo.png', logoUrl: 'https://cdn.standin.test/logo.png' }) }); });
    const pubRows = new Map();
    await s.ctx.route(/^https:\/\/sb\.standin\.test\/rest\/v1\/published_videos/, async (route) => {
      const req = route.request(); const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
      if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
      if (req.method() === 'POST' || req.method() === 'PATCH') { const row = JSON.parse(req.postData() || '{}'); log.publishes.push({ id: row.id, at: Date.now() }); if (row.id) pubRows.set(row.id, { id: row.id, title: row.title || 'Campaign', updated_at: new Date().toISOString(), published: true, campaign: row.project?.campaign || null }); return route.fulfill({ status: 201, contentType: 'application/json', headers: cors, body: JSON.stringify({ id: row.id, title: row.title, view_count: 0, updated_at: new Date().toISOString(), slug: null, privacy: 'unlisted', revision: 1 }) }); }
      return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify([...pubRows.values()]) });
    });
    // ---- the page host: the studio asks THIS window; the calls run the real host code + real Video Pages server code in Node
    const hostCall = async (name, fn) => { log.hostCalls.push(name); return fn(); };
    await sp.exposeFunction('__hostCreate', (input) => (fs.appendFileSync(path.join(dir, 'create-input.log'), String(input).slice(0, 600) + '\n'), 0) || hostCall('create', async () => JSON.stringify(await host.createPersonalPage(JSON.parse(input)))).catch((e) => { throw new Error(String(e && e.message || e)); }));
    await sp.exposeFunction('__hostPublish', (id) => hostCall('publish', async () => JSON.stringify(await host.publish(id))));
    await sp.exposeFunction('__hostHold', (id, input) => hostCall('hold', async () => JSON.stringify(await host.hold(id, JSON.parse(input)))));
    await sp.exposeFunction('__hostInteractions', (id) => hostCall('interactions', async () => JSON.stringify(await routes.listInteractions(id))));
    await sp.addInitScript(() => {
      window.__ovCreatePersonalPage = (i) => window.__hostCreate(JSON.stringify(i)).then(JSON.parse);
      window.__ovPublishPersonalPages = (id) => window.__hostPublish(id).then(JSON.parse);
      window.__ovHoldPersonalLinks = (id, i) => window.__hostHold(id, JSON.stringify(i)).then(JSON.parse);
      window.__ovPageInteractions = (id) => window.__hostInteractions(id).then(JSON.parse);
    });
    await sp.evaluate(() => {
      window.__ovCreatePersonalPage = (i) => window.__hostCreate(JSON.stringify(i)).then(JSON.parse);
      window.__ovPublishPersonalPages = (id) => window.__hostPublish(id).then(JSON.parse);
      window.__ovHoldPersonalLinks = (id, i) => window.__hostHold(id, JSON.stringify(i)).then(JSON.parse);
      window.__ovPageInteractions = (id) => window.__hostInteractions(id).then(JSON.parse);
    });

    const text = () => F().evaluate(() => document.body.innerText);
    const draftOf = () => sp.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));
    const waitText = async (re, secs = 240) => { for (let i = 0; i < secs * 4; i += 1) { const t = await text(); const m = re.exec(t); if (m) return m[0]; await sleep(250); } return null; };
    const waitFor = async (fn, secs = 120) => { for (let i = 0; i < secs * 4; i += 1) { const v = await fn(); if (v) return v; await sleep(250); } return null; };
    const rowStates = () => F().evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-outreach-progress-row]')].map((r) => [r.getAttribute('data-outreach-progress-row'), r.getAttribute('data-state')])));
    const counts = () => ({ tts: log.tts.length, ttsOk: log.ttsOk.length, shots: log.shots.length, publishes: log.publishes.length, worker: log.worker.length, uploads: s.state.uploads || 0 });
    const delta = (a, c) => Object.fromEntries(Object.keys(a).map((k) => [k, c[k] - a[k]]));
    const shot = (name) => sp.screenshot({ path: path.join(dir, `${name}.png`) }).catch(() => {});
    const ctx0 = { s, F, sp, text, draftOf, waitText, waitFor, rowStates, counts, delta, shot, log, check, note, step, contacts, host, pub, routes, dir, N, label, facts, mem, sleep, rows, setLatency: (v) => { ttsLatency = v; }, failNow, failOnce, FAIL_VOICE, L };
    const chain = require('./chain.cjs');
    await chain.run(ctx0);
    const wall = (Date.now() - t0) / 1000;
    mem.peakBrowser = Math.max(mem.peakBrowser, rssTree(bpid)); mem.peakNode = Math.max(mem.peakNode, Math.round(process.memoryUsage().rss / 1048576));
    const heap = await sp.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1)).catch(() => -1);
    const studioHeap = await sp.evaluate(() => { try { const m = document.getElementById('studio').contentWindow.performance.memory; return m ? Math.round(m.usedJSHeapSize / 1048576) : -1; } catch { return -1; } }).catch(() => -1);
    const summary = { label, N, wallSecs: Math.round(wall * 10) / 10, assertionsPassed: pass, assertionsFailed: failN, stubRequests: { speechTotal: log.tts.length, speechOk: log.ttsOk.length, speechRefused: log.tts.length - log.ttsOk.length, researchWorker: log.worker.length, siteShots: log.shots.length, videoPublishes: log.publishes.length, storageUploads: s.state.uploads || 0, hostCalls: log.hostCalls.reduce((a, x) => ({ ...a, [x]: (a[x] || 0) + 1 }), {}), pageServerCalls: host.calls }, memoryMB: { chromiumTreePeakRSS: mem.peakBrowser, testProcessPeakRSS: mem.peakNode, studioJsHeapAtEnd: studioHeap, hostPageJsHeapAtEnd: heap, samples: mem.samples }, steps: rows.map((r) => ({ name: r.name, secs: r.secs, pass: r.pass, fail: r.fail, notes: r.notes })), consoleErrors: s.state.consoleErrors.slice(0, 5), pageErrors: s.state.errors.slice(0, 5), blocked: [...new Set(s.state.blocked)].slice(0, 20), facts, failures: rows.flatMap((r) => r.checks.filter((c) => !c.ok).map((c) => ({ step: r.name, ...c }))) };
    fs.writeFileSync(path.join(dir, 'summary.json'), JSON.stringify(summary, null, 1));
    await s.ctx.close();
    return { failed: failN, file: path.join(dir, 'summary.json') };
  } finally { clearInterval(memTimer); await browser.close(); }
};
