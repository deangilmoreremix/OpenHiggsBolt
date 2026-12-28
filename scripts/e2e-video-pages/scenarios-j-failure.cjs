// Scenario J (public side): the page and the form keep working when things fail around them.
//   missing video / missing image / events endpoint down / interactions endpoint down / interrupted lead request / failing lead request
//   (the retry stores ONE lead) / unknown personal link / delivery function down.
//   Also mapped (not repeated here): discovery down, invalid site, offline drafts (features-discovery.cjs, features-drafts.cjs), expired page (features-publish.cjs).
//   CLIP=<webm> E2E_OUT=<dir> node scripts/e2e-video-pages/scenarios-j-failure.cjs
// STAND-IN: stand-in Supabase REST server; failures are injected with Playwright routes (abort / 500 / 404), not real network faults.
const { chromium } = require('playwright'); const L = require('./scenarios-lib.cjs');
const J = JSON.stringify;
const FIELDS = [{ key: 'name', label: 'Name', type: 'text', required: true }, { key: 'email', label: 'Email', type: 'email', required: true }];
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Failure recovery page', subhead: 'Still here when things break.', bullets: [], chip: '', photo: '', slotImage: 'https://img.test/hero.png', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'yes', formTitle: 'Talk to us', formSubtitle: '', formFields: FIELDS, submitLabel: 'Send', privacy: '', buttons: [{ label: 'Book now', url: 'https://example.com/learn', style: 'primary' }] };
const PAGE = 'scFailPage0001';
const puck = { content: [{ type: 'Hero', props: { id: 'hero-f1', ...HERO } }], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} };

(async () => {
  const K = L.recorder('j-failure', 'J failure recovery on the public page', ['stand-in Supabase REST server', 'failures injected with browser routes (abort, HTTP 500, 404), not real network faults', 'delivery function is the stand-in lead-capture endpoint']);
  await L.seed({ [PAGE]: L.pageRow(PAGE, puck, { title: 'Failure page' }) });
  const browser = await chromium.launch();
  const fresh = async (setup, qs = '') => { const ctx = await L.context(browser, { size: 'desktop', clip: process.env.CLIP }); const p = await L.newPage(ctx); const hits = { lead: 0, events: 0, interactions: 0 }; await (setup ? setup(ctx, hits) : null); p.hits = hits;
    p.on('request', (r) => { const u = r.url(); if (/\/lead$/.test(u)) hits.lead++; if (/\/events$/.test(u)) hits.events++; if (/\/interactions$/.test(u)) hits.interactions++; });
    await p.goto(`${L.BASE}/p/${PAGE}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000 }); await p.waitForSelector('.pk-page', { timeout: 90000 });
    await p.waitForFunction(() => [...document.querySelectorAll('.pk-page *')].slice(0, 400).some((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))), null, { timeout: 90000 }); await p.waitForTimeout(1200); return { ctx, p }; };
  const submit = async (p, mail) => { const f = p.locator('form.pk-form').first(); await f.scrollIntoViewIfNeeded(); await f.locator('[name=name]').fill('Fay Failure'); await f.locator('[name=email]').fill(mail); await f.locator('button[type=submit]').first().click(); };
  const thanks = (p) => L.waitFor(async () => /Thanks|Thank you/i.test(await p.locator('body').innerText()), 8000);
  const leadsOf = async (mail) => (await L.state()).leads.filter((l) => l.page_id === PAGE && Object.values(l.data).includes(mail));
  const pageOk = async (p, tag) => { const t = await p.locator('body').innerText(); return t.includes('Failure recovery page') && t.includes('Still here') && (await L.overflow(p)) <= 0 && (await p.locator('form.pk-form').count()) === 1; };

  { // missing video file
    const { ctx, p } = await fresh(async (c) => { await c.route('https://cdn.test/**', (r) => r.fulfill({ status: 404, body: 'gone' })); });
    K.check('missing video: the page still shows its headline, text and form without sideways scrolling', await pageOk(p, 'video'), (await p.locator('body').innerText()).slice(0, 200), 'media');
    K.check('missing video: no page error (a failed video is not a crash)', !p.errs.length, p.errs.join('|'), 'media');
    const mail = `novideo.${L.RUN}@example.org`; await submit(p, mail); const ok = await thanks(p); await L.wait(800);
    K.check('missing video: the visitor can still send the form and it is stored once', !!ok && (await leadsOf(mail)).length === 1, `${ok} ${(await leadsOf(mail)).length}`, 'media'); await ctx.close(); }

  { // missing picture
    const { ctx, p } = await fresh(async (c) => { await c.route('https://img.test/**', (r) => r.fulfill({ status: 404, body: 'gone' })); });
    K.check('missing picture: the page keeps its layout and text (no overflow, form present)', await pageOk(p, 'image'), '', 'media');
    K.check('missing picture: no page error', !p.errs.length, p.errs.join('|'), 'media'); await ctx.close(); }

  { // events and interactions endpoints down
    const { ctx, p } = await fresh(async (c, hits) => { await c.route(/\/api\/landing-pages\/[^/]+\/(events|interactions|heat)$/, (r) => r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"down"}' })); });
    await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }).catch(() => {}); await L.wait(1500);
    for (const y of [0.5, 1]) { await p.evaluate((f) => window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * f), y); await L.wait(250); }
    await p.evaluate(() => window.dispatchEvent(new Event('pagehide'))); await L.wait(800);
    K.check('tracking down: the visitor can still play the video and scroll, with no page error', !p.errs.length && (await p.evaluate(() => !document.querySelector('video').paused || document.querySelector('video').currentTime > 0)), p.errs.join('|'), 'tracking');
    K.check('tracking down: the page was still asked to record (so the failure was real), and nothing broke', p.hits.events + p.hits.interactions >= 1, J(p.hits), 'tracking');
    const mail = `trackdown.${L.RUN}@example.org`; await submit(p, mail); const ok = await thanks(p); await L.wait(600);
    K.check('tracking down: the form still works and stores the lead', !!ok && (await leadsOf(mail)).length === 1, `${ok}`, 'tracking'); await ctx.close(); }

  { // lead request interrupted, then retried
    let n = 0; const mail = `interrupt.${L.RUN}@example.org`;
    const { ctx, p } = await fresh(async (c) => { await c.route(/\/api\/landing-pages\/[^/]+\/lead$/, (r) => { n++; return n === 1 ? r.abort('connectionreset') : r.continue(); }); });
    await submit(p, mail); await L.wait(1500);
    const errText = await p.locator('body').innerText();
    K.check('interrupted request: the form stays open with a clear message and the typed e-mail kept', /Could not send|try again/i.test(errText) && (await p.locator('form.pk-form [name=email]').inputValue()) === mail && !/Thanks!/.test(errText), errText.slice(0, 300), 'lead');
    K.check('interrupted request: nothing was stored by the interrupted attempt', (await leadsOf(mail)).length === 0, '', 'lead');
    await p.locator('form.pk-form button[type=submit]').first().click(); const ok = await thanks(p); await L.wait(800);
    K.check('interrupted request: the retry succeeds and exactly one lead is stored', !!ok && (await leadsOf(mail)).length === 1, `${ok} ${(await leadsOf(mail)).length}`, 'lead');
    K.check('interrupted request: no page error', !p.errs.length, p.errs.join('|'), 'lead'); await ctx.close(); }

  { // server error on the lead request, then retry
    let n = 0; const mail = `err500.${L.RUN}@example.org`;
    const { ctx, p } = await fresh(async (c) => { await c.route(/\/api\/landing-pages\/[^/]+\/lead$/, (r) => { n++; return n === 1 ? r.fulfill({ status: 500, contentType: 'application/json', body: '{"error":"Could not save"}' }) : r.continue(); }); });
    await submit(p, mail); await L.wait(1200);
    K.check('server error: the visitor is told it was not sent and can try again', /Could not send|try again/i.test(await p.locator('body').innerText()) && (await leadsOf(mail)).length === 0, '', 'lead');
    await p.locator('form.pk-form button[type=submit]').first().click(); const ok = await thanks(p); await L.wait(800);
    K.check('server error: the retry is stored once', !!ok && (await leadsOf(mail)).length === 1, `${(await leadsOf(mail)).length}`, 'lead'); await ctx.close(); }

  { // delivery function down: stored + thank-you (also covered in scenarios-de-leads-analytics)
    await fetch(`${L.DB}/__mode`, { method: 'POST', body: JSON.stringify({ capture: 'fail' }) });
    const { ctx, p } = await fresh(null); const mail = `deliv.${L.RUN}@example.org`; await submit(p, mail); const ok = await thanks(p); await L.wait(800);
    K.check('delivery function down: the lead is stored and the visitor still gets the thank-you', !!ok && (await leadsOf(mail)).length === 1 && !p.errs.length, `${ok}`, 'delivery');
    await fetch(`${L.DB}/__mode`, { method: 'POST', body: JSON.stringify({ capture: 'ok' }) }); await ctx.close(); }

  { // unknown / revoked personal link
    const { ctx, p } = await fresh(null, '?c=scGoneContact01'); const t = await p.locator('body').innerText();
    K.check('unknown personal link: the generic page opens with no page error and no placeholder text such as {{firstname}}', t.includes('Failure recovery page') && !/\{\{|undefined|null/.test(t) && !p.errs.length, t.slice(0, 200), 'link');
    const mail = `gone.${L.RUN}@example.org`; await submit(p, mail); await thanks(p); await L.wait(800); const l = await leadsOf(mail);
    K.check('unknown personal link: a lead sent from it is stored without that contact id', l.length === 1 && !l[0].contact_id, J(l.map((x) => x.contact_id)), 'link'); await ctx.close(); }

  { // offline while the form is sent
    const { ctx, p } = await fresh(null); const mail = `offline.${L.RUN}@example.org`; await ctx.setOffline(true); await submit(p, mail); await L.wait(1500);
    const t = await p.locator('body').innerText(); K.check('offline: the form says it could not send and stays open', /Could not send|try again/i.test(t) && (await leadsOf(mail)).length === 0, t.slice(0, 200), 'offline');
    await ctx.setOffline(false); await p.locator('form.pk-form button[type=submit]').first().click(); const ok = await thanks(p); await L.wait(800);
    K.check('offline: once the connection is back the same form sends and one lead is stored', !!ok && (await leadsOf(mail)).length === 1, '', 'offline'); await ctx.close(); }

  await browser.close(); process.exit(K.save() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
