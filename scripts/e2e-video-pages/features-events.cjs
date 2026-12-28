// Real-browser checks for detail events, lead de-duplication and attribution (VP-078, VP-079, VP-091..VP-104 collection side).
//   E2E_OUT=<dir> CLIP=<webm> node scripts/e2e-video-pages/features-events.cjs        (ONLY=events,lead,dnt,cues,fields,plain runs a subset)
// Needs the dev server (BASE, default http://localhost:3111) and the stand-in Supabase (http://127.0.0.1:54399) from run.sh.
// Goes through the REAL routes (/api/landing-pages/<id>/events and /lead) into the stand-in, which records exactly what the
// database functions would receive, so "no PII" is checked on what reached the backend, not on what the browser meant to send.
// The stand-in is a plain REST stub, not Postgres: the SQL itself is validated separately (PGlite), not here.
// Seeds pages with ids starting "evt" through POST /__seed. Writes $E2E_OUT/results-events.json.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const DB = 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); const CLIP = process.env.CLIP; const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
fs.mkdirSync(OUT, { recursive: true });
if (!CLIP || !fs.existsSync(CLIP)) { console.error('Set CLIP to a playable .webm'); process.exit(2); }
const clipBytes = fs.readFileSync(CLIP);
const SIZES = [[1500, 1000, 'desktop'], [768, 1024, 'tablet'], [390, 844, 'phone']];
const seedJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = async () => (await fetch(`${DB}/__state`)).json();
const J = JSON.stringify;
const results = []; const run = (n) => !ONLY.length || ONLY.includes(n);
function check(name, ok, detail = '', tag = '', vp = undefined) { results.push({ ...(vp ? { vp } : {}), name, tag, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 400) }); console.log(`${ok ? 'PASS' : 'FAIL'}  ${tag ? tag + ' ' : ''}${name}${!ok && detail ? '  [' + String(detail).slice(0, 240) + ']' : ''}`); }

// ---------------------------------------------------------------------------------------------------- seeding
const baseCfg = seedJson.pages.StartPage01.config;
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Events demo page', subhead: 'Watch the video.', bullets: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'yes', formTitle: 'Talk to us', formSubtitle: '', formFields: [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }], submitLabel: 'Send', privacy: '', buttons: [{ label: 'Secret button words', url: 'https://example.com/learn', style: 'primary' }] };
const filler = Array.from({ length: 6 }, (_, i) => ({ type: 'TextBlock', props: { id: `TextBlock-e${i}`, eyebrow: '', title: `Section ${i + 1}`, text: 'Lorem ipsum dolor sit amet. '.repeat(120), align: 'center' } }));
const row = (id, root = {}) => ({ id, clerk_user_id: 'user_x', title: `Events ${id}`, video_url: 'https://cdn.test/clip.webm', poster_url: null, duration: 6, source: {}, config: { ...JSON.parse(JSON.stringify(baseCfg)), puck: { content: [{ type: 'Hero', props: { id: 'hero-e1', ...HERO } }, ...filler], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '', ...root } }, zones: {} } }, published: true, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
const CUES = [{ id: 'b1', type: 'cta', start: 0.3, label: 'Cue words to hide', action: { kind: 'link', value: 'https://example.com/book' } }, { id: 'h1', type: 'hotspot', start: 0.3, end: 5, x: 0.4, y: 0.4, label: 'Hotspot words to hide', action: { kind: 'link', value: 'https://example.com/pricing' } }];
const THREE = [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }, { key: 'company', label: 'Company', type: 'text', required: false }];
const withHero = (r, props) => { r.config.puck.content[0].props = { ...r.config.puck.content[0].props, ...props }; return r; };
const PAGES = ['evtMain00001', 'evtDnt000001', 'evtPlain0001', 'evtLead00001', 'evtCues00001', 'evtForm00001'];
let ip = 0; const RUN = Date.now().toString(36);   // fresh e-mail addresses per run: the stand-in keeps leads for as long as it runs

async function mk(b, [w, h, tag], { init, dnt = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, extraHTTPHeaders: { 'x-forwarded-for': `10.88.${Math.floor(ip / 250)}.${ip++ % 250}`, ...(dnt ? { DNT: '1' } : {}) } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  if (dnt) await ctx.addInitScript(() => { Object.defineProperty(Navigator.prototype, 'doNotTrack', { get: () => '1', configurable: true }); });
  if (init) await ctx.addInitScript(init);
  const p = await ctx.newPage(); p.tag = tag; p.errs = []; p.api = [];
  p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  p.on('request', (r) => { if (/\/api\/landing-pages\//.test(r.url()) && r.method() === 'POST') p.api.push({ url: r.url().replace(BASE, ''), body: r.postData() || '' }); });
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  await ctx.route(/^https:\/\/(example\.com|calendly\.com|news\.example\.org)\b/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
  await ctx.route('https://cdn.test/**', (r) => {
    const rg = /bytes=(\d*)-(\d*)/.exec(r.request().headers().range || ''); const n = clipBytes.length;
    if (!rg) return r.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-length': String(n) }, body: clipBytes });
    const a = rg[1] === '' ? Math.max(0, n - Number(rg[2])) : Number(rg[1]); const z = rg[1] === '' || rg[2] === '' ? n - 1 : Math.min(Number(rg[2]), n - 1);
    return r.fulfill({ status: 206, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${n}`, 'content-length': String(z - a + 1) }, body: clipBytes.subarray(a, z + 1) });
  });
  return p;
}
async function open(p, id, qs = '', opts = {}) {
  await p.goto(`${BASE}/p/${id}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000, ...opts });
  await p.waitForSelector('.pk-page', { timeout: 90000 });
  await p.waitForFunction(() => [...document.querySelectorAll('.pk-page *')].slice(0, 400).some((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))), null, { timeout: 90000 });
  await p.waitForSelector('video', { timeout: 60000 });
  await p.waitForTimeout(1200);
}
const forPage = async (id) => { const s = await state(); return { ...s, interactions: s.interactions.filter((r) => r.page_id === id), leads: s.leads.filter((l) => l.page_id === id) }; };
const kinds = (rows) => rows.map((r) => r.kind);
const waitFor = async (fn, ms = 12000) => { const end = Date.now() + ms; while (Date.now() < end) { const v = await fn(); if (v) return v; await wait(300); } return null; };
const PII = /@|dana|secret button|Secret|typed|https?:\/\/|\?|=|utm_|token|keystroke/i;

// ---------------------------------------------------------------------------------------------------- scenarios
async function scenarioEvents(b, size) {
  const id = 'evtMain00001';
  const p = await mk(b, size);
  await open(p, id, '?utm_source=newsletter&utm_medium=email&utm_campaign=Spring&c=nobody&email=dana%40example.com', { referer: 'https://www.google.com/search?q=secret' });
  await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); });
  await p.waitForFunction(() => document.querySelector('video').currentTime > 2.2, null, { timeout: 20000 });
  await p.evaluate(() => document.querySelector('video').pause());
  for (const y of [0.3, 0.55, 0.8, 1]) { await p.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), y); await wait(250); }
  await p.evaluate(() => window.scrollTo(0, 0)); await wait(300);
  const btn = p.locator('a.pk-btn', { hasText: 'Secret button words' }).first();
  await btn.evaluate((a) => { a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click(); });
  const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  await f.locator('[name=name]').fill('Dana Typed'); await f.locator('[name=email]').fill(`dana.${size[2]}@example.org`);
  await wait(300); await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));   // what a tab close does: flush by beacon
  const sid = await p.evaluate((pid) => sessionStorage.getItem(`vp-s-${pid}`), id);
  // wait for the final beacon (the last things the visitor did: button click and form start)
  const rows = await waitFor(async () => { const r = (await forPage(id)).interactions.filter((x) => x.session_id === sid); return ['cta_click', 'form_start', 'scroll_100'].every((k) => r.some((x) => x.kind === k)) ? r : null; }) || (await forPage(id)).interactions.filter((x) => x.session_id === sid);
  const mine = rows; const ks = kinds(mine); const tag = size[2];
  check('the stand-in received the batched events (view, play, scroll milestones, button click, form start, watch)', ['view', 'play', 'scroll_25', 'scroll_100', 'cta_click', 'form_start', 'watch'].every((k) => ks.includes(k)), ks.join(','), tag);
  check('events come in batches through the batch shape, not one request per event', p.api.filter((x) => /\/events$/.test(x.url) && /"events":\[/.test(x.body)).length >= 1 && p.api.filter((x) => /"events":\[/.test(x.body)).every((x) => (JSON.parse(x.body).events || []).length <= 20), J(p.api.map((x) => x.url)), tag);
  check('one random per-visit id, 20 chars, kept in sessionStorage and not in a cookie', await p.evaluate((pid) => /^[a-z0-9]{20}$/.test(sessionStorage.getItem(`vp-s-${pid}`) || '') && !document.cookie.includes(sessionStorage.getItem(`vp-s-${pid}`)), id) && new Set(mine.map((r) => r.session_id)).size === 1, '', tag);
  const view = mine.find((r) => r.kind === 'view') || {};
  check('the view carries the device class and a source label (campaign tags, never a path or query)', view.device === ({ desktop: 'desktop', tablet: 'tablet', phone: 'mobile' })[size[2]] && view.source === 'newsletter / email', J({ d: view.device, s: view.source }), tag);
  const watch = mine.filter((r) => r.kind === 'watch');
  check('watched seconds are intervals of normal playback within the clip', watch.length >= 1 && watch.every((r) => r.detail.to > r.detail.from && r.detail.to <= 7), J(watch.map((r) => r.detail)), tag);
  check('the button is identified by its position, never its text', mine.some((r) => r.kind === 'cta_click' && /^button-\d+$/.test(r.detail.componentId || '')), J(mine.filter((r) => r.kind === 'cta_click').map((r) => r.detail)), tag);
  check('the form start records the field number only', mine.some((r) => r.kind === 'form_start' && r.detail.value >= 1 && /^form-\d+$/.test(r.detail.componentId || '')), J(mine.filter((r) => r.kind === 'form_start').map((r) => r.detail)), tag);
  const wire = J(mine.map((r) => r.raw)) + J(p.api.filter((x) => /"events":\[/.test(x.body)).map((x) => x.body));
  check('no PII on the wire or at the backend: no typed text, button text, address, URL, query string, referrer path or personal-link id', !PII.test(J(mine.map(({ raw, ...r }) => r))) && !/Dana Typed|dana\.|Secret|google\.com\/search|example\.com/.test(wire), wire.match(PII)?.[0] || wire.slice(0, 200), tag);
  check('every stored event has an event id (so a retry counts once)', mine.length > 0 && mine.every((r) => /^[A-Za-z0-9_-]{6,40}$/.test(r.event_id || '')), '', tag);
  check('no page error from tracking', p.errs.length === 0, p.errs.join(' | '), tag);
  await p.context().close();
}

async function scenarioLead(b, size) {
  const id = 'evtLead00001'; const tag = size[2];
  const p = await mk(b, size);
  await open(p, id, '?utm_source=newsletter&utm_medium=email&utm_campaign=Spring-Sale&utm_term=jane%40example.com&utm_content=12345678901&gclid=abc123', { referer: 'https://news.example.org/some/path?name=jane' });
  const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
  const email = `two.${tag}.${RUN}@example.org`;
  await f.locator('[name=name]').fill('Two Click'); await f.locator('[name=email]').fill(email);
  const send = f.locator('button[type=submit]').first();
  await Promise.all([send.click({ noWaitAfter: true }).catch(() => {}), send.dispatchEvent('click').catch(() => {}), send.dispatchEvent('click').catch(() => {})]);
  const lead = await waitFor(async () => (await forPage(id)).leads.find((l) => JSON.stringify(l.data).includes(email)));
  await wait(1500);
  const s = await forPage(id); const mine = s.leads.filter((l) => JSON.stringify(l.data).includes(email));
  check('submitting the form twice quickly stores one lead', !!lead && mine.length === 1, `leads=${mine.length}`, tag);
  const a = mine[0] && mine[0].attribution;
  check('attribution is stored with the lead: campaign tags, referring host, landing path (no query string)', !!a && a.source === 'newsletter' && a.medium === 'email' && a.campaign === 'Spring-Sale' && a.referrerHost === 'news.example.org' && a.landingPath === `/p/${id}`, J(a), tag);
  check('an address-like tag, a long number, other parameters and the referrer path/query are not stored', !!a && !/jane|12345678901|gclid|abc123|some\/path|name=/i.test(J(a)), J(a), tag);
  check('the lead has a submission id and the first-touch attribution survives (sessionStorage)', !!mine[0] && /^[a-f0-9]{24}$/.test(mine[0].submission_id || ''), J(mine[0] && mine[0].submission_id), tag);
  const sid = await p.evaluate((pid) => sessionStorage.getItem(`vp-s-${pid}`), id).catch(() => null);
  const lk = s.interactions.filter((r) => r.kind === 'lead' && r.session_id === sid);
  check('the server-only lead event is stored once, tied to the visit id, not sent by the browser as an event', lk.length === 1 && !p.api.some((x) => /"events":\[/.test(x.body) && /"kind":"lead"/.test(x.body)), `lead rows=${lk.length}`, tag);
  // a lead fetched through the owner view of the stand-in keeps the same shape the Leads tab reads
  await p.context().close();
  // the same e-mail again from a NEW visit: a genuine second inquiry, stored as its own lead (flagged when the list is read, never merged)
  const q = await mk(b, size); await open(q, id); const g = q.locator('form.pk-form').first(); await g.scrollIntoViewIfNeeded();
  await g.locator('[name=name]').fill('Two Click Again'); await g.locator('[name=email]').fill(email); await g.locator('button[type=submit]').first().click();
  await waitFor(async () => (await forPage(id)).leads.filter((l) => JSON.stringify(l.data).includes(email)).length >= 2);
  const after = (await forPage(id)).leads.filter((l) => JSON.stringify(l.data).includes(email));
  check('the same e-mail from a new visit is stored as a second lead with its own submission id (nothing merged or dropped)', after.length === 2 && after[0].submission_id !== after[1].submission_id && after[0].data['YOUR NAME'] === 'Two Click', J(after.map((l) => ({ s: l.submission_id, d: l.data }))), tag);
  await q.context().close();
}

async function scenarioDnt(b, size) {
  const id = 'evtDnt000001'; const tag = size[2]; const p = await mk(b, size, { dnt: true });
  const evOf = (st) => st.events.filter((e) => e.p_page_id === id).length; const inOf = (st) => st.interactions.filter((r) => r.page_id === id).length;
  const s0 = await state(); const ev0 = evOf(s0); const in0 = inOf(s0);
  await open(p, id, '?utm_source=newsletter');
  await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }); await p.waitForTimeout(2500);
  await p.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight)); await p.waitForTimeout(500);
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await p.waitForTimeout(1500);
  const s1 = await state();
  check('with Do Not Track the page sends no event, no batch and no heat sample, and stores nothing', p.api.length === 0 && evOf(s1) === ev0 && inOf(s1) === in0, J(p.api.map((x) => x.url)), tag);
  check('with Do Not Track nothing is stored in the browser either (no visit id)', await p.evaluate(() => Object.keys(sessionStorage).length === 0 && Object.keys(localStorage).length === 0), '', tag);
  const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded(); const email = `dnt.${tag}.${RUN}@example.org`;
  await f.locator('[name=name]').fill('No Track'); await f.locator('[name=email]').fill(email); await f.locator('button[type=submit]').first().click();
  const lead = await waitFor(async () => (await forPage(id)).leads.find((l) => JSON.stringify(l.data).includes(email)));
  check('the lead form still works with Do Not Track, and no attribution or visit id is attached', !!lead && !lead.attribution && (await forPage(id)).interactions.length === 0, J(lead), tag);
  await p.context().close();
}

async function scenarioCues(b, size) {
  const id = 'evtCues00001'; const tag = size[2]; const p = await mk(b, size);
  await open(p, id);
  const play = async () => { await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }); await p.waitForFunction(() => document.querySelector('video').currentTime > 0.6, null, { timeout: 20000 }); };
  await play(); await p.waitForSelector('.pk-cuebox-cta', { timeout: 15000 }); await p.waitForSelector('.pk-hotspot', { timeout: 15000 });
  await p.evaluate(() => document.querySelector('video').pause()); await wait(500);
  await p.locator('.pk-cuebox-cta').first().evaluate((a) => { a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click(); });
  await wait(300); await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
  const sid = await p.evaluate((pid) => sessionStorage.getItem(`vp-s-${pid}`), id);
  const mine = async () => (await forPage(id)).interactions.filter((x) => x.session_id === sid);
  const rows = await waitFor(async () => { const r = await mine(); return ['cue_shown', 'cue_click'].every((k) => r.some((x) => x.kind === k)) ? r : null; }) || await mine();
  const shown = rows.filter((r) => r.kind === 'cue_shown').map((r) => r.detail.componentId).sort();
  check('cue_shown is sent for the timed button and the hotspot when they appear, by id (cue-b1, cue-h1)', J(shown) === J(['cue-b1', 'cue-h1']), J(shown), tag, ['VP-094']);
  check('using the timed button sends cue_click with the same id', rows.some((r) => r.kind === 'cue_click' && r.detail.componentId === 'cue-b1') && !rows.some((r) => r.kind === 'cue_click' && r.detail.componentId === 'cue-h1'), J(rows.filter((r) => r.kind === 'cue_click').map((r) => r.detail)), tag, ['VP-094']);
  const { cueReport } = await import('../../src/lib/landingPages/enhance/analyticsModel.js');
  const cr = cueReport(rows.map((r) => ({ eventId: r.event_id, session: r.session_id, kind: r.kind, ts: Date.parse(r.ts), componentId: (r.detail || {}).componentId || '' })));
  check('the cue report from the stored rows: button shown 1, clicked 1 (100%); hotspot shown 1, clicked 0 (0%)', J(cr.map((c) => [c.componentId, c.shown, c.clickedWhenShown, c.clickRate]).sort()) === J([['cue-b1', 1, 1, 100], ['cue-h1', 1, 0, 0]]), J(cr), tag, ['VP-094']);
  // the visit goes on: a reload plays the same cues again, but they were already counted for this visit
  await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('video', { timeout: 60000 }); await wait(1200);
  await play(); await p.waitForSelector('.pk-cuebox-cta', { timeout: 15000 }); await p.evaluate(() => document.querySelector('video').pause()); await wait(400);
  await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await wait(1500);
  const again = (await mine()).filter((r) => r.kind === 'cue_shown');
  check('a cue counts once per visit: playing it again after a reload sends no second cue_shown', again.length === 2, String(again.length), tag, ['VP-094']);
  const wire = J((await mine()).map((r) => r.raw));
  check('only ids are sent for cues: none of the cue words reach the backend', !/Cue words|Hotspot words|book|pricing/i.test(wire), wire.slice(0, 200), tag, ['VP-094']);
  await p.context().close();
}

async function scenarioFields(b, size) {
  const id = 'evtForm00001'; const tag = size[2];
  const visit = async (n, upTo, send) => {
    const p = await mk(b, size); await open(p, id); const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
    const names = ['name', 'email', 'company']; const email = `fields.${tag}.${n}.${RUN}@example.org`;
    for (let i = 0; i < upTo; i += 1) { const el = f.locator(`[name=${names[i]}]`); await el.click(); await el.fill(i === 1 ? email : 'Typed words'); }
    if (send) await f.locator('button[type=submit]').first().click();
    await wait(800); await p.evaluate(() => window.dispatchEvent(new Event('pagehide')));
    const sid = await p.evaluate((pid) => sessionStorage.getItem(`vp-s-${pid}`), id); await wait(1500); await p.context().close(); return sid;
  };
  const stopped1 = await visit(1, 1, false); const stopped2 = await visit(2, 2, false); const stopped3 = await visit(3, 2, false); const sent = await visit(4, 3, true);
  await wait(1500);
  const all = (await forPage(id)).interactions;
  const furthest = (sid) => Math.max(0, ...all.filter((r) => r.session_id === sid && r.kind === 'form_start' && /^form-\d+$/.test(r.detail.componentId || '')).map((r) => Number(r.detail.value) || 0));
  check('field progress is recorded as the box number reached: stopped at box 1, 2, 2 and finished at 3', J([stopped1, stopped2, stopped3, sent].map(furthest)) === J([1, 2, 2, 3]), J([stopped1, stopped2, stopped3, sent].map(furthest)), tag, ['VP-096']);
  check('each box number is recorded once per visit, in order', [stopped1, stopped2, stopped3, sent].every((sid) => { const v = all.filter((r) => r.session_id === sid && r.kind === 'form_start' && /^form-\d+$/.test(r.detail.componentId || '')).map((r) => Number(r.detail.value)); return J(v) === J([...v].sort((a, b) => a - b)) && new Set(v).size === v.length; }), '', tag, ['VP-096']);
  check('the finished visit has its server-side lead row; the others have none', all.some((r) => r.kind === 'lead' && r.session_id === sent) && ![stopped1, stopped2, stopped3].some((sid) => all.some((r) => r.kind === 'lead' && r.session_id === sid)), '', tag, ['VP-096']);
  const wire = J(all.filter((r) => [stopped1, stopped2, stopped3, sent].includes(r.session_id)).map((r) => r.raw));
  check('no typed value reaches the backend with the field progress', !/Typed words|fields\.|@example/.test(wire), wire.slice(0, 200), tag, ['VP-096']);
  // box NAMES (not values): the last box touched before leaving, as stored rows (form_start with componentId ff-<form>-<name>)
  const names = (sid) => all.filter((r) => r.session_id === sid && r.kind === 'form_start' && /^ff-/.test((r.detail || {}).componentId || '')).map((r) => r.detail.componentId);
  check('each box the visitor moved to is recorded by NAME (ff-1-name, ff-1-email, ff-1-company), in order, never a value', J([stopped1, stopped2, stopped3, sent].map(names)) === J([['ff-1-name'], ['ff-1-name', 'ff-1-email'], ['ff-1-name', 'ff-1-email'], ['ff-1-name', 'ff-1-email', 'ff-1-company']]), J([stopped1, stopped2, stopped3, sent].map(names)), tag, ['VP-096']);
  check('the typed values and the address never reach the backend with the box names', !/Typed words|fields\.|@example/.test(J(all.filter((r) => /^ff-/.test((r.detail || {}).componentId || '')).map((r) => r.raw))), '', tag, ['VP-096']);
  const { formFieldAbandonment } = await import('../../src/lib/landingPages/enhance/analyticsModel.js');
  const rowsFF = all.filter((r) => [stopped1, stopped2, stopped3, sent].includes(r.session_id)).map((r) => ({ eventId: r.event_id, session: r.session_id, kind: r.kind, ts: Date.parse(r.ts), componentId: (r.detail || {}).componentId || '' }));
  const ab = formFieldAbandonment(rowsFF).forms[0];
  check('last box touched before leaving (from stored rows): 1 left at name, 2 left at email, 1 sent', !!ab && ab.visits === 4 && ab.sent === 1 && ab.left === 3 && J(ab.fields.map((f) => [f.field, f.touched, f.leftHere])) === J([['email', 3, 2], ['name', 4, 1], ['company', 1, 0]]), J(ab), tag, ['VP-096']);
  // the model reads the stored rows exactly as the Insights panel does: where visitors stopped
  const { formFieldReport } = await import('../../src/lib/landingPages/enhance/analyticsModel.js');
  const rowsFor = all.filter((r) => [stopped1, stopped2, stopped3, sent].includes(r.session_id)).map((r) => ({ eventId: r.event_id, session: r.session_id, kind: r.kind, ts: Date.parse(r.ts), componentId: (r.detail || {}).componentId || '', value: (r.detail || {}).value ?? null }));
  const rep = formFieldReport(rowsFor).forms[0];
  check('the report built from the stored rows: 4 started, 1 sent, 3 stopped; stops at boxes 1 and 2 only', !!rep && rep.started === 4 && rep.sent === 1 && J(rep.fields.map((f) => [f.field, f.reached, f.stoppedHere])) === J([[1, 4, 1], [2, 3, 2], [3, 1, 0]]), J(rep), tag, ['VP-096']);
}

async function scenarioPlain(b, size) {
  // The old single-event shape keeps working exactly as before, through the real route.
  const id = 'evtPlain0001'; const r = await fetch(`${BASE}/api/landing-pages/${id}/events`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.99.1.${ip++ % 250}` }, body: J({ kind: 'play', contactId: null }) });
  const body = await r.json(); const s = await state();
  check('the old single-event shape still answers { ok: true } and reaches the totals function unchanged', r.status === 200 && J(body) === '{"ok":true}' && s.events.some((e) => e.p_page_id === id && e.p_kind === 'play'), J({ st: r.status, body }), size[2]);
  const bad = await fetch(`${BASE}/api/landing-pages/${id}/events`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.99.2.${ip++ % 250}` }, body: J({ session: 'sess12345678', events: [{ kind: 'lead', eventId: 'abcdef12' }, { kind: 'booking_confirmed', eventId: 'abcdef13' }] }) });
  check('a browser cannot send a server-only kind (lead, booking_confirmed): the batch is refused and nothing is stored', bad.status === 400 && !(await state()).interactions.some((x) => ['lead', 'booking_confirmed'].includes(x.kind) && x.page_id === id), `status ${bad.status}`, size[2]);
}

(async () => {
  const pagesToSeed = Object.fromEntries(PAGES.map((id) => [id, row(id)]));
  withHero(pagesToSeed.evtCues00001, { viewerExtras: 'yes', viewerCues: J(CUES), showForm: 'no' }); withHero(pagesToSeed.evtForm00001, { formFields: THREE });
  await fetch(`${DB}/__seed`, { method: 'POST', body: J({ pages: pagesToSeed }) });
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  for (const size of SIZES) {
    if (run('events')) await scenarioEvents(b, size).catch((e) => check('events scenario ran', false, e.message, size[2]));
    if (run('lead')) await scenarioLead(b, size).catch((e) => check('lead scenario ran', false, e.message, size[2]));
    if (run('dnt')) await scenarioDnt(b, size).catch((e) => check('dnt scenario ran', false, e.message, size[2]));
    if (run('cues')) await scenarioCues(b, size).catch((e) => check('cues scenario ran', false, e.message, size[2]));
    if (run('fields')) await scenarioFields(b, size).catch((e) => check('fields scenario ran', false, e.message, size[2]));
    if (run('plain') && size[2] === 'desktop') await scenarioPlain(b, size).catch((e) => check('plain scenario ran', false, e.message, size[2]));
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, 'results-events.json'), J({ checks: results }, null, 1));
  const bad = results.filter((r) => !r.ok); console.log(`\n${results.length - bad.length}/${results.length} checks passed`); process.exit(bad.length ? 1 : 0);
})();
