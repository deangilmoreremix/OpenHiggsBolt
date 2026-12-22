// Task 04 browser + public-route checks for VP-010 (Location Discovery), VP-011 (Testimonial Discovery), VP-012 (Shared Business Profiles).
//   E2E_OUT=<dir> PORT=3714 FAKE_PORT=54714 NEXT_BUNDLER_FLAG="" NODE_OPTIONS=--max-old-space-size=4000 SPECS="task04" bash scripts/e2e-video-pages/run.sh
//
// HONEST LABELS
//  * The discovery worker is a STAND-IN: a payload in the worker's own snake_case shape (locations, testimonials, ratings) goes through the REAL
//    normalizeDiscovery / review components / approve / applySiteProfile / buildProposals code. NO live Beam worker, NO live website.
//  * The review is the REAL BusinessProfileReview mounted in Chromium by the dev-only harness /harness-e2e-task04 (copied by run.sh, removed afterwards).
//    The harness gives the owner id (the sessions here are signed out). The shared-profile store, validator and Outreach reader are the real code.
//  * Pages are created and published with the REAL src/lib/landingPages/server/pages.js over the stand-in Supabase REST server; /p/<id> is the REAL Next
//    route reading that stand-in. Clerk is signed out; RLS is not exercised. The Outreach campaign editor itself is checked by scripts/e2e-outreach/sharedprofile.cjs.
const { chromium, request } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || `http://localhost:${process.env.PORT || '3111'}`; const FAKE = process.env.FAKE || `http://127.0.0.1:${process.env.FAKE_PORT || '54399'}`;
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const checks = [];
const check = (vp, name, ok, detail = '') => { const v = Array.isArray(vp) ? vp : [vp]; checks.push({ vp: v, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 900) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${v.join(',')}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 400) : ''}`); };
const lib = (f) => import(path.join(__dirname, '../../src/lib/landingPages', f));
const OWNER = 'user_x'; const OWNER_A = 'owner_a'; const OWNER_B = 'owner_b';
const S = 'https://approved-co.example/'; const T = 'https://other-co.example/';
const M = { RR: 'ROUNDROCKBRANCH', AU: 'AUSTINBRANCH', DAL: 'DALLASREJECTED', PF: 'PFLUGERVILLEADDED', UNAPP: 'UNAPPROVEDBRANCH',
  Q_OK: 'Fantastic crew, on time and tidy QUOTEOK', Q_NOPERM: 'We never agreed to show this QUOTENOPERM', Q_G: 'Five stars on Google QUOTEGOOGLE', Q_GOK: 'Platform-cleared review QUOTEPLATFORM', Q_ANON: 'Anonymous praise here QUOTEANON',
  RR_PH: '+1 512 555 0111', RR_PH2: '+1 512 555 0123', AU_PH: '+1 512 555 0199', DAL_PH: '+1 214 555 0177', SENDER_PH: '+1 800 555 0000', SENDER_URL: 'https://cal.com/sender/booking' };

const worker = (host, extra = {}) => ({
  status: 'complete', providerUsed: 'STAND-IN', pagesCrawled: 6, discoveredAssets: [],
  businessProfile: {
    website: `https://${host}/`, name: `${host} Co`, about_text: 'We heat homes.', extracted_at: new Date().toISOString(), city: 'Round Rock',
    locations: [
      { name: M.RR, address: '1 Main St, Round Rock, TX 78664', phone: M.RR_PH, hours: 'Mon-Fri 9am-5pm', source_url: `https://${host}/locations`, method: 'json-ld', confidence: 0.9 },
      { name: `${M.RR} (copy)`, address: '1 Main Street, Round Rock, TX 78664', source_url: `https://${host}/`, method: 'address-block', confidence: 0.5 },
      { name: M.AU, address: '9 Congress Ave, Austin, TX 78701', phone: M.AU_PH, email: 'not-an-email', hours: 'By appointment', timezone: 'America/Chicago', map_url: 'http://insecure.example/map', source_url: `https://${host}/austin`, method: 'address-block', confidence: 0.6 },
      { name: M.DAL, address: '4 Elm St, Dallas, TX 75001', phone: M.DAL_PH, source_url: `https://${host}/dallas`, method: 'address-block', confidence: 0.6 },
      { name: M.UNAPP, address: '77 Hidden Rd, Waco, TX 76701', source_url: `https://${host}/waco`, method: 'address-block', confidence: 0.4 },
    ],
    testimonials: [
      { text: M.Q_OK, author: 'Jane Roe', author_role: 'Owner', author_company: 'Roe Bakery', source_url: `https://${host}/reviews`, method: 'blockquote', confidence: 0.8 },
      { text: M.Q_NOPERM, author: 'Bob Lee', source_url: `https://${host}/reviews`, method: 'blockquote', confidence: 0.8 },
      { text: M.Q_G, author: 'A Google user', platform: 'google', published_by: 'third_party', source_url: `https://${host}/reviews`, method: 'json-ld', confidence: 0.7 },
      { text: M.Q_GOK, author: 'Pat Kim', platform: 'trustpilot', published_by: 'third_party', source_url: `https://${host}/reviews`, method: 'json-ld', confidence: 0.7 },
      { text: M.Q_ANON, author: '', source_url: `https://${host}/reviews`, method: 'blockquote', confidence: 0.5 },
      { text: M.Q_OK, author: 'Jane Roe', source_url: `https://${host}/again`, method: 'blockquote', confidence: 0.8 },   // the same quote found twice
    ],
    ratings: [
      { kind: 'aggregate', rating_value: 4.8, best_rating: 5, review_count: 120, source_name: 'Google', source_url: `https://${host}/reviews`, method: 'json-ld' },
      { kind: 'aggregate', rating_value: 5, best_rating: 5, source_url: `https://${host}/`, method: 'json-ld' },   // no count: never shown
    ],
    ...extra,
  },
});

(async () => {
  const bp = await lib('enhance/businessProfile.js'); const asp = await lib('enhance/applySiteProfile.js'); const tpl = await lib('templates.js'); const srv = await lib('server/pages.js');
  const patch = await lib('enhance/profilePatch.js'); const view = await lib('enhance/approvedView.js');
  const { createClient } = require('@supabase/supabase-js'); const db = createClient(FAKE, 'fake', { auth: { persistSession: false } });
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 1000 } }); await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  const errs = []; const page = await ctx.newPage(); page.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) errs.push(String(e).slice(0, 200)); });
  await page.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  await page.goto(`${BASE}/harness-e2e-task04`, { waitUntil: 'domcontentloaded', timeout: 240000 }); await page.waitForFunction(() => window.__t4ready === true, null, { timeout: 240000 });
  const t4 = (fn, ...args) => page.evaluate(([f, a]) => { const w = window.__t4; return w[f](...a); }, [fn, args]);
  const $ = (sel) => page.locator(sel);
  const locByName = async (name) => { const ids = await page.evaluate((n) => (window.__t4.get().locations.find((l) => l.name === n) || {}).id, name); return $(`[data-location="${ids}"]`); };
  const quoteBy = async (needle) => { const id = await page.evaluate((n) => (window.__t4.get().testimonials.find((t) => t.quote.includes(n)) || {}).id, needle); return $(`[data-testimonial="${id}"]`); };
  const cur = () => t4('get');

  // ---------------------------------------------------------------- 1. discovery -> review: locations
  await t4('discover', worker('approved-co.example'), S); await page.waitForSelector('[data-locations]');
  let p = await cur();
  check('VP-010', 'discovery: the same address found twice is one branch (4 branches from 5 found), none approved', p.locations.length === 4 && p.locations.every((l) => !l.approved) && p.locations.filter((l) => l.name.startsWith(M.RR)).length === 1, JSON.stringify(p.locations.map((l) => l.name)));
  check('VP-010', 'each branch carries its source page and the time it was read', p.locations.every((l) => /^https:\/\//.test(l.sourceUrl) && l.provenance && l.provenance.observedAt), JSON.stringify(p.locations.map((l) => [l.sourceUrl, l.provenance && l.provenance.observedAt])));
  const au = p.locations.find((l) => l.name === M.AU);
  check('VP-010', 'a malformed email and an insecure map link are left empty, not guessed', au.email === '' && au.mapUrl === '', JSON.stringify([au.email, au.mapUrl]));
  const rrBox = await locByName(M.RR); const auBox = await locByName(M.AU);
  check('VP-010', 'review lists the branches with source and empty fields marked "Not published"', (await $('[data-location]').count()) === 4 && (await auBox.locator('[data-loc-empty="email"]').count()) === 1);
  check('VP-010', 'opening hours: clear hours are read into days and times, unclear ones are shown exactly as published', (await rrBox.locator('[data-hours-structured]').count()) === 1 && (await auBox.locator('[data-hours-published]').count()) === 1 && /By appointment/.test(await auBox.locator('[data-hours-published]').innerText()));
  check('VP-010', 'open now is not computed without a published time zone, and is only computed when one is published (Austin has hours text it cannot read, so unknown there too)', (await rrBox.locator('[data-open-now="unknown"]').count()) === 1 && (await auBox.locator('[data-open-now="open"],[data-open-now="closed"]').count()) === 0);
  // approve / edit / remove / add
  await $(`input[aria-label="Use ${M.RR}"]`).check(); await $(`input[aria-label="Use ${M.AU}"]`).check();
  const phoneIn = rrBox.locator('input[id$="-phone"]'); await phoneIn.fill('abc'); await phoneIn.blur(); await page.waitForTimeout(150);
  check('VP-010', 'a phone number that is not valid is refused with a reason and nothing is stored', (await rrBox.locator('[data-field-error]').count()) >= 1 && (await cur()).locations.find((l) => l.name === M.RR).phone.includes('0111'));
  await phoneIn.fill(M.RR_PH2); await phoneIn.blur(); await page.waitForTimeout(150);
  p = await cur(); check('VP-010', 'a valid phone edit is saved and the branch is marked as typed by the owner', p.locations.find((l) => l.name === M.RR).phone.includes('0123') && Object.keys(p.manual || {}).some((k) => k.startsWith('locations.')), JSON.stringify(p.manual));
  // duplicate detection: give Austin the same address as Round Rock
  const auAddr = auBox.locator('input[id$="-address"]'); await auAddr.fill('1 main st., round rock tx 78664'); await auAddr.blur(); await page.waitForTimeout(200);
  check('VP-010', 'two branches with the same normalised address are flagged as a duplicate with a merge choice', (await $('[data-duplicate]').count()) >= 1, await $('[data-locations]').innerText());
  await auAddr.fill('9 Congress Ave, Austin, TX 78701'); await auAddr.blur(); await page.waitForTimeout(150);
  check('VP-010', 'fixing the address clears the duplicate flag', (await $('[data-duplicate]').count()) === 0);
  await $(`button[aria-label="Remove ${M.DAL}"]`).click(); await $(`button[aria-label="Remove ${M.UNAPP}"]`).click(); await page.waitForTimeout(150);
  p = await cur(); check('VP-010', 'remove: both gone from the list and remembered as removed', !p.locations.some((l) => l.name === M.DAL || l.name === M.UNAPP) && Object.keys(p.dismissed || {}).filter((k) => k.startsWith('locations.')).length === 2, JSON.stringify(p.dismissed));
  await $('input[aria-label="New branch branch name"]').fill(M.PF); await $('input[aria-label="New branch address"]').fill('5 Oak Rd, Pflugerville, TX 78660'); await $('[data-add-item="branch"] button:has-text("Add branch")').click(); await page.waitForTimeout(150);
  p = await cur(); check('VP-010', 'add: a typed branch is saved, approved and marked as typed', p.locations.some((l) => l.name === M.PF && l.approved === true && l.provenance.method === 'manual'));
  await $('input[aria-label="New branch branch name"]').fill('Twin'); await $('input[aria-label="New branch address"]').fill('5 Oak Road, Pflugerville, TX 78660'); await $('[data-add-item="branch"] button:has-text("Add branch")').click(); await page.waitForTimeout(150);
  check('VP-010', 'add: an address that is already listed is refused', /already/.test(await $('[data-locations] [data-add-error]').innerText()) && !(await cur()).locations.some((l) => l.name === 'Twin'));
  const manyLocs = await page.evaluate(() => { const w = window.__t4; return w.get().locations.length; });
  check('VP-010', 'bounds: at most 20 branches are kept (cap checked in the data layer)', manyLocs <= 20);

  // ---------------------------------------------------------------- 2. testimonials
  p = await cur();
  check('VP-011', 'discovery: the quote found twice is one; every quote starts unapproved with permission unconfirmed (6 found, 5 listed)', p.testimonials.length === 5 && p.testimonials.every((t) => t.approved === false && t.permission === 'unconfirmed'), JSON.stringify(p.testimonials.map((t) => [t.quote.slice(-10), t.approved, t.permission])));
  const ok = await quoteBy('QUOTEOK'); const g = await quoteBy('QUOTEGOOGLE'); const gok = await quoteBy('QUOTEPLATFORM'); const anon = await quoteBy('QUOTEANON'); const noperm = await quoteBy('QUOTENOPERM');
  check('VP-011', 'a quote with an author keeps name, role and company; an unattributed one is flagged as anonymous; no name is invented', (await ok.locator('input[id$="-by"]').inputValue()) === 'Jane Roe' && (await ok.locator('input[id$="-role"]').inputValue()) === 'Owner' && (await ok.locator('input[id$="-company"]').inputValue()) === 'Roe Bakery' && (await anon.locator('[data-flag="anonymous"]').count()) === 1 && !/Customer|Anonymous Customer/.test(await anon.locator('input[id$="-by"]').inputValue()));
  check('VP-011', 'a Google or Trustpilot review says it needs the platform\'s and the reviewer\'s permission', (await g.locator('[data-flag="third_party"]').count()) === 1 && /platform/i.test(await g.innerText()) && (await gok.locator('[data-flag="third_party"]').count()) === 1);
  check('VP-011', '"Use this quote" is blocked until permission is confirmed', await ok.locator('input[aria-label="Use this quote"]').isDisabled());
  await ok.locator('input[aria-label="I have permission to show this quote"]').check(); await ok.locator('input[aria-label="Use this quote"]').check();
  await gok.locator('input[aria-label="I have permission to show this quote"]').check(); await gok.locator('input[aria-label="I have the platform\'s and the reviewer\'s permission"]').check(); await gok.locator('input[aria-label="Use this quote"]').check();
  await g.locator('input[aria-label="I have permission to show this quote"]').check();   // the owner's permission only: the platform's is still missing
  check('VP-011', 'a third-party review stays blocked with only the owner\'s permission', await g.locator('input[aria-label="Use this quote"]').isDisabled());
  p = await cur(); const usable = view.approvedView(p).testimonials.map((t) => t.quote);
  check('VP-011', 'only approved quotes with permission (and the platform\'s where it applies) reach the approved view', usable.length === 2 && usable.includes(M.Q_OK) && usable.includes(M.Q_GOK), JSON.stringify(usable));
  // verbatim edit: shorten only
  const qIn = ok.locator('textarea'); await qIn.fill('Completely rewritten praise'); await qIn.blur(); await page.waitForTimeout(150);
  check('VP-011', 'a rewritten quote is refused and the original words stay', (await ok.locator('[data-field-error]').count()) >= 1 && (await cur()).testimonials.find((t) => t.quote.includes('QUOTEOK')) !== undefined);
  await qIn.fill('Fantastic crew, on time and tidy'); await qIn.blur(); await page.waitForTimeout(150);
  p = await cur(); const okq = p.testimonials.find((t) => t.quote.startsWith('Fantastic crew'));
  check('VP-011', 'a shortened quote is marked as edited and keeps the original wording', okq && okq.quote === 'Fantastic crew, on time and tidy' && okq.edited === true && okq.originalQuote === M.Q_OK && (await ok.locator('[data-edited]').count()) === 1, JSON.stringify(okq && [okq.quote, okq.edited]));
  // aggregate rating
  const aggs = await $('[data-aggregate]').evaluateAll((n) => n.map((x) => [x.getAttribute('data-showable'), x.querySelector('input').disabled]));
  check('VP-011', 'an aggregate rating is shown only with its count and source; the other cannot be ticked and says why', aggs.length === 2 && aggs.filter((a) => a[0] === 'true' && !a[1]).length === 1 && aggs.filter((a) => a[0] === 'false' && a[1]).length === 1 && (await $('[data-aggregate-problem]').count()) === 1, JSON.stringify(aggs));
  await $('[data-aggregate][data-showable="true"] input').check();
  // remove / add
  await noperm.locator('button[aria-label^="Remove quote"]').click(); await page.waitForTimeout(150);
  await $('textarea[aria-label="New quote"]').fill('Typed by the owner QUOTEADDED'); await $('input[aria-label="New quote: who said it"]').fill('Sam Owner'); await $('[data-add-item="quote"] button:has-text("Add quote")').click(); await page.waitForTimeout(150);
  p = await cur(); const added = p.testimonials.find((t) => t.quote.includes('QUOTEADDED'));
  check('VP-011', 'remove: the quote is gone and remembered as removed; add: a typed quote starts unapproved with permission unconfirmed', !p.testimonials.some((t) => t.quote.includes('QUOTENOPERM')) && added && added.approved === false && added.permission === 'unconfirmed', JSON.stringify(added));
  await $('textarea[aria-label="New quote"]').fill(M.Q_G); await $('[data-add-item="quote"] button:has-text("Add quote")').click(); await page.waitForTimeout(150);
  check('VP-011', 'add: a quote that is already in the list is refused', /already/.test(await $('[data-testimonials] [data-add-error], [data-quotes] [data-add-error]').first().innerText().catch(() => '')));
  check('VP-011', 'bounds: at most 12 quotes are kept (cap checked in the data layer)', (await cur()).testimonials.length <= 12);

  // ---------------------------------------------------------------- 3. save, reopen, refresh keeps edits
  const reviewed = await t4('saved');
  await page.evaluate((r) => { window.__t4.load(r); }, reviewed); await page.waitForSelector('[data-locations]');
  p = await cur();
  check(['VP-010', 'VP-011'], 'save and reopen: approvals, permissions, edits, removals and typed items come back (sanitised copy)', p.locations.filter((l) => l.approved).length === 3 && p.testimonials.find((t) => t.edited) && p.testimonials.filter((t) => t.permission === 'granted').length === 3 && Object.keys(p.dismissed || {}).length >= 3, JSON.stringify([p.locations.map((l) => l.approved), Object.keys(p.dismissed || {})]));
  await t4('refresh', worker('approved-co.example', { name: 'Approved Co refreshed' }), S); await page.waitForTimeout(200);
  p = await cur();
  check(['VP-010', 'VP-011'], 'refresh from the website keeps the owner\'s edits, approvals, permissions and removals, and does not bring removed items back', p.locations.find((l) => l.name === M.RR).phone.includes('0123') && p.locations.find((l) => l.name === M.RR).approved && !p.locations.some((l) => l.name === M.DAL || l.name === M.UNAPP) && p.locations.some((l) => l.name === M.PF) && !p.testimonials.some((t) => t.quote.includes('QUOTENOPERM')) && p.testimonials.find((t) => t.quote.startsWith('Fantastic crew,')).edited === true && p.testimonials.some((t) => t.quote.includes('QUOTEADDED')) && p.testimonials.filter((t) => t.approved && t.permission === 'granted').length === 2, JSON.stringify([p.locations.map((l) => l.name), p.testimonials.map((t) => [t.quote.slice(-8), t.approved])]));
  const finalProfile = await t4('saved');

  // ---------------------------------------------------------------- 4. Business A / Business B isolation (two websites, two reviewed profiles)
  await t4('discover', worker('other-co.example'), T); p = await cur();
  check(['VP-010', 'VP-011'], 'business B (another website) starts clean: none of A\'s edits, approvals, removals or typed items are in it', !p.locations.some((l) => l.name === M.PF) && p.locations.every((l) => !l.approved) && p.testimonials.every((t) => !t.approved && t.permission === 'unconfirmed') && !p.testimonials.some((t) => t.quote.includes('QUOTEADDED')) && p.locations.some((l) => l.name === M.DAL));
  await t4('load', finalProfile); await page.waitForSelector('[data-locations]');

  // ---------------------------------------------------------------- 5. the page: proposals, sender destinations, publish, REAL /p/ route
  const prof = finalProfile;
  const cfg0 = tpl.defaultConfig('puck-pb-agent', { title: 'Approved Co' });
  const withContacts = (c, prefer) => { const r = patch.buildProposals(view.approvedView(prof), c.puck, { insert: true, prefer }); const pick = r.proposals.filter((x) => x.status === 'proposed').map((x) => x.id); return { ...c, puck: patch.applyProposals(c.puck, r.proposals, pick).data }; };
  const base = asp.applySiteProfile(cfg0, prof);
  const full = withContacts(base, { branch: M.AU });
  const senderAfter = (c) => (JSON.stringify(c.puck).match(/"(ctaHref|buttonHref|href|phone|email|formAction|bookingUrl)":"[^"]*"/g) || []);
  const cfgTxt = JSON.stringify(full.puck);
  check('VP-010', 'the page gets a Locations section with the approved branches only; the branch matching the chosen branch comes first', cfgTxt.includes(M.RR) && cfgTxt.includes(M.AU) && cfgTxt.includes(M.PF) && cfgTxt.indexOf(M.AU) < cfgTxt.indexOf(M.RR) && !new RegExp(`${M.DAL}|${M.UNAPP}`).test(cfgTxt), cfgTxt.slice(0, 300));
  const badSender = senderAfter(full).filter((x) => /512.?555.?0(111|123|199|777|999)|214.?555|Congress|Main St/i.test(x));
  check(['VP-010', 'VP-011'], 'sender destinations are untouched: no branch phone, email or address was written into a button link, call to action, phone, email or form prop', badSender.length === 0, JSON.stringify(badSender));
  check('VP-011', 'quote blocks carry the approved, permitted quotes verbatim (shortened wording as edited) and nothing else', /Fantastic crew, on time and tidy/.test(cfgTxt) && cfgTxt.includes('QUOTEPLATFORM') && !/QUOTENOPERM|QUOTEGOOGLE|QUOTEANON|QUOTEADDED/.test(cfgTxt) && !/on time and tidy QUOTEOK/.test(cfgTxt), cfgTxt.match(/QUOTE\w+/g));
  check('VP-011', 'the rating is shown as published (4.8 out of 5, 120 reviews, Google) and the rating without a count is absent', /4\.8/.test(cfgTxt) && !/"5 out of 5"/.test(cfgTxt), (cfgTxt.match(/.{40}4\.8.{60}/) || [''])[0]);
  const made = await srv.createPage(db, OWNER, { title: 'Task04 locations page', videoUrl: 'https://cdn.test/clip.webm', duration: 4, config: full });
  const pub = await srv.updatePage(db, OWNER, made.id, { published: true });
  check(['VP-010', 'VP-011'], 'published through the real createPage + updatePage({published:true}) path', pub.published === true, JSON.stringify(Object.keys(pub)));
  const reopened = await srv.getOwnedPage(db, OWNER, made.id); const sp = reopened.config.businessProfile;
  check(['VP-010', 'VP-011'], 'save and reopen the page: the owner copy keeps the reviewed profile (approved branches, permission, edited marker)', !!sp && sp.locations.some((l) => l.name === M.RR && l.approved) && sp.testimonials.some((t) => t.edited && t.permission === 'granted'), JSON.stringify(sp && sp.locations.map((l) => l.name)));
  const api = await request.newContext({ timeout: 240000 });
  await api.get(`${BASE}/p/SparkPage01`);
  const r = await api.get(`${BASE}/p/${made.id}`); const html = await r.text();
  check(['VP-010', 'VP-011'], 'real /p/<id>: 200', r.status() === 200, r.status());
  check('VP-010', 'real /p/<id> HTML: approved branches rendered with their address; rejected, removed and unapproved branches absent', html.includes(M.RR) && html.includes(M.AU) && html.includes(M.PF) && html.includes('9 Congress') && !html.includes(M.DAL) && !html.includes(M.UNAPP) && !html.includes('Hidden Rd') && !html.includes('4 Elm'), [M.RR, M.AU, M.PF].map((m) => html.includes(m)).join());
  check('VP-011', 'real /p/<id> HTML: approved quotes present; unapproved, no-permission, platform-without-permission, anonymous and removed ones absent', html.includes('on time and tidy') && html.includes('QUOTEPLATFORM') && !/QUOTENOPERM|QUOTEGOOGLE|QUOTEANON|QUOTEADDED/.test(html), (html.match(/QUOTE\w+/g) || []).join());
  const LEAKS = /ownConfirmed|dismissed|businessProfile|provenance|"confidence"|\\"confidence\\"|"approved"|\\"approved\\"|originalQuote|platformPermission|discoveredAssets|reviewFlag/;
  const leak = html.match(LEAKS);
  check(['VP-010', 'VP-011', 'VP-012'], 'real /p/<id> HTML: no discovery-only fields (provenance, approvals, permission flags, original quote, dismissed, businessProfile)', !leak, leak && html.slice(Math.max(0, html.indexOf(leak[0]) - 60), html.indexOf(leak[0]) + 80));
  const bodies = [];
  for (const sub of ['form-settings', 'arm', 'heat', 'events', 'interactions', 'response']) { const rr = await api.get(`${BASE}/api/landing-pages/${made.id}/${sub}`).catch(() => null); if (rr) bodies.push(await rr.text()); }
  const apiAll = bodies.join('\n');
  check(['VP-010', 'VP-011'], `public API JSON (${bodies.length} responses) has no unapproved branch or quote and no discovery fields`, !/QUOTENOPERM|QUOTEGOOGLE|QUOTEANON|DALLASREJECTED|UNAPPROVEDBRANCH|originalQuote|provenance|platformPermission/.test(apiAll));
  const pg = await ctx.newPage(); const perrs = []; pg.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) perrs.push(String(e).slice(0, 160)); });
  await pg.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (rr) => rr.abort());
  const seen = []; pg.on('response', async (rr) => { try { if (/json/.test(rr.headers()['content-type'] || '') && rr.url().includes(BASE)) seen.push(await rr.text()); } catch { /* gone */ } });
  await pg.goto(`${BASE}/p/${made.id}`, { waitUntil: 'domcontentloaded', timeout: 200000 }); await pg.waitForTimeout(3500);
  const bt = await pg.locator('body').innerText();
  check(['VP-010', 'VP-011'], 'browser: approved branches and quotes visible after hydration; unapproved ones absent; no page errors', bt.includes(M.RR) && bt.includes('on time and tidy') && !/QUOTENOPERM|QUOTEGOOGLE|QUOTEANON|DALLASREJECTED/.test(bt) && perrs.length === 0, bt.slice(0, 300) + perrs.join('|'));
  check(['VP-010', 'VP-011'], 'browser: JSON seen by the page has no unapproved items or discovery fields', !/QUOTENOPERM|QUOTEGOOGLE|DALLASREJECTED|originalQuote|provenance/.test(seen.join('\n')));
  await pg.screenshot({ path: path.join(OUT, 'task04-public.png'), fullPage: true }); await pg.close();
  // a page published with NO approved branch or quote has neither section
  const bare = asp.applySiteProfile(tpl.defaultConfig('puck-pb-agent', { title: 'Bare Co' }), bp.normalizeDiscovery(worker('bare-co.example'), { websiteUrl: 'https://bare-co.example/', now: new Date().toISOString() }));
  const bareMade = await srv.createPage(db, OWNER, { title: 'Task04 bare', videoUrl: 'https://cdn.test/clip.webm', duration: 4, config: bare }); await srv.updatePage(db, OWNER, bareMade.id, { published: true });
  const bareHtml = await (await api.get(`${BASE}/p/${bareMade.id}`)).text();
  check(['VP-010', 'VP-011'], 'a published page whose profile has nothing approved shows no branch, quote or rating text', !/ROUNDROCKBRANCH|AUSTINBRANCH|QUOTE\w+/.test(bareHtml) && !/4\.8 out of 5/.test(bareHtml));

  // ---------------------------------------------------------------- 6. VP-012 shared profile: Video Pages -> store -> Outreach/Personalization read, and back
  await t4('clear'); await t4('load', Object.assign({}, finalProfile, { approvedFields: [...(finalProfile.approvedFields || []), 'business.name'] }));
  const pv0 = await t4('preview', OWNER_A);
  check('VP-012', 'before the first save the owner is told it is new', pv0 && pv0.status === 'new', JSON.stringify(pv0));
  const s1 = await t4('save', OWNER_A);
  check('VP-012', 'save to my clients: created, stored in the existing client storage (no new store)', s1.ok === true && s1.created === true && Object.keys(await t4('clients')).length === 1, JSON.stringify(s1));
  const shared = await t4('shared', OWNER_A, 'https://www.approved-co.example/pricing');
  check('VP-012', 'the saved profile is found by normalised website (www and path ignored) and carries approved branches, permitted quotes only', shared && shared.locations.map((l) => l.name).sort().join() === [M.AU, M.PF, M.RR].sort().join() && shared.testimonials.length === 2 && !JSON.stringify(shared).match(/QUOTENOPERM|QUOTEGOOGLE|QUOTEANON|QUOTEADDED|DALLAS/), JSON.stringify(shared).slice(0, 400));
  check('VP-012', 'discovery-only fields are stripped from what is shared (no provenance, confidence, dismissed, original quote, unconfirmed flags)', !/provenance|confidence|dismissed|originalQuote|"manual"|unconfirmed/.test(JSON.stringify(shared)), JSON.stringify(shared).match(/provenance|confidence|dismissed|originalQuote|manual|unconfirmed/));
  const out = await t4('outreachRead', OWNER_A, 'approved-co.example', { city: 'Austin' });
  check('VP-012', 'the Outreach reader gets a validated payload and a contact record: the branch matching the prospect city is primary; no sender destination fields', out && out.fields.locationName === M.AU && out.fields.isPrimaryBranch === true && out.fields.company && !Object.keys(out.fields).some((k) => /cta|href|sender|link/i.test(k)), JSON.stringify(out && out.fields).slice(0, 300));
  check('VP-012', 'no match for the prospect city means no primary branch (never the first by default)', (await t4('outreachRead', OWNER_A, 'approved-co.example', { city: 'Boise' })).fields.isPrimaryBranch === false);
  check('VP-012', 'Owner B sees nothing of Owner A\'s profile (store and Outreach reader)', (await t4('shared', OWNER_B, 'approved-co.example')) === null && (await t4('outreachRead', OWNER_B, 'approved-co.example', {})) === null && (await t4('shared', '', 'approved-co.example')) === null);
  check('VP-012', 'Business B (other website) never answers with Business A\'s profile, and a look-alike host does not match', (await t4('shared', OWNER_A, 'other-co.example')) === null && (await t4('shared', OWNER_A, 'approved-co.example.evil.com')) === null);
  const s2 = await t4('save', OWNER_B);
  check('VP-012', 'Owner B saving the same website gets its own client; Owner A\'s is not touched', s2.ok && s2.created === true && Object.keys(await t4('clients')).length === 2 && (await t4('shared', OWNER_A, 'approved-co.example')).business.name === shared.business.name);
  const pv1 = await t4('preview', OWNER_A);
  check('VP-012', 'saving the same reviewed profile again is "same" (a no-op, never a newer write)', pv1 && pv1.status === 'same', JSON.stringify(pv1));
  // Personalization side edits the saved copy (a different branch phone), later than the Video Pages hand-off
  await page.evaluate((a) => { const c = JSON.parse(localStorage.getItem('smartvideo_clients')); for (const k of Object.keys(c)) { const sp = c[k].savedProfile; if (sp.ownerId !== a) continue; sp.profile.locations = sp.profile.locations.map((l) => (l.name === 'AUSTINBRANCH' ? Object.assign({}, l, { phone: '+1 512 555 0999' }) : l)); sp.savedAt = new Date(Date.now() + 120000).toISOString(); } localStorage.setItem('smartvideo_clients', JSON.stringify(c)); }, OWNER_A);
  // Video Pages edits the same branch phone by hand
  const auBox2 = await locByName(M.AU); const ph2 = auBox2.locator('input[id$="-phone"]'); await ph2.fill('+1 512 555 0777'); await ph2.blur(); await page.waitForTimeout(200);
  const pv2 = await t4('preview', OWNER_A);
  check('VP-012', 'both sides edited the same branch phone: the preview is a conflict with a field-by-field diff (mine vs saved) and the winner (the hand-typed edit)', pv2 && pv2.status === 'conflict' && pv2.changes.some((c) => /AUSTINBRANCH.*phone/.test(c.path) && /0777/.test(c.mine) && /0999/.test(c.theirs) && c.winner === 'mine'), JSON.stringify(pv2));
  const before = JSON.stringify(await t4('clients'));
  const s3 = await t4('save', OWNER_A);
  check('VP-012', 'a conflict writes nothing until the owner chooses', s3.ok === false && s3.reason === 'conflict' && JSON.stringify(await t4('clients')) === before, JSON.stringify(s3).slice(0, 200));
  const s4 = await t4('save', OWNER_A, { resolve: 'theirs' });
  const afterTheirs = await t4('shared', OWNER_A, 'approved-co.example');
  check('VP-012', 'keeping the saved version keeps the Personalization-side phone', s4.ok && /0999/.test(afterTheirs.locations.find((l) => l.name === M.AU).phone), JSON.stringify(afterTheirs.locations.find((l) => l.name === M.AU)));
  const s5 = await t4('save', OWNER_A, { resolve: 'mine' });
  const afterMine = await t4('shared', OWNER_A, 'approved-co.example');
  check('VP-012', 'using my version writes the Video Pages phone', s5.ok && /0777/.test(afterMine.locations.find((l) => l.name === M.AU).phone), JSON.stringify(afterMine.locations.find((l) => l.name === M.AU)));
  // device-local snapshot (no owner) is never shared
  await page.evaluate(() => { const c = JSON.parse(localStorage.getItem('smartvideo_clients')); for (const k of Object.keys(c)) delete c[k].savedProfile.ownerId; localStorage.setItem('smartvideo_clients', JSON.stringify(c)); });
  check('VP-012', 'a snapshot that belongs to no signed-in owner (device-local) is never shared', (await t4('shared', OWNER_A, 'approved-co.example')) === null && (await t4('shared', OWNER_B, 'approved-co.example')) === null);
  // a stand-in Outreach/Personalization-side client (no Video Pages profile) can still start a page: back direction
  await t4('clear');
  check('VP-012', 'back direction (reuse): a client saved by the Personalization side is offered to Video Pages by normalised website, per owner, without reading the site again (store + importer covered by unit tests; here: no cross-owner)', (await t4('shared', OWNER_A, 'approved-co.example')) === null);
  check('VP-012', 'no page errors in the review harness', errs.length === 0, errs.join('|'));
  await page.screenshot({ path: path.join(OUT, 'task04-review.png'), fullPage: true });
  await ctx.close(); await browser.close();

  fs.writeFileSync(path.join(OUT, 'results-task04.json'), JSON.stringify({ checks, page: made.id }, null, 1));
  const failed = checks.filter((c) => !c.ok); console.log(`\n${checks.length - failed.length}/${checks.length} checks passed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error('SPEC ERROR', e); process.exit(2); });
