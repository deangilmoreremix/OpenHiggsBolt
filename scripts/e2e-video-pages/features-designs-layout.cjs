// Design layout audit (Task 06 item 7, mobile responsiveness): EVERY Video Page design (PUCK_TEMPLATES) as a published page at 390 and 1280 px in real Chromium.
// Each design gets a seeded page: a video, a Hero with 2 buttons + the lead form (with Send), a Products and a Services card section, and a booking button (bottom button bar).
// Per design and width it records:
//   overflow  (a) sideways scroll of the page, or a visible element sticking out past the viewport edge
//   clipped   (b) buttons/inputs whose text or box is cut by their own or an ancestor's overflow clip
//   covered   (c) a button / link / input / Send whose centre point (elementFromPoint) hits another element (a different interactive one or an overlay)
//   tap       (d) buttons / inputs / selects shorter than 36 px (checkbox, radio, hidden and the off-screen honeypot are skipped)
//   video     (e) the video player not fitting: wider than the viewport, zero size, or sticking out of its container
// Writes docs/video-pages/browser-results/designs-layout.json (or $OUT_FILE): a per-design pass/fail table + the offending elements.
//   SPECS=designs-layout bash scripts/e2e-video-pages/run.sh      (BASE / SB as the other specs; ONLY=puck-neon,puck-poster limits the run)
// STAND-INS: Supabase REST (in memory), Clerk signed out, the clip is generated, pictures are a 1x1 PNG. NOT production.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const DB = process.env.SB || process.env.FAKE || 'http://127.0.0.1:54399';
const OUT_FILE = process.env.OUT_FILE || path.join(__dirname, '../../docs/video-pages/browser-results/designs-layout.json');
const CLIP = [process.env.CLIP, path.join(require('node:os').tmpdir(), 'vp-clip.webm')].find((f) => f && fs.existsSync(f)) || '';
const PNG1 = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');
const BOOK = 'https://calendly.com/layout-audit/30min';

const clone = (v) => JSON.parse(JSON.stringify(v));
/** The design's own puck data, made into the audit page: Hero gets 2 buttons + the form, Products + Services cards after it, a booking button bar at the end. */
function seedPuck(puck, id) {
  const p = clone(puck); const hero = p.content.find((c) => /Hero$/.test(c.type));   // Hero, or the design's own PersonaHero / SparkHero / MonoHero / NeonHero / RealtorHero / DreamhomeHero
  Object.assign(hero.props, { ...(hero.type === 'PersonaHero' ? { buttonLabel: 'Book a call', buttonUrl: BOOK } : {}),
    showForm: 'yes',
    buttons: [{ label: 'Book a call', url: BOOK, style: 'primary' }, { label: 'See how it works', url: 'https://example.com/how', style: 'secondary' }],
    formFields: [{ key: 'name', label: 'Your name', type: 'text', required: true }, { key: 'email', label: 'Your email', type: 'email', required: true }],
    submitLabel: 'Send',
  });
  const at = p.content.indexOf(hero) + 1;
  const cards = (role, title, items) => ({ type: 'ProfileCards', props: { id: `lay-${role}`, role, title, items } });
  p.content.splice(at, 0,
    cards('products', 'Products', [{ title: 'Whitening kit', text: 'A short description of the product.', meta: '$99', url: 'https://example.com/p', linkLabel: 'Learn more' }, { title: 'Care plan', text: 'Another short description.', meta: '$49' }]),
    cards('services', 'Services', [{ title: 'Family cleaning', text: 'A short description of the service.' }, { title: 'Check-up', text: 'Another short description.' }]));
  const foot = p.content.findIndex((c) => c.type === 'Footer'); const bar = { type: 'CtaBar', props: { id: 'lay-book', text: 'Ready when you are', label: 'Book a time', url: BOOK, icon: 'calendar', icons: [] } };
  if (foot >= 0) p.content.splice(foot, 0, bar); else p.content.push(bar);
  return p;
}

// Runs inside the page. Returns the findings for one width.
const probe = () => {
  const vw = window.innerWidth; const out = { overflow: [], clipped: [], covered: [], tap: [], video: [], counts: {} };
  const vis = (el) => { const cs = getComputedStyle(el); if (cs.display === 'none' || cs.visibility === 'hidden' || Number(cs.opacity) === 0) return false; const r = el.getBoundingClientRect(); if (r.width < 1 || r.height < 1) return false; for (let a = el; a && a !== document.body; a = a.parentElement) { const s = getComputedStyle(a); if (s.display === 'none' || s.visibility === 'hidden' || a.getAttribute('aria-hidden') === 'true' || a.hasAttribute('hidden')) return false; } return true; };
  const label = (el) => { const t = (el.innerText || el.value || el.placeholder || el.getAttribute('aria-label') || el.name || '').trim().replace(/\s+/g, ' ').slice(0, 40); return `${el.tagName.toLowerCase()}${el.className && typeof el.className === 'string' ? '.' + el.className.split(/\s+/).slice(0, 2).join('.') : ''}${t ? ` "${t}"` : ''}`; };
  const SEL = 'button, a[href], input, select, textarea, [role="button"]';
  const all = [...document.querySelectorAll(SEL)].filter((el) => !(el.tagName === 'INPUT' && /^(hidden|checkbox|radio)$/.test(el.type)) || el.type !== 'hidden');
  const inter = all.filter((el) => vis(el) && !(el.tagName === 'INPUT' && el.type === 'hidden') && !el.closest('[data-pk-offscreen],[aria-hidden="true"]') && el.getBoundingClientRect().left > -5000);
  // (a) overflow: the page, and visible elements past the right/left edge (not inside a clipping/scrolling ancestor)
  const doc = document.documentElement.scrollWidth - vw; if (doc > 1) out.overflow.push(`page scrolls sideways by ${doc}px`);
  const clipAnc = (el) => { for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) { const s = getComputedStyle(a); if (/(hidden|clip|auto|scroll)/.test(s.overflowX)) return a; } return null; };
  for (const el of document.querySelectorAll('.pk-page *')) {
    if (!(el instanceof HTMLElement) || /^(SCRIPT|STYLE|PATH|SVG)$/i.test(el.tagName)) continue; const r = el.getBoundingClientRect();
    if (r.width < 1 || r.height < 1 || (r.right <= vw + 1 && r.left >= -1)) continue; const cs = getComputedStyle(el); if (cs.position === 'fixed' && cs.visibility === 'hidden') continue;
    if (!vis(el) || clipAnc(el)) continue; if (r.left > vw + 5000 || r.right < -5000) continue; // moved off screen on purpose
    if (out.overflow.length < 8) out.overflow.push(`${label(el)} spans ${Math.round(r.left)}..${Math.round(r.right)} (viewport ${vw})`);
  }
  // (b) clipped: text cut inside the control, or the control cut by a clipping ancestor
  for (const el of inter) {
    const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
    if (el.tagName !== 'INPUT' && el.tagName !== 'SELECT' && el.tagName !== 'TEXTAREA' && /(hidden|clip)/.test(cs.overflowX) && el.scrollWidth > el.clientWidth + 2) out.clipped.push(`${label(el)} text cut (${el.scrollWidth}>${el.clientWidth})`);
    if (el.tagName !== 'INPUT' && el.tagName !== 'SELECT' && el.tagName !== 'TEXTAREA' && /(hidden|clip)/.test(cs.overflowY) && el.scrollHeight > el.clientHeight + 3) out.clipped.push(`${label(el)} text cut vertically (${el.scrollHeight}>${el.clientHeight})`);
    if (r.right > vw + 1 || r.left < -1) out.clipped.push(`${label(el)} outside the viewport (${Math.round(r.left)}..${Math.round(r.right)})`);
    for (let a = el.parentElement; a && a !== document.documentElement; a = a.parentElement) { const s = getComputedStyle(a); if (!/(hidden|clip)/.test(s.overflowX + s.overflowY)) continue; const ar = a.getBoundingClientRect(); if (ar.width < 1) continue; if (r.left < ar.left - 2 || r.right > ar.right + 2 || (/(hidden|clip)/.test(s.overflowY) && (r.top < ar.top - 2 || r.bottom > ar.bottom + 2))) { out.clipped.push(`${label(el)} cut by ${label(a)}`); break; } }
  }
  // (c) covered: the topmost element at the centre of the control (the first line of a wrapped link) must be the control itself (or inside it / its own label);
  //     decorative overlays that ignore clicks (pointer-events: none) are made hit-testable first, because they still hide the control from the eye.
  //     Also: the control must not sit on top of a heading / paragraph / label text, or on another control.
  const st = document.createElement('style'); st.textContent = '.pk-page * { pointer-events: auto !important; }'; document.head.appendChild(st);
  const q = (e) => { const b = e.getBoundingClientRect(); return `${Math.round(b.left)},${Math.round(b.top + scrollY)} ${Math.round(b.width)}x${Math.round(b.height)}`; };
  const own = (top, el) => top === el || el.contains(top) || (el.id && top.closest(`label[for="${el.id}"]`)) || (top.tagName === 'LABEL' && top.contains(el)) || top.contains(el) && /^(LABEL|A|BUTTON)$/.test(top.tagName);
  // decorative layers that are meant to sit over a control without hiding it (a translucent wash, a glow) have no opaque colour: only count the topmost element if it has a solid background or an image
  const opaque = (e) => { for (let a = e; a && a !== document.documentElement; a = a.parentElement) { const s = getComputedStyle(a); if (a === document.body) break; const m = /rgba?\(([^)]*)\)/.exec(s.backgroundColor); const alpha = m ? (m[1].split(',').length > 3 ? Number(m[1].split(',')[3]) : 1) : 0; if (alpha >= 0.9 || (s.backgroundImage !== 'none' && !/gradient/.test(s.backgroundImage))) return true; if (a === e) break; } return false; };
  const pseudoCovers = (e) => ['::before', '::after'].some((ps) => { const c = getComputedStyle(e, ps); if (c.content === 'none' || !/(absolute|fixed)/.test(c.position) || c.display === 'none') return false; const m = /rgba?\(([^)]*)\)/.exec(c.backgroundColor); const al = m ? (m[1].split(',').length > 3 ? Number(m[1].split(',')[3]) : 1) : 0; return al >= 0.9 || (c.backgroundImage !== 'none' && !/gradient/.test(c.backgroundImage)); });
  for (const el of inter) {
    el.scrollIntoView({ block: 'center', inline: 'nearest' }); const rs = [...el.getClientRects()].filter((r) => r.width > 1 && r.height > 1); const r = rs[0] || el.getBoundingClientRect();
    if (r.width < 1 || r.top > window.innerHeight || r.bottom < 0) continue;
    // sample: centre of the (first) box + four points 4px inside the corners of the whole box (a button cut by an overlay is caught at its edge)
    const bb = el.getBoundingClientRect(); const pts = [[r.left + r.width / 2, r.top + r.height / 2, 'centre']];
    if (rs.length <= 1 && bb.width > 24 && bb.height > 16) pts.push([bb.left + 6, bb.top + 5, 'top-left'], [bb.right - 6, bb.top + 5, 'top-right'], [bb.left + 6, bb.bottom - 5, 'bottom-left'], [bb.right - 6, bb.bottom - 5, 'bottom-right']);
    for (const [px, py, where] of pts) {
      const x = Math.min(Math.max(px, 1), vw - 1); const y = Math.min(Math.max(py, 1), window.innerHeight - 1); const top = document.elementFromPoint(x, y); if (!top || own(top, el)) continue;
      if (top instanceof SVGElement) continue;
      if (top.contains(el) && top !== el && !pseudoCovers(top)) continue;   // the control's own container: only its ::before/::after can hide it, and only if that layer is solid   // an icon or ring drawn in the control or over it
      if (where !== 'centre' && !top.matches('button, a, input, select, textarea')) continue;   // an edge point only counts when another control is on top of it (a round button's square corner over its own video, or under a decorative disc, is not a cover)
      out.covered.push(`${label(el)} [${q(el)}] ${where} is covered by ${label(top)} [${q(top)}]`); break;
    }
  }
  const inters = inter.filter((e) => { const b = e.getBoundingClientRect(); return b.width > 1 && b.height > 1; });
  const textEls = [...document.querySelectorAll('.pk-page h1, .pk-page h2, .pk-page h3, .pk-page h4, .pk-page p, .pk-page label, .pk-page li, .pk-page blockquote, .pk-page b, .pk-page strong')].filter((e) => vis(e) && [...e.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim().length > 2));
  for (const el of inters) {
    const b = el.getBoundingClientRect();
    for (const t of textEls) {
      if (t.contains(el) || el.contains(t)) continue; const rg = document.createRange(); rg.selectNodeContents(t);
      const hit = [...rg.getClientRects()].find((tr) => tr.width > 6 && tr.height > 6 && Math.min(tr.right, b.right) - Math.max(tr.left, b.left) > 6 && Math.min(tr.bottom, b.bottom) - Math.max(tr.top, b.top) > 6);
      if (hit) { const ox = (Math.max(hit.left, b.left) + Math.min(hit.right, b.right)) / 2; const oy = (Math.max(hit.top, b.top) + Math.min(hit.bottom, b.bottom)) / 2; let clipped = false; for (let a = t; a && a !== document.documentElement; a = a.parentElement) { const cs = getComputedStyle(a); if (/(hidden|clip|auto|scroll)/.test(cs.overflowX + cs.overflowY)) { const ar = a.getBoundingClientRect(); if (ox < ar.left || ox > ar.right || oy < ar.top || oy > ar.bottom) { clipped = true; break; } } } if (clipped) continue;
        out.covered.push(`${label(el)} [${q(el)}] overlaps the text ${label(t)} [${q(t)}]`); break; }
    }
  }
  const lines = (e) => { const r = [...e.getClientRects()].filter((x) => x.width > 1 && x.height > 1); return r.length ? r : [e.getBoundingClientRect()]; };
  for (let i = 0; i < inters.length; i++) for (let j = i + 1; j < inters.length; j++) {
    const a = inters[i]; const c = inters[j]; if (a.contains(c) || c.contains(a) || getComputedStyle(a).position === 'fixed' || getComputedStyle(c).position === 'fixed') continue;
    if (lines(a).some((A) => lines(c).some((C) => Math.min(A.right, C.right) - Math.max(A.left, C.left) > 4 && Math.min(A.bottom, C.bottom) - Math.max(A.top, C.top) > 4))) out.covered.push(`${label(a)} [${q(a)}] overlaps the control ${label(c)} [${q(c)}]`);
  }
  st.remove();
  // (d) tap targets under 36 px
  for (const el of inter) { if (!/^(BUTTON|INPUT|SELECT|TEXTAREA)$/.test(el.tagName) && !(el.tagName === 'A' && /pk-btn|pk-cta|pk-submit/.test(el.className))) continue; if (el.tagName === 'INPUT' && /^(checkbox|radio|hidden|file)$/.test(el.type)) continue; const r = el.getBoundingClientRect(); if (r.height < 35.5) out.tap.push(`${label(el)} is ${Math.round(r.width)}x${Math.round(r.height)}`); }
  // (e) video player fits
  const players = [...document.querySelectorAll('.pk-page video, .pk-page iframe')].filter(vis);
  if (!players.length) out.video.push('no video player rendered');
  for (const v of players) { const r = v.getBoundingClientRect(); if (r.width < 100 || r.height < 60) out.video.push(`${label(v)} too small ${Math.round(r.width)}x${Math.round(r.height)}`); if (r.right > vw + 1 || r.left < -1) out.video.push(`${label(v)} wider than the viewport (${Math.round(r.left)}..${Math.round(r.right)})`); const par = v.parentElement && v.parentElement.getBoundingClientRect(); if (par && par.width > 1 && (r.right > par.right + 2 || r.left < par.left - 2)) out.video.push(`${label(v)} sticks out of its box`); }
  out.counts = { interactive: inter.length, buttons: inter.filter((e) => e.tagName === 'BUTTON').length, inputs: inter.filter((e) => e.tagName === 'INPUT').length };
  // the seeded content must really be there, else the audit proves nothing
  const txt = document.body.innerText; out.seed = { form: !!inter.find((e) => e.tagName === 'INPUT' && e.type === 'email'), send: !!inter.find((e) => e.tagName === 'BUTTON' && /^send$/i.test((e.innerText || '').trim())), heroButtons: ['Book a call', 'See how it works'].every((t) => txt.includes(t)), cards: txt.includes('Whitening kit') && txt.includes('Family cleaning'), booking: !!inter.find((e) => /book a time/i.test(e.innerText || '')) };
  return out;
};

(async () => {
  const { PUCK_TEMPLATES } = await import(path.resolve(__dirname, '../../src/lib/landingPages/puck/designs.js'));
  const { defaultConfig } = await import(path.resolve(__dirname, '../../src/lib/landingPages/templates.js'));
  const only = process.env.ONLY ? process.env.ONLY.split(',') : null;
  const designs = PUCK_TEMPLATES.filter((t) => !only || only.includes(t.id));
  const pages = {}; const pid = {};
  PUCK_TEMPLATES.forEach((t, i) => { const id = `LayoutDsn${String(i).padStart(2, '0')}`; pid[t.id] = id; const cfg = defaultConfig(t.id, { title: 'Layout audit' }); cfg.puck = seedPuck(cfg.puck, id); cfg.puck.root = { props: { ...(cfg.puck.root && cfg.puck.root.props), afterSubmit: 'calendar', afterSubmitUrl: BOOK } };
    pages[id] = { id, clerk_user_id: 'user_layout', title: `Layout ${t.id}`, video_url: 'https://cdn.test/clip.webm', poster_url: null, duration: 4, source: {}, config: cfg, published: true, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() }; });
  const sres = await fetch(DB + '/__seed', { method: 'POST', body: JSON.stringify({ pages, contacts: {} }) }); if (!sres.ok) throw new Error('seed failed ' + sres.status);
  const b = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  const rows = [];
  for (const t of designs) {
    const row = { id: t.id, name: t.name, widths: {}, pass: true, failures: [] };
    for (const W of [390, 1280]) {
      const ctx = await b.newContext({ viewport: { width: W, height: W === 390 ? 844 : 900 }, deviceScaleFactor: 1, ...(W === 390 ? { isMobile: true, hasTouch: true } : {}) });
      await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
      await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (rt) => rt.abort());
      await ctx.route(/^https:\/\/(example\.com|calendly\.com)\b/, (rt) => rt.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
      await ctx.route('https://cdn.test/**', (rt) => (/\.(webm|mp4)$/.test(rt.request().url()) ? (CLIP ? rt.fulfill({ status: 200, contentType: 'video/webm', body: fs.readFileSync(CLIP) }) : rt.abort()) : rt.fulfill({ status: 200, contentType: 'image/png', body: PNG1 })));
      const p = await ctx.newPage(); let res = null; let err = '';
      try {
        let resp = null; for (let tries = 0; tries < 2 && !resp; tries++) resp = await p.goto(`${BASE}/p/${pid[t.id]}`, { waitUntil: 'domcontentloaded', timeout: 150000 }).catch((e) => { if (tries) throw e; return null; });   // one retry: a cold dev compile can be slow
        if (!resp || resp.status() !== 200) throw new Error('status ' + (resp && resp.status()));
        await p.waitForSelector('.pk-page', { timeout: 90000 }); await p.waitForLoadState('load', { timeout: 60000 }).catch(() => {}); await p.waitForTimeout(1200);
        await p.evaluate(async () => { const h = document.documentElement.scrollHeight; for (let y = 0; y < h; y += 600) { window.scrollTo(0, y); await new Promise((r) => setTimeout(r, 50)); } window.scrollTo(0, 0); });
        await p.waitForTimeout(300);
        if (process.env.SHOT) { fs.mkdirSync(process.env.SHOT, { recursive: true }); await p.screenshot({ path: path.join(process.env.SHOT, `${t.id}-${W}.png`), fullPage: true }); }   // SHOT=<dir>: a picture of each page, for looking at a failure
        res = await p.evaluate(probe);
      } catch (e) { err = String(e).slice(0, 200); }
      await ctx.close();
      if (!res) { row.widths[W] = { error: err }; row.pass = false; row.failures.push(`${W}px: ${err}`); continue; }
      row.widths[W] = res;
      for (const k of ['overflow', 'clipped', 'covered', 'tap', 'video']) if (res[k].length) { row.pass = false; row.failures.push(`${W}px ${k}: ${res[k].slice(0, 3).join(' | ')}`); }
      const miss = Object.entries(res.seed).filter(([, v]) => !v).map(([k]) => k); if (miss.length) { row.seedMissing = [...new Set([...(row.seedMissing || []), ...miss.map((m) => `${W}px ${m}`)])]; }
    }
    rows.push(row); console.log(`${row.pass ? 'PASS' : 'FAIL'}  ${t.id}${row.failures.length ? '  ' + row.failures.join('  //  ').slice(0, 400) : ''}${row.seedMissing ? '  [seed missing: ' + row.seedMissing.join(', ') + ']' : ''}`);
  }
  await b.close();
  const cat = (k) => rows.filter((r) => Object.values(r.widths).some((w) => w[k] && w[k].length)).length;
  const summary = { designs: rows.length, passed: rows.filter((r) => r.pass).length, failed: rows.filter((r) => !r.pass).length, byCategory: { overflow: cat('overflow'), clipped: cat('clipped'), covered: cat('covered'), tap: cat('tap'), video: cat('video') }, seedIncomplete: rows.filter((r) => r.seedMissing).map((r) => r.id) };
  fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
  fs.writeFileSync(OUT_FILE, JSON.stringify({ generatedAt: new Date().toISOString(), standIn: ['Supabase REST (in memory)', 'Clerk signed out', 'generated clip, 1x1 PNG pictures'], widths: [390, 1280], summary, table: rows.map((r) => ({ id: r.id, name: r.name, pass: r.pass, failures: r.failures, seedMissing: r.seedMissing || [] })), detail: rows.map((r) => ({ id: r.id, widths: r.widths })) }, null, 2));
  console.log(`\n${summary.passed}/${summary.designs} designs pass -> ${path.relative(process.cwd(), OUT_FILE)}  ${JSON.stringify(summary.byCategory)}  seedIncomplete=${summary.seedIncomplete.length}`);
  process.exit(summary.failed ? 1 : 0);
})();
