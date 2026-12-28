// Optional inline booking embed (Calendly / Cal.com / Google Calendar appointment pages) on the REAL public route in real Chromium.
//   E2E_OUT=<dir> SPECS=booking-embed bash scripts/e2e-video-pages/run.sh
// STAND-INS: Supabase REST (in memory); the booking hosts are STUBBED in the browser (calendly.com answers a tiny page; cal.com never answers, so the
// load timeout path runs; calendar.google.com is aborted). No real provider is contacted. NOT production verification.
const { chromium } = require('playwright');
const L = require('./scenarios-lib.cjs');
const CAL = 'https://calendly.com/sender-own/30min'; const CALCOM = 'https://cal.com/sender-own/intro';
const GOOGLE = 'https://calendar.google.com/calendar/appointments/schedules/AcZssZ1abcDEF';
const hero = (id, extra) => ({ type: 'Hero', props: { id, variant: 'copy-video-form', eyebrow: '', headline: 'Booking embed page', subhead: 'Watch the video.', bullets: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', showForm: 'yes', formTitle: 'Talk to us', formSubtitle: '', submitLabel: 'Send', privacy: '', buttons: [], ...extra } });
const page = (id, buttons, formOptions) => L.pageRow(id, { root: L.clone(L.seedJson.pages.StartPage01.config.puck.root), content: [hero(`h-${id}`, { buttons, ...(formOptions ? { formOptions } : {}) })], zones: {} });
const IDS = { plain: `be-plain-${L.RUN}`.slice(0, 28), on: `be-on-${L.RUN}`.slice(0, 28), bad: `be-bad-${L.RUN}`.slice(0, 28), ty: `be-ty-${L.RUN}`.slice(0, 28) };

(async () => {
  const R = L.recorder('booking-embed', 'Booking embed', ['Supabase REST (in memory)', 'booking hosts stubbed in the browser (no provider contacted)']);
  const ck = (label, ok, detail) => R.check(label, ok, detail);
  const browser = await chromium.launch();
  await L.seed({
    [IDS.plain]: page(IDS.plain, [{ label: 'Book a call', url: CAL, style: 'primary' }]),
    [IDS.on]: page(IDS.on, [{ label: 'Book a call', url: CAL, style: 'primary', embed: 'yes' }]),
    [IDS.bad]: page(IDS.bad, [{ label: 'Book a call', url: CALCOM, style: 'primary', embed: 'yes' }]),
    [IDS.ty]: page(IDS.ty, [], { afterAction: 'button', afterUrl: CAL, afterButtonText: 'Book a time', afterEmbed: true }),
  });
  const open = async (id, size = 'desktop') => {
    const ctx = await L.context(browser, { size }); const p = await L.newPage(ctx);
    await ctx.route(/^https:\/\/cal\.com\b/, () => { /* never answers: the load timeout runs */ });
    await ctx.route(/^https:\/\/calendar\.google\.com\b/, (r) => r.abort());
    const r = await L.openPublic(p, id); return { ctx, p, r };
  };
  try {
    // default: plain button, no iframe
    let a = await open(IDS.plain);
    ck('default page: the plain booking button, no iframe', (await a.p.locator('iframe[src*="calendly"]').count()) === 0 && (await a.p.locator('[data-booking-embed]').count()) === 0 && (await a.p.locator(`a[href="${CAL}"]`).count()) >= 1);
    await a.ctx.close();
    // opt-in: embed, lazy, allowlisted host, fallback link, 390 px
    a = await open(IDS.on, 'phone');
    const csp = (await (await a.p.request.get(`${L.BASE}/p/${IDS.on}`)).headers())['content-security-policy'] || '';
    const fs = (csp.split('; ').find((d) => d.startsWith('frame-src ')) || '');
    ck('published page CSP frame-src lists the booking hosts and no wildcard for them', /https:\/\/calendly\.com/.test(fs) && /https:\/\/cal\.com/.test(fs) && /https:\/\/calendar\.google\.com/.test(fs) && !/\*\.(calendly|cal)\./.test(fs), fs);
    const box = a.p.locator('[data-booking-embed]').first(); await box.scrollIntoViewIfNeeded().catch(() => {});
    const f = a.p.locator('[data-booking-embed] iframe').first(); await f.waitFor({ timeout: 20000 }).catch(() => {});
    const src = await f.getAttribute('src').catch(() => ''); let host = ''; try { host = new URL(src).host; } catch { /* none */ }
    ck('opted-in button: iframe src host is on the allow-list (calendly.com)', host === 'calendly.com', src);
    ck('iframe is sandboxed (allow-scripts allow-same-origin allow-forms allow-popups) and lazy', (await f.getAttribute('sandbox')) === 'allow-scripts allow-same-origin allow-forms allow-popups' && (await f.getAttribute('loading')) === 'lazy');
    const link = a.p.locator('[data-booking-embed] a[data-booking-fallback]').first();
    ck('"Open the booking page" link is present: same URL, new tab, noopener noreferrer', (await link.textContent()) === 'Open the booking page' && (await link.getAttribute('href')) === CAL && (await link.getAttribute('target')) === '_blank' && (await link.getAttribute('rel')) === 'noopener noreferrer');
    ck('390 px: no sideways scroll and the frame fits the viewport', (await L.overflow(a.p)) <= 1 && ((await f.boundingBox())?.width || 999) <= 390);
    await a.p.screenshot({ path: `${L.OUT}/booking-embed-390.png`, fullPage: false }).catch(() => {});
    await a.ctx.close();
    // blocked / never-loading frame -> visible message, link stays
    a = await open(IDS.bad);
    await a.p.locator('[data-booking-embed]').first().scrollIntoViewIfNeeded().catch(() => {});
    const shown = await a.p.locator('[data-booking-failed]').first().waitFor({ timeout: 25000 }).then(() => true).catch(() => false);
    ck('a frame that never loads shows the visible message and keeps the plain link', shown && (await a.p.locator('[data-booking-embed] a[data-booking-fallback]').count()) === 1 && (await a.p.locator('[data-booking-embed] iframe').count()) === 0, await a.p.locator('[data-booking-embed]').first().innerText().catch(() => ''));
    await a.ctx.close();
    // thank-you state
    a = await open(IDS.ty);
    const form = a.p.locator('form.pk-form').first();
    for (const [n, v] of [['name', 'Vee Embed'], ['email', `vee.${L.RUN}@example.org`]]) { const i = form.locator(`input[name=${n}]`); if (await i.count()) await i.fill(v); }
    await form.locator('button[type=submit]').first().click();
    await a.p.locator('.pk-form--done').waitFor({ timeout: 30000 }).catch(() => {});
    const emb = a.p.locator('.pk-form--done [data-booking-embed]');
    await emb.first().scrollIntoViewIfNeeded().catch(() => {});
    ck('thank-you state shows the optional booking embed under the button, with the plain button and link', (await emb.count()) === 1 && (await a.p.locator('.pk-form--done a.pk-btn[href]').first().getAttribute('href')) === CAL && (await emb.locator('a[data-booking-fallback]').getAttribute('href')) === CAL && new URL((await emb.locator('iframe').first().getAttribute('src').catch(() => 'x:') ) || 'x:').host === 'calendly.com');
    const leads = (await L.state()).leads.filter((l) => l.page_id === IDS.ty);
    ck('the sender\'s booking URL is unchanged by the prospect (lead saved, link still the page\'s own)', leads.length >= 1 && (await emb.locator('a[data-booking-fallback]').getAttribute('href')) === CAL, JSON.stringify(leads).slice(0, 200));
    await a.ctx.close();
  } catch (e) { ck('spec finished without an unexpected error', false, e && e.stack || e); }
  await browser.close();
  process.exit(R.save() ? 1 : 0);
})();
