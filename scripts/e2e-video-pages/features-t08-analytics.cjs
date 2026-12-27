// Task 08 (Video Page analytics): controlled visitors on the REAL public page -> what the stand-in database stored -> what the owner's
// Analytics tab SHOWS must equal it. Also: forged leads refused, duplicate event ids stored once, Do Not Track collects nothing,
// booking and purchase clicks kept apart from button clicks, unsigned reads of the owner routes refused.
//   E2E_OUT=<dir> CLIP=<webm> PORT=3811 FAKE_PORT=54811 SPECS=t08-analytics bash scripts/e2e-video-pages/run.sh   (the file is features-t08-analytics.cjs, so SPECS=t08-analytics)
// STAND-INS (listed in the results file): Supabase REST (in memory, not Postgres), the shared lead-capture function (records, delivers nothing),
// Clerk signed out (dummy keys), and the OWNER routes (/api/landing-pages/<id>/stats, /interactions ...) answered in the browser FROM THE ROWS THE
// REAL PUBLIC ROUTES JUST STORED, shaped with the real server function rowToEvent. NOT production verification: no real Postgres, Clerk or RLS.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const L = require('./scenarios-lib.cjs');
const CLIP = process.env.CLIP; if (!CLIP || !fs.existsSync(CLIP)) { console.error('Set CLIP to a playable .webm'); process.exit(2); }
const STAND = ['Supabase REST (stand-in server, in memory)', 'shared lead-capture function (stand-in: records the request, delivers nothing)', 'Clerk signed out (dummy keys)', 'owner API routes answered in the browser from the rows the real public routes stored (the real owner-only check is in the vitest suite)'];
// results carry `vp` ids so scripts/video-pages-browser-report.mjs can credit them
const TAGVP = { stored: ['VP-091', 'VP-092'], dashboard: ['VP-091', 'VP-092', 'VP-094', 'VP-095'], public: ['VP-091'], integrity: ['VP-091', 'VP-095'], duplicates: ['VP-091'], 'owner-only': ['VP-091'] };
const checks = [];
const R = {
  check(name, ok, detail = '', tag = '') { const vp = /click|milestone|completion|play/i.test(name) ? [...new Set([...(TAGVP[tag] || []), 'VP-092', 'VP-094'])] : TAGVP[tag] || ['VP-091']; checks.push({ vp, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 600) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${tag}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`); },
  save() { const failed = checks.filter((c) => !c.ok).length; fs.writeFileSync(path.join(L.OUT, 'results-t08-analytics.json'), JSON.stringify({ generatedAt: new Date().toISOString(), standIn: STAND, total: checks.length, failed, checks }, null, 2)); console.log(`\n${checks.length - failed}/${checks.length} passed -> results-t08-analytics.json`); return failed; },
};
const PAGE = 'tTask08Page01'; const CONTACT = 'tTask08Mia001'; const J = JSON.stringify;
const THREE = [{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }];
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Task 08 analytics page', subhead: 'Watch the video.', bullets: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'yes', formTitle: 'Talk to us', formSubtitle: '', formFields: THREE, submitLabel: 'Send', privacy: '',
  buttons: [{ label: 'Learn more', url: 'https://example.com/learn', style: 'primary' }, { label: 'Book a call', url: 'https://calendly.com/me/30min', style: 'secondary' }, { label: 'Buy now', url: 'https://buy.stripe.com/test_t08', style: 'secondary' }] };
const filler = Array.from({ length: 6 }, (_, i) => ({ type: 'TextBlock', props: { id: `TextBlock-t${i}`, eyebrow: '', title: `Section ${i + 1}`, text: 'Lorem ipsum dolor sit amet. '.repeat(120), align: 'center' } }));
const puck = { content: [{ type: 'Hero', props: { id: 'hero-t1', ...HERO } }, ...filler], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} };

async function visitor(b, { qs = '', dnt = false, play = false, to = 0, complete = false, scroll = false, click = [], form = null, reload = false }) {
  const ctx = await L.context(b, { size: 'desktop', clip: CLIP, dnt, init: dnt ? () => { Object.defineProperty(Navigator.prototype, 'doNotTrack', { get: () => '1' }); } : null }); await ctx.route(/^https:\/\/buy\.stripe\.com\b/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
  const p = await L.newPage(ctx);
  await p.goto(`${L.BASE}/p/${PAGE}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
  await p.waitForSelector('.pk-page', { timeout: 90000 });
  await p.waitForFunction(() => [...document.querySelectorAll('.pk-page *')].slice(0, 400).some((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))), null, { timeout: 90000 });
  await p.waitForSelector('video', { timeout: 60000 });
  // ready = the video's own React handlers are attached and (when tracking is on) the tracker has made its visit id; clicking earlier would race hydration, not test the page
  await p.waitForFunction(([pid, track]) => { const v = document.querySelector('video'); return Object.keys(v).some((k) => k.startsWith('__reactProps')) && (!track || !!sessionStorage.getItem(`vp-s-${pid}`)); }, [PAGE, !dnt], { timeout: 60000 });
  await p.waitForTimeout(1000);
  if (reload) { await L.wait(1500); await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('video', { timeout: 60000 }); await p.waitForFunction((pid) => !!sessionStorage.getItem(`vp-s-${pid}`) && Object.keys(document.querySelector('video')).some((k) => k.startsWith('__reactProps')), PAGE, { timeout: 60000 }); await p.waitForTimeout(1200); }
  if (play || complete) {
    await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); });
    await p.waitForFunction((t) => document.querySelector('video').currentTime > t, to || 1.2, { timeout: 25000 });
  }
  if (complete) await p.evaluate(() => new Promise((res) => { const v = document.querySelector('video'); v.addEventListener('ended', res, { once: true }); v.currentTime = Math.max(0, v.duration - 0.8); v.play().catch(() => {}); setTimeout(res, 15000); }));
  else if (play) await p.evaluate(() => document.querySelector('video').pause());
  if (scroll) for (const y of [0.3, 0.6, 0.9, 1]) { await p.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), y); await L.wait(250); }
  if (click.length) await p.evaluate(() => window.scrollTo(0, 0));
  for (const label of click) { const btn = p.locator('a.pk-btn', { hasText: label }).first(); await btn.evaluate((a) => { a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click(); }); await L.wait(200); }
  let thanks = false;
  if (form) {
    const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
    if (await f.locator('[name=name]').count()) await f.locator('[name=name]').fill(form.name);
    await f.locator('[name=email]').fill(form.email);
    await f.locator('button[type=submit]').first().click({ noWaitAfter: true }).catch(() => {});
    thanks = !!(await L.waitFor(async () => /Thanks|Thank you|thank|sent|received/i.test(await p.locator('body').innerText().catch(() => '')), 30000));
  }
  await L.wait(500); await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await L.wait(1500);
  const sid = await p.evaluate((pid) => sessionStorage.getItem(`vp-s-${pid}`), PAGE).catch(() => null);
  await ctx.close();
  return { sid, thanks, errs: p.errs };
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
    if (sub === 'contacts') return L.json(route, { contacts: [] });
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
  const plan = {
    v1: { play: true, complete: true, scroll: true, click: ['Learn more'], form: { name: 'Vee One', email: mail('v1') } },
    v2: { play: true, to: 2.2, click: ['Book a call', 'Buy now', 'Buy now'] },
    v3: {},
    v4: { reload: true },
    v5: { dnt: true, play: true, click: ['Learn more'] },
    v6: { qs: `?c=${CONTACT}`, play: true, form: { name: 'Mia Brightline', email: mail('v6') } },
  };
  const out = {}; for (const k of Object.keys(plan)) out[k] = await visitor(browser, plan[k]);
  await L.wait(2500);
  const S = await L.state(); const ev = S.events.slice(from.events).filter((e) => e.p_page_id === PAGE);
  const ix = S.interactions.slice(from.ix).filter((r) => r.page_id === PAGE);
  const tot = (k) => ev.filter((e) => e.p_kind === k).length;
  const sess = new Set(Object.entries(out).filter(([k]) => k !== 'v5').map(([, v]) => v.sid));
  const sIx = (kind, pred = () => true) => new Set(ix.filter((r) => r.kind === kind && pred(r)).map((r) => r.session_id)).size;
  const isP = (r) => String(r.detail?.componentId || r.component_id || '').startsWith('purchase-');
  const rowsOf = (kind, pred = () => true) => ix.filter((r) => r.kind === kind && pred(r)).length;
  R.check('every visitor loaded the page with no page error', Object.values(out).every((v) => !v.errs.length), J(Object.values(out).map((v) => v.errs)), 'public');

  // ---------------------------------------------------------------- what was STORED equals what the visitors did
  R.check('page views: 6 views stored (5 visitors, one of them reloaded); Do Not Track visitor stored nothing', tot('view') === 6 && ix.filter((r) => r.session_id === out.v5.sid).length === 0 && !out.v5.sid, `views=${tot('view')} dntRows=${ix.filter((r) => r.session_id === out.v5.sid).length} sid=${out.v5.sid}`, 'stored');
  R.check('unique visitors: 5 visit sessions recorded a view (the reload did not add a visitor)', sIx('view') === 5 && sess.size === 5, `${sIx('view')} / ${sess.size}`, 'stored');
  R.check('video plays: 3 plays stored (v1, v2, v6); the DNT visitor played with nothing stored', tot('play') === 3 && sIx('play') === 3, `${tot('play')}/${sIx('play')}`, 'stored');
  R.check('video completion: exactly 1 visitor (v1) finished the video', tot('complete') === 1 && sIx('complete') === 1, `${tot('complete')}/${sIx('complete')}`, 'stored');
  R.check('milestones: 25% reached by v1 and v2 at least, 100% by v1 only; 75% implies the earlier ones', sIx('progress_25') >= 2 && sIx('progress_75') >= 1 && sIx('progress_75') <= sIx('progress_50') && sIx('progress_50') <= sIx('progress_25') && sIx('complete') === 1, `25=${sIx('progress_25')} 50=${sIx('progress_50')} 75=${sIx('progress_75')} 100=${sIx('complete')}`, 'stored');
  R.check('button clicks: 1 (v1 "Learn more"); booking and purchase links are NOT button clicks', tot('cta_click') === 1 && rowsOf('cta_click', (r) => !isP(r)) === 1, `coarse=${tot('cta_click')} detail=${rowsOf('cta_click', (r) => !isP(r))} rows=${J(ix.filter((r) => r.kind === 'cta_click').map((r) => [r.session_id, r.detail, r.component_id]))} sess=${J(Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.sid])))}`, 'stored');
  R.check('booking clicks: 1 stored on its own kind; purchase clicks: 2 stored as purchase-N, none of them also a plain button click', rowsOf('booking_click') === 1 && rowsOf('cta_click', isP) === 2, `booking=${rowsOf('booking_click')} purchase=${rowsOf('cta_click', isP)}`, 'stored');
  R.check('leads: 2 successful form submissions stored, 2 server-written lead events (one per stored lead)', S.leads.slice(from.leads).filter((l) => l.page_id === PAGE).length === 2 && tot('lead') === 2 && sIx('lead') === 2, `leads=${S.leads.slice(from.leads).length} coarse=${tot('lead')} detail=${sIx('lead')}`, 'stored');
  R.check('both leads got the thank-you', out.v1.thanks && out.v6.thanks, J([out.v1.thanks, out.v6.thanks]), 'public');

  // ---------------------------------------------------------------- the dashboard equals the stored events
  const ctx = await L.context(browser, { size: 'desktop' }); await ownerRoutes(ctx, { ...from }); const p = await L.newPage(ctx);
  await p.goto(`${L.BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await p.waitForSelector(`text=Scenario ${PAGE}`, { timeout: 180000 }); await p.waitForTimeout(1500);
  await p.click(`text=Scenario ${PAGE}`); await p.waitForSelector('text=Quality check', { timeout: 180000 });
  await p.locator('button', { hasText: 'Analytics' }).first().click(); await p.waitForTimeout(3500);
  const t = await p.locator('main, body').first().innerText(); fs.writeFileSync(path.join(L.OUT, 't08-analytics-tab.txt'), t);
  // the stat cards: the first grid on the tab, each card is "LABEL" then the number
  const cardText = await p.locator('div.grid').first().evaluate((g) => [...g.children].map((d) => d.textContent));
  const cards = Object.fromEntries(cardText.map((x) => { const m = /^(.*?)(\d[\d.,]*%?|–)$/.exec(x.trim()); return m ? [m[1].trim().toLowerCase(), m[2]] : [x, '']; }));
  const c = { views: cards['views'], unique: cards['unique visitors'], plays: cards['plays'], completed: cards['completed'], completion: cards['completion rate'], btn: cards['button clicks'], leads: cards['leads'], conv: cards['lead conversion rate'], people: cards['people (personal links)'] };
  R.check('card Views = stored page views (6)', c.views === String(tot('view')), J(c), 'dashboard');
  R.check('card Unique visitors = distinct stored visit sessions with a view (5)', c.unique === String(sIx('view')) && c.unique === '5', J(c), 'dashboard');
  R.check('cards Plays 3, Completed 1, Button clicks 1, Leads 2 equal the stored events', c.plays === '3' && c.completed === '1' && c.btn === '1' && c.leads === '2', J(c), 'dashboard');
  R.check('card Completion rate = 1 of 3 plays (33.3%); Lead conversion rate = 2 leads of 6 views (33.3%)', c.completion === '33.3%' && c.conv === '33.3%', J(c), 'dashboard');
  R.check('card People (personal links) = 1 (the ?c= visitor)', c.people === '1', J(c), 'dashboard');
  const tbl = async (name) => (await p.locator('table', { has: p.locator('caption', { hasText: name }) }).first().evaluate((t) => [...t.querySelectorAll('tbody tr')].map((r) => [...r.children].map((c) => c.textContent).join(' ')).join('\n')).catch(() => ''));
  const clicks = await tbl('Clicks by kind'); const ms = await tbl('Video milestones');
  R.check('Clicks table: button 1, booking 1, purchase 2 (booking and purchase kept apart)', /Button clicks 1/.test(clicks) && /Booking link clicks 1/.test(clicks) && /Purchase link clicks 2/.test(clicks), clicks, 'dashboard');
  R.check('Milestones table: finished (100%) = 1 visit; each milestone equals the stored sessions', /Finished \(100%\) 1\b/.test(ms) && new RegExp(`(^|\\n)25% ${sIx('progress_25')}\\b`).test(ms) && new RegExp(`(^|\\n)50% ${sIx('progress_50')}\\b`).test(ms) && new RegExp(`(^|\\n)75% ${sIx('progress_75')}\\b`).test(ms), `${ms} | stored 25=${sIx('progress_25')} 50=${sIx('progress_50')} 75=${sIx('progress_75')}`, 'dashboard');
  R.check('the dashboard says clicks are not bookings or sales, and shows no confirmed numbers (no integration)', /not counted until a connected calendar or checkout confirms/.test(t) && !/Confirmed by a connected service/.test(t), t.slice(0, 300), 'dashboard');
  R.check('the dashboard shows no page errors', !p.errs.length, p.errs.join('|'), 'dashboard');
  await p.screenshot({ path: path.join(L.OUT, 'browser-verify-t08-analytics.jpg'), type: 'jpeg', quality: 55, fullPage: true });
  // ---------------------------------------------------------------- hostile / repeated input
  const post = (body) => fetch(`${L.BASE}/api/landing-pages/${PAGE}/events`, { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '10.88.1.1' }, body: J(body) });
  const beforeForge = (await L.state()); const evB = beforeForge.events.length; const ixB = beforeForge.interactions.length;
  const f1 = await post({ kind: 'lead' }); const f2 = await post({ session: 'forged12345', events: [{ kind: 'lead', eventId: 'forgedlead01' }, { kind: 'booking_confirmed', eventId: 'forgedbook01' }, { kind: 'purchase_confirmed', eventId: 'forgedbuy001' }] });
  const afterForge = await L.state();
  R.check('a forged "lead", booking or purchase confirmation sent by a browser is refused and stores nothing', f1.status === 400 && f2.status === 400 && afterForge.events.length === evB && afterForge.interactions.length === ixB, `${f1.status} ${f2.status} ev+${afterForge.events.length - evB} ix+${afterForge.interactions.length - ixB}`, 'integrity');
  const dupBody = { session: 'dupSession001', events: [{ kind: 'view', eventId: 'dupEvent0001' }, { kind: 'scroll_25', eventId: 'dupEvent0002' }] };
  const d1 = await post(dupBody); const d2 = await post(dupBody); await L.wait(300);
  const afterDup = await L.state(); const dupRows = afterDup.interactions.filter((r) => r.session_id === 'dupSession001');
  R.check('the same events sent twice (a retry or a beacon resend) are stored once', d1.status === 200 && d2.status === 200 && dupRows.length === 2, `${d1.status}/${d2.status} rows=${dupRows.length}`, 'duplicates');
  const unauth = await Promise.all(['stats', 'interactions'].map((s) => fetch(`${L.BASE}/api/landing-pages/${PAGE}/${s}`).then((r) => r.status)));
  R.check('the owner routes (stats, interactions) refuse a visitor who is not signed in', unauth.every((c) => c === 401), J(unauth), 'owner-only');

  await ctx.close(); await browser.close();
  process.exit(R.save() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
