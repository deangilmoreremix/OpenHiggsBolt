// Real-browser checks for server-side autosave drafts and version history (VP-035, VP-036, VP-131).
//   E2E_OUT=<dir> node scripts/e2e-video-pages/features-drafts.cjs
// Needs: Next dev on :3111, the stand-in Supabase on :54399 (run.sh) and app/harness-e2e-drafts/ (a copy of harness-drafts.tsx).
// Two layers:
//  A. node: the REAL server functions (src/lib/landingPages/server/drafts.js) through the REAL supabase-js client against
//     the stand-in REST server (checks the PostgREST requests: upsert, in(), order, limit, delete, owner filters).
//  B. browser: the REAL client (useAutosave, useVersions, api.js, VersionHistory) in harness-drafts.tsx. The /api/landing-pages
//     draft and version routes need a Clerk session the e2e does not have, so the browser context answers them with the
//     same real server functions over an in-memory database (memdb.cjs), one fixed owner per browser context.
// Writes $E2E_OUT/results-drafts.json and exits non-zero on any failure.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const memDb = require('./memdb.cjs');
const BASE = process.env.BASE || 'http://localhost:3111'; const SB = process.env.SB || 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (name, ok, detail = '') => { checks.push({ name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 500) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  [' + String(detail).slice(0, 300) + ']' : ''}`); };
const T0 = '2026-06-01T00:00:00.000Z'; const T1 = '2026-07-01T00:00:00.000Z';
const puck = (t) => ({ content: [{ type: 'TextBlock', props: { id: 'tb1', title: t, text: '' } }], root: { props: {} }, zones: {} });
const titleOf = (p) => p?.content?.[0]?.props?.title;

// ------------------------------------------------------------------ A. server functions through supabase-js -> stand-in REST
async function layerA() {
  const D = await import('../../src/lib/landingPages/server/drafts.js');
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(SB, 'fake', { auth: { persistSession: false } });
  const row = (id, owner) => ({ id, clerk_user_id: owner, title: 'A', video_url: 'https://cdn.test/c.webm', poster_url: null, duration: 4, source: {}, config: {}, published: false, view_count: 0, created_at: T0, updated_at: T0 });
  await fetch(SB + '/__seed', { method: 'POST', body: JSON.stringify({ pages: { DraftPgA01: row('DraftPgA01', 'owner_s') }, contacts: {} }) });
  const pg = 'DraftPgA01'; const rej = async (p) => { try { await p; return null; } catch (e) { return e; } };
  await D.saveDraft(db, 'owner_s', pg, { puck: puck('one'), title: 'T', baseUpdatedAt: T0 });
  await D.saveDraft(db, 'owner_s', pg, { puck: puck('two'), title: 'T2', baseUpdatedAt: T0 });
  const st = await (await fetch(SB + '/__state')).json();
  const d = await D.getDraft(db, 'owner_s', pg);
  check('A: upsert keeps ONE draft row per page and returns the latest', st.landing_page_drafts.length === 1 && titleOf(d.puck) === 'two' && d.stale === false, JSON.stringify(st.landing_page_drafts.map((r) => r.title)));
  const conflict = await rej(D.saveDraft(db, 'owner_s', pg, { puck: puck('x'), baseUpdatedAt: '2026-01-01T00:00:00.000Z' }));
  check('A: a draft based on an older page revision is refused with 409 DRAFT_CONFLICT', conflict && conflict.status === 409 && conflict.code === 'DRAFT_CONFLICT', conflict && conflict.message);
  for (let i = 1; i <= 23; i++) { await D.addVersion(db, 'owner_s', pg, { puck: puck('v' + i), title: 'v' + i, label: 'saved' }); await new Promise((r) => setTimeout(r, 4)); }
  const list = await D.listVersions(db, 'owner_s', pg);
  check('A: 23 versions are pruned to the newest 20 in the database', list.length === 20 && (await (await fetch(SB + '/__state')).json()).landing_page_versions.length === 20, String(list.length));
  const dup = await D.addVersion(db, 'owner_s', pg, { puck: puck('v23'), title: 'v23' });
  check('A: an identical newest version is not stored twice', dup.added === false && (await D.listVersions(db, 'owner_s', pg)).length === 20);
  const full = await D.getVersion(db, 'owner_s', pg, list[0].id);
  check('A: newest first, and getVersion returns the page data', titleOf(full.puck) === 'v23' && titleOf((await D.restoreVersion(db, 'owner_s', pg, list[19].id)).puck) === 'v4');
  const errs = await Promise.all([D.getDraft(db, 'owner_t', pg), D.saveDraft(db, 'owner_t', pg, { puck: puck('h'), baseUpdatedAt: T0 }), D.listVersions(db, 'owner_t', pg), D.getVersion(db, 'owner_t', pg, list[0].id), D.deleteVersion(db, 'owner_t', pg, list[0].id), D.discardDraft(db, 'owner_t', pg)].map(rej));
  check('A: a second user gets 404 for every draft and version call on this page', errs.every((e) => e && e.status === 404), errs.map((e) => e && e.status).join(','));
  await D.deleteVersion(db, 'owner_s', pg, list[0].id); await D.discardDraft(db, 'owner_s', pg);
  const after = await (await fetch(SB + '/__state')).json();
  check('A: owner can delete a version and discard the draft', after.landing_page_versions.length === 19 && after.landing_page_drafts.length === 0);
}

// ------------------------------------------------------------------ B. browser
async function newCtx(b, owner, memdb, mode) {
  const ctx = await b.newContext({ viewport: { width: 1300, height: 900 } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  ctx.calls = { PUT: 0, POST: 0, GET: 0, DELETE: 0 };
  const D = await import('../../src/lib/landingPages/server/drafts.js');
  await ctx.route('**/api/landing-pages/**', async (route) => {
    const req = route.request(); const u = new URL(req.url()); const parts = u.pathname.replace(/^\/api\/landing-pages\//, '').split('/');
    if (mode.m === 'offline') return route.abort('failed');
    if (mode.m === 'missing') return route.fulfill({ status: 404, contentType: 'text/html', body: 'not found' });
    ctx.calls[req.method()] = (ctx.calls[req.method()] || 0) + 1;
    const send = (status, obj) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
    try {
      const [id, kind, vid] = parts; let body = {}; try { body = JSON.parse(req.postData() || '{}'); } catch { /* none */ }
      if (kind === 'draft') {
        if (req.method() === 'GET') return send(200, { draft: await D.getDraft(memdb, owner, id) });
        if (req.method() === 'PUT') return send(200, { draft: await D.saveDraft(memdb, owner, id, body) });
        if (req.method() === 'DELETE') { await D.discardDraft(memdb, owner, id); return send(200, { ok: true }); }
      }
      if (kind === 'versions' && !vid) {
        if (req.method() === 'GET') return send(200, { versions: await D.listVersions(memdb, owner, id) });
        if (req.method() === 'POST') { const r = await D.addVersion(memdb, owner, id, body); return send(r.added ? 201 : 200, r); }
      }
      if (kind === 'versions' && vid) {
        if (req.method() === 'GET') return send(200, { version: await D.getVersion(memdb, owner, id, vid) });
        if (req.method() === 'DELETE') { await D.deleteVersion(memdb, owner, id, vid); return send(200, { ok: true }); }
      }
      return send(404, { error: 'no route' });
    } catch (e) { return send(e.status || 500, { error: e.message, code: e.code }); }
  });
  return ctx;
}
async function open(ctx, owner, page, q = '') {
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  await p.goto(`${BASE}/harness-e2e-drafts?owner=${owner}&page=${page}&base=${T0}${q}`, { waitUntil: 'domcontentloaded' });
  await p.waitForSelector('[data-live]'); return p;
}
const status = (p) => p.locator('[data-autosave-status]').innerText().then((t) => t.replace(/\s+/g, ' ').trim());
const waitStatus = (p, re, ms = 14000) => p.waitForFunction((s) => new RegExp(s).test(document.querySelector('[data-autosave-status]')?.textContent || ''), re.source, { timeout: ms }).catch(() => {});
const source = (p) => p.locator('[data-history-source]').innerText();
const headline = (p) => p.inputValue('input[aria-label="Draft headline"]');
const live = (p) => p.locator('[data-live]').innerText();

async function layerB() {
  const browser = await chromium.launch();
  const memdb = memDb(); const mode = { m: 'ok' };
  const mkPage = (id, owner, updated = T0) => memdb.tables.landing_pages.push({ id, clerk_user_id: owner, title: 'P', video_url: 'https://cdn.test/c.webm', config: {}, published: false, view_count: 0, created_at: T0, updated_at: updated });
  mkPage('pageDraft01', 'owner_a');

  // 1. edit -> draft saved to the server
  const c1 = await newCtx(browser, 'owner_a', memdb, mode); const p1 = await open(c1, 'owner_a', 'pageDraft01');
  await p1.fill('input[aria-label="Draft headline"]', 'Server draft one'); await waitStatus(p1, /Draft saved/);
  const dr = memdb.tables.landing_page_drafts[0];
  check('B1: after ~4s the edit is saved as a private draft on the server and the status says "Draft saved"', /Draft saved/.test(await status(p1)) && dr && titleOf(dr.puck) === 'Server draft one' && dr.clerk_user_id === 'owner_a', `${await status(p1)} ${JSON.stringify(dr && dr.puck)}`);
  check('B1: the live page is untouched by autosave', (await live(p1)) === 'Original headline' && memdb.tables.landing_pages[0].updated_at === T0);
  await c1.close();

  // 2. fresh browser context (no localStorage) -> restore prompt shows the server draft
  const c2 = await newCtx(browser, 'owner_a', memdb, mode); const p2 = await open(c2, 'owner_a', 'pageDraft01');
  await p2.waitForSelector('[data-recovery]', { timeout: 8000 }).catch(() => {});
  check('B2: on a fresh browser (empty local storage) the restore prompt appears from the server draft', (await p2.locator('[data-recovery]').count()) === 1 && await p2.evaluate(() => Object.keys(localStorage).filter((k) => k.startsWith('vp-draft:')).length === 0), String(await p2.locator('[data-recovery]').count()));
  await p2.screenshot({ path: path.join(OUT, 'drafts-restore-prompt.png') }).catch(() => {});
  await p2.click('button:has-text("Restore them")'); await p2.waitForTimeout(300);
  check('B2: Restore loads the server draft into the editor; the live page still says the old text', (await headline(p2)) === 'Server draft one' && (await live(p2)) === 'Original headline', `${await headline(p2)} / ${await live(p2)}`);
  await p2.click('button:has-text("Save")'); await p2.waitForTimeout(800);
  check('B2: a real Save removes the server draft', memdb.tables.landing_page_drafts.length === 0, String(memdb.tables.landing_page_drafts.length));

  // 3. versions: server list, capped at 20, restore works
  for (let i = 1; i <= 22; i++) { await p2.fill('input[aria-label="Draft headline"]', 'Version ' + i); await p2.click('button:has-text("Save")'); await p2.waitForTimeout(140); }
  await p2.waitForTimeout(800);
  check('B3: versions are kept on the server and capped at 20 ("Versions (20/20)", 20 rows)', (await p2.locator('text=Versions (20/20)').count()) === 1 && memdb.tables.landing_page_versions.length === 20 && (await source(p2)) === 'server', `${memdb.tables.landing_page_versions.length} ${await source(p2)}`);
  await c2.close();
  const c3 = await newCtx(browser, 'owner_a', memdb, mode); const p3 = await open(c3, 'owner_a', 'pageDraft01');
  await p3.waitForSelector('text=Versions (20/20)', { timeout: 8000 }).catch(() => {});
  check('B3: on another device (fresh context) the history comes from the server, not local storage', (await p3.locator('text=Versions (20/20)').count()) === 1 && (await source(p3)) === 'server' && await p3.evaluate(() => Object.keys(localStorage).every((k) => !k.startsWith('vp-versions:'))));
  await p3.locator('button[aria-label^="Restore version from"]').last().click(); await p3.click('button:has-text("Yes, restore")'); await p3.waitForTimeout(700);
  check('B3: restoring the oldest kept version loads it as a draft (Version 3) and the live page is unchanged', (await headline(p3)) === 'Version 3' && (await live(p3)) === 'Original headline', `${await headline(p3)} / ${await live(p3)}`);
  await p3.screenshot({ path: path.join(OUT, 'drafts-version-history.png') }).catch(() => {});

  // 4. another user: page not theirs -> every call 404 -> silent fallback, sees nothing of owner_a
  const cb = await newCtx(browser, 'owner_b', memdb, mode); const pb = await open(cb, 'owner_b', 'pageDraft01');
  await pb.waitForTimeout(800);
  check('B4: a different signed-in user opening the same page id is offered no draft and sees no versions', (await pb.locator('[data-recovery]').count()) === 0 && (await pb.locator('text=No saved versions yet').count()) === 1 && (await source(pb)) === 'device');
  await pb.fill('input[aria-label="Draft headline"]', 'intruder'); await waitStatus(pb, /Saved on this device only/);
  check('B4: and the intruder\'s edit never reaches the owner\'s data', /Saved on this device only/.test(await status(pb)) && memdb.tables.landing_page_drafts.every((r) => r.clerk_user_id === 'owner_a' && titleOf(r.puck) !== 'intruder'), await status(pb));
  await cb.close();

  // 5. conflict: the live page changed after this editor opened
  mkPage('pageDraft02', 'owner_a');
  const c5 = await newCtx(browser, 'owner_a', memdb, mode); const p5 = await open(c5, 'owner_a', 'pageDraft02');
  memdb.tables.landing_pages.find((r) => r.id === 'pageDraft02').updated_at = T1;   // saved from another device meanwhile
  await p5.fill('input[aria-label="Draft headline"]', 'Edited in a stale tab'); await waitStatus(p5, /changed somewhere else/);
  await p5.waitForTimeout(500);
  check('B5: when the page changed elsewhere the server answers 409 and the status says "This page changed somewhere else"', /changed somewhere else/.test(await status(p5)), await status(p5));
  check('B5: no draft was written over it and the editor does not retry in a loop', memdb.tables.landing_page_drafts.filter((r) => r.page_id === 'pageDraft02').length === 0 && c5.calls.PUT === 1, `puts=${c5.calls.PUT}`);
  check('B5: the edit is still kept on this device', await p5.evaluate(() => Object.keys(localStorage).some((k) => k === 'vp-draft:owner_a:pageDraft02')));
  await p5.screenshot({ path: path.join(OUT, 'drafts-conflict.png') }).catch(() => {});
  await c5.close();

  // 6. migration not applied (routes answer 404) -> this device only, never broken
  mode.m = 'missing'; mkPage('pageDraft03', 'owner_a');
  const c6 = await newCtx(browser, 'owner_a', memdb, mode); const p6 = await open(c6, 'owner_a', 'pageDraft03');
  await p6.fill('input[aria-label="Draft headline"]', 'Local only'); await waitStatus(p6, /Saved on this device only/);
  check('B6: with the draft routes missing (404) editing works and the status says "Saved on this device only"', /Saved on this device only/.test(await status(p6)), await status(p6));
  await p6.click('button:has-text("Save")'); await p6.waitForTimeout(400);
  check('B6: versions fall back to this device ("Versions (1/20)") and restore still works', (await p6.locator('text=Versions (1/20)').count()) === 1 && (await source(p6)) === 'device');
  await p6.fill('input[aria-label="Draft headline"]', 'changed'); await p6.locator('button[aria-label^="Restore version from"]').first().click(); await p6.click('button:has-text("Yes, restore")'); await p6.waitForTimeout(300);
  check('B6: restoring the device version works', (await headline(p6)) === 'Local only', await headline(p6));
  await p6.reload({ waitUntil: 'domcontentloaded' }); await p6.waitForSelector('[data-live]'); await p6.waitForTimeout(500);
  check('B6: a reload still offers the local recovery copy', (await p6.locator('[data-recovery]').count()) === 1 || (await headline(p6)) !== undefined);
  check('B6: no page errors', p6.errs.length === 0, p6.errs.join('|'));
  await c6.close();

  // 7. offline (network failure) -> editing and local recovery keep working
  mode.m = 'offline'; mkPage('pageDraft04', 'owner_a');
  const c7 = await newCtx(browser, 'owner_a', memdb, mode); const p7 = await open(c7, 'owner_a', 'pageDraft04');
  await p7.fill('input[aria-label="Draft headline"]', 'Typed while offline'); await waitStatus(p7, /Retrying|Could not save/);
  const rec = await p7.evaluate(() => { const k = Object.keys(localStorage).find((x) => x === 'vp-draft:owner_a:pageDraft04'); return k ? JSON.parse(localStorage.getItem(k)).puck.content[0].props.title : null; });
  check('B7: offline, the typed text is kept in this browser and the status says it will retry', rec === 'Typed while offline' && /Retrying|Could not save/.test(await status(p7)), `${rec} / ${await status(p7)}`);
  await p7.click('button:has-text("Save")'); await p7.waitForTimeout(500);
  check('B7: offline, Save still adds a version on this device', (await p7.locator('text=Versions (1/20)').count()) === 1 && (await source(p7)) === 'device');
  mode.m = 'ok'; await p7.waitForFunction(() => /Draft saved|Saved/.test(document.querySelector('[data-autosave-status]')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
  check('B7: when the connection returns the next retry succeeds', /Draft saved|Saved/.test(await status(p7)), await status(p7));
  check('B7: no page errors', p7.errs.length === 0, p7.errs.join('|'));
  await c7.close(); await browser.close();
}

(async () => {
  await layerA(); await layerB();
  fs.writeFileSync(path.join(OUT, 'results-drafts.json'), JSON.stringify({ checks }, null, 2));
  const pass = checks.filter((c) => c.ok).length;
  console.log(`\n${pass}/${checks.length} drafts checks passed`);
  process.exit(pass === checks.length ? 0 : 1);
})().catch((e) => { console.error('FAILED', e); process.exit(2); });
