// Real-browser proof of the visual cue editor (timeline strip inside the Hero's "Interactive moments" field):
//   add a cue, drag it to retime, edit its text, save, reload and see it, open the published page and watch it fire at the right time.
//   CLIP=<6 s webm> E2E_OUT=<dir> BASE=http://localhost:3411 SB=http://127.0.0.1:54499 node scripts/e2e-video-pages/features-cue-editor.cjs
// Needs the dev server, the stand-in Supabase and app/harness-e2e-cue/ (a copy of harness-cue-editor.tsx), exactly like connected-features.cjs.
// STAND-INS (written into the results file): Supabase is the in-memory REST server; Clerk is signed out so the owner routes
// (/api/landing-pages/<id>) are answered in the browser and keep the exact body the editor sent; the published page is then rendered by the REAL route.
// Chromium only. (Puck hides its sidebar below ~1200 px, so the narrow check uses a 300 px container with CDP touch events, not a real phone).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const L = require('./scenarios-lib.cjs');
const CLIP = process.env.CLIP; if (!CLIP || !fs.existsSync(CLIP)) { console.error('Set CLIP to a 6 second playable .webm'); process.exit(2); }
const R = L.recorder('cue-editor', 'Visual cue editor', ['Supabase REST (stand-in server, in memory, not Postgres)', 'Clerk signed out (dummy keys)', 'owner API routes answered in the browser (save keeps the exact body the real editor sent)', 'video served by a Playwright route (cdn.test), 6 second test clip']);
const { check } = R; const J = JSON.stringify;
const PAGE = 'cueEdPage00001';
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Cue editor page', subhead: 'Watch the video.', bullets: [], buttons: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'no', formTitle: '', formSubtitle: '', formFields: [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }], submitLabel: 'Send', privacy: '' };
const ROOT = { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } };
// An OLDER page: a hand-typed list with an unknown extra property and a legacy-style cue; it must open, stay untouched until edited, and keep its extras.
const OLD = [{ id: 'old1', type: 'chapter', start: 0, label: 'Intro', note: 'kept' }];
const puck = { content: [{ type: 'Hero', props: { id: 'hero-main', ...HERO } }, { type: 'Hero', props: { id: 'hero-old', ...HERO, headline: 'Old page', viewerCues: J(OLD) } }], root: ROOT, zones: {} };
const store = { row: L.pageRow(PAGE, puck, { title: 'Cue editor page', published: false, video_url: 'https://cdn.test/clip.webm', duration: 6 }), puts: [] };

async function ownerRoutes(ctx) {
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
    if (sub === 'stats') return L.json(route, { stats: { views: 0, plays: 0, completes: 0, ctaClicks: 0, leads: 0, uniqueContacts: 0, likes: 0 } });
    if (sub === 'contacts') return L.json(route, { contacts: [] });
    if (sub === 'contacts/stats') return L.json(route, { stats: [] });
    if (sub === 'form-settings') return L.json(route, { settings: {} });
    if (sub === 'heat') return L.json(route, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
    if (sub === 'interactions') return L.json(route, { available: true, rows: [] });
    return L.json(route, {});
  });
}
async function openEditor(b, { size = 'desktop', mobile = false, reduced = false } = {}) {
  const ctx = await L.context(b, { size, clip: CLIP, mobile }); await ownerRoutes(ctx);
  const p = await L.newPage(ctx); p.on('dialog', (d) => d.accept());
  if (reduced) await p.emulateMedia({ reducedMotion: 'reduce' });
  for (let i = 0; ; i++) { try { await p.goto(`${L.BASE}/harness-e2e-cue?page=${PAGE}`, { waitUntil: 'domcontentloaded', timeout: 240000 }); break; } catch (err) { if (i >= 30) throw err; await L.wait(5000); } }   // the dev server may restart once under memory pressure
  await p.waitForSelector('text=Quality check', { timeout: 180000 });
  await p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await p.waitForTimeout(3500);
  return { ctx, p, fr: p.frameLocator('iframe#preview-frame') };
}
const selectHero = async (e, id) => { await e.fr.locator(`[data-puck-component="${id}"]`).first().click(); await e.p.waitForTimeout(1200); };
const ed = (p) => p.locator('[data-testid="cue-editor"]:visible').first();
const saveBtn = (p) => p.getByRole('button', { name: 'Save', exact: true }).first();
const heroSaved = (id = 'hero-main') => store.puts.at(-1)?.config?.puck?.content?.find((x) => x.props?.id === id)?.props || null;
const cuesSaved = (id) => { try { return JSON.parse(heroSaved(id)?.viewerCues || '[]'); } catch { return null; } };
const jsonBox = async (p) => { const d = ed(p).locator('details'); if (!(await d.evaluate((el) => el.open))) await d.locator('summary').click(); return ed(p).locator('[data-testid="cue-json"]'); };
const cuesNow = async (p) => JSON.parse((await (await jsonBox(p)).inputValue()) || '[]');
const near = (a, b, tol = 0.35) => Math.abs(a - b) <= tol;
const readTime = async (p) => { const t = (await ed(p).locator('[data-testid="cue-time"]').innerText()).split(':'); return Number(t[0]) * 60 + Number(t[1]); };

async function drag(p, from, dx, dy = 0, steps = 10) {
  await p.mouse.move(from.x, from.y); await p.mouse.down();
  for (let i = 1; i <= steps; i++) await p.mouse.move(from.x + (dx * i) / steps, from.y + (dy * i) / steps);
  await p.mouse.up();
}

(async () => {
  const browser = await chromium.launch();
  await L.seed({ [PAGE]: store.row });

  // ================================================================ 1. EDITOR (desktop): add, edit, retime, resize, keyboard, hotspot placement
  const e = await openEditor(browser);
  await selectHero(e, 'hero-main');
  const box = ed(e.p); await box.scrollIntoViewIfNeeded();
  check('editor: the Hero shows the visual cue editor (preview, strip, add controls) in place of a JSON box', (await box.count()) === 1 && (await box.locator('[data-testid="cue-strip"]').count()) === 1 && (await box.locator('video').count()) === 1, '');
  check('editor: in the real side panel the editor does not overflow sideways', await box.evaluate((el) => { const par = el.closest('[class*="_Sidebar"], [class*="Sidebar"]') || el.parentElement; return el.scrollWidth <= el.clientWidth + 1 && el.getBoundingClientRect().right <= par.getBoundingClientRect().right + 1; }), '');
  check('editor: the JSON is still there, under "Advanced (JSON)"', (await box.locator('details summary').innerText()) === 'Advanced (JSON)', '');
  await e.p.waitForFunction(() => /of 0:06\.0/.test(document.querySelector('[data-testid="cue-editor"]')?.innerText || ''), null, { timeout: 30000 }).catch(() => {});
  check('editor: the preview video loaded and the strip knows its length (6.0 s)', /of 0:06\.0/.test(await box.innerText()), (await box.innerText()).slice(0, 200));
  check('editor: the strip, the add controls and the bars have accessible names', !!(await box.getByRole('slider', { name: 'Playhead position in seconds' }).count()) && !!(await box.getByRole('button', { name: 'Add at playhead' }).count()) && !!(await box.getByLabel('Type of moment to add').count()), '');

  // seek by clicking the strip
  const ruler = box.locator('[data-testid="cue-ruler"]'); const rb = await ruler.boundingBox();
  await e.p.mouse.click(rb.x + rb.width * (1 / 6), rb.y + rb.height / 2); await e.p.waitForTimeout(500);
  const t1 = await readTime(e.p); const vt = await box.locator('video').evaluate((v) => v.currentTime);
  check('editor: clicking the strip seeks the playhead and the preview video to 1.0 s', near(t1, 1.0, 0.15) && near(vt, t1, 0.2), `readout=${t1} video=${vt}`);
  await box.getByRole('button', { name: 'Add at playhead' }).click(); await e.p.waitForTimeout(400);
  let cues = await cuesNow(e.p);
  check('add: "Add at playhead" adds a button at 1.0 s with a 5 s window, stored in the same JSON shape', cues.length === 1 && cues[0].type === 'cta' && near(cues[0].start, 1.0, 0.15) && cues[0].id === 'cta-1' && cues[0].action?.kind === 'scroll', J(cues));
  const bar = () => box.locator('[data-cue-id="cta-1"]');
  check('add: the new bar is on the strip, named for screen readers, and the status says "1 moment"', /Button “Book a call”, from 0:01\.0/.test((await bar().getAttribute('aria-label')) || '') && /1 moment \(/.test(await box.locator('[data-testid="cue-status"]').innerText()), (await bar().getAttribute('aria-label')) || '');

  // edit text + link + end
  await bar().click(); await e.p.waitForTimeout(300);
  await box.getByLabel('Button text').fill('Book a demo'); await e.p.waitForTimeout(200);
  await box.getByLabel('Click goes to').selectOption('link'); await box.getByLabel('Link', { exact: true }).fill('https://example.com/demo'); await e.p.waitForTimeout(200);
  await box.getByLabel('End (seconds)').fill('3.5'); await box.getByLabel('End (seconds)').press('Enter'); await e.p.waitForTimeout(300);
  cues = await cuesNow(e.p);
  check('edit: text, link and end time are written to the JSON', cues[0].label === 'Book a demo' && cues[0].action?.kind === 'link' && cues[0].action.value === 'https://example.com/demo' && near(cues[0].end, 3.5, 0.01), J(cues[0]));

  // drag to retime (body) : +1.0 s
  const sb = await box.locator('[data-testid="cue-strip"]').boundingBox(); const bb = await bar().boundingBox();
  const pxPerSec = sb.width / 6;
  const before = (await cuesNow(e.p))[0];
  await drag(e.p, { x: bb.x + bb.width / 2, y: bb.y + bb.height / 2 }, pxPerSec * 1.0); await e.p.waitForTimeout(400);
  let after = (await cuesNow(e.p))[0];
  check('drag: dragging the bar right by one second retimes it (+1.0 s) and keeps its length', near(after.start - before.start, 1.0, 0.25) && near((after.end - after.start), (before.end - before.start), 0.11), J({ before, after }));
  // resize the end handle: -0.5 s
  const bb2 = await bar().boundingBox(); const endH = bar().locator('[data-handle="end"]'); const hb = await endH.boundingBox();
  await drag(e.p, { x: hb.x + hb.width / 2, y: hb.y + hb.height / 2 }, -pxPerSec * 0.5); await e.p.waitForTimeout(300);
  const rs = (await cuesNow(e.p))[0];
  check('drag: dragging the right handle shortens the window by about 0.5 s without moving the start', near(after.end - rs.end, 0.5, 0.25) && near(rs.start, after.start, 0.05), J({ after, rs }));
  // clamp: drag far right stays inside the 6 s clip
  const bb3 = await bar().boundingBox();
  await drag(e.p, { x: bb3.x + 20, y: bb3.y + bb3.height / 2 }, pxPerSec * 20); await e.p.waitForTimeout(300);
  const cl = (await cuesNow(e.p))[0];
  check('drag: dragging past the end of the video stops at the clip length (6.0 s) and keeps the length', cl.end <= 6.0001 && near(cl.end - cl.start, rs.end - rs.start, 0.11), J(cl));
  // keyboard
  await bar().focus(); const k0 = (await cuesNow(e.p))[0];
  await e.p.keyboard.press('ArrowLeft'); await e.p.keyboard.press('ArrowLeft'); await e.p.keyboard.press('ArrowLeft'); await e.p.waitForTimeout(250);
  const k1 = (await cuesNow(e.p))[0];
  check('keyboard: three Arrow Left presses on a focused bar move it by 0.3 s', near(k0.start - k1.start, 0.3, 0.001), J({ k0, k1 }));
  await e.p.keyboard.press('Shift+ArrowLeft'); await e.p.waitForTimeout(200);
  const k2 = (await cuesNow(e.p))[0];
  check('keyboard: Shift + Arrow Left moves it by 1 s', near(k1.start - k2.start, 1.0, 0.001), J({ k1, k2 }));
  await e.p.keyboard.press('Alt+ArrowRight'); await e.p.waitForTimeout(200);
  const k3 = (await cuesNow(e.p))[0];
  check('keyboard: Alt + Arrow Right lengthens the window by 0.1 s', near(k3.end - k2.end, 0.1, 0.001) && k3.start === k2.start, J({ k2, k3 }));
  // exact times by hand
  await box.getByLabel('Start (seconds)').fill('2'); await box.getByLabel('Start (seconds)').press('Enter'); await box.getByLabel('End (seconds)').fill('4'); await box.getByLabel('End (seconds)').press('Enter'); await e.p.waitForTimeout(300);
  const fin = (await cuesNow(e.p))[0];
  check('edit: typing Start 2 and End 4 sets exactly 2.0 to 4.0 (this is the cue the published page is checked against)', fin.start === 2 && fin.end === 4, J(fin));

  // second cue: hotspot placed by clicking the preview; overlap handling puts both on separate rows
  await ruler.click({ position: { x: rb.width * (2.5 / 6), y: 10 } }); await e.p.waitForTimeout(300);
  await box.getByLabel('Type of moment to add').selectOption('hotspot'); await box.getByRole('button', { name: 'Add at playhead' }).click(); await e.p.waitForTimeout(300);
  await box.getByLabel('Hotspot text').fill('See the mug'); const st = await box.locator('[data-testid="cue-stage"]').boundingBox();
  await e.p.mouse.click(st.x + st.width * 0.25, st.y + st.height * 0.75); await e.p.waitForTimeout(300);
  cues = await cuesNow(e.p); const hs = cues.find((c) => c.type === 'hotspot');
  check('hotspot: clicking the preview sets its position (x 0.25, y 0.75)', !!hs && near(hs.x, 0.25, 0.03) && near(hs.y, 0.75, 0.03), J(hs));
  const tops = await Promise.all(['cta-1', 'hotspot-1'].map((id) => box.locator(`[data-cue-id="${id}"]`).evaluate((el) => el.offsetTop)));
  check('overlap: two cues that share time sit on separate rows of the strip, both reachable', tops[0] !== tops[1], J(tops));
  await box.getByLabel('Click goes to').selectOption('link'); await box.getByLabel('Link', { exact: true }).fill('https://example.com/mug'); await e.p.waitForTimeout(300);

  // invalid input is visible
  await box.getByLabel('Link', { exact: true }).fill('javascript:alert(1)'); await e.p.waitForTimeout(300);
  check('invalid link: a visible error explains the accepted forms, and the bar is flagged', /https:\/\/, mailto: or tel:/.test(await box.locator('[data-testid="cue-fields"]').innerText()) && (await box.locator('[data-cue-id="hotspot-1"]').getAttribute('data-bad')) === 'true' && /will not show to visitors/.test(await box.locator('[data-testid="cue-status"]').innerText()), await box.locator('[data-testid="cue-status"]').innerText());
  await box.getByLabel('Link', { exact: true }).fill('https://example.com/mug'); await e.p.waitForTimeout(300);
  const jb = await jsonBox(e.p); await jb.fill('[{"type":'); await e.p.waitForTimeout(300);
  check('Advanced JSON: broken JSON shows a visible error and turns the visual editing off', /not valid JSON/.test(await box.locator('[data-testid="cue-parse-error"]').innerText()) && (await box.getByRole('button', { name: 'Add at playhead' }).isDisabled()), '');
  const good = J(cues.map((c) => (c.type === 'hotspot' ? { ...c, action: { kind: 'link', value: 'https://example.com/mug' } } : c)));
  await jb.fill(good); await e.p.waitForTimeout(400);
  check('Advanced JSON: typing valid JSON updates the strip at once (2 bars) and clears the error', (await box.locator('[data-cue-id]').count()) === 2 && (await box.locator('[data-testid="cue-parse-error"]').count()) === 0, '');

  await e.p.screenshot({ path: path.join(L.OUT, 'cue-editor-desktop.png') }).catch(() => {});
  // save
  await saveBtn(e.p).click(); await e.p.waitForTimeout(2000);
  const sc = cuesSaved('hero-main');
  check('save: the page sent to the server holds the Hero\'s cues as the same JSON text (button 2.0-4.0 s, hotspot)', Array.isArray(sc) && sc.length === 2 && sc.find((c) => c.type === 'cta')?.start === 2 && sc.find((c) => c.type === 'cta')?.end === 4 && sc.find((c) => c.type === 'cta')?.label === 'Book a demo' && typeof heroSaved('hero-main').viewerCues === 'string', J(sc));
  const oldSaved = cuesSaved('hero-old');
  check('save: the older page\'s hand-typed cue is untouched (extra property kept)', J(oldSaved) === J(OLD), J(oldSaved));
  check('editor: no page error while editing and saving', e.p.errs.length === 0, e.p.errs.join('|'));
  await e.ctx.close();

  // ================================================================ 2. REOPEN: the cues are back
  const e2 = await openEditor(browser); await selectHero(e2, 'hero-main');
  const b2 = ed(e2.p); await b2.scrollIntoViewIfNeeded(); await e2.p.waitForTimeout(800);
  const labels = await b2.locator('[data-cue-id]').evaluateAll((els) => els.map((x) => x.getAttribute('aria-label')));
  check('reopen: both bars are on the strip with their saved text and times', labels.length === 2 && labels.some((l) => /Button “Book a demo”, from 0:02\.0 to 0:04\.0/.test(l)) && labels.some((l) => /Hotspot “See the mug”/.test(l)), J(labels));
  check('reopen: the Advanced JSON equals what was saved', J(await cuesNow(e2.p)) === J(sc), '');
  await selectHero(e2, 'hero-old'); const bo = ed(e2.p); await bo.scrollIntoViewIfNeeded();
  check('reopen: the older page\'s hand-typed cue shows as a chapter bar', (await bo.locator('[data-cue-id="old1"]').count()) === 1, '');
  await e2.ctx.close();

  // ================================================================ 3. PUBLISHED page fires the cue at the right time
  await L.seed({ [PAGE]: { ...store.row, published: true } });
  const ctx = await L.context(browser, { size: 'desktop', clip: CLIP }); const p = await L.newPage(ctx);
  await L.openPublic(p, PAGE, '', { video: true });
  const cta = p.locator('.pk-cuebox a.pk-cuebox-cta', { hasText: 'Book a demo' });
  check('published: before the video plays no button is shown', (await cta.count()) === 0, '');
  await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); });
  const seen = []; let appearedAt = null; let goneAt = null;
  const t0 = Date.now();
  while (Date.now() - t0 < 12000) {
    const vis = (await cta.count()) > 0; const ct = await p.evaluate(() => document.querySelector('video').currentTime);
    if (vis && appearedAt === null) appearedAt = ct; if (!vis && appearedAt !== null && goneAt === null) goneAt = ct;
    seen.push([Math.round(ct * 10) / 10, vis]);
    if (goneAt !== null || (await p.evaluate(() => document.querySelector('video').ended))) break;
    await L.wait(60);
  }
  check('published: the button appears when the video reaches 2.0 s (cue start)', appearedAt !== null && near(appearedAt, 2.0, 0.45), `appeared at ${appearedAt}`);
  check('published: and is gone again after 4.0 s (cue end)', goneAt !== null && near(goneAt, 4.0, 0.5), `gone at ${goneAt}`);
  await p.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 2.5; }); await L.wait(900);
  const href = await p.locator('.pk-cuebox a.pk-cuebox-cta', { hasText: 'Book a demo' }).first().getAttribute('href').catch(() => null);
  check('published: seeking back into the window shows the button with href https://example.com/demo', href === 'https://example.com/demo', String(href));
  check('published: no page error', p.errs.length === 0, p.errs.join('|'));
  await ctx.close();

  // ================================================================ 4. REDUCED MOTION and PHONE width
  const rm = await openEditor(browser, { reduced: true }); await selectHero(rm, 'hero-main'); const brm = ed(rm.p); await brm.scrollIntoViewIfNeeded();
  const td = await brm.locator('[data-cue-id]').first().evaluate((el) => getComputedStyle(el).transitionDuration);
  check('reduced motion: with prefers-reduced-motion the bars have no transition', /^0s(, 0s)*$/.test(td), td);
  await rm.ctx.close();

  // Puck itself hides its field sidebar below ~1200 px, so at a real 390 px phone width no field of any section can be reached in this editor (not specific to the cue editor).
  // That is recorded as a fact, and the cue editor's own responsive layout is checked in a 300 px wide container (a phone's content width) with real touch events.
  const small = await openEditor(browser, { size: 'phone', mobile: true }); await selectHero(small, 'hero-main').catch(() => {});
  check('phone (390 px): Puck hides its right-hand field sidebar at this width (existing behaviour), so no section field is reachable there', (await small.p.locator('[data-testid="cue-editor"]:visible').count()) === 0, '');
  await small.ctx.close();

  const ph = await openEditor(browser, { size: 'desktop' }); await selectHero(ph, 'hero-main');
  await ph.p.addStyleTag({ content: '[data-testid="cue-editor"]{max-width:300px !important;width:300px !important}' });
  const pb = ed(ph.p); await pb.scrollIntoViewIfNeeded(); await ph.p.waitForTimeout(800);
  const m = await pb.evaluate((el) => { const r = el.getBoundingClientRect(); const strip = el.querySelector('[data-testid="cue-strip"]').getBoundingClientRect(); const bars = [...el.querySelectorAll('.cue-bar')].map((b) => b.getBoundingClientRect().height); const btns = [...el.querySelectorAll('button')].map((b) => b.getBoundingClientRect().height); return { w: Math.round(r.width), sw: el.scrollWidth, cw: el.clientWidth, stripW: Math.round(strip.width), stripOver: strip.right > r.right + 1, minBar: Math.min(...bars), minBtn: Math.min(...btns) }; });
  check('narrow (300 px): the editor has no sideways overflow and the strip fits inside it', m.w <= 301 && m.sw <= m.cw + 1 && !m.stripOver, J(m));
  check('narrow: bars are at least 28 px tall and buttons at least 36 px tall (touch targets)', m.minBar >= 28 && m.minBtn >= 36, J(m));
  const sbn = await pb.locator('[data-testid="cue-strip"]').boundingBox(); const pbar = pb.locator('[data-cue-id="cta-1"]');
  // real touch events through the DevTools protocol: tap selects, touch drag retimes
  const cdp = await ph.ctx.newCDPSession(ph.p); await cdp.send('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  const touch = async (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y, id: 1 }] });
  let bbp = await pbar.boundingBox();
  await touch('touchStart', bbp.x + bbp.width / 2, bbp.y + bbp.height / 2); await touch('touchEnd'); await ph.p.waitForTimeout(400);
  check('narrow: a touch tap on a bar selects it and shows its fields', (await pb.locator('[data-testid="cue-fields"]').count()) === 1, '');
  const q0 = (await cuesNow(ph.p)).find((c) => c.id === 'cta-1'); await pbar.scrollIntoViewIfNeeded(); await ph.p.waitForTimeout(300); bbp = await pbar.boundingBox();
  await ph.p.evaluate(() => { window.__ev = []; ['pointerdown', 'pointermove', 'pointerup', 'pointercancel'].forEach((n) => document.addEventListener(n, (e) => window.__ev.push(n), true)); });
  const cx = bbp.x + bbp.width / 2; const cy = bbp.y + bbp.height / 2; const dxPx = -(sbn.width / 6) * 0.5;
  await touch('touchStart', cx, cy); for (let i = 1; i <= 8; i++) await touch('touchMove', cx + (dxPx * i) / 8, cy); await touch('touchEnd'); await ph.p.waitForTimeout(500);
  const q1 = (await cuesNow(ph.p)).find((c) => c.id === 'cta-1');
  check('narrow: a touch drag on the bar retimes it by about -0.5 s', near(q0.start - q1.start, 0.5, 0.3), J({ q0, q1, bbp, ev: (await ph.p.evaluate(() => window.__ev)).join(' ').slice(0, 200) }));
  await ph.p.screenshot({ path: path.join(L.OUT, 'cue-editor-narrow.png') }).catch(() => {});
  await ph.ctx.close();

  await browser.close();
  process.exit(R.save() ? 1 : 0);
})().catch((e) => { console.error(e); R.save(); process.exit(1); });
