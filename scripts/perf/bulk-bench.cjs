#!/usr/bin/env node
// LOCAL STAND-IN MEASUREMENTS. Times the app's real bulk-campaign modules against the stand-in Supabase (scripts/e2e-video-pages/fake-supabase.cjs).
// Not production numbers: the stand-in has no auth, no database, no RLS and (unless LAT_MS is set) no network latency; the machine is a small sandbox.
//
//   node scripts/perf/bulk-bench.cjs                 all scenarios, writes docs/video-pages/browser-results/perf-bulk.json
//   node scripts/perf/bulk-bench.cjs --quick         30 and 100 only
//   LAT_MS=30 (default) simulated per-request latency added in the client before each stand-in request
//
// Outreach: createBulkDriver + makeBulkWorker + createPageMaker (apps/video-outreach/src/lib/outreach/*) with the app's own options
//   (chunks of 10, 3 at a time, 250 ms pause between chunks, up to 3 attempts). The host function that makes a page (window.__ovCreatePersonalPage in the
//   app) is replaced by a function that does the same two writes the route does (a contact insert and a variant update) against the stand-in over HTTP.
//   The Next.js API route and Clerk are NOT in the loop.
// Video Pages: the real state functions of src/lib/landingPages/enhance/campaign.js (prepareVariants, createBatch, nextChunk, markRunning, markDone,
//   markFailed, cancelBatch, resumeBatch, retryFailed). The loop mirrors CampaignPanel.runV / run (chunks of 5, saved one by one with allSettled); the panel itself is React and is not mounted here.
// Every scenario runs in its own child process, so peak RSS is that scenario's own. "Reload" = SIGKILL of the child mid-run, then a new child reads the saved run.
const { spawn } = require('child_process'); const fs = require('fs'); const path = require('path'); const os = require('os'); const http = require('http');
const { pathToFileURL } = require('url');
const ROOT = path.resolve(__dirname, '../..'); const OUT = path.join(ROOT, 'docs/video-pages/browser-results/perf-bulk.json');
const PORT = Number(process.env.FAKE_PORT) || 54398; const BASE = `http://127.0.0.1:${PORT}`; const LAT = Number(process.env.LAT_MS ?? 30);
const imp = (rel) => import(pathToFileURL(path.join(ROOT, rel)).href);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---------------------------------------------------------------------------------------------------------------- child side
async function api(method, p, body, extra = {}) {
  if (LAT) await sleep(LAT);
  const r = await fetch(BASE + p, { method, headers: { 'content-type': 'application/json', prefer: 'return=representation', ...extra }, body: body === undefined ? undefined : JSON.stringify(body) });
  if (!r.ok) throw new Error(`${method} ${p.split('?')[0]} ${r.status}`);
  return r.status === 204 ? null : r.json();
}
function fileStorage(file) { // localStorage-shaped, written through to a file so a killed process leaves its saved run behind
  let data = {}; try { data = JSON.parse(fs.readFileSync(file, 'utf8')); } catch { /* new */ }
  const flush = () => fs.writeFileSync(file, JSON.stringify(data));
  return { getItem: (k) => (k in data ? data[k] : null), setItem: (k, v) => { data[k] = String(v); flush(); }, removeItem: (k) => { delete data[k]; flush(); }, _bytes: () => Object.values(data).reduce((s, v) => s + v.length, 0) };
}
const mem = () => { const m = process.memoryUsage(); return { rss: m.rss, heap: m.heapUsed }; };
function sampler() { let peakRss = 0; let peakHeap = 0; const t = setInterval(() => { const m = mem(); peakRss = Math.max(peakRss, m.rss); peakHeap = Math.max(peakHeap, m.heap); }, 20); return { stop: () => { clearInterval(t); const m = mem(); peakRss = Math.max(peakRss, m.rss); peakHeap = Math.max(peakHeap, m.heap); return { peakRssMB: +(peakRss / 1048576).toFixed(1), peakHeapMB: +(peakHeap / 1048576).toFixed(1) }; } }; }
const FLAKY = Number(process.env.FLAKY || 0); let flakyN = 0; const flaky = () => { flakyN += 1; return FLAKY > 0 && flakyN % FLAKY === 0; };

async function childOutreach({ n, store, mode, killAfterDone }) {
  const bc = await imp('apps/video-outreach/src/lib/outreach/bulkCampaign.js'); const drv = await imp('apps/video-outreach/src/lib/outreach/bulkDriver.js');
  const steps = await imp('apps/video-outreach/src/lib/outreach/bulkSteps.js'); const pp = await imp('apps/video-outreach/src/lib/outreach/personalPage.js');
  const storage = fileStorage(store.storage); const draftFile = store.draft;
  let draft;
  if (fs.existsSync(draftFile)) draft = JSON.parse(fs.readFileSync(draftFile, 'utf8'));
  else {
    const contacts = Array.from({ length: n }, (_, i) => ({ id: `pr${String(i).padStart(4, '0')}x`, firstName: `First${i}`, lastName: `Last${i}`, company: `Business ${i}`, website: `https://biz${i}.example`, email: `p${i}@biz${i}.example` }));
    draft = { name: 'Bench campaign', contacts, campaign: { links: [] }, video: { url: 'https://cdn.example/v.mp4', duration: 4 }, cta: { label: 'Book', url: 'https://example.com/book' }, page: { template: 'puck-spark' },
      research: Object.fromEntries(contacts.map((c, i) => [c.id, { identity: `biz${i}.example`, approved: { businessName: c.company, service: `Service ${i}` } }])) };
  }
  const persist = () => fs.writeFileSync(draftFile, JSON.stringify(draft));
  let stats = { requests: 0 };
  const host = async (input) => { // what the app's host does for one prospect, against the stand-in
    if (flaky()) throw new Error('stand-in 503');
    let master = input.masterPageId;
    if (!master) { master = 'MasterPg' + Math.random().toString(36).slice(2, 8); await api('POST', '/rest/v1/landing_pages', { id: master, clerk_user_id: 'user_bench', title: input.title || 'Bench', published: false, config: {} }); stats.requests += 1; }
    const contactId = input.existing?.contactId || `ct${Math.random().toString(36).slice(2, 12)}`;
    if (!input.existing) { await api('POST', '/rest/v1/landing_page_contacts', { id: contactId, page_id: master, clerk_user_id: 'user_bench', fields: { firstname: input.contact.firstname, company: input.contact.company } }); stats.requests += 1; }
    await api('PATCH', `/rest/v1/landing_page_contacts?id=eq.${contactId}`, { fields: { firstname: input.contact.firstname, company: input.contact.company, variant: input.variant } }); stats.requests += 1;
    return { pageId: master, masterPageId: master, contactId, url: `https://smartvid.example/p/${master}?c=${contactId}`, published: false };
  };
  const maker = pp.createPageMaker({ getDraft: () => draft, recOf: (c) => draft.research[c.id], profileOf: () => null, factsStatusOf: () => 'approved', host: () => host, persist });
  const worker = steps.makeBulkWorker({ getDraft: () => draft, recOf: (c) => draft.research[c.id], profileOf: () => null, makePage: maker.make, persist, options: () => ({ thumbnails: false, pages: true }) });
  const driver = drv.createBulkDriver({ storage, ownerId: () => 'owner_bench', campaignId: () => 'bench', listIds: () => draft.contacts.map((c) => c.id), worker });
  const sm = sampler(); const t0 = Date.now(); const out = { n, mode };
  const snap = () => driver.snapshot();
  if (mode === 'full') { await driver.start(bc.stageLimit(n)); }
  else if (mode === 'cancel-resume') {
    const p = driver.start(bc.stageLimit(n)); while (!(snap().counts?.done >= Math.floor(n * 0.4))) await sleep(10);
    const c0 = Date.now(); await driver.cancel(); out.cancelSettleMs = Date.now() - c0; out.afterCancel = snap().counts; await p; out.runStateAfterCancel = snap().run.state;
    const r0 = Date.now(); await driver.continueRun(); out.resumeMs = Date.now() - r0;
  } else if (mode === 'kill-me') { // run until killed from outside
    driver.start(bc.stageLimit(n)); process.send?.({ ready: true });
    await new Promise(() => {});
  } else if (mode === 'recover') {
    const s = snap(); out.beforeRecover = { counts: s.counts, interrupted: s.interrupted, canContinue: s.canContinue };
    const r0 = Date.now(); await driver.continueRun(); out.recoverMs = Date.now() - r0;
  }
  const s = snap(); const peak = sm.stop();
  Object.assign(out, { wallMs: Date.now() - t0, final: s.counts, state: s.run?.state, savedRunKB: +(storage._bytes() / 1024).toFixed(1), ...peak, hostCalls: stats.requests, flakyEvery: FLAKY || 0 });
  if (s.canRetry) { const r0 = Date.now(); await driver.retry(); out.retryMs = Date.now() - r0; out.afterRetry = driver.snapshot().counts; }
  return out;
}

async function childVp({ n, store, mode }) {
  const c = await imp('src/lib/landingPages/enhance/campaign.js'); const CHUNK = 5; // CHUNK_SIZE in CampaignPanel.tsx
  const PAGE = 'BenchPage01'; const OWNER = 'user_bench'; const storage = fileStorage(store.storage);
  const sm = sampler(); const t0 = Date.now(); const out = { n, mode, requestedContacts: n, maxBatch: c.MAX_BATCH };
  let reqs = 0; const call = async (...a) => { reqs += 1; if (flaky()) throw new Error('stand-in 503'); return api(...a); };
  // 1. add contacts, in chunks of 5 (CampaignPanel.run)
  const customers = Array.from({ length: n }, (_, i) => ({ id: `cust${i}`, fields: { firstname: `First${i}`, lastname: `Last${i}`, company: `Business ${i}` } }));
  const ids = customers.map((x) => x.id);
  let add = storage.getItem(c.batchKey(OWNER, PAGE)) ? c.loadBatch(storage, OWNER, PAGE) : c.createBatch({ id: 'a1', pageId: PAGE, ownerId: OWNER, itemIds: ids });
  if (mode === 'recover') add = c.resumeBatch(add);
  const keep = (b) => { add = b; c.saveBatch(storage, b); };
  keep(add);
  let cancelled = false;
  const runAdd = async () => {
    for (;;) {
      if (!add || add.state !== 'running') break; const chunk = c.nextChunk(add, CHUNK); if (!chunk.length) break; keep(c.markRunning(add, chunk));
      try {
        await call('POST', '/rest/v1/landing_page_contacts', chunk.map((id) => ({ id: 'ct_' + id, page_id: PAGE, clerk_user_id: OWNER, fields: customers.find((x) => x.id === id).fields })));
        chunk.forEach((id) => keep(c.markDone(add, id)));
      } catch (e) { chunk.forEach((id) => keep(c.markFailed(add, id, e.message))); }
      if (mode === 'kill-me' && process.send && !cancelled) { cancelled = true; process.send({ ready: true }); }
    }
  };
  if (mode === 'cancel-resume') {
    const p = runAdd(); while (!(add.items.filter((i) => i.status === 'done').length >= Math.floor(Math.min(n, c.MAX_BATCH) * 0.4))) await sleep(5);
    const c0 = Date.now(); keep(c.cancelBatch(add)); await p; out.cancelSettleMs = Date.now() - c0; out.afterCancel = c.counts(add);
    const r0 = Date.now(); keep(c.resumeBatch(add)); await runAdd(); out.resumeMs = Date.now() - r0;
  } else if (mode === 'kill-me') { runAdd(); await new Promise(() => {}); }
  else { const r0 = Date.now(); await runAdd(); if (mode === 'recover') out.recoverMs = Date.now() - r0; }
  if (add.items.some((i) => i.status === 'failed')) { const r0 = Date.now(); keep(c.retryFailed(add)); await runAdd(); out.retryMs = Date.now() - r0; }
  out.contactsAdded = c.counts(add);
  // 2. prepare + save one variant per contact (CampaignPanel.runV): from cached profiles, saved one by one with allSettled
  const contacts = add.items.filter((i) => i.status === 'done').map((i) => ({ id: 'ct_' + i.id, fields: customers.find((x) => x.id === i.id).fields }));
  const profiles = {}; contacts.forEach((ct, i) => { profiles[c.businessKey(ct)] = { revision: 1, business: { name: { value: ct.fields.company } }, assets: [{ id: 'a', type: 'image', approved: true, rights: 'owned', url: `https://biz${i}.example/p.jpg` }], services: [{ name: 'Service', description: 'Does the service.', approved: true }], products: [] }; });
  const p0 = Date.now(); const items = c.prepareVariants(contacts, profiles, {}); out.prepareMs = Date.now() - p0; out.prepared = items.length; out.readiness = c.readinessReport(items).ready;
  let v = c.createBatch({ id: 'v1', pageId: PAGE + ':v', ownerId: OWNER, itemIds: items.filter((i) => i.status === 'ready').map((i) => i.contactId) });
  const v0 = Date.now(); let peakInFlight = 0; let inFlight = 0;
  for (;;) {
    if (v.state !== 'running') break; const chunk = c.nextChunk(v, CHUNK); if (!chunk.length) break; v = c.markRunning(v, chunk);
    const res = await Promise.allSettled(chunk.map(async (id) => { inFlight += 1; peakInFlight = Math.max(peakInFlight, inFlight); try { await call('PATCH', `/rest/v1/landing_page_contacts?id=eq.${id}`, { fields: { ...contacts.find((x) => x.id === id).fields, variant: items.find((i) => i.contactId === id).variant } }); } finally { inFlight -= 1; } }));
    res.forEach((r, i) => { v = r.status === 'fulfilled' ? c.markDone(v, chunk[i]) : c.markFailed(v, chunk[i], r.reason.message); }); c.saveBatch(storage, v);
  }
  if (v.items.some((i) => i.status === 'failed')) { v = c.retryFailed(v); for (;;) { const ch = c.nextChunk(v, CHUNK); if (!ch.length) break; v = c.markRunning(v, ch); const res = await Promise.allSettled(ch.map((id) => call('PATCH', `/rest/v1/landing_page_contacts?id=eq.${id}`, { fields: { variant: items.find((i) => i.contactId === id).variant } }))); res.forEach((r, i) => { v = r.status === 'fulfilled' ? c.markDone(v, ch[i]) : c.markFailed(v, ch[i], r.reason.message); }); } }
  out.variantSaveMs = Date.now() - v0; out.variantsSaved = c.counts(v); out.peakParallelRequests = peakInFlight;
  Object.assign(out, { wallMs: Date.now() - t0, requests: reqs, savedRunKB: +(storage._bytes() / 1024).toFixed(1), flakyEvery: FLAKY || 0, ...sm.stop() });
  return out;
}

if (process.argv[2] === '--child') {
  const cfg = JSON.parse(process.argv[3]);
  (cfg.kind === 'outreach' ? childOutreach(cfg) : childVp(cfg)).then((o) => { fs.writeFileSync(cfg.result, JSON.stringify(o)); process.exit(0); }).catch((e) => { fs.writeFileSync(cfg.result, JSON.stringify({ error: String(e && e.stack || e) })); process.exit(1); });
  return;
}

// ---------------------------------------------------------------------------------------------------------------- parent side
const state = () => new Promise((res, rej) => http.get(BASE + '/__state', (r) => { let b = ''; r.on('data', (d) => (b += d)); r.on('end', () => res(JSON.parse(b))); }).on('error', rej));
const runChild = (cfg, { killAt } = {}) => new Promise((resolve) => {
  const file = path.join(os.tmpdir(), `bulkb-${process.pid}-${Math.random().toString(36).slice(2, 7)}.json`); cfg.result = file;
  const ch = spawn(process.execPath, ['--import', path.join(__dirname, 'jsx-register.mjs'), '--no-warnings', __filename, '--child', JSON.stringify(cfg)], { stdio: ['ignore', 'inherit', 'inherit', 'ipc'], env: { ...process.env, ...(cfg.env || {}) } });
  let killed = false;
  if (killAt) ch.on('message', async () => { // wait until `killAt` records exist on the stand-in, then SIGKILL (a closed or crashed tab)
    for (;;) { const s = await state(); const k = killAt.what === 'contacts' ? Object.keys(s.contacts).length : 0; if (k >= killAt.count) break; await sleep(5); }
    killed = true; ch.kill('SIGKILL');
  });
  ch.on('exit', (code) => { let r = {}; try { r = JSON.parse(fs.readFileSync(file, 'utf8')); fs.unlinkSync(file); } catch { r = killed ? { killed: true } : { error: 'no result, exit ' + code }; } resolve(killed ? { killed: true, pid: ch.pid } : r); });
});
const reset = async () => { await fetch(BASE + '/__reset', { method: 'POST' }); };
const tmpStore = (tag) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), 'bulkb-' + tag + '-')); return { dir: d, storage: path.join(d, 'storage.json'), draft: path.join(d, 'draft.json') }; };

(async () => {
  const fake = spawn(process.execPath, [path.join(ROOT, 'scripts/e2e-video-pages/fake-supabase.cjs')], { env: { ...process.env, FAKE_PORT: String(PORT), SEED: '' }, stdio: 'ignore' });
  const fakePid = fake.pid; const results = { label: 'LOCAL STAND-IN MEASUREMENTS (not production)', node: process.version, platform: `${process.platform}/${process.arch}`, cpus: os.cpus().length, totalMemGB: +(os.totalmem() / 2 ** 30).toFixed(1), simulatedLatencyMsPerRequest: LAT, standInPid: fakePid, when: new Date().toISOString(), outreach: {}, videoPages: {} };
  try {
    for (let i = 0; i < 60; i++) { try { await state(); break; } catch { await sleep(100); } }
    const sizes = process.argv.includes('--quick') ? [30, 100] : [30, 100, 250, 500];
    for (const n of sizes) {
      let st = tmpStore('o' + n); results.outreach['full-' + n] = await runChild({ kind: 'outreach', n, store: st, mode: 'full' });
      const s = await state(); const r = results.outreach['full-' + n]; r.standIn = { contacts: Object.keys(s.contacts).length, pages: Object.keys(s.pages).length, withVariant: Object.values(s.contacts).filter((c) => c.fields && c.fields.variant).length }; fs.rmSync(st.dir, { recursive: true, force: true }); await reset();
      console.log('outreach', n, JSON.stringify({ wallMs: r.wallMs, done: r.final && r.final.done, failed: r.final && r.final.failed, rss: r.peakRssMB, standIn: r.standIn }));
    }
    for (const n of sizes) {
      await reset(); const st = tmpStore('v' + n); const r = results.videoPages['full-' + n] = await runChild({ kind: 'vp', n, store: st, mode: 'full' }); fs.rmSync(st.dir, { recursive: true, force: true });
      console.log('vp', n, JSON.stringify({ wallMs: r.wallMs, added: r.contactsAdded, saved: r.variantsSaved, rss: r.peakRssMB, error: r.error }));
    }
    // cancel + resume at 100, both pipelines
    for (const kind of ['outreach', 'vp']) {
      await reset(); const st = tmpStore('c' + kind); const r = (kind === 'outreach' ? results.outreach : results.videoPages)['cancel-resume-100'] = await runChild({ kind, n: 100, store: st, mode: 'cancel-resume' }); fs.rmSync(st.dir, { recursive: true, force: true });
      console.log('cancel-resume', kind, JSON.stringify(r).slice(0, 300));
    }
    // reload recovery at 100: SIGKILL the child after 35 records reach the stand-in, then a new process reads the saved run and continues
    for (const kind of ['outreach', 'vp']) {
      await reset(); const before = Object.keys((await state()).contacts).length; const st = tmpStore('k' + kind);
      const killed = await runChild({ kind, n: 100, store: st, mode: 'kill-me' }, { killAt: { what: 'contacts', count: before + 35 } });
      const at = await state(); const written = Object.keys(at.contacts).length - before;
      const rec = await runChild({ kind, n: 100, store: st, mode: 'recover' });
      const s2 = await state(); const all = Object.values(s2.contacts);
      const keyOf = (c) => c.fields && c.fields.company;
      const dupes = all.length - new Set(all.map(keyOf)).size;
      (kind === 'outreach' ? results.outreach : results.videoPages)['reload-recovery-100'] = { killedProcess: !!killed.killed, recordsOnStandInAtKill: written, afterRecovery: rec, contactsOnStandInAfter: all.length - before, duplicateRecordsAfter: dupes, withVariantAfter: all.filter((c) => c.fields && c.fields.variant).length };
      fs.rmSync(st.dir, { recursive: true, force: true }); console.log('reload', kind, JSON.stringify((kind === 'outreach' ? results.outreach : results.videoPages)['reload-recovery-100']).slice(0, 400));
    }
    // injected failures at 100: every 9th stand-in request answers an error; Retry failed finishes the rest
    for (const kind of ['outreach', 'vp']) {
      await reset(); const st = tmpStore('f' + kind); const r = (kind === 'outreach' ? results.outreach : results.videoPages)['injected-failures-100'] = await runChild({ kind, n: 100, store: st, mode: 'full', env: { FLAKY: '9' } }, {}); fs.rmSync(st.dir, { recursive: true, force: true });
      console.log('flaky', kind, JSON.stringify(r).slice(0, 300));
    }
  } finally { fake.kill('SIGTERM'); }
  fs.mkdirSync(path.dirname(OUT), { recursive: true }); fs.writeFileSync(OUT, JSON.stringify(results, null, 2)); console.log('wrote', OUT);
})();
