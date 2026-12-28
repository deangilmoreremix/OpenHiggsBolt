// Scenario C on a phone: the interactive video (chapters, timed button, hotspot, timed form, end screen, replay) driven by TOUCH
// (isMobile + hasTouch, 390x844, taps instead of clicks). The desktop/tablet/390px-mouse runs are in features-interactive.cjs.
//   CLIP=<webm> E2E_OUT=<dir> node scripts/e2e-video-pages/scenarios-c-mobile.cjs
// STAND-IN: stand-in Supabase REST server, and the example.com destinations are stubbed in the browser. Real phones/Safari are not covered.
const { chromium } = require('playwright'); const L = require('./scenarios-lib.cjs');
if (!process.env.CLIP) { console.error('Set CLIP to a playable .webm'); process.exit(2); }
const J = JSON.stringify; const link = (v) => ({ kind: 'link', value: v });
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Phone interactive page', subhead: 'Watch the video.', bullets: [], buttons: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'yes', showForm: 'no', formTitle: 'Talk to us', formSubtitle: '', formFields: [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }], submitLabel: 'Send', privacy: '' };
const page = (id, cues) => L.pageRow(id, { content: [{ type: 'Hero', props: { id: 'hero-1', ...HERO, viewerCues: J(cues) } }], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} }, { title: `Phone ${id}` });
const CUES = 'scPhoneCues01'; const FORM = 'scPhoneForm001';

(async () => {
  const C = L.recorder('c-mobile', 'C interactive video on a phone (touch)', ['stand-in Supabase REST server', 'touch emulation in desktop Chromium (not a real phone or Safari)', 'example.com destinations stubbed']);
  await L.seed({
    [CUES]: page(CUES, [{ id: 'ch1', type: 'chapter', start: 0, label: 'Intro' }, { id: 'ch2', type: 'chapter', start: 2, label: 'Middle' }, { id: 'ctaA', type: 'cta', start: 0.5, end: 2.5, label: 'Book now', action: link('https://example.com/book') },
      { id: 'hsP', type: 'hotspot', start: 0.5, end: 5, x: 0.3, y: 0.4, label: 'Product: Blue Mug', action: link('https://example.com/mug') }, { id: 'end1', type: 'end', start: 0, label: 'Claim your gift', action: link('https://example.com/gift') }, { id: 'end2', type: 'end', start: 0, label: 'Thanks for watching' }]),
    [FORM]: page(FORM, [{ id: 'f1', type: 'form', start: 1, label: 'Get the free guide' }]),
  });
  const browser = await chromium.launch();
  const open = async (id) => { const ctx = await L.context(browser, { size: 'phone', mobile: true, clip: process.env.CLIP }); const p = await L.newPage(ctx); await L.openPublic(p, id, '', { video: true }); await p.waitForFunction(() => document.querySelector('video').readyState >= 1, null, { timeout: 30000 }).catch(() => {}); return { ctx, p }; };
  const play = async (p) => { await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }); await p.waitForFunction(() => document.querySelector('video').currentTime > 0.2, null, { timeout: 15000 }); };
  const seek = async (p, t) => { await p.evaluate((x) => { const v = document.querySelector('video'); v.pause(); v.currentTime = x; }, t); await p.waitForFunction((x) => Math.abs(document.querySelector('video').currentTime - x) < 0.3, t, { timeout: 8000 }); await L.wait(500); };
  const popup = async (p, tap) => { const [pop] = await Promise.all([p.context().waitForEvent('page', { timeout: 8000 }), tap()]); const u = pop.url(); await pop.close().catch(() => {}); return u; };
  const box = (loc) => loc.first().boundingBox();

  { const { ctx, p } = await open(CUES);
    C.check('phone: the page opens with no horizontal overflow and no page error', (await L.overflow(p)) <= 0 && !p.errs.length, `${await L.overflow(p)} ${p.errs.join('|')}`, 'layout');
    const touch = await p.evaluate(() => matchMedia('(pointer: coarse)').matches && navigator.maxTouchPoints > 0); C.check('phone: the browser is in touch mode (coarse pointer)', touch, '', 'setup');
    await play(p);
    await p.locator('nav[aria-label="Chapters"] button', { hasText: 'Middle' }).tap(); await L.wait(300);
    // read the time at once and stop the clip: on a loaded machine a long wait lets the clip play past the chapter and the check measures the load, not the jump
    const t = await p.evaluate(() => { const v = document.querySelector('video'); const x = v.currentTime; v.pause(); return x; }); C.check('phone: tapping a chapter moves the video to that chapter (2 s)', t >= 1.7 && t < 3.6, `t=${t}`, 'chapters');
    await seek(p, 1.2);
    const cta = p.locator('.pk-cuebox a.pk-cuebox-cta', { hasText: 'Book now' });
    C.check('phone: the timed button shows at its time', (await cta.count()) === 1, '', 'cta');
    const cb = await box(cta); C.check('phone: the timed button is a comfortable tap target (>= 40 px tall) and inside the screen', cb && cb.height >= 40 && cb.x >= 0 && cb.x + cb.width <= 390, J(cb), 'cta');
    const before = (await L.state()).interactions.filter((r) => r.kind === 'cta_click' && r.page_id === CUES).length;
    const url = await popup(p, () => cta.tap()).catch((e) => 'ERR ' + e.message.slice(0, 80)); C.check('phone: tapping the timed button opens its destination in a new tab', /^https:\/\/example\.com\/book/.test(url), url, 'cta');
    const ok = await L.waitFor(async () => (await L.state()).interactions.filter((r) => r.kind === 'cta_click' && r.page_id === CUES).length > before, 30000);
    C.check('phone: the tap is recorded as a button click', !!ok, '', 'cta');
    const hs = p.locator('button.pk-hotspot', { hasText: 'Product: Blue Mug' }); const hb = await box(hs);
    C.check('phone: the hotspot is a real button of at least 32 px on each side', hb && hb.width >= 32 && hb.height >= 32, J(hb), 'hotspot');
    const hurl = await popup(p, () => hs.tap()).catch((e) => 'ERR ' + e.message.slice(0, 80)); C.check('phone: tapping the hotspot opens its link', /^https:\/\/example\.com\/mug/.test(hurl), hurl, 'hotspot');
    // end screen + replay by touch
    await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; v.currentTime = Math.max(0, v.duration - 0.3); return v.play(); });
    await L.waitFor(async () => (await p.locator('.pk-endscreen').count()) > 0, 9000);
    C.check('phone: the end screen shows its text, link and a Watch again button', (await p.locator('.pk-endscreen', { hasText: 'Thanks for watching' }).count()) === 1 && (await p.locator('.pk-endscreen a', { hasText: 'Claim your gift' }).count()) === 1 && (await p.locator('.pk-endscreen button', { hasText: 'Watch again' }).count()) === 1, '', 'end');
    C.check('phone: the end screen fits the screen (no overflow)', (await L.overflow(p)) <= 0, String(await L.overflow(p)), 'end');
    await p.locator('.pk-endscreen button', { hasText: 'Watch again' }).tap(); await L.wait(1300);
    const rs = await p.evaluate(() => { const v = document.querySelector('video'); return { t: v.currentTime, paused: v.paused }; });
    C.check('phone: tapping Watch again clears the end screen and plays from the start', (await p.locator('.pk-endscreen').count()) === 0 && rs.t < 2.6 && !rs.paused, J(rs), 'end');
    C.check('phone: no page error during the whole run', !p.errs.length, p.errs.join('|'), 'layout'); await ctx.close(); }

  { const { ctx, p } = await open(FORM); await play(p);
    const shown = await L.waitFor(async () => (await p.locator('form.pk-cueform').count()) > 0, 8000); const paused = await p.evaluate(() => document.querySelector('video').paused);
    C.check('phone: the timed form opens at its cue and pauses the video', !!shown && paused, `${shown} ${paused}`, 'form');
    const fb = await box(p.locator('form.pk-cueform')); C.check('phone: the timed form fits the screen width', fb && fb.x >= 0 && fb.x + fb.width <= 391, J(fb), 'form');
    const mail = `phone.${L.RUN}@example.org`; await p.locator('form.pk-cueform input[name=email]').tap(); await p.locator('form.pk-cueform input[name=email]').fill(mail);
    await p.locator('form.pk-cueform button[type=submit]').tap(); await L.wait(1500);
    // the first lead POST of a cold dev server compiles the route (seconds): poll for the stored lead instead of one fixed wait
    const lead = await L.waitFor(async () => (await L.state()).leads.find((l) => l.page_id === FORM && Object.values(l.data).includes(mail)), 30000);
    C.check('phone: sending the timed form stores a lead with the typed e-mail', !!lead && /Video form: Get the free guide/.test(J(lead.data)), J(lead), 'form');
    C.check('phone: no page error in the form run', !p.errs.length, p.errs.join('|'), 'form'); await ctx.close(); }

  await browser.close(); process.exit(C.save() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
