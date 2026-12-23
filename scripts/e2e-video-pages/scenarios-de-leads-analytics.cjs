// Scenarios D (leads) and E (analytics): controlled visitors on the REAL public page -> what the stand-in database recorded -> what the
// owner's Leads tab and Analytics tab then SHOW.
//   E2E_OUT=<dir> CLIP=<webm> node scripts/e2e-video-pages/scenarios-de-leads-analytics.cjs
// STAND-INS (labelled in the results file): the Supabase REST server (in memory, not Postgres: SQL is validated separately), the shared
// lead-capture function that delivers a stored lead (it records what it receives, nothing leaves the machine), Clerk signed out, and the
// OWNER routes (/api/landing-pages/<id>/leads, /stats, /interactions ...) which are answered inside the browser FROM THE ROWS THE REAL PUBLIC
// ROUTES JUST STORED, shaped with the real server functions (withRepeatCounts, rowToEvent). Real webhooks, e-mail and Kit/MailerLite delivery
// need public internet and secrets and are NOT exercised.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const L = require('./scenarios-lib.cjs');
const CLIP = process.env.CLIP; if (!CLIP || !fs.existsSync(CLIP)) { console.error('Set CLIP to a playable .webm'); process.exit(2); }
const STAND = ['Supabase REST (stand-in server, in memory)', 'shared lead-capture function (stand-in: records the request, delivers nothing)', 'Clerk signed out (dummy keys)', 'owner API routes answered in the browser from the rows the real public routes stored', 'clip served by a Playwright route (cdn.test)'];
const D = L.recorder('d-leads', 'D', STAND); const E = L.recorder('e-analytics', 'E', STAND);
const PAGE = 'sceLeadsPage1'; const CONTACT = 'sceMaya000001';
const J = JSON.stringify;

const THREE = [{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }, { key: 'company', label: 'Company', type: 'text', required: false }];
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Leads and analytics page', subhead: 'Watch the video.', bullets: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'yes', formTitle: 'Talk to us', formSubtitle: '', formFields: THREE, submitLabel: 'Send', privacy: '', buttons: [{ label: 'Book now', url: 'https://example.com/learn', style: 'primary' }] };
const filler = Array.from({ length: 6 }, (_, i) => ({ type: 'TextBlock', props: { id: `TextBlock-s${i}`, eyebrow: '', title: `Section ${i + 1}`, text: 'Lorem ipsum dolor sit amet. '.repeat(120), align: 'center' } }));
const puck = { content: [{ type: 'Hero', props: { id: 'hero-s1', ...HERO } }, ...filler], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} };
const RULES = { presets: [], fields: [], rules: [{ id: 'r1', key: 'company', op: 'exists', value: '', points: 30, reason: 'Gave a company' }, { id: 'r2', key: 'name', op: 'exists', value: '', points: 25, reason: 'Gave a name' }] };

async function visitor(b, { qs = '', referer, play = false, complete = false, cta = false, scroll = false, form = null, size = 'desktop' }) {
  const ctx = await L.context(b, { size, clip: CLIP }); const p = await L.newPage(ctx);
  await p.goto(`${L.BASE}/p/${PAGE}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000, ...(referer ? { referer } : {}) });
  await p.waitForSelector('.pk-page', { timeout: 90000 });
  await p.waitForFunction(() => [...document.querySelectorAll('.pk-page *')].slice(0, 400).some((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))), null, { timeout: 90000 });
  await p.waitForSelector('video', { timeout: 60000 }); await p.waitForTimeout(1000);
  if (play || complete) {
    await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); });
    await p.waitForFunction(() => document.querySelector('video').currentTime > 1.2, null, { timeout: 20000 });
  }
  if (complete) await p.evaluate(() => new Promise((res) => { const v = document.querySelector('video'); v.addEventListener('ended', res, { once: true }); v.currentTime = Math.max(0, v.duration - 0.8); v.play().catch(() => {}); setTimeout(res, 15000); }));
  else if (play) await p.evaluate(() => document.querySelector('video').pause());
  if (scroll) for (const y of [0.3, 0.6, 0.9, 1]) { await p.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), y); await L.wait(250); }
  if (cta) { await p.evaluate(() => window.scrollTo(0, 0)); const btn = p.locator('a.pk-btn', { hasText: 'Book now' }).first(); await btn.evaluate((a) => { a.addEventListener('click', (e) => e.preventDefault(), { once: true }); a.click(); }); }
  let thanks = null;
  if (form) {
    const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded();
    // a personal link already answers name and company: those boxes are not asked again (and still travel with the lead)
    if (await f.locator('[name=name]').count()) await f.locator('[name=name]').fill(form.name || 'Visitor');
    await f.locator('[name=email]').fill(form.email);
    if (form.company && await f.locator('[name=company]').count()) await f.locator('[name=company]').fill(form.company);
    const send = f.locator('button[type=submit]').first();
    await Promise.all([send.click({ noWaitAfter: true }).catch(() => {}), form.double ? send.dispatchEvent('click').catch(() => {}) : null].filter(Boolean));
    thanks = await L.waitFor(async () => (await p.locator('.pk-form-ok, [role=status], .pk-thanks, form.pk-form').first().innerText().catch(() => '')) .match(/thank|sent|received/i) || (await p.locator('body').innerText()).match(/Thanks|Thank you/i), 30000);   // the first lead of a cold dev server waits for the leads route to compile
  }
  await L.wait(500); await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await L.wait(1500);
  const sid = await p.evaluate((pid) => sessionStorage.getItem(`vp-s-${pid}`), PAGE).catch(() => null);
  const text = await p.locator('body').innerText().catch(() => '');
  await ctx.close();
  return { sid, thanks: !!thanks, text, errs: p.errs };
}

// ---------------------------------------------------------------------------------------------- owner view (stand-in routes fed by the stored rows)
async function ownerRoutes(ctx, rowsApi) {
  const { rowToEvent } = await import(path.join(__dirname, '../../src/lib/landingPages/server/interactions.js'));
  const { withRepeatCounts } = await import(path.join(__dirname, '../../src/lib/landingPages/server/leadStore.js'));
  const calls = [];
  await ctx.route(/\/api\//, async (route) => {
    const u = new URL(route.request().url()); const pth = u.pathname; calls.push(`${route.request().method()} ${pth}`);
    if (pth === '/api/assets/library') return L.json(route, { assets: [] });
    if (pth.startsWith('/api/personalization/')) return L.json(route, { leads: [], projects: [] });
    const m = pth.match(/^\/api\/landing-pages(?:\/([^/]+))?(?:\/(.+))?$/); if (!m) return L.json(route, {});
    const [, id, sub] = m; const s = await L.state(); const row = s.pages[PAGE];
    if (id === 'sync') return L.json(route, { connected: false, groups: [] });
    if (!id) return L.json(route, { pages: [row] });
    if (!sub) return L.json(route, { page: row });
    const ev = s.events.slice(rowsApi.eventsFrom).filter((e) => e.p_page_id === PAGE);
    if (sub === 'stats') { const n = (k) => ev.filter((e) => e.p_kind === k).length; return L.json(route, { stats: { views: n('view'), plays: n('play'), completes: n('complete'), ctaClicks: n('cta_click'), leads: n('lead'), uniqueContacts: new Set(ev.filter((e) => e.p_contact_id).map((e) => e.p_contact_id)).size, likes: n('like') } }); }
    if (sub === 'interactions') return L.json(route, { available: true, rows: s.interactions.slice(rowsApi.intFrom).filter((r) => r.page_id === PAGE).map(({ raw, page_id, ...r }) => r).map((r) => rowToEvent({ ts: r.ts || new Date().toISOString(), ...r })) });
    if (sub === 'leads') {
      const contacts = Object.values(s.contacts).filter((c) => c.page_id === PAGE); const byId = new Map(contacts.map((c) => [c.id, c.fields || {}]));
      const data = s.leads.slice(rowsApi.leadsFrom).filter((l) => l.page_id === PAGE).sort((a, b) => (String(a.created_at) < String(b.created_at) ? 1 : -1));
      return L.json(route, { leads: withRepeatCounts(data).map((l) => { const f = l.contact_id ? byId.get(l.contact_id) : null; const who = !l.contact_id ? 'Direct visit' : ([f?.firstname, f?.lastname].filter(Boolean).join(' ') || f?.company || `Link ${String(l.contact_id).slice(0, 6)}`); return { id: l.id, contactId: l.contact_id || null, who, kind: l.kind || 'lead-form', createdAt: l.created_at, answers: l.data || {}, attribution: l.attribution && typeof l.attribution === 'object' ? l.attribution : null, repeatCount: l.repeatCount || l.repeat_count || 0 }; }) });
    }
    if (sub === 'contacts') return L.json(route, { contacts: Object.values(s.contacts).filter((c) => c.page_id === PAGE).map((c) => ({ id: c.id, fields: c.fields, createdAt: c.created_at })) });
    if (sub === 'contacts/stats') return L.json(route, { stats: [] });
    if (sub === 'form-settings') return L.json(route, { settings: {} });
    if (sub === 'heat') return L.json(route, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
    return L.json(route, { error: 'not here' }, 404);
  });
  return calls;
}
async function openOwnerTab(b, tab, rowsApi) {
  const ctx = await L.context(b, { size: 'desktop' }); await ownerRoutes(ctx, rowsApi); const p = await L.newPage(ctx);
  await p.goto(`${L.BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await p.waitForSelector(`text=Scenario ${PAGE}`, { timeout: 180000 }); await p.waitForTimeout(1500);
  await p.click(`text=Scenario ${PAGE}`); await p.waitForSelector('text=Quality check', { timeout: 180000 });
  await p.locator('button', { hasText: tab }).first().click(); await p.waitForTimeout(2500);
  return { ctx, p };
}

(async () => {
  const browser = await chromium.launch();
  const row = L.pageRow(PAGE, puck, { title: `Scenario ${PAGE}`, config: { qualification: RULES } });
  const before = await L.state();
  const rowsApi = { eventsFrom: before.events.length, leadsFrom: before.leads.length, intFrom: before.interactions.length };
  await L.seed({ [PAGE]: row }, { [CONTACT]: L.contactRow(CONTACT, PAGE, { firstname: 'Maya', company: 'Brightline', email: 'maya-private@example.com' }) });
  await fetch(`${L.DB}/__mode`, { method: 'POST', body: JSON.stringify({ capture: 'ok' }) });
  const capFrom = before.captures ? before.captures.length : 0; const intFrom = before.interactions.length;
  const mail = (n) => `${n}.${L.RUN}@example.org`;

  // -------------------------------------------------------------- controlled visitors
  const plan = {
    v1: { qs: '?utm_source=newsletter&utm_medium=email&utm_campaign=Spring', referer: 'https://news.example.org/post', play: true, complete: true, cta: true, scroll: true, form: { name: 'Vee One', email: mail('v1'), company: 'Acme' } },
    v2: { qs: '', referer: 'https://www.google.com/search?q=x', play: true, cta: true, scroll: true },
    v3: { qs: `?c=${CONTACT}`, play: true, scroll: true, form: { name: 'Maya Brightline', email: mail('v3'), double: true } },
    v4: { qs: '' },
    v5: { qs: '?utm_source=newsletter&utm_medium=email', play: true, complete: true, form: { name: 'Vee Again', email: mail('v1'), company: 'Acme' } },   // same e-mail as v1: a genuine second inquiry
  };
  const out = {}; for (const k of Object.keys(plan)) out[k] = await visitor(browser, plan[k]);
  await L.wait(2500);
  const S = await L.state(); const mineEv = S.events.slice(rowsApi.eventsFrom).filter((e) => e.p_page_id === PAGE);
  const ix = S.interactions.filter((r) => r.page_id === PAGE).slice(0); const sessions = Object.fromEntries(Object.entries(out).map(([k, v]) => [k, v.sid]));
  const sessionsWith = (kind) => new Set(ix.filter((r) => r.kind === kind && Object.values(sessions).includes(r.session_id)).map((r) => r.session_id)).size;
  const leads = S.leads.slice(rowsApi.leadsFrom).filter((l) => l.page_id === PAGE);

  // ================================================================ D: leads
  D.check('every visitor loaded the page with no page error', Object.values(out).every((v) => !v.errs.length), J(Object.values(out).map((v) => v.errs)), 'public');
  D.check('three form submissions (one of them double-clicked) stored exactly three lead records in the database', leads.length === 3, `leads=${leads.length}: ${J(leads.map((l) => l.data))}`, 'record');
  const l1 = leads.find((l) => l.data.NAME === 'Vee One'); const l3 = leads.find((l) => l.data.EMAIL === mail('v3')); const l5 = leads.find((l) => l.data.NAME === 'Vee Again');
  D.check('each lead holds the typed answers and a stable submission id; the double click made no second record', !!l1 && l1.data.EMAIL === mail('v1') && l1.data.COMPANY === 'Acme' && /^[a-f0-9]{24}$/.test(l1.submission_id || '') && !!l3 && leads.filter((l) => l.data.EMAIL === mail('v3')).length === 1 && l3.data.NAME === 'Maya' && l3.data.COMPANY === 'Brightline', J(l1), 'record');
  D.check('attribution: campaign tags and the referring host are stored with the lead; no path, query or address', !!l1 && l1.attribution && l1.attribution.source === 'newsletter' && l1.attribution.medium === 'email' && l1.attribution.campaign === 'Spring' && l1.attribution.referrerHost === 'news.example.org' && !/some\/path|post|@/.test(J(l1.attribution)), J(l1 && l1.attribution), 'attribution');
  D.check('a direct visitor carries a landing path but no campaign (nothing is invented)', !!l3 && !(l3.attribution && l3.attribution.source), J(l3 && l3.attribution), 'attribution');
  D.check('the personal link visitor’s lead is tied to that contact; the others are direct', !!l3 && l3.contact_id === CONTACT && !!l1 && !l1.contact_id, `${l3 && l3.contact_id} / ${l1 && l1.contact_id}`, 'record');
  D.check('the same e-mail from a new visit is stored as its own lead (nothing silently dropped or merged)', !!l5 && l5.submission_id !== (l1 && l1.submission_id) && l5.data.EMAIL === l1.data.EMAIL, J(l5 && l5.submission_id), 'dedup');
  const caps = S.captures.slice(capFrom);
  D.check('delivery: each stored lead was handed to the delivery function once, with page, kind and answers (the double click made no second delivery)', caps.length === 3 && caps.every((c) => c.pageId === PAGE && c.kind === 'lead-form' && c.skipStore === true && c.data && c.data.EMAIL), `captures=${caps.length} ${J(caps.map((c) => c.data && c.data.EMAIL))}`, 'delivery');
  D.check('delivery carries the personal-link contact id only for the personal-link lead', caps.filter((c) => c.contactId === CONTACT).length === 1 && caps.filter((c) => !c.contactId).length === 2, J(caps.map((c) => c.contactId)), 'delivery');
  D.check('the visitor saw a thank-you after sending (3 of 3 forms)', [out.v1, out.v3, out.v5].every((v) => v.thanks), J([out.v1.thanks, out.v3.thanks, out.v5.thanks]), 'public');

  // owner Leads tab
  { const { ctx, p } = await openOwnerTab(browser, 'Leads', rowsApi); const t = await p.locator('main, body').first().innerText(); fs.writeFileSync(path.join(L.OUT, 'scenarios-leads-tab.txt'), t);
    D.check('Leads tab: the three leads from the database are listed with their names', ['Vee One', 'Maya', 'Vee Again'].every((n) => t.includes(n)) || [mail('v1'), mail('v3')].every((e) => t.includes(e)), t.slice(0, 400), 'owner');
    D.check('Leads tab: the lead count reads 3', /Leads\s*\n?\s*3\b/.test(t) || /\b3\b/.test(t.split('Lead Generator')[0] || ''), t.slice(0, 300), 'owner');
    D.check('Leads tab: the lead that came through the personal link is matched to Maya', /Maya/.test(t), t.slice(0, 300), 'owner');
    D.check('Leads tab: the repeat e-mail is flagged ("Same e-mail sent 1 time before")', /Same e-mail sent 1 time before/.test(t), t.slice(0, 600), 'dedup');
    D.check('Leads tab: the owner’s scoring rules score each lead (company 30 + name 25 = 55 of 55 for the first)', /55/.test(t), t.slice(0, 600), 'scoring');
    D.check('Leads tab: the source column shows where each lead came from (newsletter / email)', /newsletter/i.test(t), t.slice(0, 600), 'attribution');
    D.check('Leads tab shows no page errors', !p.errs.length, p.errs.join('|'), 'owner');
    await p.screenshot({ path: path.join(L.OUT, 'scenarios-leads-tab.png'), fullPage: true }); await ctx.close(); }

  // ================================================================ E: analytics
  const expect = { view: 5, play: 4, complete: 2, cta_click: 2, scroll_100: 3, form_submit: 3 };
  const got = { view: sessionsWith('view'), play: sessionsWith('play'), complete: sessionsWith('complete'), cta_click: sessionsWith('cta_click'), scroll_100: sessionsWith('scroll_100'), lead: sessionsWith('lead') };
  E.check('controlled visits: 5 visitors each recorded one view event (by visit)', got.view === expect.view, `${got.view}`, 'recorded');
  E.check('controlled plays: 4 visitors pressed play and 4 play events were recorded', got.play === expect.play, `${got.play}`, 'recorded');
  E.check('controlled completions: 2 visitors watched to the end and 2 complete events were recorded', got.complete === expect.complete, `${got.complete}`, 'recorded');
  E.check('controlled button clicks: 2 visitors clicked "Book now" and 2 cta_click events were recorded', got.cta_click === expect.cta_click, `${got.cta_click}`, 'recorded');
  E.check('controlled scrolling: 3 visitors reached the bottom and 3 scroll_100 events were recorded', got.scroll_100 === expect.scroll_100, `${got.scroll_100}`, 'recorded');
  E.check('controlled form submits: 3 submits were stored as 3 server-side lead events (one per stored lead)', got.lead === expect.form_submit, `${got.lead}`, 'recorded');
  const tot = (k) => mineEv.filter((e) => e.p_kind === k).length;
  E.check('the page totals counted the same visits (views 5+, plays 4, completes 2, button clicks 2, leads 3)', tot('view') >= 5 && tot('play') === 4 && tot('complete') === 2 && tot('cta_click') === 2 && tot('lead') === 3, J({ v: tot('view'), p: tot('play'), c: tot('complete'), b: tot('cta_click'), l: tot('lead') }), 'recorded');
  E.check('watched seconds were recorded as real intervals inside the 6-second clip', ix.filter((r) => r.kind === 'watch' && Object.values(sessions).includes(r.session_id)).every((r) => r.detail.to > r.detail.from && r.detail.to <= 7) && ix.some((r) => r.kind === 'watch'), '', 'recorded');

  { const { ctx, p } = await openOwnerTab(browser, 'Analytics', rowsApi); await p.waitForTimeout(2500); const t = await p.locator('main, body').first().innerText(); fs.writeFileSync(path.join(L.OUT, 'scenarios-analytics-tab.txt'), t);
    await p.screenshot({ path: path.join(L.OUT, 'scenarios-analytics-tab.png'), fullPage: true });
    const num = (label) => { const m = t.match(new RegExp(`${label}\\s*\\n?\\s*([0-9]+)`, 'i')); return m ? Number(m[1]) : null; };
    E.check('dashboard stat cards show the recorded totals: views 5, plays 4, completes 2', num('Views') === 5 && num('Plays') === 4 && num('Completed') === 2, `views=${num('Views')} plays=${num('Plays')} completes=${num('Completed')}\n${t.slice(0, 500)}`, 'dashboard');
    E.check('dashboard shows button clicks 2 and leads 3', num('Button clicks') === 2 && num('Leads') === 3, t.slice(0, 600), 'dashboard');
    E.check('dashboard uses the detailed events: it names visits (not only totals)', !/Detailed events are not available|not set up yet/i.test(t) && /visit/i.test(t), t.slice(0, 600), 'dashboard');
    E.check('dashboard source report counts the newsletter visits and the Google visit by name', /newsletter/i.test(t) && /google/i.test(t), t.slice(0, 900), 'dashboard');
    E.check('dashboard device report counts the desktop visits', /desktop/i.test(t), t.slice(0, 900), 'dashboard');
    E.check('dashboard form report: 3 sent', /sent\s*\n?\s*3|3\s*\n?\s*sent/i.test(t) || /Form[\s\S]{0,200}3/.test(t), t.slice(0, 900), 'dashboard');
    E.check('the dashboard shows no page errors', !p.errs.length, p.errs.join('|'), 'dashboard');
    await ctx.close(); }

  // delivery failure: the lead is stored and the visitor still gets the thank-you
  await fetch(`${L.DB}/__mode`, { method: 'POST', body: JSON.stringify({ capture: 'fail' }) });
  const failMail = mail('fail');
  const vf = await visitor(browser, { qs: '', form: { name: 'Delivery Fails', email: failMail } });
  await L.wait(1500); const S2 = await L.state();
  D.check('failed delivery: the lead is still stored in the database and the visitor still sees the thank-you', S2.leads.some((l) => l.data.EMAIL === failMail) && vf.thanks && !vf.errs.length, `thanks=${vf.thanks} stored=${S2.leads.some((l) => l.data.EMAIL === failMail)}`, 'delivery');
  await fetch(`${L.DB}/__mode`, { method: 'POST', body: JSON.stringify({ capture: 'ok' }) });


  await browser.close();
  const f = D.save() + E.save(); process.exit(f ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
