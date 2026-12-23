// Real-browser checks for the interactive-video report (VP-094 cue click rate, VP-096 field-level form abandonment):
//   E2E_OUT=<dir> CLIP=<webm> node scripts/e2e-video-pages/features-interactive-report.cjs
// Needs the dev server (BASE, default http://localhost:3111) and the stand-in Supabase (http://127.0.0.1:54399) from run.sh.
// What it proves, through the REAL public page, the REAL /events route and the REAL Analytics tab (harness-e2e-analytics):
//   cues      visitors are shown a timed button and a hotspot, some click the button; cue_shown/cue_click reach the stand-in by id only
//   fields    visitors fill in a form partly (box NAMES only reach the stand-in, never the values), one sends it
//   report    the Analytics tab, fed the rows the stand-in stored, shows the cue click rate and "Last box touched before leaving" with
//             exactly those counts, labels the cues from the saved design, and never shows what was typed
//   empty     the same tab with rows that hold no cue or box-name events shows the honest empty states and no numbers
// Writes $E2E_OUT/results-interactive-report.json. app/harness-e2e-analytics exists only while this runs (unless run.sh made it).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const DB = 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); const CLIP = process.env.CLIP;
fs.mkdirSync(OUT, { recursive: true });
if (!CLIP || !fs.existsSync(CLIP)) { console.error('Set CLIP to a playable .webm'); process.exit(2); }
const clipBytes = fs.readFileSync(CLIP);
const seedJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const J = JSON.stringify; const state = async () => (await fetch(`${DB}/__state`)).json();
const results = [];
function check(name, ok, detail = '', vp = []) { results.push({ vp, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 400) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${name}${!ok && detail ? '  [' + String(detail).slice(0, 240) + ']' : ''}`); }
const waitFor = async (fn, ms = 15000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await wait(300); } return null; };

const RUN = Date.now().toString(36); const CUEPAGE = `irc${RUN}c`; const FORMPAGE = `irc${RUN}f`;
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Interactive report demo', subhead: 'Watch the video.', bullets: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'yes', formTitle: 'Talk to us', formSubtitle: '', formFields: [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }, { key: 'company', label: 'Company', type: 'text', required: false }], submitLabel: 'Send', privacy: '', buttons: [] };
const CUES = [{ id: 'b1', type: 'cta', start: 0.3, label: 'Book a call', action: { kind: 'link', value: 'https://example.com/book' } }, { id: 'h1', type: 'hotspot', start: 0.3, end: 5, x: 0.4, y: 0.4, label: 'See pricing', action: { kind: 'link', value: 'https://example.com/pricing' } }];
const puckOf = (hero) => ({ content: [{ type: 'Hero', props: { id: 'hero-r1', ...HERO, ...hero } }], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} });
const rowOf = (id, hero) => ({ id, clerk_user_id: 'user_x', title: `Report ${id}`, video_url: 'https://cdn.test/clip.webm', poster_url: null, duration: 6, source: {}, config: { ...JSON.parse(JSON.stringify(seedJson.pages.StartPage01.config)), puck: puckOf(hero) }, published: true, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
let ip = 0;
async function visitor(b) {
  const ctx = await b.newContext({ viewport: { width: 1280, height: 900 }, extraHTTPHeaders: { 'x-forwarded-for': `10.66.${Math.floor(ip / 250)}.${ip++ % 250}` } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  await ctx.route(/^https:\/\/example\.com\b/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
  await ctx.route('https://cdn.test/**', (r) => {
    const rg = /bytes=(\d*)-(\d*)/.exec(r.request().headers().range || ''); const n = clipBytes.length;
    if (!rg) return r.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-length': String(n) }, body: clipBytes });
    const a = rg[1] === '' ? Math.max(0, n - Number(rg[2])) : Number(rg[1]); const z = rg[1] === '' || rg[2] === '' ? n - 1 : Math.min(Number(rg[2]), n - 1);
    return r.fulfill({ status: 206, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${n}`, 'content-length': String(z - a + 1) }, body: clipBytes.subarray(a, z + 1) });
  });
  const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  return p;
}
async function open(p, id) {
  await p.goto(`${BASE}/p/${id}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
  await p.waitForSelector('.pk-page', { timeout: 90000 });
  await p.waitForFunction(() => [...document.querySelectorAll('.pk-page *')].slice(0, 400).some((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))), null, { timeout: 90000 });
  await p.waitForSelector('video', { timeout: 60000 }); await p.waitForTimeout(1200);
}
const sidOf = (p, id) => p.evaluate((pid) => sessionStorage.getItem(`vp-s-${pid}`), id);
const flush = async (p) => { await wait(400); await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await wait(1200); };
const toRow = (r) => { const d = r.detail || {}; return { eventId: r.event_id || `r${r.session_id}${r.kind}`, session: r.session_id, kind: r.kind, ts: Date.parse(r.ts), contactId: r.contact_id || '', device: r.device || '', source: r.source || '', variant: r.variant || '', componentId: d.componentId || '', clipId: d.clipId || '', experimentId: d.experimentId || '', revision: Number(d.revision) || 0, value: d.value ?? null, ...(d.from !== undefined ? { from: d.from } : {}), ...(d.to !== undefined ? { to: d.to } : {}) }; };

(async () => {
  const harnessDir = path.join(__dirname, '..', '..', 'app', 'harness-e2e-analytics'); const hadHarness = fs.existsSync(harnessDir);
  await fetch(`${DB}/__seed`, { method: 'POST', body: J({ pages: { [CUEPAGE]: rowOf(CUEPAGE, { viewerExtras: 'yes', viewerCues: J(CUES), showForm: 'no' }), [FORMPAGE]: rowOf(FORMPAGE, {}) } }) });
  const b = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  try {
    // ---------------------------------------------------------------- cues: 3 visitors see both cues, 1 clicks the button
    for (let i = 0; i < 3; i += 1) {
      const p = await visitor(b); await open(p, CUEPAGE);
      await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); });
      await p.waitForFunction(() => document.querySelector('video').currentTime > 0.6, null, { timeout: 20000 });
      await p.waitForSelector('.pk-cuebox-cta', { timeout: 15000 }); await p.waitForSelector('.pk-hotspot', { timeout: 15000 });
      await p.evaluate(() => document.querySelector('video').pause()); await wait(400);
      if (i === 0) await p.locator('.pk-cuebox-cta').first().evaluate((a) => { a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click(); });
      await flush(p); await p.context().close();
    }
    // ---------------------------------------------------------------- fields: 4 visitors touch boxes by name; 1 sends
    const plan = [['name'], ['name', 'email'], ['name', 'email'], ['name', 'email', 'company']]; const names = ['name', 'email', 'company'];
    for (let i = 0; i < plan.length; i += 1) {
      const p = await visitor(b); await open(p, FORMPAGE); const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
      for (const n of plan[i]) { const el = f.locator(`[name=${n}]`); await el.click(); await el.fill(n === 'email' ? `typed.${RUN}.${i}@example.org` : 'Typed words'); }
      if (i === plan.length - 1) await f.locator('button[type=submit]').first().click();
      await flush(p); await p.context().close();
    }
    await wait(1500);
    const st = await state();
    const mineC = st.interactions.filter((r) => r.page_id === CUEPAGE); const mineF = st.interactions.filter((r) => r.page_id === FORMPAGE);
    check('cues reached the stand-in by id only: 3 visits shown the button and the hotspot, 1 click on the button', J([mineC.filter((r) => r.kind === 'cue_shown' && r.detail.componentId === 'cue-b1').length, mineC.filter((r) => r.kind === 'cue_shown' && r.detail.componentId === 'cue-h1').length, mineC.filter((r) => r.kind === 'cue_click').map((r) => r.detail.componentId)]) === J([3, 3, ['cue-b1']]), J(mineC.filter((r) => /cue/.test(r.kind)).map((r) => [r.kind, r.detail.componentId])), ['VP-094']);
    const ffRows = mineF.filter((r) => r.kind === 'form_start' && /^ff-/.test(r.detail.componentId || ''));
    check('box names reached the stand-in as ff-1-<name>, one per move to a different box, in order, per visit', new Set(ffRows.map((r) => r.session_id)).size === 4 && ffRows.every((r) => /^ff-1-(name|email|company)$/.test(r.detail.componentId)) && ffRows.length === 1 + 2 + 2 + 3, J(ffRows.map((r) => r.detail.componentId)), ['VP-096']);
    check('no typed value, e-mail address or visitor id reached the backend with the cues or box names', !/Typed words|typed\.|@example|vp-vid/.test(J([...mineC, ...mineF].map((r) => r.raw))), '', ['VP-094', 'VP-096']);

    // ---------------------------------------------------------------- report: the real Analytics tab fed the stored rows
    fs.mkdirSync(harnessDir, { recursive: true }); fs.copyFileSync(path.join(__dirname, 'harness-analytics.tsx'), path.join(harnessDir, 'page.tsx'));
    const json = (route, obj) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(obj) });
    const tab = async (rows, config) => {
      const ctx = await b.newContext({ viewport: { width: 1500, height: 1200 } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
      const p = await ctx.newPage(); p.errs = []; p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
      await p.route('**/__e2e/setup**', (r) => json(r, { pageId: CUEPAGE, published: true, config }));
      await p.route(/\/api\//, (r) => { const u = new URL(r.request().url()); if (/\/stats$/.test(u.pathname)) return json(r, { stats: { views: 7, plays: 3, completes: 0, ctaClicks: 1, leads: 1, uniqueContacts: 0, likes: 0 } }); if (/\/interactions$/.test(u.pathname)) return json(r, { available: true, rows }); if (/\/heat$/.test(u.pathname)) return json(r, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } }); return json(r, {}); });
      await p.goto(`${BASE}/harness-e2e-analytics`, { waitUntil: 'domcontentloaded', timeout: 240000 });
      await p.waitForSelector('section[aria-label="Insights"]', { timeout: 180000 }); await p.waitForTimeout(800);
      return { p, ctx };
    };
    const cell = (p, caption) => p.locator('table').filter({ has: p.locator('caption', { hasText: caption }) }).first().evaluate((t) => [...t.querySelectorAll('tbody tr')].map((tr) => [...tr.children].map((c) => c.textContent.trim())));
    const rows = [...mineC, ...mineF].map(toRow).concat(st.interactions.filter((r) => r.page_id === FORMPAGE && r.kind === 'lead').map(toRow));
    const config = { puck: puckOf({ viewerExtras: 'yes', viewerCues: J(CUES), showForm: 'no' }) };
    {
      const { p, ctx } = await tab(rows, config);
      const cues = await cell(p, 'Cue click rate');
      check('the Analytics tab shows each cue by its saved label with shown, clicked and the rate: Book a call 3/1/33.3%, See pricing 3/0/0%', J(cues.map((r) => [r[0], r[2], r[3], r[4]])) === J([['Book a call (b1)', '3', '1', '33.3%'], ['See pricing (h1)', '3', '0', '0%']]), J(cues), ['VP-094']);
      const last = await cell(p, 'Last box touched before leaving form 1');
      check('the tab names the last box touched before leaving: email 2 of the 3 who left, name 1; company only touched by the sender', J(last.map((r) => [r[0], r[1], r[2]])) === J([['email', '3', '2'], ['name', '4', '1'], ['company', '1', '0']]), J(last), ['VP-096']);
      const text = await p.locator('section[aria-label="Insights"]').innerText();
      check('what visitors typed is nowhere in the report', !/Typed words|typed\.\d|@example/.test(text), text.slice(0, 120), ['VP-096']);
      await p.screenshot({ path: path.join(OUT, 'interactive-report.png'), fullPage: true });
      check('no page error in the Analytics tab', p.errs.length === 0, p.errs.join(' | '));
      await ctx.close();
    }
    // ---------------------------------------------------------------- empty: rows with no cue or box-name events
    {
      const plain = [{ eventId: 'plain000001', session: 'plainsess0001', kind: 'view', ts: Date.now(), device: 'desktop' }, { eventId: 'plain000002', session: 'plainsess0001', kind: 'form_start', ts: Date.now() + 5, componentId: 'form-1', value: 1 }];
      const { p, ctx } = await tab(plain, config);
      const text = await p.locator('section[aria-label="Insights"]').innerText();
      check('with no cue or box-name events the tab says so and shows no cue table and no box-name table', /No timed buttons, hotspots or questions have been shown to visitors yet/.test(text) && /No box names recorded yet/.test(text) && (await p.locator('table caption', { hasText: /Cue click rate|Last box touched/ }).count()) === 0, text.slice(-400), ['VP-094', 'VP-096']);
      await ctx.close();
    }
  } catch (e) { check('the spec ran to the end', false, e && e.stack || e); } finally {
    await b.close(); if (!hadHarness) fs.rmSync(harnessDir, { recursive: true, force: true });
    fs.writeFileSync(path.join(OUT, 'results-interactive-report.json'), J({ spec: 'features-interactive-report', checks: results, notTestable: [] }, null, 1));
    const bad = results.filter((r) => !r.ok).length; console.log(`\n${results.length - bad}/${results.length} checks passed`); process.exit(bad ? 1 : 0);
  }
})().catch((e) => { console.error(e); process.exit(2); });
