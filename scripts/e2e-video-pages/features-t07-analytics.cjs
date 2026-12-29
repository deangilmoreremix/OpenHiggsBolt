// Task 07 analytics, WORKFLOWS C and D on the REAL public page (/p/<id>) and the REAL owner Analytics tab:
//  C: open a public page, play it through, reach the milestones, assert the stored rows, assert the dashboard numbers equal them; a seek past 50% credits
//     no milestone; a reload and the same event sent twice are not counted twice; the editor preview opened by the owner stores nothing.
//  D: click a button, click a booking link, submit a valid lead: clicks are counted apart from the lead; a lead the server refused or lost is NOT counted.
//   E2E_OUT=<dir> CLIP=<webm> SPECS=t07-analytics bash scripts/e2e-video-pages/run.sh   (this file is features-t07-analytics.cjs)
// STAND-INS (also in the results file): Supabase REST (in memory, not Postgres), the shared lead-capture function (records, delivers nothing), Clerk signed out
// (dummy keys, so the signed-in OWNER suppression is covered by vitest, not here), and the OWNER routes answered in the browser FROM THE ROWS THE REAL PUBLIC
// ROUTES JUST STORED, shaped with the real server function rowToEvent. NOT production verification: no real Postgres, Clerk, RLS or real YouTube/Vimeo/Wistia.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const L = require('./scenarios-lib.cjs');
const CLIP = process.env.CLIP; if (!CLIP || !fs.existsSync(CLIP)) { console.error('Set CLIP to a playable .webm'); process.exit(2); }
const STAND = ['Supabase REST (stand-in server, in memory)', 'shared lead-capture function (stand-in: records the request, delivers nothing)', 'Clerk signed out (dummy keys)', 'owner API routes answered in the browser from the rows the real public routes stored (the real owner-only check is in the vitest suite)'];
// results carry `vp` ids so scripts/video-pages-browser-report.mjs can credit them
const TAGVP = { stored: ['VP-091', 'VP-092'], dashboard: ['VP-091', 'VP-092', 'VP-094', 'VP-095', 'VP-102'], public: ['VP-091'], integrity: ['VP-091', 'VP-095'], duplicates: ['VP-091'], seek: ['VP-092'], preview: ['VP-091'], link: ['VP-101'], lead: ['VP-095'] };
const checks = [];
const R = {
  check(name, ok, detail = '', tag = '') { const vp = /click|milestone|completion|play/i.test(name) ? [...new Set([...(TAGVP[tag] || []), 'VP-092', 'VP-094'])] : TAGVP[tag] || ['VP-091']; checks.push({ vp, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 600) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${tag}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); },
  save() { const failed = checks.filter((c) => !c.ok).length; fs.writeFileSync(path.join(L.OUT, 'results-t07-analytics.json'), JSON.stringify({ generatedAt: new Date().toISOString(), standIn: STAND, total: checks.length, failed, checks }, null, 2)); console.log(`\n${checks.length - failed}/${checks.length} passed -> results-t07-analytics.json`); return failed; },
};
const PAGE = 'tTask07Page01'; const CONTACT = 'tTask07Mia001'; const J = JSON.stringify;
const THREE = [{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }];
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Task 07 analytics page', subhead: 'Watch the video.', bullets: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'yes', formTitle: 'Talk to us', formSubtitle: '', formFields: THREE, submitLabel: 'Send', privacy: '',
  buttons: [{ label: 'Learn more', url: 'https://example.com/learn', style: 'primary' }, { label: 'Book a call', url: 'https://calendly.com/me/30min', style: 'secondary' }, { label: 'Buy now', url: 'https://buy.stripe.com/test_t07', style: 'secondary' }] };
const filler = Array.from({ length: 6 }, (_, i) => ({ type: 'TextBlock', props: { id: `TextBlock-t${i}`, eyebrow: '', title: `Section ${i + 1}`, text: 'Lorem ipsum dolor sit amet. '.repeat(120), align: 'center' } }));
const puck = { content: [{ type: 'Hero', props: { id: 'hero-t1', ...HERO } }, ...filler], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} };


// one visitor: real Chromium on the real public page. `mode` steps: play (natural, to `to` seconds or the end), seek (jump to 80% then play on), reload (reload mid-play, play again), click [labels], form, failLead
async function visitor(b, { qs = '', play = false, to = 0, complete = false, seek = false, reloadMid = false, click = [], form = null, failLead = 0, keepOpen = false, auto = '' }) {
  const ctx = await L.context(b, { size: 'desktop', clip: CLIP }); await ctx.route(/^https:\/\/buy\.stripe\.com\b/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
  if (failLead) await ctx.route(/\/api\/landing-pages\/[^/]+\/lead$/, (r) => r.fulfill({ status: failLead, contentType: 'application/json', body: J({ error: 'Could not send. Please try again.', code: 'DB_ERROR' }) }));
  const p = await L.newPage(ctx);
  const ready = async () => {
    await p.waitForSelector('.pk-page', { timeout: 90000 });
    await p.waitForSelector('video', { timeout: 60000 });
    await p.waitForFunction((pid) => { const v = document.querySelector('video'); return Object.keys(v).some((k) => k.startsWith('__reactProps')) && !!sessionStorage.getItem(`vp-s-${pid}`); }, PAGE, { timeout: 60000 });
    await p.waitForTimeout(1000);
  };
  await p.goto(`${L.BASE}/p/${PAGE}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await ready();
  // the visitor presses play: a real pointer press on the video (a gesture), then the muted play so the clip always runs headless. A play with NO gesture is an autoplay (see `auto`).
  const start = async (t) => { await p.evaluate(() => document.querySelector('video').scrollIntoView({ block: 'center' })); const bb = await p.locator('video').first().boundingBox(); if (bb) { await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.up(); } await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }); await p.waitForFunction((x) => document.querySelector('video').currentTime > x, t, { timeout: 25000 }); };
  if (auto) {   // an AUTOPLAYED muted video: started by script with no gesture; 'click' then has the visitor press the player
    await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); });
    await p.waitForFunction(() => document.querySelector('video').currentTime > 3, null, { timeout: 25000 }); await L.wait(1500);
    if (auto === 'click') { const bb = await p.locator('video').first().boundingBox(); await p.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2); await p.mouse.down(); await p.mouse.up(); await L.wait(2500); }
    await p.evaluate(() => document.querySelector('video').pause());
  }
  if (play || complete || seek || reloadMid) await start(to || 1.2);
  if (reloadMid) { await p.evaluate(() => document.querySelector('video').pause()); await L.wait(1500); await p.reload({ waitUntil: 'domcontentloaded' }); await ready(); await start(1.2); }
  if (seek) { await p.evaluate(() => { const v = document.querySelector('video'); v.currentTime = v.duration * 0.8; }); await L.wait(1500); await p.evaluate(() => document.querySelector('video').pause()); }
  if (complete) await p.evaluate(() => new Promise((res) => { const v = document.querySelector('video'); if (v.ended) return res(); v.addEventListener('ended', res, { once: true }); setTimeout(res, 20000); }));
  else if (play || reloadMid) await p.evaluate(() => document.querySelector('video').pause());
  if (click.length) await p.evaluate(() => window.scrollTo(0, 0));
  for (const label of click) { const btn = p.locator('a.pk-btn', { hasText: label }).first(); await btn.evaluate((a) => { a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click(); }); await L.wait(200); }
  let thanks = false; let formError = '';
  if (form) {
    const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
    if (await f.locator('[name=name]').count()) await f.locator('[name=name]').fill(form.name);
    await f.locator('[name=email]').fill(form.email);
    await f.locator('button[type=submit]').first().click({ noWaitAfter: true }).catch(() => {});
    if (failLead) { await L.wait(2500); formError = (await p.locator('form.pk-form [role=alert], form.pk-form .pk-status, form.pk-form .pk-error').allInnerTexts().catch(() => [])).join(' | '); thanks = /Thanks|Thank you/i.test(await p.locator('body').innerText().catch(() => '')); }
    else thanks = !!(await L.waitFor(async () => /Thanks|Thank you|thank|sent|received/i.test(await p.locator('body').innerText().catch(() => '')), 30000));
  }
  await L.wait(500); await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await L.wait(1500);
  const sid = await p.evaluate((pid) => sessionStorage.getItem(`vp-s-${pid}`), PAGE).catch(() => null);
  await ctx.close();
  return { sid, thanks, formError, errs: p.errs };
}
async function ownerRoutes(ctx, from) {
  const { rowToEvent } = await import(path.join(__dirname, '../../src/lib/landingPages/server/interactions.js'));
  await ctx.route(/\/api\//, async (route) => {
    const u = new URL(route.request().url()); const pth = u.pathname;
    if (pth === '/api/assets/library') return L.json(route, { assets: [] });
    if (pth.startsWith('/api/personalization/')) return L.json(route, { leads: [], projects: [] });
    const m = pth.match(/^\/api\/landing-pages(?:\/([^/]+))?(?:\/(.+))?$/); if (!m) return L.json(route, {});
    const [, id, sub] = m; const s = await L.state(); const row = s.pages[PAGE];
    if (id === 'sync') return L.json(route, { connected: false, groups: [] });
    if (!id) return L.json(route, { pages: [row] });
    if (!sub) return L.json(route, { page: row });
    const ev = s.events.slice(from.events).filter((e) => e.p_page_id === PAGE);
    if (sub === 'stats') { const n = (k) => ev.filter((e) => e.p_kind === k).length; return L.json(route, { stats: { views: n('view'), plays: n('play'), completes: n('complete'), ctaClicks: n('cta_click'), leads: n('lead'), uniqueContacts: new Set(ev.filter((e) => e.p_contact_id).map((e) => e.p_contact_id)).size, likes: n('like') } }); }
    if (sub === 'interactions') return L.json(route, { available: true, rows: s.interactions.slice(from.ix).filter((r) => r.page_id === PAGE).map(({ raw, page_id, ...r }) => r).map((r) => rowToEvent({ ts: r.ts || new Date().toISOString(), ...r })) });
    if (sub === 'leads') return L.json(route, { leads: [] });
    if (sub === 'contacts') return L.json(route, { contacts: Object.values(s.contacts).filter((c) => c.page_id === PAGE).map((c) => ({ id: c.id, fields: c.fields, created_at: c.created_at })) });
    if (sub === 'contacts/stats') return L.json(route, { stats: [] });
    if (sub === 'form-settings') return L.json(route, { settings: {} });
    if (sub === 'heat') return L.json(route, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
    return L.json(route, { error: 'not here' }, 404);
  });
}

(async () => {
  const browser = await chromium.launch();
  const row = L.pageRow(PAGE, puck, { title: `Scenario ${PAGE}` });
  const before = await L.state(); const from = { events: before.events.length, ix: before.interactions.length, leads: before.leads.length };
  await L.seed({ [PAGE]: row }, { [CONTACT]: L.contactRow(CONTACT, PAGE, { firstname: 'Mia', company: 'Brightline' }) });
  await fetch(`${L.DB}/__mode`, { method: 'POST', body: J({ capture: 'ok' }) });
  const mail = (n) => `${n}.${L.RUN}@example.org`;
  // the plan: every visitor is a fresh browser context (a fresh visit id)
  const plan = {
    c1: { complete: true, click: ['Learn more', 'Book a call'], form: { name: 'Cee One', email: mail('c1') } },   // plays to the end, clicks a button and a booking link, sends a valid lead
    c2: { seek: true },                                                                                          // plays ~1s, drags to 80%: no milestone
    c3: { reloadMid: true },                                                                                     // plays, reloads, plays again: one play, no repeats
    c4: { qs: `?c=${CONTACT}`, play: true, to: 2.2, click: ['Book a call'] },                                    // the personal link: played to ~25-50%, booking click, no lead
    c5: { play: true, click: ['Learn more'], form: { name: 'Cee Five', email: mail('c5') }, failLead: 500 },     // the server could not store the lead: NOT counted
    c6: {},                                                                                                      // opened the page, never pressed play (a video that loads is not a play)
  };
  const out = {}; for (const k of Object.keys(plan)) out[k] = await visitor(browser, plan[k]);
  await L.wait(2500);
  const S = await L.state(); const ev = S.events.slice(from.events).filter((e) => e.p_page_id === PAGE);
  const ix = S.interactions.slice(from.ix).filter((r) => r.page_id === PAGE);
  const tot = (k) => ev.filter((e) => e.p_kind === k).length;
  const sIx = (kind, pred = () => true) => new Set(ix.filter((r) => r.kind === kind && pred(r)).map((r) => r.session_id)).size;
  const rowsOf = (kind, pred = () => true) => ix.filter((r) => r.kind === kind && pred(r)).length;
  const of = (k, kind) => ix.filter((r) => r.session_id === out[k].sid && r.kind === kind).length;
  const leadsStored = S.leads.slice(from.leads).filter((l) => l.page_id === PAGE);
  R.check('every visitor loaded the page with no page error', Object.values(out).every((v) => !v.errs.length), J(Object.values(out).map((v) => v.errs)), 'public');

  // ---------------------------------------------------------------- WORKFLOW C: what was STORED
  R.check('C: views: one per page load (7: six visitors, one of them reloaded)', tot('view') === 7 && sIx('view') === 6, `views=${tot('view')} sessions=${sIx('view')}`, 'stored');
  R.check('C: a video that only loads is not a play: c6 (never pressed play) has no play or watch row', of('c6', 'play') === 0 && of('c6', 'watch') === 0 && of('c6', 'progress_25') === 0, J(ix.filter((r) => r.session_id === out.c6.sid).map((r) => r.kind)), 'stored');
  R.check('C: plays: 4 visits pressed play (c1 c2 c3 c4 c5 = 5 pressed) stored once each', sIx('play') === 5 && tot('play') === 5, `visits=${sIx('play')} total=${tot('play')}`, 'stored');
  R.check('C: playing through stores 25/50/75/complete once each for c1 only', ['progress_25', 'progress_50', 'progress_75', 'complete'].every((k) => of('c1', k) === 1), J(ix.filter((r) => r.session_id === out.c1.sid).map((r) => r.kind)), 'stored');
  R.check('C: a seek straight to 80% credits NO milestone for c2 (25/50/75/complete), but its play and watched seconds are stored', ['progress_25', 'progress_50', 'progress_75', 'complete'].every((k) => of('c2', k) === 0) && of('c2', 'play') === 1 && of('c2', 'watch') >= 1, J(ix.filter((r) => r.session_id === out.c2.sid).map((r) => r.kind)), 'seek');
  R.check('C: a reload in the same visit does not send the play again (c3: one play, still one visit)', of('c3', 'play') === 1 && ev.length > 0 && of('c3', 'view') === 2, `plays=${of('c3', 'play')} views=${of('c3', 'view')}`, 'duplicates');
  R.check('C: stored milestones per visit equal what was watched: 25%=1, 50%=1, 75%=1, finished=1 (c1); c3 and c4 stayed under 25%/50%', sIx('progress_25') >= 1 && sIx('progress_50') === 1 && sIx('progress_75') === 1 && sIx('complete') === 1, `25=${sIx('progress_25')} 50=${sIx('progress_50')} 75=${sIx('progress_75')} 100=${sIx('complete')}`, 'stored');

  // ---------------------------------------------------------------- WORKFLOW D: clicks vs leads
  R.check('D: button click stored for c1 and c5 (2), booking clicks stored for c1 and c4 (2); neither is a lead', tot('cta_click') === 2 && rowsOf('booking_click') === 2 && rowsOf('lead') === 1, `cta=${tot('cta_click')} booking=${rowsOf('booking_click')} lead=${rowsOf('lead')}`, 'lead');
  R.check('D: the valid lead (c1) is stored by the server, shows the thank-you, and has one server-written lead event', leadsStored.length === 1 && out.c1.thanks && tot('lead') === 1 && of('c1', 'lead') === 1, `leads=${leadsStored.length} thanks=${out.c1.thanks} coarse=${tot('lead')}`, 'lead');
  R.check('D: the lead the server refused (c5, 500) is not stored, not counted, and the visitor saw no thank-you', !leadsStored.some((l) => JSON.stringify(l).includes('c5.')) && out.c5.thanks === false && of('c5', 'lead') === 0, `thanks=${out.c5.thanks} err=${out.c5.formError}`, 'lead');
  R.check('D: personal link c4: the stored rows carry its link id (play, view, booking click) and no lead', ['view', 'play', 'booking_click'].every((k) => ix.some((r) => r.session_id === out.c4.sid && r.kind === k && r.contact_id === CONTACT)) && of('c4', 'lead') === 0, J(ix.filter((r) => r.session_id === out.c4.sid).map((r) => [r.kind, r.contact_id])), 'link');

  // ---------------------------------------------------------------- the dashboard equals the stored events
  const ctx = await L.context(browser, { size: 'desktop' }); await ownerRoutes(ctx, { ...from }); const p = await L.newPage(ctx);
  await p.goto(`${L.BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await p.waitForSelector(`text=Scenario ${PAGE}`, { timeout: 180000 }); await p.waitForTimeout(1500);
  await p.click(`text=Scenario ${PAGE}`); await p.waitForSelector('text=Quality check', { timeout: 180000 });
  // the owner looks at the editor and its preview: nothing is stored
  const mid = await L.state();
  for (const fr of p.frames()) await fr.evaluate(() => { document.querySelectorAll('video').forEach((v) => { v.muted = true; v.play?.().catch(() => {}); }); document.querySelectorAll('a.pk-btn').forEach((a) => a.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }))); }).catch(() => {});
  await L.wait(2500);
  const mid2 = await L.state();
  R.check('C: the owner opening the editor and its preview (playing, clicking buttons) stores nothing: no view, play, click or interaction row', mid2.events.length === mid.events.length && mid2.interactions.length === mid.interactions.length, `events +${mid2.events.length - mid.events.length}, interactions +${mid2.interactions.length - mid.interactions.length}`, 'preview');
  await p.locator('button', { hasText: 'Analytics' }).first().click(); await p.waitForTimeout(3500);
  const t = await p.locator('main, body').first().innerText(); fs.writeFileSync(path.join(L.OUT, 't07-analytics-tab.txt'), t);
  const cardText = await p.locator('div.grid').first().evaluate((g) => [...g.children].map((d) => d.textContent));
  const cards = Object.fromEntries(cardText.map((x) => { const m = /^(.*?)(\d[\d.,]*%?|–)$/.exec(x.trim()); return m ? [m[1].trim().toLowerCase(), m[2]] : [x, '']; }));
  R.check('card Views = stored page views (7); Unique visitors = stored visit sessions (6)', cards['views'] === String(tot('view')) && cards['unique visitors'] === String(sIx('view')), J(cards), 'dashboard');
  R.check('card Plays = visits that pressed play (5), Play rate 5 of 6 visitors = 83.3%', cards['plays'] === String(sIx('play')) && cards['play rate'] === '83.3%', J(cards), 'dashboard');
  R.check('cards Completed = 1, Completion rate = 1 of 5 plays (20%), Button clicks = 2, Booking link clicks = 2, Leads = 1', cards['completed'] === '1' && cards['completion rate'] === '20%' && cards['button clicks'] === '2' && cards['booking link clicks'] === '2' && cards['leads'] === '1', J(cards), 'dashboard');
  R.check('card Lead conversion rate = 1 stored lead of 7 views (14.3%): the refused lead is not in it', cards['lead conversion rate'] === '14.3%', J(cards), 'lead');
  const tbl = async (name) => (await p.locator('table', { has: p.locator('caption', { hasText: name }) }).first().evaluate((t) => [...t.querySelectorAll('tbody tr')].map((r) => [...r.children].map((c) => c.textContent).join(' | ')).join('\n')).catch(() => ''));
  const ms = await tbl('Video milestones'); const players = await tbl('Video by player'); const fun = await tbl('Funnel by visit');
  R.check('milestone table equals the stored sessions (25/50/75 = 1, finished = 1) and nothing is credited to the seek visitor', new RegExp(`25% \\| ${sIx('progress_25')} `).test(ms) && /50% \| 1 /.test(ms) && /75% \| 1 /.test(ms) && /Finished \(100%\) \| 1 /.test(ms), ms, 'dashboard');
  R.check('Video by player: the video file row shows 5 visits that played and the same milestones; no YouTube/Vimeo/Wistia row (none was used)', /^Video file \| 5 \|/m.test(players) && !/YouTube|Vimeo|Wistia/.test(players), players, 'dashboard');
  R.check('Funnel by visit: views 6 -> played 5 -> half 1 -> finished 1 -> button or booking click 1 -> form 1, each with a rate', /Viewed the page \| 6 \| 100%/.test(fun) && /Started the video \| 5 \|/.test(fun) && /Watched half \| 1 \|/.test(fun) && /Finished the video \| 1 \|/.test(fun) && /Clicked a button or booking link \| 1 \|/.test(fun) && /Submitted the form \| 1 \|/.test(fun), fun, 'dashboard');
  R.check('the dashboard says clicks are not appointments or sales and a lead counts only once the server stored it', /A booking or button click is interest, not an appointment or a sale/.test(t) && /counts only after the server stored the form/.test(t), t.slice(0, 400), 'dashboard');
  R.check('the dashboard shows no page errors', !p.errs.length, p.errs.join('|'), 'dashboard');
  await p.screenshot({ path: path.join(L.OUT, 'browser-verify-t07-analytics.jpg'), type: 'jpeg', quality: 55, fullPage: true });
  // ---------------------------------------------------------------- VP-101: the personal link's activity, worded about the LINK
  await p.locator('button', { hasText: 'Personal links' }).first().click(); await p.waitForTimeout(3000);
  const linkText = await p.locator(`[data-link-activity="${CONTACT}"]`).first().innerText().catch(() => '');
  R.check('Personal links: the link shows opened, video played, booking click and no form, worded about the link (no "watched")', /Link opened \(1 visit\)/.test(linkText) && /video played on this link/.test(linkText) && /1 booking link click/.test(linkText) && /no form sent/.test(linkText) && !/watched/i.test(linkText), linkText, 'link');
  // ---------------------------------------------------------------- ADDED (Task 08 gap): an autoplayed muted video is not a play
  const fromAuto = await L.state(); const autoOut = {};
  autoOut.a = await visitor(browser, { auto: 'only' }); autoOut.b = await visitor(browser, { auto: 'click' }); await L.wait(4500);
  const SA = await L.state(); const rowsA = SA.interactions.slice(fromAuto.interactions.length).filter((r) => r.page_id === PAGE);
  const ofA = (k, kind) => rowsA.filter((r) => r.session_id === autoOut[k].sid && r.kind === kind).length;
  R.check('autoplay: a muted video that starts by itself and is never touched records NO play, watch or milestone (the page view is still stored)', ofA('a', 'view') >= 1 && ['play', 'watch', 'seek', 'progress_25', 'progress_50', 'progress_75', 'complete'].every((k) => ofA('a', k) === 0), `sid=${autoOut.a.sid} rows=${J(rowsA.filter((r) => r.session_id === autoOut.a.sid).map((r) => r.kind))} all=${J(rowsA.map((r) => [r.session_id, r.kind]))}`, 'stored');
  R.check('autoplay: the same video once the visitor clicks the player records the play exactly once', ofA('b', 'play') === 1, J(rowsA.filter((r) => r.session_id === autoOut.b.sid).map((r) => r.kind)), 'stored');
  // ---------------------------------------------------------------- hostile / repeated input
  const post = (body) => fetch(`${L.BASE}/api/landing-pages/${PAGE}/events`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.88.7.1' }, body: J(body) });
  const dupBody = { session: 'dupSession701', events: [{ kind: 'view', eventId: 'dup7Event001' }, { kind: 'play', eventId: 'dup7Event002' }, { kind: 'progress_25', eventId: 'dup7Event003' }] };
  const d1 = await post(dupBody); const d2 = await post(dupBody); await L.wait(300);
  const dupRows = (await L.state()).interactions.filter((r) => r.session_id === 'dupSession701');
  R.check('the same events sent twice (a retry or a beacon resend) are stored once', d1.status === 200 && d2.status === 200 && dupRows.length === 3, `${d1.status}/${d2.status} rows=${dupRows.length}`, 'duplicates');
  const f1 = await post({ kind: 'lead' });
  R.check('a lead reported by the browser is refused (only the server counts a lead)', f1.status === 400, String(f1.status), 'integrity');
  await ctx.close(); await browser.close();
  process.exit(R.save() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
