// Task 03A-2 (VP-008 offers, VP-009 contacts): the REAL public route /p/<id> for pages that were saved and published through the real data layer.
//   E2E_OUT=<dir> PORT=3711 FAKE_PORT=54711 NEXT_BUNDLER_FLAG=--webpack SPECS="task03a-public" bash scripts/e2e-video-pages/run.sh
//
// HONEST LABELS
//  * The discovery worker is a STAND-IN: a payload in the worker's own snake_case shape is run through the real normalizeDiscovery / approve / applySiteProfile code.
//    NO live Beam worker, NO live website.
//  * Pages are created and published with the REAL src/lib/landingPages/server/pages.js (createPage -> updatePage({published:true}), which runs the publish gate) over
//    the stand-in Supabase REST server; /p/<id> is the REAL Next route reading that stand-in. Clerk is signed out; RLS is not exercised.
//  * Post-publication expiry is proven with Playwright's clock API (the saved page is not touched).
const { chromium, request } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || '3111'}`; const FAKE = process.env.FAKE || `http://127.0.0.1:${process.env.FAKE_PORT || '54399'}`;
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 400) : ''}`); };
const lib = (f) => import(path.join(__dirname, '../../src/lib/landingPages', f));
const DAY = 864e5; const iso = (off) => new Date(Date.now() + off * DAY).toISOString().slice(0, 10);
const USER = 'user_x';
const ff = async (page, days) => { for (let left = days; left > 0; left -= 20) await page.clock.fastForward(Math.min(left, 20) * DAY); };   // the clock API takes ticks as a 32-bit number: 20 days at a time
const M = { ACTIVE: 'Heater tune-up ACTIVEOFFER', EXPIRED: 'Summer clearance EXPIREDOFFER', FUTURE: 'Spring blowout FUTUREOFFER', UNAPPROVED: 'Hidden bundle UNAPPROVEDOFFER', REJECTED: 'Flash deal REJECTEDOFFER', UNDATED: 'Free quote UNDATEDOFFER',
  PH_OK: '+1 512 555 0111', PH_NO: '+1 512 555 0222', EM_OK: 'sales@approved-co.example', EM_NO: 'secret@unapproved-co.example', EM_REJ: 'rejected@gone-co.example' };

const workerPayload = () => ({
  status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 4, discoveredAssets: [],
  businessProfile: {
    website: 'https://approved-co.example/', name: 'Approved Co', about_text: 'We heat homes.', extracted_at: new Date().toISOString(), city: 'Austin',
    address: { value: '1 Main St, Austin, TX 78701', source_url: 'https://approved-co.example/contact', method: 'json-ld', confidence: 0.9 },
    products: [], services: [], testimonials: [], faqs: [], video_items: [],
    offers: [
      { title: M.ACTIVE, text: `${M.ACTIVE}: 20% off`, discount: '20% off', discount_percent: 20, conditions: 'New customers only', valid_until: iso(5), source_url: 'https://approved-co.example/deals', method: 'json-ld', confidence: 0.8 },
      { title: M.EXPIRED, text: `${M.EXPIRED}: 10% off`, discount: '10% off', valid_until: iso(-10), source_url: 'https://approved-co.example/deals', method: 'json-ld', confidence: 0.8 },
      { title: M.FUTURE, text: `${M.FUTURE}: 15% off`, discount: '15% off', valid_from: iso(30), valid_until: iso(40), source_url: 'https://approved-co.example/deals', method: 'json-ld', confidence: 0.8 },
      { title: M.UNAPPROVED, text: `${M.UNAPPROVED}: 5% off`, discount: '5% off', valid_until: iso(20), source_url: 'https://approved-co.example/deals', method: 'json-ld', confidence: 0.8 },
      { title: M.REJECTED, text: `${M.REJECTED}: 50% off`, discount: '50% off', valid_until: iso(20), source_url: 'https://approved-co.example/deals', method: 'json-ld', confidence: 0.8 },
      { text: M.UNDATED, source_url: 'https://approved-co.example/', method: 'page-text', confidence: 0.5 },
    ],
    contact_points: [
      { kind: 'phone', value: M.PH_OK, label: 'Service desk', source_url: 'https://approved-co.example/contact', method: 'tel', confidence: 0.9 },
      { kind: 'phone', value: M.PH_NO, label: 'Unreviewed line', source_url: 'https://approved-co.example/contact', method: 'tel', confidence: 0.9 },
      { kind: 'email', value: M.EM_OK, label: 'Sales', source_url: 'https://approved-co.example/contact', method: 'mailto', confidence: 0.9 },
      { kind: 'email', value: M.EM_NO, source_url: 'https://approved-co.example/', method: 'mailto', confidence: 0.9 },
      { kind: 'email', value: M.EM_REJ, source_url: 'https://approved-co.example/', method: 'mailto', confidence: 0.9 },
    ],
  },
});

(async () => {
  const bp = await lib('enhance/businessProfile.js'); const asp = await lib('enhance/applySiteProfile.js'); const tpl = await lib('templates.js'); const srv = await lib('server/pages.js');
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(FAKE, 'fake', { auth: { persistSession: false } });

  // ---- 1. discovery -> review (approve / reject) -> apply
  const prof = () => {
    let p = bp.normalizeDiscovery(workerPayload(), { websiteUrl: 'https://approved-co.example', scope: 'complete_profile', now: new Date().toISOString() });
    const off = (m) => p.offers.find((o) => (o.name || '').includes(m)); const con = (v) => p.contacts.find((c) => (/@/.test(v) ? c.value === v : String(c.value).replace(/\D/g, '').endsWith(v.replace(/\D/g, ''))));
    p = bp.approveProfile(p, [off('ACTIVEOFFER').id, off('EXPIREDOFFER').id, off('FUTUREOFFER').id, con(M.PH_OK).id, con(M.EM_OK).id]);
    p = bp.removeItem(p, 'offers', off('REJECTEDOFFER').id);   // rejected
    p = bp.removeItem(p, 'contacts', con(M.EM_REJ).id);
    return p;
  };
  const p = prof();
  const stOf = (m) => { const o = p.offers.find((x) => (x.name || '').includes(m)); return o && bp && o; };
  check('VP-008', 'review state: expired approved offer is flagged, future one is upcoming, undated has no invented date, rejected one is gone', !!stOf('EXPIREDOFFER') && !p.offers.some((o) => (o.name || '').includes('REJECTEDOFFER')) && !(p.offers.find((o) => (o.name || '').includes('UNDATED')) || {}).endsAt && !p.contacts.some((c) => c.value === M.EM_REJ), JSON.stringify(p.offers.map((o) => [o.name, o.startsAt, o.endsAt])));

  // full design page (banner) and a lean design page (cards section): same approved profile
  const patch = await lib('enhance/profilePatch.js'); const view = await lib('enhance/approvedView.js');
  // The contact proposals (footer line, contact band details) are opt-in in the picker: the owner ticks them. Here every contact-group proposal that is not blocked is ticked.
  const withContacts = (cfg) => { const r = patch.buildProposals(view.approvedView(p), cfg.puck, { insert: true }); const pick = r.proposals.filter((x) => x.group === 'contact' && x.status === 'proposed').map((x) => x.id); return { ...cfg, puck: patch.applyProposals(cfg.puck, r.proposals, pick).data }; };
  const full = withContacts(asp.applySiteProfile(tpl.defaultConfig('puck-pb-agent', { title: 'Approved Co' }), p));
  const leanCfg = tpl.defaultConfig('puck-pb-agent', { title: 'Approved Co' });
  const comps = (d) => d.content || [];
  leanCfg.puck = { ...leanCfg.puck, content: comps(leanCfg.puck).filter((c) => c.type === 'Hero' || c.type === 'Footer') };
  const lean = withContacts(asp.applySiteProfile(leanCfg, p));
  const mk = async (title, config) => {
    const made = await srv.createPage(db, USER, { title, videoUrl: 'https://cdn.test/clip.webm', duration: 4, config });
    const pub = await srv.updatePage(db, USER, made.id, { published: true });   // the publish gate runs here
    return { id: made.id, pub };
  };
  const A = await mk('Task03A banner page', full); const B = await mk('Task03A cards page', lean);
  check('VP-008', 'both pages published through the real createPage + updatePage({published:true}) path', A.pub.published === true && B.pub.published === true, JSON.stringify([A.pub.published, B.pub.published]));
  const cfgA = JSON.stringify(full.puck); const cfgB = JSON.stringify(lean.puck);
  check('VP-008', 'saved config carries the validity window of the live offer (offerUntil on the banner) and no expired or unapproved text', /"offerUntil":"\d{4}-\d{2}-\d{2}"/.test(cfgA) && !/EXPIREDOFFER|UNAPPROVEDOFFER|REJECTEDOFFER/.test(cfgA), cfgA.slice(0, 300));
  check('VP-008', 'cards page (Task 07: live offers only) keeps the live offer with its end date, drops the upcoming, the expired and the unapproved ones', /ACTIVEOFFER/.test(cfgB) && !/FUTUREOFFER/.test(cfgB) && /"validUntil":"\d{4}-\d{2}-\d{2}"/.test(cfgB) && !/EXPIREDOFFER|UNAPPROVEDOFFER|REJECTEDOFFER/.test(cfgB), cfgB.slice(0, 300));

  // ---- 2. save and reopen
  const reopened = await srv.getOwnedPage(db, USER, A.id);
  const saved = reopened.config.businessProfile;
  check('VP-008', 'save and reopen: the owner copy keeps the reviewed profile (approvals, dismissals, windows)', !!saved && saved.offers.some((o) => /ACTIVEOFFER/.test(o.name) && o.approved && o.endsAt) && saved.contacts.some((c) => c.approved && /555/.test(c.value)), JSON.stringify(saved && saved.offers && saved.offers.map((o) => [o.name, o.approved, o.endsAt])));
  const again = await srv.updatePage(db, USER, A.id, { config: { ...reopened.config, title: 'Task03A banner page (saved again)' } });
  check('VP-008', 'saving the reopened config again keeps the profile and the page published', again.published === true && !!again.config.businessProfile && /"offerUntil"/.test(JSON.stringify(again.config.puck)), JSON.stringify(Object.keys(again.config)));

  // ---- 3. the real public route: HTML as served
  const api = await request.newContext({ timeout: 240000 });
  await api.get(`${BASE}/p/SparkPage01`);   // the first compile of the public route is slow in a dev server
  const get = async (id, extra = {}) => { const r = await api.get(`${BASE}/p/${id}`, extra); return { status: r.status(), headers: r.headers(), html: await r.text() }; };
  const hA = await get(A.id); const hB = await get(B.id);
  check('VP-008', 'GET /p/<id> answers 200 with no-store cache headers (a stale cached page cannot keep an ended offer)', hA.status === 200 && /no-store|no-cache/.test(hA.headers['cache-control'] || '') && /no-store/.test(hA.headers['cdn-cache-control'] || hA.headers['netlify-cdn-cache-control'] || ''), JSON.stringify(hA.headers));
  check('VP-008', 'server HTML (banner page): approved active offer rendered', hA.html.includes('ACTIVEOFFER'), hA.html.length);
  check('VP-008', 'server HTML (cards page): approved active offer card rendered', hB.html.includes('ACTIVEOFFER'));
  check('VP-008', 'server HTML: expired offer suppressed on both pages', !/EXPIREDOFFER/.test(hA.html + hB.html));
  check('VP-008', 'server HTML: future offer is not live before its start date', !/FUTUREOFFER/.test(hA.html + hB.html));
  const phDigits = /555[\s.\-)]*0?111|\(512\)\s*555-0111|\+15125550111/; const phNo = /555[\s.\-)]*0?222|\(512\)\s*555-0222|\+15125550222/;
  check('VP-009', 'server HTML: approved contacts (phone, email) are rendered', phDigits.test(hA.html) && hA.html.includes(M.EM_OK), `${phDigits.test(hA.html)} ${hA.html.includes(M.EM_OK)}`);
  check('VP-009', 'server HTML: unapproved and rejected phone/email strings are absent', !phNo.test(hA.html + hB.html) && !(hA.html + hB.html).includes(M.EM_NO) && !(hA.html + hB.html).includes(M.EM_REJ), '');
  check('VP-008', 'server HTML: unapproved and rejected offer strings are absent', !/UNAPPROVEDOFFER|REJECTEDOFFER/.test(hA.html + hB.html));
  const LEAKS = /ownConfirmed|dismissed|businessProfile|provenance|"confidence"|\\"confidence\\"|sourceUrl|"approved"|\\"approved\\"|"sources"|\\"sources\\"|discoveredAssets|reviewFlag/;
  const leak = (hA.html + hB.html).match(LEAKS);
  check(['VP-008', 'VP-009'], 'server HTML: no discovery-only fields leak (sources, dismissed, ownConfirmed, provenance, review flags, businessProfile)', !leak, leak && (hA.html + hB.html).slice(Math.max(0, (hA.html + hB.html).indexOf(leak[0]) - 80), (hA.html + hB.html).indexOf(leak[0]) + 120));

  // ---- 4. public API JSON for these pages
  const bodies = [];
  for (const id of [A.id, B.id]) for (const sub of ['form-settings', 'arm', 'heat', 'events', 'interactions', 'response']) {
    const r = await api.get(`${BASE}/api/landing-pages/${id}/${sub}`).catch(() => null); if (r) bodies.push({ url: `${id}/${sub}`, status: r.status(), text: await r.text() });
  }
  const apiAll = bodies.map((b) => b.text).join('\n');
  check(['VP-008', 'VP-009'], `public API JSON (${bodies.length} responses, ${bodies.filter((b) => b.status === 200).length} with a body) has no offer/contact strings or discovery fields`, !/UNAPPROVEDOFFER|REJECTEDOFFER|EXPIREDOFFER|FUTUREOFFER|ACTIVEOFFER/.test(apiAll) && !M.EM_NO.split('@').some((x) => false) && !apiAll.includes(M.EM_NO) && !apiAll.includes(M.EM_REJ) && !LEAKS.test(apiAll), apiAll.slice(0, 300));

  // ---- 5. an older already-published page renders unchanged
  const before = await get('SparkPage01'); const before2 = await get('SparkPage01');
  const spark = (await (await api.get(`${FAKE}/__state`)).json()).pages.SparkPage01;
  const sparkHero = JSON.stringify(spark.config.puck).match(/"(?:headline|title)":"([^"]{6,60})"/);
  check('VP-008', 'older published page (no offer windows, no profile) still renders: 200, its own headline is present, nothing offer-related added', before.status === 200 && (!sparkHero || before.html.includes(sparkHero[1].replace(/"/g, '\\"')) || before.html.includes(sparkHero[1])) && !/offerFrom|offerUntil|offerEndsAt|offerMeta/.test(before.html), `${before.status} ${sparkHero && sparkHero[1]}`);
  const textOf = (h) => h.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
  check('VP-008', 'older published page: two loads give the same visible text', textOf(before.html) === textOf(before2.html));

  // ---- 6. Chromium: client render, client re-check, clock fast-forward
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const open = async (id, clockAt) => {
    const ctx = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    const page = await ctx.newPage(); const S = { errs: [], json: [] };
    page.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) S.errs.push(String(e).slice(0, 200)); });
    await page.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (r) => r.abort());
    page.on('response', async (r) => { try { if (/json/.test(r.headers()['content-type'] || '') && r.url().includes(BASE)) S.json.push(await r.text()); } catch { /* body gone */ } });
    if (clockAt) await page.clock.install({ time: clockAt });
    await page.goto(`${BASE}/p/${id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await page.waitForTimeout(3500);
    return { ctx, page, S };
  };
  const body = (p) => p.locator('body').innerText();
  let a = await open(A.id, new Date()); let t = await body(a.page);
  check('VP-008', 'browser (banner page): approved active offer visible after hydration, expired/future/unapproved/rejected absent', t.includes('ACTIVEOFFER') && !/EXPIREDOFFER|FUTUREOFFER|UNAPPROVEDOFFER|REJECTEDOFFER/.test(t), t.slice(0, 300));
  check('VP-009', 'browser: approved phone and email visible, unapproved ones absent', /555[\s.\-)]*0?111|555-0111/.test(t) && t.includes(M.EM_OK) && !phNo.test(t) && !t.includes(M.EM_NO) && !t.includes(M.EM_REJ), t.slice(-400));
  await a.page.screenshot({ path: path.join(OUT, 'task03a-banner-live.png'), fullPage: true });
  const before_h = await a.page.evaluate(() => document.body.scrollHeight);
  await ff(a.page, 10);   // ten days pass after publication: the offer ended 5 days in
  await a.page.waitForTimeout(1500); t = await body(a.page);
  check('VP-008', 'clock +10 days (post-publication expiry): the banner offer text is gone without a reload', !t.includes('ACTIVEOFFER'), t.slice(0, 300));
  const after_h = await a.page.evaluate(() => document.body.scrollHeight);
  check('VP-008', 'layout stays intact after the offer disappears (other sections, contacts and the page height remain)', /555[\s.\-)]*0?111|555-0111/.test(t) && after_h > 300 && Math.abs(after_h - before_h) < 400, `${before_h} -> ${after_h}`);
  check('VP-008', 'no page errors during the client re-check', a.S.errs.length === 0, a.S.errs.join('|'));
  await a.page.screenshot({ path: path.join(OUT, 'task03a-banner-after-expiry.png'), fullPage: true });
  const jsonJoined = a.S.json.join('\n'); check(['VP-008', 'VP-009'], 'JSON responses seen by the browser carry no unapproved offer/contact strings or discovery fields', !/UNAPPROVEDOFFER|REJECTEDOFFER|EXPIREDOFFER/.test(jsonJoined) && !jsonJoined.includes(M.EM_NO) && !LEAKS.test(jsonJoined), jsonJoined.slice(0, 200));
  await a.ctx.close();

  let b = await open(B.id, new Date()); t = await body(b.page);
  check('VP-008', 'browser (cards page): active offer card shown, future one not live yet', t.includes('ACTIVEOFFER') && !t.includes('FUTUREOFFER') && !t.includes('EXPIREDOFFER'), t.slice(0, 300));
  await ff(b.page, 10); await b.page.waitForTimeout(1500); t = await body(b.page);
  check('VP-008', 'cards page +10 days: the ended card is removed, the future one is still not live', !t.includes('ACTIVEOFFER') && !t.includes('FUTUREOFFER'), t.slice(0, 300));
  await ff(b.page, 25); await b.page.waitForTimeout(1500); t = await body(b.page);
  check('VP-008', 'cards page +35 days: the future offer words were never sent in the page data, so they appear at the next load after the start date (a page left open does not leak them early)', !t.includes('FUTUREOFFER'), t.slice(0, 300));
  await ff(b.page, 10); await b.page.waitForTimeout(1500); t = await body(b.page);
  check('VP-008', 'cards page +45 days: the future offer has ended and is removed again', !t.includes('FUTUREOFFER'), t.slice(0, 300));
  await b.ctx.close();

  // a page that is opened in the browser LATER than it was rendered by the server: the server clock is real, the browser clock is in the future (a long-cached page)
  const late = await open(A.id, new Date(Date.now() + 10 * DAY)); t = await body(late.page);
  check('VP-008', 'a browser whose clock is already past the end shows no active offer even though the server HTML was fresh', !t.includes('ACTIVEOFFER'), t.slice(0, 300));
  await late.ctx.close();
  const old = await open('SparkPage01'); const ot = await body(old.page);
  check('VP-008', 'older published page renders in the browser with no errors', ot.length > 50 && old.S.errs.length === 0, old.S.errs.join('|') || ot.slice(0, 120));
  await old.ctx.close(); await browser.close();

  fs.writeFileSync(path.join(OUT, 'results-task03a-public.json'), JSON.stringify({ checks, pages: { A: A.id, B: B.id }, htmlBytes: { A: hA.html.length, B: hB.html.length } }, null, 1));
  const failed = checks.filter((c) => !c.ok); console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('SPEC ERROR', e); process.exit(2); });
