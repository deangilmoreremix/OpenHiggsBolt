// Connected features, proved end to end in a real browser: editor control -> Save -> reopen the editor -> published page (/p/<id>) -> phone.
//   VP-062 interactive transcript (paste or upload WebVTT; clickable, highlighted, keyboard)
//   VP-127 lazy video loading (the video request does not fire until the video is near the screen) + speed and quality choices (VP-068)
//   "Form and scoring" questions on the public form, stored under the keys scoring reads
//   CLIP=<webm> E2E_OUT=docs/video-pages/browser-results node scripts/e2e-video-pages/connected-features.cjs
// STAND-INS (also written into the results file): Supabase is the in-memory REST server (not Postgres); Clerk is signed out, so the OWNER routes
// (/api/landing-pages/<id> read and save, /leads, ...) are answered inside the browser: the save keeps the exact body the real editor sent, and the
// published page is then read from the stand-in database by the REAL route (real sanitizeConfig, real public render, real lead route).
// Chromium only; "phone" is touch emulation at 390 px, not a real phone or Safari.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const L = require('./scenarios-lib.cjs');
const CLIP = process.env.CLIP; if (!CLIP || !fs.existsSync(CLIP)) { console.error('Set CLIP to a playable .webm'); process.exit(2); }
const R = L.recorder('connected-features', 'Connected features (VP-062, VP-127/068, qualification questions)', ['Supabase REST (stand-in server, in memory, not Postgres)', 'Clerk signed out (dummy keys)', 'owner API routes answered in the browser (save keeps the exact body the real editor sent; leads read from the stand-in rows)', 'video served by a Playwright route (cdn.test), 6 second test clip', 'touch emulation in desktop Chromium, not a real phone or Safari']);
const { check } = R; const J = JSON.stringify;
const PAGE = 'connPage000001'; const PLAIN = 'connPlain00001';
const FAR = 'https://cdn.test/far.webm'; const FAR_POSTER = 'https://img.test/far-poster.svg';
const VTT_PASTED = 'WEBVTT\n\n00:00:00.000 --> 00:00:01.400\nPasted line one\n\n00:00:01.500 --> 00:00:02.900\nPasted line two';
const VTT_FILE = 'WEBVTT\n\n00:00:00.000 --> 00:00:01.400\nWelcome to the kitchen tour\n\n00:00:01.500 --> 00:00:02.900\nThis is the island\n\n00:00:03.000 --> 00:00:04.400\nHere are the <i>ovens</i>\n\n00:00:04.500 --> 00:00:05.900\nThanks for watching';
const VTT_PATH = path.join(require('node:os').tmpdir(), 'connected-kitchen.vtt'); fs.writeFileSync(VTT_PATH, VTT_FILE);

const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Connected features page', subhead: 'Watch the video.', bullets: [], buttons: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'yes', formTitle: 'Talk to us', formSubtitle: '', formFields: [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }], submitLabel: 'Send', privacy: '' };
const filler = Array.from({ length: 7 }, (_, i) => ({ type: 'TextBlock', props: { id: `TextBlock-c${i}`, eyebrow: '', title: `Section ${i + 1}`, text: 'Lorem ipsum dolor sit amet, consectetur adipiscing elit. '.repeat(90), align: 'center' } }));
const ROOT = { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } };
// An older page: none of the new settings exist on it (no transcript props at all).
const plainPuck = { content: [{ type: 'Hero', props: { id: 'hero-plain', ...HERO, headline: 'Plain older page' } }], root: ROOT, zones: {} };
const puck = { content: [{ type: 'Hero', props: { id: 'hero-main', ...HERO } }, ...filler, { type: 'Hero', props: { id: 'hero-far', ...HERO, headline: 'Far video section', showForm: 'no', slotVideo: FAR, slotImage: FAR_POSTER } }], root: ROOT, zones: {} };

// ------------------------------------------------------------------------------------------ owner stand-in (stateful: what the editor saves is what it reads back)
const store = { row: L.pageRow(PAGE, puck, { title: 'Connected page', published: false }), puts: [] };
async function ownerRoutes(ctx) {
  await ctx.route(/\/api\//, async (route) => {
    const req = route.request(); const u = new URL(req.url()); const pth = u.pathname;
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
    if (sub === 'leads') {
      const s = await L.state(); const data = s.leads.filter((l) => l.page_id === PAGE).sort((a, b) => (String(a.created_at) < String(b.created_at) ? 1 : -1));
      return L.json(route, { leads: data.map((l) => ({ id: l.id, contactId: null, who: 'Direct visit', kind: l.kind || 'lead-form', createdAt: l.created_at, answers: l.data || {}, attribution: l.attribution || null, repeatCount: 0 })) });
    }
    if (sub === 'stats') return L.json(route, { stats: { views: 0, plays: 0, completes: 0, ctaClicks: 0, leads: 0, uniqueContacts: 0, likes: 0 } });
    if (sub === 'contacts') return L.json(route, { contacts: [] });
    if (sub === 'contacts/stats') return L.json(route, { stats: [] });
    if (sub === 'form-settings') return L.json(route, { settings: {} });
    if (sub === 'heat') return L.json(route, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
    if (sub === 'interactions') return L.json(route, { available: true, rows: [] });
    return L.json(route, {});
  });
}
const status = (ta) => ta.locator('xpath=..').locator('[role=status]').first().innerText();
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const field = (p, start) => p.locator('[class*="_InputWrapper_"]:visible', { hasText: new RegExp('^\\s*' + esc(start)) }).first();

async function openEditor(b, size = 'desktop') {
  const ctx = await L.context(b, { size, clip: CLIP }); await ownerRoutes(ctx); const p = await L.newPage(ctx);
  p.on('dialog', (d) => d.accept());
  await p.goto(`${L.BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 240000 });
  await p.waitForSelector('text=Connected page', { timeout: 180000 }); await p.waitForTimeout(1500);
  await p.click('text=Connected page'); await p.waitForSelector('text=Quality check', { timeout: 180000 });
  await p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await p.waitForTimeout(3500);
  return { ctx, p, fr: p.frameLocator('iframe#preview-frame') };
}
const selectHero = async (e, id) => { await e.fr.locator(`[data-puck-component="${id}"]`).first().click(); await e.p.waitForTimeout(900); };
const saveBtn = (p) => p.getByRole('button', { name: 'Save', exact: true }).first();
const lastHero = (id = 'hero-main') => { const c = store.puts.at(-1)?.config?.puck?.content?.find((x) => x.props?.id === id); return c?.props || null; };

(async () => {
  const browser = await chromium.launch();
  await L.seed({ [PAGE]: store.row, [PLAIN]: L.pageRow(PLAIN, plainPuck, { title: 'Plain older page' }) });

  // ============================================================================================ 1. EDITOR: real controls
  const e1 = await openEditor(browser);
  await selectHero(e1, 'hero-main');
  const ta = e1.p.locator('textarea[placeholder^="WEBVTT"]:visible').first();
  await ta.scrollIntoViewIfNeeded();
  check('editor: the Hero has a Transcript field (paste or upload) next to the subtitles field', (await ta.count()) === 1 && (await ta.locator('xpath=..').locator('input[data-testid="transcript-upload"]').count()) === 1, '', 'VP-062');
  await ta.fill(VTT_PASTED); await e1.p.waitForTimeout(500);
  check('editor: pasting WebVTT reports how many lines were understood', /2 transcript lines found/.test(await status(ta).catch(() => '')), await status(ta).catch(() => ''), 'VP-062');
  let lines = await e1.fr.locator('.pk-transcript-line').allInnerTexts();
  check('editor: the preview shows the pasted transcript at once', lines.length === 2 && /Pasted line one/.test(lines[0]), J(lines), 'VP-062');
  await ta.locator('xpath=..').locator('input[type=file]').setInputFiles(VTT_PATH); await e1.p.waitForTimeout(900);
  check('editor: uploading a .vtt file replaces the text and reports 4 lines', (await ta.inputValue()) === VTT_FILE && /4 transcript lines found/.test(await status(ta).catch(() => '')), J([(await ta.inputValue()).length, VTT_FILE.length, (await ta.inputValue()).slice(0, 60)]), 'VP-062');
  lines = await e1.fr.locator('.pk-transcript-line').allInnerTexts();
  check('editor: the preview lists the 4 uploaded lines, markup removed', lines.length === 4 && /Here are the ovens/.test(lines[2]) && !/<i>/.test(lines[2]), J(lines), 'VP-062');
  // (Puck's editing overlay sits on top of every block, so the lines cannot be clicked inside the editor preview; seeking is proved on the published page below.)
  // playback options (VP-068): speed menu radio + quality choices
  await field(e1.p, 'Speed menu').locator('label:has-text("Yes")').first().click(); await e1.p.waitForTimeout(500);
  await field(e1.p, 'Quality choices').locator('textarea').first().fill('720p | https://cdn.test/clip-720.webm\n480p | https://cdn.test/clip-480.webm'); await e1.p.waitForTimeout(700);
  check('editor: the preview shows the Speed menu and a Quality menu (Original, 720p, 480p)', (await e1.fr.locator('.pk-vctl-speed select').count()) === 1 && (await e1.fr.locator('.pk-vctl-quality select option').allInnerTexts().then((a) => a.join('|'))) === 'Original|720p|480p', await e1.fr.locator('.pk-vctl').allInnerTexts().then(J).catch(() => ''), 'VP-068');
  await e1.p.screenshot({ path: path.join(L.OUT, 'connected-editor-desktop.png') }).catch(() => {});
  // the editor in the phone-size preview
  const small = e1.p.locator('button[title="Switch to Small viewport"]:visible, button[aria-label="Switch to Small viewport"]:visible').first();
  if (await small.count()) { await small.click().catch(() => {}); await e1.p.waitForTimeout(1500); const w = await e1.fr.locator('.pk-transcript').first().evaluate((el) => ({ w: el.getBoundingClientRect().width, vw: window.innerWidth, sw: document.documentElement.scrollWidth })).catch(() => null); check('editor: in the Small (phone) preview the transcript fits the screen', !!w && w.w <= w.vw && w.sw <= w.vw + 1, J(w), 'VP-062'); }
  // Leads tab: Form and scoring (questions + a scoring rule), then ONE save
  await e1.p.locator('button', { hasText: 'Leads' }).first().click(); await e1.p.waitForSelector('section[aria-label="Form and scoring"]', { timeout: 30000 }); await e1.p.waitForTimeout(800);
  const panel = e1.p.locator('section[aria-label="Form and scoring"]'); await panel.scrollIntoViewIfNeeded();
  await panel.locator('[aria-label="Qualification questions"] button', { hasText: 'Budget' }).click();
  await panel.locator('[aria-label="Qualification questions"] button', { hasText: 'When do you want to start?' }).click();
  await panel.locator('button', { hasText: 'Add a scoring rule' }).click();
  await panel.locator('select[aria-label="Rule 1 question"]').selectOption('timeframe'); await panel.locator('input[aria-label="Rule 1 value"]').fill('asap'); await panel.locator('input[aria-label="Rule 1 points"]').fill('30'); await panel.locator('input[aria-label="Rule 1 reason"]').fill('Wants to start now');
  await panel.locator('button', { hasText: 'Add a scoring rule' }).click();
  await panel.locator('select[aria-label="Rule 2 question"]').selectOption('budget'); await panel.locator('input[aria-label="Rule 2 value"]').fill('5k-20k'); await panel.locator('input[aria-label="Rule 2 points"]').fill('25'); await panel.locator('input[aria-label="Rule 2 reason"]').fill('Budget fits our packages');
  await e1.p.locator('button', { hasText: /^\s*Design\s*$/ }).first().click().catch(() => {});
  await saveBtn(e1.p).click(); await e1.p.waitForTimeout(2000);
  const h = lastHero(); const q = store.puts.at(-1)?.config?.qualification;
  check('save: the page sent to the server holds the transcript text, speed option and quality choices in the Hero', !!h && h.viewerTranscript === VTT_FILE && h.viewerExtras === 'yes' && /720p \| https:\/\/cdn\.test\/clip-720\.webm/.test(h.viewerQualities || '') && h.viewerTranscriptShow !== 'no', J(h && { t: String(h.viewerTranscript).slice(0, 30), e: h.viewerExtras, q: h.viewerQualities }), 'save');
  check('save: and the qualification questions and scoring rules', !!q && q.fields?.map((f) => f.key).join() === 'budget,timeframe' && q.rules?.length === 2, J(q).slice(0, 300), 'save');
  check('editor: no page error while editing and saving', e1.p.errs.length === 0, e1.p.errs.join('|'), 'editor');
  await e1.ctx.close();

  // ============================================================================================ 2. REOPEN the editor (new browser context): everything is back
  const e2 = await openEditor(browser);
  await selectHero(e2, 'hero-main');
  const ta2 = e2.p.locator('textarea[placeholder^="WEBVTT"]:visible').first(); await ta2.scrollIntoViewIfNeeded();
  check('reopen: the transcript field holds the saved WebVTT', (await ta2.inputValue()) === VTT_FILE, (await ta2.inputValue()).slice(0, 60), 'VP-062');
  check('reopen: the preview lists the 4 transcript lines', (await e2.fr.locator('.pk-transcript-line').count()) === 4, '', 'VP-062');
  check('reopen: the quality choices and speed menu are back', (await e2.fr.locator('.pk-vctl-quality select option').count()) === 3 && (await e2.fr.locator('.pk-vctl-speed select').count()) === 1, '', 'VP-068');
  await e2.p.locator('button', { hasText: 'Leads' }).first().click(); await e2.p.waitForSelector('section[aria-label="Form and scoring"]', { timeout: 30000 }); await e2.p.waitForTimeout(800);
  const p2 = e2.p.locator('section[aria-label="Form and scoring"]');
  check('reopen: the Form and scoring panel still lists Budget and "When do you want to start?" with 2 rules', (await p2.locator('input[aria-label^="Label for field"]').evaluateAll((els) => els.map((x) => x.value).join('|'))) === 'Budget|When do you want to start?' && (await p2.locator('input[aria-label$=" reason"]').count()) === 2, '', 'qualification');
  await e2.ctx.close();

  // ============================================================================================ 3. PUBLISH (stand-in database row = what the editor saved, published) and open the REAL public page
  const saved = store.row; await L.seed({ [PAGE]: { ...saved, published: true } });
  const htmlOf = async (id) => (await fetch(`${L.BASE}/p/${id}`)).text();
  const raw = await htmlOf(PAGE);
  check('published: the server HTML already holds the transcript lines (no JS needed to read them)', /Welcome to the kitchen tour/.test(raw) && /Thanks for watching/.test(raw) && /aria-label="Transcript"/.test(raw), '', 'VP-062');
  check('published: the owner\'s scoring rules and reasons are NOT in the page HTML or its data', !/Wants to start now|Budget fits our packages/.test(raw), 'rule text found in the HTML', 'qualification');
  check('published: the qualification questions ARE in the page data (they are asked to visitors)', /When do you want to start\?/.test(raw) && /under-1k/.test(raw), '', 'qualification');
  check('published: the first video is preload=metadata, the far one preload=none with a poster in the server HTML', /<video[^>]*preload="metadata"/.test(raw) && /<video[^>]*preload="none"[^>]*poster="https:\/\/img\.test\/far-poster\.svg"|<video[^>]*poster="https:\/\/img\.test\/far-poster\.svg"[^>]*preload="none"/.test(raw), (raw.match(/<video[^>]*>/g) || []).join(' ').slice(0, 500), 'VP-127');

  async function visit(size, mobile) {
    const ctx = await L.context(browser, { size, clip: CLIP, mobile }); const p = await L.newPage(ctx);
    p.vreq = []; p.on('request', (r) => { if (/cdn\.test\//.test(r.url())) p.vreq.push({ url: r.url(), t: Date.now() }); });
    await L.openPublic(p, PAGE, '', { video: true });
    return { ctx, p };
  }
  const reqs = (p, re) => p.vreq.filter((r) => re.test(r.url)).length;
  const play = async (p) => { await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }); await p.waitForFunction(() => document.querySelector('video').currentTime > 0.2, null, { timeout: 15000 }); };

  for (const [label, size, mobile] of [['desktop', 'desktop', false], ['phone', 'phone', true]]) {
    const tag = label; const { ctx, p } = await visit(size, mobile);
    const tap = async (loc) => (mobile ? loc.tap() : loc.click());
    // ---------- VP-127: lazy loading measured on the network
    const far = p.locator('video').nth(1);
    const info = await far.evaluate((v) => ({ preload: v.getAttribute('preload'), poster: v.getAttribute('poster'), top: v.getBoundingClientRect().top + scrollY, vh: innerHeight }));
    check(`${tag}: the first video requests its file at load`, reqs(p, /clip\.webm/) >= 1, J(p.vreq.map((r) => r.url)), 'VP-127');
    check(`${tag}: the far video has preload=none and its poster, and has requested nothing`, info.preload === 'none' && info.poster === FAR_POSTER && reqs(p, /far\.webm/) === 0 && info.top > info.vh * 1.5, J({ ...info, farReq: reqs(p, /far\.webm/) }), 'VP-127');
    await p.evaluate((y) => window.scrollTo(0, y), Math.max(0, info.top - info.vh - 700)); await L.wait(1500);
    check(`${tag}: scrolled to 700 px short of the far video: still no request for it`, reqs(p, /far\.webm/) === 0 && (await far.getAttribute('preload')) === 'none', `req=${reqs(p, /far\.webm/)}`, 'VP-127');
    await p.evaluate((y) => window.scrollTo(0, y), Math.max(0, info.top - info.vh + 120)); 
    const fired = await L.waitFor(async () => reqs(p, /far\.webm/) > 0, 10000);
    check(`${tag}: once it is near the screen the request fires and preload becomes metadata`, !!fired && (await far.getAttribute('preload')) === 'metadata', `req=${reqs(p, /far\.webm/)} preload=${await far.getAttribute('preload')}`, 'VP-127');
    await p.evaluate(() => window.scrollTo(0, 0)); await L.wait(600);

    // ---------- VP-062: transcript on the published page
    const items = p.locator('.pk-transcript-line');
    check(`${tag}: the published player shows the 4-line transcript`, (await items.count()) === 4 && /Welcome to the kitchen tour/.test(await items.nth(0).innerText()) && !(await p.locator('.pk-transcript').innerHTML()).includes('<i>'), '', 'VP-062');
    const tb = await p.locator('.pk-transcript').boundingBox(); const vb = await p.locator('video').first().boundingBox();
    check(`${tag}: the transcript is as wide as the video and fits the screen (no sideways scroll)`, !!tb && Math.abs(tb.width - vb.width) < 40 && tb.x >= 0 && tb.x + tb.width <= (mobile ? 391 : 1501) && (await L.overflow(p)) <= 0, J({ tb, vb, ov: await L.overflow(p) }), 'VP-062');
    const lb = await items.nth(1).boundingBox(); check(`${tag}: each line is a comfortable target (>= 44 px tall)`, lb && lb.height >= 44 - 1, J(lb), 'VP-062');
    await play(p);
    const sel = await L.waitFor(async () => (await items.nth(0).getAttribute('aria-current')) === 'true', 6000);
    check(`${tag}: while the video plays, the spoken line is highlighted (aria-current)`, !!sel, '', 'VP-062');
    await tap(items.nth(2)); await L.wait(900);
    const t3 = await p.evaluate(() => document.querySelector('video').currentTime);
    check(`${tag}: ${mobile ? 'tapping' : 'clicking'} the 3rd line seeks the video to 3.0 s and the highlight follows`, t3 >= 2.8 && t3 < 5 && (await items.nth(2).getAttribute('aria-current')) === 'true', `t=${t3}`, 'VP-062');
    await p.evaluate(() => document.querySelector('video').pause());
    if (!mobile) {
      await items.nth(2).focus(); await p.keyboard.press('ArrowDown'); await L.wait(200);
      const focusedIdx = await p.evaluate(() => [...document.querySelectorAll('.pk-transcript-line')].indexOf(document.activeElement));
      await p.keyboard.press('Enter'); await L.wait(900);
      const t4 = await p.evaluate(() => document.querySelector('video').currentTime);
      check('desktop: keyboard only: Arrow Down moves to the next line and Enter seeks to it (4.5 s)', focusedIdx === 3 && t4 >= 4.4 && t4 < 5.9, `focused=${focusedIdx} t=${t4}`, 'VP-062');
      await p.keyboard.press('Home'); const f0 = await p.evaluate(() => [...document.querySelectorAll('.pk-transcript-line')].indexOf(document.activeElement));
      check('desktop: Home goes to the first line; only one line is in the tab order', f0 === 0 && (await p.locator('.pk-transcript-line[tabindex="0"]').count()) === 1, `f0=${f0}`, 'VP-062');
    }
    // ---------- VP-068: speed and quality in the player
    const speed = p.locator('.pk-vctl-speed select'); const qual = p.locator('.pk-vctl-quality select');
    await speed.selectOption('1.5'); const rate = await p.evaluate(() => document.querySelector('video').playbackRate);
    check(`${tag}: the Speed menu sets the video speed to 1.5x`, rate === 1.5, `rate=${rate}`, 'VP-068');
    await p.evaluate(() => { const v = document.querySelector('video'); v.pause(); v.currentTime = 2.2; }); await L.wait(500);
    await qual.selectOption({ label: '720p' }); await L.wait(1500);
    const qinfo = await p.evaluate(() => { const v = document.querySelector('video'); return { src: v.currentSrc || v.src, t: v.currentTime }; });
    check(`${tag}: choosing 720p switches the video file and keeps the position (2.2 s, still paused)`, /clip-720\.webm/.test(qinfo.src) && qinfo.t >= 1.9 && qinfo.t < 2.6, J(qinfo), 'VP-068');

    // ---------- qualification questions on the form
    const form = p.locator('form.pk-form').first(); await form.scrollIntoViewIfNeeded();
    const labels = await form.locator('select option[disabled]').allInnerTexts();
    check(`${tag}: the public form asks the two questions after Name and Email (Budget, When do you want to start?)`, (await form.locator('select').count()) === 2 && labels.join('|') === 'Budget|When do you want to start?', J(labels), 'qualification');
    check(`${tag}: the questions are labelled for screen readers and the choices are the preset ones`, (await form.locator('label:has(select) .pk-sr').allInnerTexts()).join('|') === 'Budget|When do you want to start?' && (await form.locator('select').first().locator('option').allInnerTexts()).includes('$5,000 – $20,000'), '', 'qualification');
    const mail = `conn.${tag}.${L.RUN}@example.org`;
    await form.locator('[name=name]').fill('Connie Test'); await form.locator('[name=email]').fill(mail);
    await form.locator('select[name=budget]').selectOption('5k-20k'); await form.locator('select[name=timeframe]').selectOption('asap');
    await form.locator('button[type=submit]').first().click();
    const lead = await L.waitFor(async () => (await L.state()).leads.find((l) => l.page_id === PAGE && Object.values(l.data || {}).includes(mail)), 10000);
    check(`${tag}: sending stores the lead with the answers under the label keys scoring reads (the question mark of the label is dropped: the lead route would otherwise discard the answer)`, !!lead && lead.data.BUDGET === '5k-20k' && lead.data['WHEN DO YOU WANT TO START'] === 'asap' && lead.data['YOUR NAME'] === 'Connie Test', J(lead && lead.data), 'qualification');
    await p.screenshot({ path: path.join(L.OUT, `connected-public-${tag}.png`), fullPage: false }).catch(() => {});
    check(`${tag}: no page error on the published page`, p.errs.length === 0, p.errs.join('|'), 'public');
    await ctx.close();
  }

  // ============================================================================================ 4. Leads tab scores what the form stored
  const e3 = await openEditor(browser); await e3.p.locator('button', { hasText: 'Leads' }).first().click(); await e3.p.waitForTimeout(2500);
  const rowsText = (await e3.p.locator('section', { hasText: 'Leads from this page' }).locator('table tbody tr').allInnerTexts()).filter((t) => t.includes(`.${L.RUN}@`));   // this run's two leads (the stand-in keeps leads of earlier runs)
  check('Leads tab: each lead sent from the public form scores 55 (30 + 25) with both reasons', rowsText.length === 2 && rowsText.every((t) => /55/.test(t) && /Wants to start now/.test(t) && /Budget fits our packages/.test(t)), J(rowsText).slice(0, 400), 'qualification');
  await e3.p.screenshot({ path: path.join(L.OUT, 'connected-leads-scored.png'), fullPage: true }).catch(() => {});
  await e3.ctx.close();

  // ============================================================================================ 5. Older pages are untouched
  const plain = await htmlOf(PLAIN);
  check('older page (no transcript, no questions): no transcript, no quality menu, both videos behave as before, form has only Name and Email', !/pk-transcript|pk-vctl-quality/.test(plain) && (plain.match(/<select/g) || []).length === 0 && /name="name"/.test(plain) && /name="email"/.test(plain) && /preload="metadata"/.test(plain), '', 'compat');
  const pc = await L.context(browser, { size: 'phone', clip: CLIP, mobile: true }); const pp = await L.newPage(pc); await L.openPublic(pp, PLAIN, '', { video: true });
  check('older page opens on a phone with no sideways scroll or page error', (await L.overflow(pp)) <= 0 && pp.errs.length === 0 && (await pp.locator('form.pk-form select').count()) === 0, pp.errs.join('|'), 'compat'); await pc.close();

  await browser.close(); process.exit(R.save() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
