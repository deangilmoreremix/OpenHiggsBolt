// Scenario I: existing templates and pages still open and render.
//   - every starter template (77) is published as a page and opened at desktop and phone: renders, no page error, no horizontal overflow on the phone,
//     the template's own first headline text is on the page;
//   - older page shapes (no Puck data at all, Puck data without a root, an unknown template id, unknown extra keys, a page row with an empty config)
//     still open instead of failing;
//   - a few of them also open in the editor (studio list -> page -> Quality check tab shows) and the editor shows no page error.
//   CLIP=<webm> E2E_OUT=<dir> node scripts/e2e-video-pages/scenarios-i-compat.cjs
// STAND-IN: stand-in Supabase REST server; owner API routes (no Clerk) answered inside the browser from the seeded rows (read only, GET).
const { chromium } = require('playwright'); const path = require('path'); const L = require('./scenarios-lib.cjs');
const J = JSON.stringify;
(async () => {
  const I = L.recorder('i-compat', 'I existing templates and pages still open and render', ['stand-in Supabase REST server', 'owner API routes answered in the browser from the seeded rows (read only)']);
  const { TEMPLATES, defaultConfig } = await import(path.resolve(__dirname, '../../src/lib/landingPages/templates.js'));
  const rows = {}; const first = {};
  TEMPLATES.forEach((t, i) => {
    const id = `scCompat${String(i).padStart(3, '0')}`; const cfg = defaultConfig(t.id, { title: `Compat ${t.id}` });
    rows[id] = L.pageRow(id, cfg.puck, { title: `Compat ${t.id}`, config: { ...cfg, puck: cfg.puck } });
    const txt = []; const walk = (v) => { if (v && typeof v === 'object') { if (typeof v.headline === 'string' && v.headline.trim().length > 6) txt.push(v.headline); Object.values(v).forEach(walk); } }; walk(cfg.puck); first[id] = txt[0] || '';
  });
  const base = L.clone(rows.scCompat000);
  const legacy = (id, over, title) => { rows[id] = { ...L.clone(base), id, title, ...over }; };
  legacy('scCompatOld01', { config: { template: 'puck-starter', theme: { accent: '#2563eb' }, headline: 'Old shape without puck' } }, 'Old shape no puck');
  legacy('scCompatOld02', { config: { ...L.clone(base.config), puck: { content: base.config.puck.content, zones: {} } } }, 'Old shape no root');
  legacy('scCompatOld03', { config: { ...L.clone(base.config), template: 'a-template-that-no-longer-exists' } }, 'Old unknown template');
  legacy('scCompatOld04', { config: { ...L.clone(base.config), someFutureKey: { a: 1 }, badge: 'Legacy badge', overlay: { title: 'Legacy overlay', subtitle: '' }, likes: true, transcript: [], countdown: { to: '2030-01-01' } } }, 'Old legacy keys');
  legacy('scCompatOld05', { config: {} }, 'Old empty config');
  await L.seed(rows);

  const alnum = (t) => String(t).toLowerCase().replace(/&[a-z#0-9]+;/g, '').replace(/[^a-z0-9]/g, '');
  const hasHeadline = async (p, html, h) => { const key = alnum(h.replace(/\{\{[^|}]*\|([^}]*)\}\}/g, '$1').replace(/\{\{[^}]*\}\}/g, '').replace(/\[\[|\]\]/g, '').replace(/[*_]/g, '')).slice(0, 14); if (!key) return true; return alnum(html.replace(/<[^>]+>/g, '')).includes(key) || alnum(await p.locator('body').innerText()).includes(key); };
  const browser = await chromium.launch(); const ids = Object.keys(rows);
  const results = { desktop: {}, phone: {} };
  for (const size of ['desktop', 'phone']) {
    const ctx = await L.context(browser, { size, clip: process.env.CLIP }); const p = await L.newPage(ctx);
    for (const id of ids) {
      let r = { status: 0 }; try { r = await L.openPublic(p, id, '', { waitHydrate: false }); } catch (e) { r = { status: -1, err: String(e).slice(0, 120) }; }
      const ov = r.status === 200 ? await L.overflow(p) : null; const errs = p.errs.splice(0);
      results[size][id] = { status: r.status, overflow: ov, errs, hasText: r.status === 200 && (!first[id] || await hasHeadline(p, r.html, first[id])) };
    }
    await ctx.close();
  }
  const tpl = ids.filter((i) => i.startsWith('scCompat0')); const old = ids.filter((i) => i.startsWith('scCompatOld'));
  for (const size of ['desktop', 'phone']) {
    const R = results[size];
    const bad = (f) => tpl.filter((i) => !f(R[i])).map((i) => `${i}:${rows[i].title}`);
    I.check(`${size}: all ${tpl.length} starter templates open (HTTP 200) and render the page`, bad((x) => x.status === 200).length === 0, bad((x) => x.status === 200).join(', '), 'templates');
    I.check(`${size}: no starter template throws a page error`, bad((x) => !x.errs.length).length === 0, bad((x) => !x.errs.length).slice(0, 5).join(', ') + ' ' + J(tpl.filter((i) => R[i].errs.length).slice(0, 2).map((i) => R[i].errs)), 'templates');
    I.check(`${size}: every starter template shows its own first headline`, bad((x) => x.hasText).length === 0, bad((x) => x.hasText).join(', '), 'templates');
    if (size === 'phone') I.check('phone: no starter template scrolls sideways', bad((x) => x.overflow <= 0).length === 0, tpl.filter((i) => R[i].overflow > 0).map((i) => `${rows[i].title}:${R[i].overflow}`).join(', '), 'templates');
    old.forEach((i) => I.check(`${size}: older page shape "${rows[i].title}" still opens without a page error`, R[i].status === 200 && !R[i].errs.length, J(R[i]), 'older'));
  }

  // editor: open a few of the pages in the studio
  const sample = ['scCompat000', 'scCompat010', 'scCompat040', 'scCompatOld01', 'scCompatOld04', 'scCompatOld05'];
  for (const id of sample) {
    const ctx = await L.context(browser, { size: 'desktop' }); const p = await L.newPage(ctx);
    await ctx.route(/\/api\//, async (route) => {
      const pth = new URL(route.request().url()).pathname; const m = pth.match(/^\/api\/landing-pages(?:\/([^/]+))?(?:\/(.+))?$/);
      if (pth === '/api/assets/library') return L.json(route, { assets: [] }); if (pth.startsWith('/api/personalization/')) return L.json(route, { leads: [], projects: [] });
      if (!m) return L.json(route, {}); const [, pid, sub] = m; const s = await L.state(); const row = s.pages[id];
      if (pid === 'sync') return L.json(route, { connected: false, groups: [] }); if (!pid) return L.json(route, { pages: [row] }); if (!sub) return L.json(route, { page: row });
      if (sub === 'stats') return L.json(route, { stats: { views: 0, plays: 0, completes: 0, ctaClicks: 0, leads: 0, uniqueContacts: 0, likes: 0 } });
      if (sub === 'interactions') return L.json(route, { available: true, rows: [] }); if (sub === 'leads') return L.json(route, { leads: [] }); if (sub === 'contacts') return L.json(route, { contacts: [] });
      if (sub === 'contacts/stats') return L.json(route, { stats: [] }); if (sub === 'form-settings') return L.json(route, { settings: {} }); if (sub === 'heat') return L.json(route, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
      if (sub === 'draft') return L.json(route, { draft: null }); if (sub === 'versions') return L.json(route, { versions: [] });
      return L.json(route, { error: 'not here' }, 404);
    });
    let opened = false; let why = '';
    try {
      await p.goto(`${L.BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 240000 }); await p.waitForSelector(`text=${rows[id].title}`, { timeout: 120000 });
      await p.click(`text=${rows[id].title}`); await p.waitForSelector('text=Quality check', { timeout: 120000 }); await p.waitForTimeout(1500); opened = true;
    } catch (e) { why = String(e).slice(0, 160); }
    I.check(`editor: "${rows[id].title}" opens in the studio and shows no page error`, opened && !p.errs.length, `${why} ${p.errs.join('|')}`, 'editor');
    await ctx.close();
  }
  await browser.close(); process.exit(I.save() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
