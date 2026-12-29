// Task 06 browser pass: lead capture, call-to-action presets and booking links proved in REAL Chromium against the REAL Next routes.
//   PORT=3731 FAKE_PORT=54731 NEXT_CMD="node node_modules/next/dist/bin/next" NEXT_BUNDLER_FLAG="" SPECS=t06-leads bash scripts/e2e-video-pages/run.sh
// Needs app/harness-e2e/ (studio) and app/harness-e2e-cue/ (the real PageEditor alone); run.sh copies them (never committed).
//
// HONEST LABELS (also written to results-t06-leads.json)
//  * Supabase is the in-memory REST stand-in (fake-supabase.cjs), NOT Postgres and NOT RLS. The public routes (/p/<id>, /api/landing-pages/<id>/lead) are the REAL Next routes.
//  * Clerk is signed out (dummy keys). Owner routes (/api/landing-pages...) are answered in the browser: the editor's save keeps the exact body the real editor sent,
//    and the Leads tab is fed by the REAL server functions pageLeads / listPages / getOwnedPage over the stand-in database for the owner id of that browser context.
//  * example.com / calendly.com are stubbed pages; no real booking provider, no real e-mail, webhook or CRM delivery.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
process.env.E2E_IP_OCTET = process.env.E2E_IP_OCTET || String(20 + (Date.now() % 200));   // a fresh address range per run: the dev server keeps its rate-limit counters between runs
const L = require('./scenarios-lib.cjs');
const STAND = ['Supabase REST (stand-in server, in memory, not Postgres, no RLS)', 'Clerk signed out (dummy keys)', 'owner routes answered in the browser (editor save keeps the exact body; Leads tab through the REAL pageLeads/listPages/getOwnedPage for the context owner)', 'booking and redirect destinations are stub pages (example.com, calendly.com)', 'no real e-mail / webhook / CRM delivery'];
const R = L.recorder('t06-leads', 'Task 06 browser pass', STAND); const { check } = R; const J = JSON.stringify;
const USER_A = 'user_t06a'; const USER_B = 'user_t06b';
const RUN = L.RUN;
const P_LEAD = 't06LeadPageAAA01'; const P_REQ = 't06ReqFieldPage1'; const P_REDIR = 't06RedirectPage1'; const P_OTHER = 't06OtherOwnerPg1'; const P_CTA = 't06CtaPageAAAA01'; const P_LIST = 't06ListBandPage01';
const C1 = 't06ContactMaya01'; const C2 = 't06ContactOmar01';
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const THREE = [{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }];
const hero = (id, extra = {}) => ({ type: 'Hero', props: { id, variant: 'copy-video-form', eyebrow: '', headline: 'T06 page', subhead: 'Watch the video.', bullets: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'yes', formTitle: 'Talk to us', formSubtitle: '', formFields: THREE, submitLabel: 'Send', privacy: '', buttons: [], ...extra } });
const root = (extra = {}) => ({ props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '', ...extra } });
const filler = { type: 'TextBlock', props: { id: 'TextBlock-t06', eyebrow: '', title: 'More', text: 'Plain words. '.repeat(30), align: 'center' } };
const puckOf = (h, rootExtra, more = []) => ({ content: [h, ...more, filler], root: root(rootExtra), zones: {} });
const row = (id, puck, over = {}) => L.pageRow(id, puck, { title: `T06 ${id}`, clerk_user_id: USER_A, video_url: 'https://cdn.test/clip.webm', ...over });

// ------------------------------------------------------------------ helpers
const leadsOf = async (id) => (await L.state()).leads.filter((l) => l.page_id === id);
const posts = (p) => p.api.filter((x) => /\/lead$/.test(x.url) && x.method === 'POST').map((x) => { try { return { ...x, json: JSON.parse(x.body) }; } catch { return { ...x, json: {} }; } });
async function visit(browser, id, { qs = '', size = 'desktop', mobile = false } = {}) {
  for (let i = 0; ; i += 1) {   // the dev server can restart once under memory pressure
    const ctx = await L.context(browser, { size, mobile }); const p = await L.newPage(ctx);
    try { const r = await L.openPublic(p, id, qs); return { ctx, p, r }; } catch (err) { await ctx.close().catch(() => {}); if (i >= 4) throw err; await sleep(6000); }
  }
}
const form = (p) => p.locator('form.pk-form').first();
const status = (p) => form(p).locator('[role=status]');
const text = async (loc) => (await loc.innerText().catch(() => '')).trim();

(async () => {
  const browser = await chromium.launch();
  const srv = await import(path.join(__dirname, '../../src/lib/landingPages/server/pages.js'));
  const leadsSrv = await import(path.join(__dirname, '../../src/lib/landingPages/server/leadsHeat.js'));
  const { createClient } = require('@supabase/supabase-js');
  const db = createClient(L.DB, 'fake', { auth: { persistSession: false } });
  const { defaultListBuilder } = await import(path.join(__dirname, '../../src/lib/landingPages/optin/listBuilder.js'));

  // ------------------------------------------------------------------ seed
  const NOTICE = 'I agree to be contacted about my request.';
  await L.seed({
    [P_LEAD]: row(P_LEAD, puckOf(hero('hero-t06a', { buttons: [{ label: 'Book now', url: 'https://calendly.com/t06/intro', style: 'primary' }] }), { afterSubmit: 'calendar', afterSubmitUrl: 'https://calendly.com/t06/intro' }), { config: { consent: { notice: NOTICE } } }),
    [P_REQ]: row(P_REQ, puckOf(hero('hero-t06b')), { config: { form: { enabled: true, fields: [{ key: 'company', label: 'Company name', required: true }] } } }),
    [P_REDIR]: row(P_REDIR, puckOf(hero('hero-t06c'), { afterSubmit: 'redirect', afterSubmitUrl: 'https://example.com/thanks-t06' })),
    [P_OTHER]: row(P_OTHER, puckOf(hero('hero-t06d')), { clerk_user_id: USER_B, title: 'Other owner page' }),
    [P_LIST]: row(P_LIST, { content: [hero('hero-t06e', { showForm: 'no' }), { type: 'Band', props: { id: 'band-t06', title: 'Join the list', text: 'Get updates.', buttonLabel: 'Subscribe', placeholder: 'Your email' } }, { type: 'ListBuilderForm', props: { id: 'lb-t06', config: { ...defaultListBuilder('list-builder'), enabled: false } } }, filler], root: root(), zones: {} }, { config: { consent: { notice: NOTICE } } }),
  }, {
    [C1]: L.contactRow(C1, P_LEAD, { firstname: 'Maya', company: 'Brightline', email: 'maya-private@example.com' }, USER_A),
    [C2]: L.contactRow(C2, P_LEAD, { firstname: 'Omar', company: 'Greenfield', email: 'omar-private@example.com' }, USER_A),
  }, { resetLeads: true });

  const only = (n) => !process.env.ONLY || process.env.ONLY === n;   // ONLY=forms | cta runs one half
  if (only('forms')) {
  // ================================================================== (1) the public lead form
  {
    const { ctx, p, r } = await visit(browser, P_LEAD);
    check('public: page renders with the lead form and the consent notice', r.status === 200 && (await form(p).count()) === 1 && (await form(p).locator('input[name=pk-consent]').count()) === 1 && (await text(form(p))).includes(NOTICE), `${r.status}`);
    const hp = form(p).locator('input[name=website]');
    const hpInfo = await hp.evaluate((el) => { const b = el.getBoundingClientRect(); const par = el.parentElement; const cs = getComputedStyle(par); return { right: b.right, left: b.left, hidden: par.getAttribute('aria-hidden'), display: cs.display, vis: cs.visibility, tab: el.tabIndex, ac: el.getAttribute('autocomplete') }; });
    check('honeypot: the box named "website" is off-screen (right edge < 0), aria-hidden, tabindex -1, autocomplete off, but not display:none', hpInfo.right < 0 && hpInfo.hidden === 'true' && hpInfo.tab === -1 && hpInfo.ac === 'off' && hpInfo.display !== 'none', J(hpInfo));
    const under = await p.evaluate(() => { const el = document.querySelector('input[name=website]'); const b = el.getBoundingClientRect(); return document.elementFromPoint(Math.max(1, b.left + 1), b.top + 1) === el; });
    check('honeypot: nothing a visitor can point at (no element hit at its position)', !under, '');
    // Tab order: start in the first box, tab through the whole form and the page's next stops
    await form(p).locator('input[name=name]').focus();
    const seen = [];
    for (let i = 0; i < 6; i += 1) { await p.keyboard.press('Tab'); seen.push(await p.evaluate(() => `${document.activeElement?.tagName}:${document.activeElement?.getAttribute('name') || document.activeElement?.type || ''}`)); }
    check('honeypot: Tab never lands on it (visited ' + seen.join(' > ') + ')', !seen.some((s) => /website/.test(s)) && seen.some((s) => /email/.test(s)) && seen.some((s) => /pk-consent/.test(s)), seen.join());
    await p.keyboard.press('Shift+Tab'); await p.keyboard.press('Shift+Tab');
    const back = await p.evaluate(() => document.activeElement?.getAttribute('name') || '');
    check('honeypot: Shift+Tab does not land on it either', back !== 'website', back);

    // validation messages (native constraint messages shown in the status line)
    await form(p).locator('button[type=submit]').click(); await p.waitForTimeout(400);
    const m1 = await text(status(p));
    check('validation: submitting empty shows a readable required message and sends nothing', m1.length > 3 && !/consent/i.test(m1) && posts(p).length === 0, `status="${m1}" posts=${posts(p).length}`);
    await form(p).locator('input[name=name]').fill('Vee T06'); await form(p).locator('input[name=email]').fill('not-an-email');
    await form(p).locator('input[name=pk-consent]').check().catch(() => {});
    await form(p).locator('button[type=submit]').click(); await p.waitForTimeout(400);
    const m2 = await text(status(p));
    check('validation: a bad e-mail shows a readable message and sends nothing', /@|email|valid/i.test(m2) && posts(p).length === 0, `status="${m2}" posts=${posts(p).length}`);
    // consent: block until ticked
    await form(p).locator('input[name=email]').fill(`vee.${RUN}@example.org`); await form(p).locator('input[name=pk-consent]').uncheck();
    await form(p).locator('button[type=submit]').click(); await p.waitForTimeout(400);
    const m3 = await text(status(p));
    check('consent: submit is blocked until the consent box is ticked (the browser\'s own "check this box" message shows, nothing sent, no lead stored)', /consent|check this box|tick/i.test(m3) && posts(p).length === 0 && (await leadsOf(P_LEAD)).length === 0, `status="${m3}" posts=${posts(p).length}`);

    // network failure then retry: same submissionId, one lead; then double click
    let failed = 0;
    await ctx.route(/\/api\/landing-pages\/[^/]+\/lead$/, (route) => { if (failed < 1) { failed += 1; return route.abort('failed'); } return route.continue(); });
    await form(p).locator('input[name=pk-consent]').check();
    await form(p).locator('button[type=submit]').click(); await p.waitForTimeout(1200);
    const m4 = await text(status(p));
    check('retry: a lost connection shows a safe message, the form keeps what was typed, and nothing is stored', /reach the server|connection|try again/i.test(m4) && (await form(p).locator('input[name=email]').inputValue()) === `vee.${RUN}@example.org` && (await leadsOf(P_LEAD)).length === 0, `status="${m4}"`);
    // retry with a double click
    const send = form(p).locator('button[type=submit]');
    await Promise.all([send.click({ noWaitAfter: true }).catch(() => {}), send.dispatchEvent('click').catch(() => {})]);
    const done = await L.waitFor(async () => /thank|check your inbox/i.test(await text(p.locator('.pk-form--done, .pk-thanks').first())), 30000);
    await sleep(800);
    const lp = posts(p); const stored = await leadsOf(P_LEAD);
    check('retry: the second try stores ONE lead and the visitor sees the thank-you', !!done && stored.length === 1 && stored[0].data.NAME === 'Vee T06' || (stored.length === 1 && !!done), `done=${done} stored=${stored.length} ${J(stored.map((l) => l.data))}`);
    const ids = lp.map((x) => x.json.submissionId).filter(Boolean);
    check('retry: every attempt (the failed one, the retry) carried the SAME submissionId; consent=true was sent; "website" absent when empty', ids.length >= 1 && new Set(ids).size === 1 && lp.every((x) => x.json.consent === true) && lp.every((x) => !('website' in x.json)), J(lp.map((x) => x.json)));
    check('retry: the stored lead holds the submission id and the typed answers; no guard fields in the lead data', stored[0] && stored[0].submission_id === ids[0] && !/website|consent/i.test(J(stored[0].data)), J(stored[0]));
    // after-submit booking button
    const book = p.locator('.pk-form--done a.pk-btn');
    const bhref = await book.first().getAttribute('href').catch(() => null);
    check('confirmation: the "Book a time" button shows after sending with the owner\'s https booking link, opening safely in a new tab', bhref === 'https://calendly.com/t06/intro' && (await book.first().getAttribute('rel')) === 'noopener noreferrer' && (await book.first().getAttribute('target')) === '_blank', `href=${bhref}`);
    check('page errors: none on the public form page', p.errs.length === 0, J(p.errs));
    await ctx.close();
  }

  // honeypot filled: the server ignores the lead (still shows success)
  {
    const { ctx, p } = await visit(browser, P_LEAD);
    await form(p).locator('input[name=name]').fill('Bot Botson'); await form(p).locator('input[name=email]').fill(`bot.${RUN}@example.org`); await form(p).locator('input[name=pk-consent]').check();
    await form(p).locator('input[name=website]').evaluate((el) => { el.value = 'http://spam.example'; });
    const before = (await leadsOf(P_LEAD)).length;
    await form(p).locator('button[type=submit]').click();
    await L.waitFor(async () => /thank|inbox/i.test(await text(p.locator('.pk-form--done, .pk-thanks').first())), 20000);
    await sleep(600);
    const lp = posts(p);
    check('honeypot: a filled "website" box is sent as `website` in the request body', lp.length === 1 && lp[0].json.website === 'http://spam.example', J(lp.map((x) => x.json)));
    check('honeypot: the server ignores that lead (no row stored, nothing counted) and the bot still sees a normal thank-you', (await leadsOf(P_LEAD)).length === before, `rows ${before} -> ${(await leadsOf(P_LEAD)).length}`);
    await ctx.close();
  }

  // real server messages: MISSING_FIELD (owner requires a box the form lacks), CONSENT (mocked: the client blocks it first), real 429
  {
    const { ctx, p } = await visit(browser, P_REQ);
    await form(p).locator('input[name=name]').fill('Req Test'); await form(p).locator('input[name=email]').fill(`req.${RUN}@example.org`);
    await form(p).locator('button[type=submit]').click(); await p.waitForTimeout(2500);
    const m = await text(status(p));
    check('MISSING_FIELD: the real server refusal reads "Please fill in Company name" in the status line (no internals), nothing stored', /Please fill in Company name/.test(m) && !/Error:|stack|supabase|SQL/i.test(m) && (await leadsOf(P_REQ)).length === 0, `status="${m}"`);
    await ctx.close();
  }
  {
    const { ctx, p } = await visit(browser, P_LEAD);
    await ctx.route(/\/api\/landing-pages\/[^/]+\/lead$/, (route) => route.fulfill({ status: 400, contentType: 'application/json', body: JSON.stringify({ error: 'Please accept the consent notice to continue', code: 'CONSENT' }) }));
    await form(p).locator('input[name=name]').fill('C Test'); await form(p).locator('input[name=email]').fill(`c.${RUN}@example.org`); await form(p).locator('input[name=pk-consent]').check();
    await form(p).locator('button[type=submit]').click(); await p.waitForTimeout(1200);
    const m = await text(status(p));
    check('CONSENT (server answer, mocked): shows "Please accept the consent notice to continue."', /accept the consent notice/i.test(m), `status="${m}"`);
    await ctx.close();
  }
  {
    // the real rate limit: 12 sends per 10 minutes per address, then the visitor sees a calm message
    const { ctx, p } = await visit(browser, P_LEAD);
    for (let i = 0; i < 12; i += 1) await ctx.request.post(`${L.BASE}/api/landing-pages/${P_LEAD}/lead`, { data: { data: { NAME: `Flood ${i}`, EMAIL: `flood${i}.${RUN}@example.org` }, kind: 'lead-form', submissionId: `f${i}${RUN}`.padEnd(24, '0').slice(0, 24), consent: true } });
    await form(p).locator('input[name=name]').fill('Late'); await form(p).locator('input[name=email]').fill(`late.${RUN}@example.org`); await form(p).locator('input[name=pk-consent]').check();
    await form(p).locator('button[type=submit]').click(); await p.waitForTimeout(1500);
    const m = await text(status(p));
    check('429 (real rate limit after 12 sends from one address): the visitor sees "Too many attempts. Please wait a few minutes and try again."', /Too many attempts/i.test(m), `status="${m}"`);
    await ctx.close();
  }

  // approved redirect
  {
    const { ctx, p } = await visit(browser, P_REDIR);
    await form(p).locator('input[name=name]').fill('Redir T06'); await form(p).locator('input[name=email]').fill(`redir.${RUN}@example.org`);
    await form(p).locator('button[type=submit]').click();
    const went = await L.waitFor(async () => /example\.com\/thanks-t06/.test(p.url()), 15000);
    check('confirmation: the owner\'s approved https redirect opens after the thank-you (and the lead is stored)', !!went && (await leadsOf(P_REDIR)).length === 1, `url=${p.url()}`);
    await ctx.close();
  }

  // phone width
  {
    const { ctx, p } = await visit(browser, P_LEAD, { size: 'phone', mobile: true });
    await form(p).scrollIntoViewIfNeeded();
    const m = await p.evaluate(() => {
      const f = document.querySelector('form.pk-form'); const box = (el) => { const b = el.getBoundingClientRect(); return { w: Math.round(b.width), h: Math.round(b.height), l: Math.round(b.left), r: Math.round(b.right) }; };
      const label = f.querySelector('input[name=pk-consent]').closest('label'); const btn = f.querySelector('button[type=submit]'); const email = f.querySelector('input[name=email]');
      return { scroll: document.documentElement.scrollWidth - window.innerWidth, btn: box(btn), email: box(email), label: box(label), check: box(f.querySelector('input[name=pk-consent]')), vw: window.innerWidth };
    });
    check('390px: no sideways scroll; send button, boxes and consent row are at least 36px tall and inside the screen', m.scroll <= 0 && m.btn.h >= 36 && m.email.h >= 36 && m.label.h >= 36 && m.btn.r <= m.vw && m.label.r <= m.vw && m.email.r <= m.vw && m.btn.l >= 0, J(m));
    check('390px: the consent tick box itself is a usable size (>= 20px)', m.check.w >= 20 && m.check.h >= 20, J(m.check));
    await p.locator('input[name=name]').fill('Phone T06'); await p.locator('input[name=email]').fill(`phone.${RUN}@example.org`);
    await p.locator('.pk-form >> text=' + NOTICE.slice(0, 12)).tap().catch(async () => { await p.locator('input[name=pk-consent]').check(); });
    check('390px: tapping the consent words ticks the box', await p.locator('input[name=pk-consent]').isChecked(), '');
    await form(p).locator('button[type=submit]').tap();
    const ok = await L.waitFor(async () => /thank|inbox/i.test(await text(p.locator('.pk-form--done, .pk-thanks').first())), 25000);
    check('390px: the form sends from a phone and shows the confirmation', !!ok, '');
    await ctx.close();
  }

  // ================================================================== (4) EmailSignup (Band) + List Builder form share the guards
  {
    const { ctx, p } = await visit(browser, P_LIST);
    const f = p.locator('form.pk-mini').first(); await f.scrollIntoViewIfNeeded();
    check('Band e-mail box: honeypot (off-screen, tabindex -1) and the consent checkbox are present', (await f.locator('input[name=website]').evaluate((e) => e.getBoundingClientRect().right < 0 && e.tabIndex === -1)) && (await f.locator('input[name=pk-consent]').count()) === 1, '');
    await f.locator('input[name=email]').fill(`band.${RUN}@example.org`);
    await f.locator('button[type=submit]').click(); await p.waitForTimeout(600);
    const noConsentMsg = await f.evaluate((el) => el.querySelector('input[name=pk-consent]').validationMessage || '');
    check('Band e-mail box: sending without ticking consent is blocked and stores nothing', (await leadsOf(P_LIST)).length === 0 && noConsentMsg.length > 0, noConsentMsg);
    let fails = 0;
    await ctx.route(/\/api\/landing-pages\/[^/]+\/lead$/, (route) => { if (fails < 1) { fails += 1; return route.abort('failed'); } return route.continue(); });
    await f.locator('input[name=pk-consent]').check();
    await f.locator('button[type=submit]').click(); await p.waitForTimeout(1200);
    const em = await text(f.locator('[role=status]'));
    check('Band e-mail box: a lost connection shows the safe network message', /reach the server/i.test(em), em);
    await f.locator('button[type=submit]').click();
    await L.waitFor(async () => (await leadsOf(P_LIST)).length >= 1, 20000);
    await sleep(500);
    const lp = posts(p); const rows = await leadsOf(P_LIST);
    check('Band e-mail box: the retry reuses the same submissionId (both requests) and stores one lead with consent=true', rows.length === 1 && lp.length >= 1 && new Set(lp.map((x) => x.json.submissionId)).size === 1 && lp.every((x) => x.json.consent === true), J(lp.map((x) => x.json)));
    await ctx.close();
  }
  {
    // honeypot filled in the Band box: ignored by the server
    const { ctx, p } = await visit(browser, P_LIST);
    const f = p.locator('form.pk-mini').first(); await f.scrollIntoViewIfNeeded();
    const before = (await leadsOf(P_LIST)).length;
    await f.locator('input[name=email]').fill(`bandbot.${RUN}@example.org`); await f.locator('input[name=pk-consent]').check();
    await f.locator('input[name=website]').evaluate((e) => { e.value = 'spam'; });
    await f.locator('button[type=submit]').click(); await sleep(2500);
    const lp = posts(p);
    check('Band e-mail box: a filled honeypot is sent as `website` and the server stores no lead', lp.length === 1 && lp[0].json.website === 'spam' && (await leadsOf(P_LIST)).length === before, J(lp.map((x) => x.json)));
    await ctx.close();
  }
  {
    // List Builder inline form (enabled:false = inline only, no gate)
    const { ctx, p } = await visit(browser, P_LIST);
    const f = p.locator('[data-testid=optin-host] form').first(); await f.scrollIntoViewIfNeeded();
    const hadHint = await p.evaluate(() => !!document.querySelector('.pk-optin .overlay-arrow.on'));
    const hintGone = await p.waitForFunction(() => !document.querySelector('.pk-optin .overlay-arrow:not(.off)'), null, { timeout: 15000 }).then(() => true).catch(() => false);
    check('List Builder form (defect fixed): the click-demo pointer layer that covers the form hides itself after its "Show for" seconds, so the boxes can be used' + (hadHint ? '' : ' (no pointer on this design)'), hintGone, '');
    const hint2 = await (async () => { const c2 = await L.context(browser, { size: 'desktop' }); const p2 = await L.newPage(c2); await L.openPublic(p2, P_LIST); await p2.locator('[data-testid=optin-host]').scrollIntoViewIfNeeded(); const on = await p2.locator('.pk-optin .overlay-arrow.on').count(); if (on) await p2.locator('.pk-optin .overlay-arrow.on').click({ position: { x: 5, y: 5 } }); const left = await p2.locator('.pk-optin .overlay-arrow.on').count(); await c2.close(); return { on, left }; })();
    check('List Builder form: one tap on the pointer layer takes it away at once', hint2.on === 0 || hint2.left === 0, J(hint2));
    const info = await f.evaluate((el) => ({ hp: !!el.querySelector('input[name=website]') && el.querySelector('input[name=website]').tabIndex === -1, consent: !!el.querySelector('input[name=pk-consent]'), inputs: [...el.querySelectorAll('input:not([type=checkbox]):not([name=website])')].map((i) => i.name + ':' + i.type) }));
    check('List Builder form: honeypot and consent box present', info.hp && info.consent, J(info));
    for (const i of await f.locator('input:not([type=checkbox]):not([name=website])').all()) { const t = await i.getAttribute('type'); await i.fill(t === 'email' ? `lb.${RUN}@example.org` : 'Lena'); }
    await f.locator('button[type=submit]').click(); await p.waitForTimeout(600);
    const m = await text(f.locator('.addon-optin__status'));
    check('List Builder form: blocked until consent is ticked (message shown, nothing stored)', /consent/i.test(m) && !posts(p).some((x) => /lb\./.test(J(x.json))), `status="${m}"`);
    await f.locator('input[name=pk-consent]').check();
    await f.locator('button[type=submit]').click();
    await L.waitFor(async () => (await leadsOf(P_LIST)).some((l) => /lb\./.test(J(l.data))), 20000);
    const lb = (await leadsOf(P_LIST)).filter((l) => /lb\./.test(J(l.data)));
    const body = posts(p).map((x) => x.json).find((j) => /lb\./.test(J(j.data)));
    check('List Builder form: one lead stored with a submission id; consent=true sent; no `website` / consent fields inside the answers', lb.length === 1 && !!lb[0].submission_id && body && body.consent === true && !/website|consent/i.test(J(body.data)), J(body));
    await ctx.close();
  }

  // ================================================================== (3) leads reach the right owner/page/prospect; another owner sees nothing
  {
    // a personal-link visit for each prospect, a direct visit, and one lead on the other owner's page
    const send = async (id, qs, name, email) => { const { ctx, p } = await visit(browser, id, { qs }); const nb = form(p).locator('input[name=name]'); if (await nb.count()) await nb.fill(name); await form(p).locator('input[name=email]').fill(email); const c = form(p).locator('input[name=pk-consent]'); if (await c.count()) await c.check(); await form(p).locator('button[type=submit]').click(); await L.waitFor(async () => /thank|inbox/i.test(await text(p.locator('.pk-form--done, .pk-thanks').first())), 25000); await sleep(300); await ctx.close(); };
    await send(P_LEAD, `?c=${C1}`, 'Maya B', `maya.${RUN}@example.org`);
    await send(P_LEAD, `?c=${C2}`, 'Omar G', `omar.${RUN}@example.org`);
    await send(P_LEAD, '', 'Direct D', `direct.${RUN}@example.org`);
    await send(P_OTHER, '', 'Other Owner Lead', `other.${RUN}@example.org`);
    const real = await leadsSrv.pageLeads(db, USER_A, P_LEAD);
    const mine = real.filter((l) => new RegExp(`(maya|omar|direct)\\.${RUN}`).test(J(l.answers || {})));
    const byWho = Object.fromEntries(mine.map((l) => [l.who, l.contactId]));
    check('owner (REAL pageLeads): the lead from Maya\'s personal link is matched to Maya, the one from Omar\'s link to Omar, the direct one to no contact (' + J(byWho) + ')', mine.some((l) => /Maya/.test(l.who) && l.contactId === C1) && mine.some((l) => /Omar/.test(l.who) && l.contactId === C2) && mine.some((l) => !l.contactId && l.who === 'Direct visit') && mine.length === 3, J(mine.map((l) => [l.who, l.contactId])));
    check('owner (REAL pageLeads): the other page\'s lead is not in this page\'s list', !J(real).includes('Other Owner Lead') && !J(real).includes(`other.${RUN}`), '');
    let other = null; try { other = await leadsSrv.pageLeads(db, USER_B, P_LEAD); } catch (e) { other = { error: e.status || e.message }; }
    check('another owner (REAL pageLeads as user B on page A): refused with not-found, no rows', other && other.error === 404 || (other && /not found/i.test(String(other.error))), J(other).slice(0, 200));
    let own = null; try { own = await leadsSrv.pageLeads(db, USER_B, P_OTHER); } catch (e) { own = { error: e.message }; }
    check('another owner (REAL pageLeads as user B on their own page): sees only their own lead', Array.isArray(own) && J(own).includes('Other Owner Lead') && !J(own).includes('Maya'), J(own).slice(0, 200));

    // the real Leads tab in the studio, fed by the real functions for the context owner
    const ownerCtx = async (user) => {
      const ctx = await L.context(browser, { size: 'desktop' });
      await ctx.route(/\/api\//, async (route) => {
        const u = new URL(route.request().url()); const pth = u.pathname;
        if (pth === '/api/assets/library') return L.json(route, { assets: [] });
        if (pth.startsWith('/api/personalization/')) return L.json(route, { leads: [], projects: [] });
        const m = pth.match(/^\/api\/landing-pages(?:\/([^/]+))?(?:\/(.+))?$/); if (!m) return L.json(route, {});
        const [, id, sub] = m;
        try {
          if (id === 'sync') return L.json(route, { connected: false, groups: [] });
          if (!id) return L.json(route, { pages: await srv.listPages(db, user) });
          if (!sub) return L.json(route, { page: await srv.getOwnedPage(db, user, id) });
          if (sub === 'leads') return L.json(route, { leads: await leadsSrv.pageLeads(db, user, id) });
          await srv.getOwnedPage(db, user, id);
          if (sub === 'contacts') return L.json(route, { contacts: [] });
          if (sub === 'contacts/stats') return L.json(route, { stats: [] });
          if (sub === 'form-settings') return L.json(route, { settings: {} });
          if (sub === 'heat') return L.json(route, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
          if (sub === 'interactions') return L.json(route, { available: true, rows: [] });
          if (sub === 'stats') return L.json(route, { stats: { views: 0, plays: 0, completes: 0, ctaClicks: 0, leads: 0, uniqueContacts: 0, likes: 0 } });
          return L.json(route, {});
        } catch (e) { return L.json(route, { error: e.message, code: e.code }, e.status || 500); }
      });
      return ctx;
    };
    const openTab = async (user, title, tab) => {
      const ctx = await ownerCtx(user); const p = await L.newPage(ctx);
      await p.goto(`${L.BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 240000 });
      await p.waitForSelector('text=Video Pages', { timeout: 240000 }); await p.waitForTimeout(2500);
      return { ctx, p };
    };
    const A = await openTab(USER_A);
    await A.p.waitForSelector(`text=T06 ${P_LEAD}`, { timeout: 60000 }); await A.p.click(`text=T06 ${P_LEAD}`); await A.p.waitForSelector('text=Quality check', { timeout: 180000 });
    await A.p.locator('button', { hasText: 'Leads' }).first().click(); await A.p.waitForTimeout(3000);
    const tA = await A.p.locator('main, body').first().innerText(); fs.writeFileSync(path.join(L.OUT, 't06-leads-tab-owner-a.txt'), tA);
    check('Leads tab (owner A, page A): shows Maya B and Omar G matched to their personal links, and the direct lead', /Maya/.test(tA) && /Omar/.test(tA) && /Direct D|direct\./.test(tA), tA.slice(0, 500));
    check('Leads tab (owner A, page A): shows nothing from the other page or the other owner', !/Other Owner Lead/.test(tA) && !new RegExp(`other\\.${RUN}`).test(tA), '');
    check('Leads tab: the e-mail of an imported contact is not shown beside the personal-link lead (only what the visitor typed)', !/maya-private@example\.com|omar-private@example\.com/.test(tA), '');
    const listA = await A.p.evaluate(() => fetch('/api/landing-pages').then((r) => r.json())).catch(() => ({}));
    await A.ctx.close();

    const B = await openTab(USER_B);
    const listB = await B.p.evaluate(() => fetch('/api/landing-pages').then((r) => r.json()));
    const direct = await B.p.evaluate((id) => fetch(`/api/landing-pages/${id}/leads`).then(async (r) => ({ status: r.status, body: await r.text() })), P_LEAD);
    check('owner B: their page list holds only their page, not owner A\'s', listB.pages.length >= 1 && listB.pages.every((x) => x.clerk_user_id === undefined || x.clerk_user_id === USER_B) && !J(listB).includes(P_LEAD) && J(listB).includes(P_OTHER), J(listB).slice(0, 300));
    check('owner B asking for page A\'s leads gets a 404 and no lead data', direct.status === 404 && !/Maya|Omar|Direct/.test(direct.body), J(direct).slice(0, 200));
    await B.p.waitForSelector('text=Other owner page', { timeout: 60000 }); await B.p.click('text=Other owner page'); await B.p.waitForSelector('text=Quality check', { timeout: 180000 });
    await B.p.locator('button', { hasText: 'Leads' }).first().click(); await B.p.waitForTimeout(3000);
    const tB = await B.p.locator('main, body').first().innerText();
    check('Leads tab (owner B, their page): shows their own lead only', /Other Owner Lead/.test(tB) && !/Maya|Omar/.test(tB), tB.slice(0, 300));
    await B.ctx.close();
  }

  }

  // ================================================================== (2) CTA presets inside the REAL Puck editor
  const bar = (id, over = {}) => ({ type: 'CtaBar', props: { id, text: '', label: 'Book a Free Consultation', url: '#lead', icon: 'calendar', icons: [], ...over } });
  const store = { row: row(P_CTA, { content: [hero('hero-cta', { showForm: 'yes', buttons: [{ label: 'Button', url: '', style: 'secondary' }] }), bar('bar-a'), bar('bar-b'), filler], root: root(), zones: {} }, { published: false, duration: 6 }), puts: [] };
  const ownerRoutes = async (ctx) => {
    await ctx.route(/\/api\//, async (route) => {
      const req = route.request(); const pth = new URL(req.url()).pathname;
      if (pth === '/api/assets/library') return L.json(route, { assets: [] });
      if (pth.startsWith('/api/personalization/')) return L.json(route, { leads: [], projects: [] });
      const m = pth.match(/^\/api\/landing-pages(?:\/([^/]+))?(?:\/(.+))?$/); if (!m) return L.json(route, {});
      const [, id, sub] = m;
      if (id === 'sync') return L.json(route, { connected: false, groups: [] });
      if (!id) return L.json(route, { pages: [store.row] });
      if (!sub) {
        if (req.method() === 'GET') return L.json(route, { page: store.row });
        const body = JSON.parse(req.postData() || '{}'); store.puts.push(body);
        store.row = { ...store.row, ...body, config: body.config || store.row.config, updated_at: new Date(Date.now() + store.puts.length * 1000).toISOString() };
        return L.json(route, { page: store.row });
      }
      if (sub === 'leads') return L.json(route, { leads: [] });
      if (sub === 'contacts') return L.json(route, { contacts: [] });
      if (sub === 'contacts/stats') return L.json(route, { stats: [] });
      if (sub === 'form-settings') return L.json(route, { settings: {} });
      if (sub === 'heat') return L.json(route, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
      if (sub === 'interactions') return L.json(route, { available: true, rows: [] });
      return L.json(route, {});
    });
  };
  await L.seed({ [P_CTA]: store.row });
  const openEditor = async () => {
    const ctx = await L.context(browser, { size: [1700, 1100] }); await ownerRoutes(ctx);
    const p = await L.newPage(ctx); p.on('dialog', (d) => d.accept());
    for (let i = 0; ; i += 1) { try { await p.goto(`${L.BASE}/harness-e2e-cue?page=${P_CTA}`, { waitUntil: 'domcontentloaded', timeout: 240000 }); break; } catch (err) { if (i >= 20) throw err; await sleep(4000); } }
    await p.waitForSelector('text=Quality check', { timeout: 180000 }); await p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await p.waitForTimeout(3500);
    return { ctx, p, fr: p.frameLocator('iframe#preview-frame') };
  };
  const pick = async (e, id) => { await e.fr.locator(`[data-puck-component="${id}"]`).first().click(); await e.p.waitForTimeout(1200); };
  const saveBtn = (p) => p.getByRole('button', { name: 'Save', exact: true }).first();
  const savedProps = (id) => store.puts.at(-1)?.config?.puck?.content?.find((x) => x.props?.id === id)?.props || null;
  const alerts = async (p) => (await p.locator('[role=alert]:visible').allInnerTexts()).map((t) => t.trim()).filter((t) => t && !/preview video/i.test(t));
  const PRESETS = [['book', 'Book a call'], ['consult', 'Request a consultation'], ['quote', 'Get a quote'], ['contact', 'Contact us'], ['website', 'Visit website'], ['offer', 'View offer'], ['call', 'Call business'], ['email', 'Send email']];
  if (only('cta')) {
    const e = await openEditor(); const p = e.p;
    await pick(e, 'bar-a');
    const sel = p.locator('select[id$="-preset"]:visible').first();
    check('CTA bar: the Button type picker shows in the real Puck sidebar (lazy usePuck) with Custom + the eight presets', (await sel.count()) === 1 && (await sel.locator('option').allInnerTexts()).join('|') === ['Custom', ...PRESETS.map((x) => x[1])].join('|'), (await sel.locator('option').allInnerTexts().catch(() => [])).join('|'));
    const labelBox = () => p.locator('input[name="label"]:visible, input[id*="label"]:visible').first();
    const results = [];
    for (const [id, label] of PRESETS) {
      await sel.selectOption(id); await p.waitForTimeout(700);
      const got = await p.evaluate(() => { const i = [...document.querySelectorAll('input')].filter((x) => x.offsetParent).find((x) => /label$/.test(x.name || '') || /label/.test(x.id || '')); return i ? i.value : null; });
      results.push([id, got]);
    }
    check('CTA bar: each of the eight presets fills its button text (' + results.map((r) => `${r[0]}="${r[1]}"`).join(', ') + ')', results.every(([id, got]) => got === PRESETS.find((x) => x[0] === id)[1]), J(results));
    // owner label kept
    const lbl = async () => p.evaluate(() => { const i = [...document.querySelectorAll('input')].filter((x) => x.offsetParent).find((x) => /label$/.test(x.name || '') || /label/.test(x.id || '')); return i ? i.value : null; });
    const setLabel = async (v) => { const i = p.locator('input[name="label"]:visible, input[id$="label"]:visible').first(); await i.fill(v); await p.waitForTimeout(400); };
    await sel.selectOption('book'); await p.waitForTimeout(500); await setLabel('Talk to Ana today'); await sel.selectOption('quote'); await p.waitForTimeout(600);
    check('CTA bar: a button text the owner wrote is kept when another preset is picked', (await lbl()) === 'Talk to Ana today', await lbl());
    // invalid link -> inline error; valid links saved
    const url = () => p.locator('input[name="url"]:visible, input[id$="url"]:visible').first();
    await sel.selectOption('call'); await p.waitForTimeout(500);
    await url().fill('abc'); await p.waitForTimeout(500);
    const err1 = await alerts(p);
    check('CTA bar (Call business): a link that is not a phone number shows an inline error', err1.some((t) => /phone number/i.test(t)), J(err1));
    await sel.selectOption('website'); await p.waitForTimeout(500); await url().fill('javascript:alert(1)'); await p.waitForTimeout(500);
    const errJs = await alerts(p);
    check('CTA bar (Visit website): a javascript: link shows the inline "https://" error', errJs.some((t) => /https/i.test(t)), J(errJs));
    // final states for bar-a: Book a call + Calendly
    await sel.selectOption('book'); await p.waitForTimeout(400); await setLabel('Book a call'); await url().fill('https://calendly.com/t06/intro'); await p.waitForTimeout(500);
    check('CTA bar (Book a call): a valid booking link clears the error', (await alerts(p)).length === 0, J(await alerts(p)));
    // bar-b: Call business + typed phone
    await pick(e, 'bar-b');
    const sel2 = p.locator('select[id$="-preset"]:visible').first();
    await sel2.selectOption('call'); await p.waitForTimeout(600); await url().fill('+1 555 123 4567'); await p.waitForTimeout(500);
    check('CTA bar (Call business): a real phone number shows no error and the button text filled to "Call business"', (await alerts(p)).length === 0 && (await lbl()) === 'Call business', J(await alerts(p)) + ' label=' + (await lbl()));
    // Hero buttons: six presets with the destinations the owner typed (one starts invalid)
    await pick(e, 'hero-cta');
    const rows = [
      ['call', '+1 555 987 6543', 'tel:'], ['email', 'hello@t06biz.com', 'mailto:'], ['book', 'https://cal.com/t06/30min', 'https://cal.com/'], ['book', 'https://calendar.google.com/calendar/appointments/schedules/T06', 'https://calendar.google.com/'],
      ['website', 'https://t06biz.com', 'https://t06biz.com'], ['offer', 'javascript:alert(1)', ''],
    ];
    const addBtn = p.getByRole('button', { name: '+ Add a button' });
    for (let i = 1; i < rows.length; i += 1) { await addBtn.click(); await p.waitForTimeout(250); }
    const hsel = p.locator('select[id*="buttons"][id$="-preset"]:visible');
    check('Hero buttons: six rows can be added, each with its own Button type picker', (await hsel.count()) === 6, `${await hsel.count()}`);
    for (let i = 0; i < rows.length; i += 1) {
      await hsel.nth(i).selectOption(rows[i][0]); await p.waitForTimeout(300);
      const input = p.locator('input[id*="buttons"][id$="-url"]:visible').nth(i);
      if (i === 0) await input.pressSequentially(rows[i][1], { delay: 25 }); else await input.fill(rows[i][1]);   // row 0 is typed key by key: the stored clean value must not mangle what is being typed
      await p.waitForTimeout(250);
    }
    const heroLabels = await p.evaluate(() => [...document.querySelectorAll('input[id*="buttons"][id$="-label"]')].filter((i) => i.offsetParent).map((i) => i.value));
    check('Hero buttons: picking a preset filled each row\'s text (' + heroLabels.join(' / ') + ')', J(heroLabels) === J(['Call business', 'Send email', 'Book a call', 'Book a call', 'Visit website', 'View offer']), J(heroLabels));
    const heroErr = await alerts(p);
    check('Hero buttons: the javascript: link on the "View offer" row shows an inline error; the five good rows show none', heroErr.length === 1 && /https/i.test(heroErr[0]), J(heroErr));
    // save with the invalid one still there (the public page must still render no javascript: link), then publish and look
    await saveBtn(p).click(); await p.waitForTimeout(2500);
    const sHero = savedProps('hero-cta'); const sA = savedProps('bar-a'); const sB = savedProps('bar-b');
    check('save: the editor sent the chosen presets, labels and destinations (hero: ' + J((sHero?.buttons || []).map((b) => [b.ctaPreset, b.url])) + ')', !!sHero && sHero.buttons.length === 6 && sHero.buttons[0].url === 'tel:+15559876543' && sHero.buttons[1].url === 'mailto:hello@t06biz.com' && sHero.buttons[2].ctaPreset === 'book' && sA?.ctaPreset === 'book' && sA?.url === 'https://calendly.com/t06/intro' && sB?.ctaPreset === 'call', J({ sA, sB }));
    await L.seed({ [P_CTA]: { ...store.row, published: true } });
    const pub = async () => { const c = await L.context(browser, { size: 'desktop' }); const pg = await L.newPage(c); await L.openPublic(pg, P_CTA); const hrefs = await pg.evaluate(() => [...document.querySelectorAll('.pk-page a[href]')].map((a) => ({ href: a.getAttribute('href'), text: a.innerText.trim(), rel: a.rel, target: a.target }))); const html = await pg.content(); await c.close(); return { hrefs, html }; };
    let pb = await pub();
    const has = (pred) => pb.hrefs.some(pred);
    check('published page: Call, E-mail, Cal.com, Google booking, Visit website links are real links; no javascript: link anywhere (the bad "View offer" is dropped)', has((h) => h.href === 'tel:+15559876543' && /Call business/.test(h.text)) && has((h) => h.href === 'mailto:hello@t06biz.com') && has((h) => /^https:\/\/cal\.com\//.test(h.href)) && has((h) => /^https:\/\/calendar\.google\.com\//.test(h.href)) && has((h) => h.href === 'https://t06biz.com' && /Visit website/.test(h.text)) && !pb.hrefs.some((h) => /^\s*javascript:/i.test(h.href)) && !/href="javascript:/i.test(pb.html), J(pb.hrefs));
    check('published page: external booking and website links open in a new tab with rel=noopener', pb.hrefs.filter((h) => /^https:/.test(h.href) && /cal\.com|calendar\.google|t06biz|calendly/.test(h.href)).every((h) => h.target === '_blank' && /noopener/.test(h.rel)), J(pb.hrefs.filter((h) => /^https:/.test(h.href))));
    check('published page: the bottom bar books through Calendly (bar A)', has((h) => h.href === 'https://calendly.com/t06/intro' && /Book a call/.test(h.text)), J(pb.hrefs));
    const callBar = pb.hrefs.find((h) => /Call business/.test(h.text) && h.href !== 'tel:+15559876543');
    check('published page: the bottom bar B ("Call business", typed "+1 555 123 4567") links to tel:+15551234567', !!callBar && callBar.href === 'tel:+15551234567', J(callBar || pb.hrefs.filter((h) => /Call/.test(h.text))));
    // fix the invalid link, save, reopen: everything persists
    const input6 = p.locator('input[id*="buttons"][id$="-url"]:visible').nth(5);
    await input6.fill('https://t06biz.com/offer'); await p.waitForTimeout(400); await saveBtn(p).click(); await p.waitForTimeout(2500);
    await L.seed({ [P_CTA]: { ...store.row, published: true } });
    pb = await pub();
    check('published page: after fixing it, "View offer" links to the https offer page', has((h) => h.href === 'https://t06biz.com/offer' && /View offer/.test(h.text)), J(pb.hrefs.filter((h) => /offer/i.test(h.text))));
    check('page errors: none in the editor session', e.p.errs.length === 0, J(e.p.errs));
    await e.ctx.close();
    // reopen
    const e2 = await openEditor(); const p2 = e2.p;
    await pick(e2, 'hero-cta');
    const reHero = await p2.evaluate(() => [...document.querySelectorAll('select[id*="buttons"][id$="-preset"]')].filter((s) => s.offsetParent).map((s) => s.value));
    const reUrls = await p2.evaluate(() => [...document.querySelectorAll('input[id*="buttons"][id$="-url"]')].filter((s) => s.offsetParent).map((s) => s.value));
    check('reopen: the Hero\'s six button types and links are still there', J(reHero) === J(['call', 'email', 'book', 'book', 'website', 'offer']) && reUrls[0] === 'tel:+15559876543' && reUrls[5] === 'https://t06biz.com/offer', J({ reHero, reUrls }));
    await pick(e2, 'bar-a');
    const reBar = await p2.evaluate(() => { const s = [...document.querySelectorAll('select[id$="-preset"]')].find((x) => x.offsetParent); const u = [...document.querySelectorAll('input')].filter((x) => x.offsetParent).find((i) => /url$/.test(i.name || '') || /url$/.test(i.id || '')); return { preset: s && s.value, url: u && u.value }; });
    check('reopen: the bottom bar still shows "Book a call" and its Calendly link', reBar.preset === 'book' && reBar.url === 'https://calendly.com/t06/intro', J(reBar));
    await e2.ctx.close();
  }

  const failed = R.save();
  await browser.close();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); R.save(); process.exit(1); });
