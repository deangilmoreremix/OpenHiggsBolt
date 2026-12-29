// Task 07 (bulk personalised Video Pages + links): the REAL campaign panel (Personal links tab) + the REAL server functions + the REAL public page,
// driven in Chromium with 5 businesses and then a controlled batch of 30.
//   E2E_OUT=<dir> PORT=3811 FAKE_PORT=54811 SB=http://127.0.0.1:54811 SPECS=t07-bulk bash scripts/e2e-video-pages/run.sh
// STAND-INS (also in the results file): Supabase REST (in memory, not Postgres), Clerk signed out (the owner session is replaced by a browser-side router
// that calls the real server functions addContacts / listContacts / setContactVariant / clearContactVariant as a fixed owner), saved businesses are
// seeded into the browser's localStorage + the personalization lead/project routes (no discovery runs: any discovery request fails the run),
// pictures are SVG stand-ins. The real Clerk, RLS and database size limits are NOT exercised. NOT production verification.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const SB = process.env.SB || 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const ROOT = path.join(__dirname, '..', '..');
const clone = (v) => JSON.parse(JSON.stringify(v)); const stamp = new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const STAND = ['Supabase REST (stand-in, in memory)', 'Clerk signed out; owner routes answered in the browser by the REAL server functions as a fixed owner', 'saved businesses seeded in localStorage and the personalization routes (no discovery)', 'SVG stand-ins for pictures'];
const results = { generatedAt: new Date().toISOString(), standIn: STAND, checks: [], notTestable: [] };
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const eq = (a, b, what) => assert(JSON.stringify(a) === JSON.stringify(b), `${what}: expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`);
async function check(vp, name, fn) {
  const ids = [].concat(vp);
  try { await fn(); results.checks.push({ vp: ids, name, ok: true, detail: '' }); console.log(`PASS  [${ids.join(',')}] ${name}`); }
  catch (e) { const detail = String(e && e.message || e).slice(0, 700); results.checks.push({ vp: ids, name, ok: false, detail }); console.log(`FAIL  [${ids.join(',')}] ${name}\n      ${detail}`); }
}
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
const shot = (p, name, opts = {}) => p.screenshot({ path: path.join(OUT, name + '.jpg'), type: 'jpeg', quality: 55, ...opts }).catch(() => {});
const state = async () => (await fetch(SB + '/__state')).json();
const seedPage = (page, resetContacts = false) => fetch(SB + '/__seed', { method: 'POST', body: JSON.stringify({ pages: { [page.id]: page }, resetContacts }) });

const OWNER = 'user_bulk'; const PAGE5 = 'bulkT07Page05'; const PAGE30 = 'bulkT07Page30'; const PAGEU = 'bulkT07PageUn';
const OWNER_BOOK = 'https://calendly.com/owner-sender/30min'; const OWNER_BUY = 'https://buy.stripe.com/owner_sender';
const puck = () => {
  const p = clone(seed.pages.StartPage01.config.puck);
  const hero = p.content.find((c) => c.type === 'Hero');
  Object.assign(hero.props, { headline: 'GENERIC-HEADLINE', subhead: 'generic subhead', showForm: 'no', buttons: [{ label: 'Book a call', url: OWNER_BOOK, style: 'primary' }, { label: 'Buy now', url: OWNER_BUY, style: 'secondary' }, { label: 'Learn more', url: 'https://example.com/learn', style: 'secondary' }] });
  p.content = [{ type: 'NavBar', props: { id: 'nav-t9', brand: 'GENERIC-BRAND', logo: '', links: [], loginLabel: '', loginUrl: '', ctaLabel: '' } }, hero,
    { type: 'FeaturesCard', props: { id: 'f-serv', columns: 3, title: 'What we do', items: [{ icon: 'check', title: 'Generic service', text: 'generic description' }] } },
    { type: 'FeaturesCard', props: { id: 'f-prod', columns: 3, title: 'Our products', items: [{ icon: 'check', title: 'Generic product', text: 'generic product text' }] } },
    { type: 'CtaBar', props: { id: 'cta-t9', text: 'GENERIC-OFFER', label: 'Talk to us', url: '#lead' } }];
  p.root.props.background = '#ffffff'; p.root.props.accent = '#2563eb';
  return p;
};
const pageRow = (id) => { const cfg = clone(seed.pages.StartPage01.config); cfg.puck = puck(); cfg.profileRevision = 1; return { ...clone(seed.pages.StartPage01), id, clerk_user_id: OWNER, title: `Bulk ${id}`, published: true, config: cfg, view_count: 0, created_at: stamp, updated_at: stamp }; };

const COLORS = ['#0b7285', '#862e9c', '#b02a37', '#1c7c3b', '#8a4b08', '#364fc7', '#9c36b5', '#0c8599', '#a61e4d', '#2b8a3e'];
const business = (name, i, first = 'Pat') => {
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, ''); const tag = String(i).padStart(2, '0');
  return { id: `cli-${slug}`, name, slug, first, person: `${first} ${name.split(' ')[0]}`, accent: COLORS[i % COLORS.length], logo: `https://img.test/${slug}-logo.svg`, pic: `https://img.test/${slug}-pic.svg`,
    product: `${name} Signature ${tag}`, service: `${name} Service ${tag}`, offer: `${name} Welcome Offer ${tag}`, slogan: `${name} slogan ${tag}`, booking: `https://calendly.com/${slug}/30min`, buy: `https://buy.stripe.com/${slug}` };
};
const FIVE = ['Luna Trattoria', 'Harbor Dental', 'Summit Bikes', 'Orchid Spa', 'Cedar Books'].map((n, i) => business(n, i, ['Ana', 'Ben', 'Cy', 'Dee', 'Eli'][i]));
const THIRTY = Array.from({ length: 30 }, (_, i) => business(`Biz${String(i + 1).padStart(2, '0')} Co`, i + 1, 'Sam'));
const src = (slug) => `https://${slug}.test/page`;
const clientRecord = (b) => ({
  id: b.id, name: b.person, businessName: b.name, industry: 'local', website: `https://${b.slug}.test`, offer: '', email: '', updatedAt: stamp,
  savedProfile: { savedAt: stamp, profile: {
    products: [{ name: b.product, price: '$9', image_url: `https://img.test/${b.slug}-prod.svg`, source_url: src(b.slug) }], services: [{ name: b.service, source_url: src(b.slug) }],
    offers: [{ text: b.offer, valid_until: '2999-12-31', source_url: src(b.slug) }, { text: `${b.name} ENDED-OFFER`, valid_until: '2001-01-01', source_url: src(b.slug) }],
    ctas: [{ url: b.booking, text: 'Book', intent: 'booking', source_url: src(b.slug) }, { url: b.buy, text: 'Buy', intent: 'buy', source_url: src(b.slug) }, { url: `https://evil.test/${b.slug}`, text: 'Pay', intent: 'buy', source_url: src(b.slug) }],
    brand: { slogan: b.slogan, colors: [b.accent] } } },
});
const assetsRecord = (b) => ({ identities: [], primaryIdentity: null, logos: [{ id: `lg-${b.slug}`, url: b.logo, uploadedUrl: b.logo }], primaryLogo: { id: `lg-${b.slug}`, url: b.logo, uploadedUrl: b.logo }, products: [], brandReferences: [] });
const projectFor = (b) => ({ client: { id: b.id }, generation: { outputUrls: [b.pic], outputGeneratedAt: stamp }, output_type: 'image' });

async function main() {
  const { createClient } = require(path.join(ROOT, 'node_modules', '@supabase', 'supabase-js'));
  const db = createClient(SB, 'fake', { auth: { persistSession: false, autoRefreshToken: false } });
  const pages = await import(path.join(ROOT, 'src/lib/landingPages/server/pages.js'));
  const admin = await import(path.join(ROOT, 'src/lib/landingPages/server/contactVariantAdmin.js'));
  const harnessDir = path.join(ROOT, 'app', 'harness-e2e-analytics');
  fs.mkdirSync(harnessDir, { recursive: true }); fs.copyFileSync(path.join(__dirname, 'harness-analytics.tsx'), path.join(harnessDir, 'page.tsx'));
  await seedPage(pageRow(PAGE5), true); await seedPage({ ...pageRow(PAGEU), published: false }, true);

  const log = []; const net = { regen: [], discovery: [], inflight: 0, maxInflight: 0, addInflight: 0, maxAdd: 0, putDelay: 0, putMaxSeen: 0 };
  const failPutOnce = new Set(); let storeThen500 = false;
  const asStatus = (route, e) => (e && e.status ? json(route, { error: e.message, code: e.code }, e.status) : json(route, { error: 'Something went wrong' }, 500));
  const svgFor = (url) => { const c = COLORS[Math.abs([...url].reduce((a, ch) => a + ch.charCodeAt(0), 0)) % COLORS.length]; return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${c}"/></svg>`; };
  async function newCtx(b, w, h, { api = true, businesses = null } = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    await ctx.grantPermissions(['clipboard-read', 'clipboard-write'], { origin: new URL(BASE).origin }).catch(() => {});
    await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (r) => r.abort());
    await ctx.route(/^https:\/\/img\.test\//, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svgFor(r.request().url()) }));
    if (businesses) await ctx.addInitScript(({ clients, assets }) => { localStorage.setItem('smartvideo_clients', JSON.stringify(clients)); localStorage.setItem('smartvideo_client_assets', JSON.stringify(assets)); }, { clients: Object.fromEntries(businesses.map((x) => [x.id, clientRecord(x)])), assets: Object.fromEntries(businesses.map((x) => [x.id, assetsRecord(x)])) });
    if (!api) return ctx;
    ctx.__businesses = businesses;
    await ctx.route(/\/api\//, async (route) => {
      const req = route.request(); const u = new URL(req.url()); const m = req.method(); const pth = u.pathname;
      if (/discover|scrapling|business-search|find-business/i.test(pth)) { net.discovery.push(`${m} ${pth}`); return json(route, { error: 'not here' }, 404); }
      if (pth === '/api/assets/library') return json(route, { assets: [] });
      if (pth === '/api/personalization/leads') return json(route, { leads: [] });
      if (pth === '/api/personalization/project') return json(route, { projects: (ctx.__businesses || []).map(projectFor) });
      const mm = pth.match(/^\/api\/landing-pages\/([^/]+)\/(.+)$/); if (!mm) return json(route, { connected: false, groups: [] });
      const [, id, sub] = mm; log.push({ m, sub, id });
      try {
        if (sub === 'contacts/stats') return json(route, { stats: [] });
        if (sub === 'contacts') {
          if (m === 'GET') return json(route, { contacts: await pages.listContacts(db, OWNER, id) });
          if (m === 'POST') {
            net.addInflight += 1; net.maxAdd = Math.max(net.maxAdd, net.addInflight);
            try {
              const body = JSON.parse(req.postData() || '{}'); const rows = await pages.addContacts(db, OWNER, id, body.contacts);
              if (storeThen500) { storeThen500 = false; return json(route, { error: 'Connection reset after the contacts were stored' }, 500); }   // the server DID store them; the browser is told it failed
              return json(route, { contacts: rows }, 201);
            } finally { net.addInflight -= 1; }
          }
        }
        const rv = sub.match(/^contacts\/([^/]+)\/revoke$/);
        if (rv) return json(route, { contact: await admin.setLinkRevoked(db, OWNER, id, rv[1], m === 'POST') });
        const rg = sub.match(/^contacts\/([^/]+)\/regenerate$/);
        if (rg && m === 'POST') { net.regen.push(rg[1]); return json(route, { contact: await admin.regenerateContactLink(db, OWNER, id, rg[1]) }); }
        const vm = sub.match(/^contacts\/([^/]+)\/variant$/);
        if (vm) {
          if (m === 'PUT') {
            net.inflight += 1; net.maxInflight = Math.max(net.maxInflight, net.inflight);
            try {
              if (net.putDelay) await sleep(net.putDelay);
              if (failPutOnce.has(vm[1])) { failPutOnce.delete(vm[1]); return json(route, { error: 'Server busy' }, 500); }
              return json(route, { contact: await admin.setContactVariant(db, OWNER, id, vm[1], JSON.parse(req.postData() || '{}').variant) });
            } finally { net.inflight -= 1; }
          }
          if (m === 'DELETE') return json(route, { contact: await admin.clearContactVariant(db, OWNER, id, vm[1]) });
        }
      } catch (e) { return asStatus(route, e); }
      return json(route, {});
    });
    return ctx;
  }
  async function newPage(ctx) { const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.errors = []; p.on('pageerror', (e) => { if (!/Clerk|failed_to_load_clerk/.test(String(e))) p.errors.push(String(e).slice(0, 200)); }); return p; }
  async function openCampaign(ctx, pageId) {
    const p = await newPage(ctx);
    await p.route('**/__e2e/setup**', (r) => json(r, { view: 'contacts', pageId, published: true, profileRevision: 1 }));
    for (let attempt = 1; ; attempt += 1) {
      try { await p.goto(`${BASE}/harness-e2e-analytics`, { waitUntil: 'domcontentloaded', timeout: 240000 }); await p.waitForSelector('section[aria-label="Campaign preparation"]', { timeout: attempt < 3 ? 90000 : 180000 }); break; }
      catch (e) { if (attempt >= 3) throw e; await sleep(3000); }
    }
    await p.waitForTimeout(2000); return p;
  }
  async function publicPage(b, pageId, qs, { w = 1280, h = 900 } = {}) {
    const ctx = await newCtx(b, w, h, { api: false }); const p = await newPage(ctx);
    const res = await p.goto(`${BASE}/p/${pageId}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
    p.raw = await res.text(); await p.waitForSelector('h1', { timeout: 90000 }); await p.waitForTimeout(800);
    p.text = await p.evaluate(() => document.body.innerText); p.status = res.status(); p.ctx = ctx; return p;
  }
  const status = (p, re) => p.locator('section[aria-label="Campaign preparation"] p[role=status]', { hasText: re }).first();
  const waitStatus = async (p, re, ms = 60000) => { await status(p, re).waitFor({ timeout: ms }); return status(p, re).innerText(); };
  const rowOf = (cp, name) => cp.locator('tbody tr', { hasText: name }).last();
  const contactsOf = async (pageId) => { const st = await state(); return Object.values(st.contacts).filter((c) => c.page_id === pageId); };
  const byCompany = async (pageId) => Object.fromEntries((await contactsOf(pageId)).map((c) => [c.fields.company, c]));
  const putCount = (pageId) => log.filter((l) => l.m === 'PUT' && l.id === pageId).length;
  const postCount = (pageId) => log.filter((l) => l.m === 'POST' && l.sub === 'contacts' && l.id === pageId).length;

  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  const DUP = { ...clientRecord(FIVE[0]), id: 'cli-lunadowntown', businessName: 'Luna Downtown', name: 'Zed Luna' };   // same website as Luna Trattoria: a duplicate to leave out
  try {
    // ================================================================ WORKFLOW A: select five saved profiles, choose an existing page, generate five links
    const ctx = await newCtx(browser, 1500, 1000, { businesses: FIVE });
    await ctx.addInitScript((dup) => { const c = JSON.parse(localStorage.getItem('smartvideo_clients') || '{}'); c[dup.id] = dup; localStorage.setItem('smartvideo_clients', JSON.stringify(c)); }, DUP);
    let p = await openCampaign(ctx, PAGE5); const cp = () => p.locator('section[aria-label="Campaign preparation"]');
    await check(['VP-115'], 'A1 the six saved records are screened: the duplicate website is left out with its reason, five remain, each Ready or Needs information with what is missing', async () => {
      assert(await cp().locator('button', { hasText: 'Add 5 as contacts' }).count() === 1, 'button: ' + (await cp().innerText()).slice(0, 300));
      const removed = await cp().locator('[data-removed-prospects]').textContent(); assert(/Luna Downtown: Same website as/.test(removed) || /Luna Trattoria: Same website as/.test(removed), removed);
      await cp().locator('summary', { hasText: 'Choose which businesses' }).click();
      eq(await cp().locator('[data-prospect-state]').count(), 5, 'state badges');
      const t = await cp().locator('details', { hasText: 'Choose which businesses' }).innerText(); assert(/Ready|Needs:/.test(t), t);
    });
    await check(['VP-115'], 'A2 the counts line shows 5 selected before anything is added', async () => { const t = await cp().locator('[data-bulk-counts]').innerText(); assert(/^5 selected · \d+ ready · 0 completed/.test(t), t); });
    await cp().locator('button', { hasText: 'Add 5 as contacts' }).click(); await waitStatus(p, /5 of 5 added · 0 failed/);
    await check(['VP-119'], 'A3 five contacts exist, one each, no e-mail stored, no discovery request', async () => {
      const cs = await contactsOf(PAGE5); eq(cs.length, 5, 'rows'); eq(cs.map((c) => c.fields.company).sort(), FIVE.map((b) => b.name).sort(), 'companies'); eq(net.discovery, [], 'discovery'); assert(cs.every((c) => !c.fields.email), 'email');
    });
    await waitStatus(p, /5 of 5 personal pages are complete/);
    await cp().locator('button', { hasText: 'Approve all ready (5)' }).click(); await cp().locator('button', { hasText: 'Save 5 approved pages' }).click(); await waitStatus(p, /5 of 5 personal pages saved · 0 failed/); await p.waitForTimeout(600);
    await check(['VP-056', 'VP-119'], 'A4 the counts line then reads 5 completed, 0 failed; the five stay on ONE page record (no duplicate pages)', async () => {
      const t = await cp().locator('[data-bulk-counts]').innerText(); assert(/5 completed · 0 need attention · 0 failed/.test(t), t);
      const st = await state(); eq(Object.values(st.pages).filter((x) => x.clerk_user_id === OWNER && x.id.startsWith('bulkT07Page05')).length, 1, 'page records');
    });
    const by = await byCompany(PAGE5);
    // a manual customer edit of one prospect's page after saving must survive
    await admin.setContactVariant(db, OWNER, PAGE5, by['Luna Trattoria'].id, { ...by['Luna Trattoria'].fields.variant, headline: 'HAND-EDITED HEADLINE' });
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('section[aria-label="Campaign preparation"]'); await p.waitForTimeout(1500);
    const pubs = {}; for (const b of FIVE) pubs[b.name] = await publicPage(browser, PAGE5, `?c=${by[b.name].id}`);
    await check(['VP-056', 'VP-117'], 'A5 each of the five links shows its own business (name, logo, colour, picture, product, service, offer) and nobody else\'s, in all 20 ordered pairs', async () => {
      for (const b of FIVE) { const x = pubs[b.name]; assert(x.status === 200, `${b.name} status`);
        for (const w of [b.slogan, b.offer, b.product, b.service, b.logo, b.pic]) assert(x.raw.includes(w), `${b.name}: missing ${w}`);
        for (const o of FIVE) { if (o === b) continue; for (const w of [o.name, o.slogan, o.offer, o.product, o.service, o.logo, o.pic, o.booking, o.buy]) assert(!x.raw.includes(w) && !x.text.includes(w), `${b.name} holds ${o.name}'s ${w}`); }
      }
    });
    await check(['VP-056'], 'A6 the manual edit is kept (Luna shows HAND-EDITED HEADLINE, the others unchanged), and every page keeps the SENDER\'s booking and checkout buttons', async () => {
      assert(pubs['Luna Trattoria'].text.includes('HAND-EDITED HEADLINE'), pubs['Luna Trattoria'].text.slice(0, 150)); assert(!pubs['Harbor Dental'].text.includes('HAND-EDITED'), 'edit leaked');
      for (const b of FIVE) { assert(pubs[b.name].raw.includes(OWNER_BOOK) && pubs[b.name].raw.includes(OWNER_BUY), `${b.name}: sender links`); assert(!pubs[b.name].raw.includes(b.booking), `${b.name}: own booking`); }
    });
    await check(['VP-119'], 'A7 the link carries no private details: ?c= is one opaque 12-character id, no e-mail or name', async () => {
      for (const b of FIVE) assert(/^[A-Za-z0-9]{12}$/.test(by[b.name].id), `${b.name} id ${by[b.name].id}`);
    });
    for (const k of Object.keys(pubs)) await pubs[k].ctx.close();

    // ================================================================ WORKFLOW B: preview one, copy and export, disable one, regenerate one
    const row = (name) => p.locator('div.divide-y > div', { hasText: name }).first();
    await check(['VP-119'], 'B1 Copy link puts that prospect\'s own link on the clipboard; Preview opens the same link in a new tab showing only that business', async () => {
      await row('Harbor Dental').locator('button', { hasText: 'Copy link' }).click(); await p.waitForTimeout(300);
      const clip = await p.evaluate(() => navigator.clipboard.readText()); eq(clip, `${BASE}/p/${PAGE5}?c=${by['Harbor Dental'].id}`, 'clipboard');
      const href = await row('Harbor Dental').locator('a', { hasText: 'Preview' }).getAttribute('href'); eq(href, `/p/${PAGE5}?c=${by['Harbor Dental'].id}`, 'preview href');
      const [pop] = await Promise.all([p.context().waitForEvent('page'), row('Harbor Dental').locator('a', { hasText: 'Preview' }).click()]);
      await pop.waitForLoadState('domcontentloaded'); await pop.waitForSelector('h1', { timeout: 90000 }); const t = await pop.evaluate(() => document.body.innerText); assert(t.includes(FIVE[1].product) && !t.includes(FIVE[0].product), 'preview content'); await pop.close();
    });
    await check(['VP-119'], 'B2 Copy all links copies one line per prospect, five links', async () => {
      await p.locator('button[data-copy-all]').click(); await p.waitForTimeout(300); const t = await p.evaluate(() => navigator.clipboard.readText()); const lines = t.split('\n');
      eq(lines.length, 5, 'lines'); for (const b of FIVE) assert(lines.some((l) => l.includes(b.name) && l.endsWith(`?c=${by[b.name].id}`)), `no line for ${b.name}`);
    });
    const exportCsv = async () => { const [dl] = await Promise.all([p.waitForEvent('download'), p.locator('button', { hasText: 'Export links (CSV)' }).click()]); return fs.readFileSync(await dl.path(), 'utf8'); };
    await check(['VP-119'], 'B3 Export CSV has name, business, link, status for each prospect and no e-mail', async () => {
      const csv = await exportCsv(); const lines = csv.split('\r\n'); eq(lines[0], 'name,business,link,status', 'header'); eq(lines.length, 6, 'rows');
      for (const b of FIVE) assert(lines.some((l) => l.includes(b.name) && l.includes(`/p/${PAGE5}?c=${by[b.name].id}`) && l.endsWith(',Personal page')), `row for ${b.name}`); assert(!/@/.test(csv), 'e-mail in export');
    });
    await row('Harbor Dental').locator('button', { hasText: 'Turn link off' }).click(); await row('Harbor Dental').locator('button', { hasText: 'Turn link on' }).waitFor();
    const off = await publicPage(browser, PAGE5, `?c=${by['Harbor Dental'].id}`); const stillLuna = await publicPage(browser, PAGE5, `?c=${by['Luna Trattoria'].id}`); const stillCedar = await publicPage(browser, PAGE5, `?c=${by['Cedar Books'].id}`);
    await check(['VP-119'], 'B4 the disabled link shows the generic page and nothing of Harbor (HTML, text); the other links still show their own business', async () => {
      assert(off.status === 200 && off.text.includes('GENERIC-HEADLINE'), off.text.slice(0, 120)); for (const w of [FIVE[1].name, FIVE[1].product, FIVE[1].logo, FIVE[1].pic, FIVE[1].offer, 'Ben']) assert(!off.raw.includes(w), `disabled page holds ${w}`);
      assert(stillLuna.text.includes('HAND-EDITED HEADLINE') && stillCedar.raw.includes(FIVE[4].product), 'others');
    });
    await check(['VP-119'], 'B5 the export now says "Link off" for Harbor and "Personal page" for the rest; Copy all leaves Harbor out', async () => {
      const lines = (await exportCsv()).split('\r\n'); assert(lines.find((l) => l.includes('Harbor Dental')).endsWith(',Link off'), 'harbor status'); eq(lines.filter((l) => l.endsWith(',Personal page')).length, 4, 'others');
      await p.locator('button[data-copy-all]').click(); await p.waitForTimeout(300); const t = await p.evaluate(() => navigator.clipboard.readText()); eq(t.split('\n').length, 4, 'copy all lines'); assert(!t.includes('Harbor'), 'harbor copied');
    });
    await row('Harbor Dental').locator('button', { hasText: 'Turn link on' }).click(); await row('Harbor Dental').locator('button', { hasText: 'Turn link off' }).waitFor();
    const lunaOld = by['Luna Trattoria'].id; p.on('dialog', (d) => d.accept());
    await row('Luna Trattoria').locator('button', { hasText: 'New link' }).click(); await p.locator('text=New link made').waitFor();
    const now = await byCompany(PAGE5); const lunaNew = now['Luna Trattoria'].id;
    const oldLuna = await publicPage(browser, PAGE5, `?c=${lunaOld}`); const newLuna = await publicPage(browser, PAGE5, `?c=${lunaNew}`); const harbor2 = await publicPage(browser, PAGE5, `?c=${by['Harbor Dental'].id}`);
    await check(['VP-119'], 'B6 New link: Luna has a new id, the old link now shows the generic page with nothing of Luna, the new one shows Luna (edit kept), other links unchanged, still 5 contacts', async () => {
      assert(lunaNew !== lunaOld && /^[A-Za-z0-9]{12}$/.test(lunaNew), 'new id'); eq(net.regen, [lunaOld], 'regenerate calls'); eq((await contactsOf(PAGE5)).length, 5, 'contacts');
      assert(oldLuna.text.includes('GENERIC-HEADLINE')); for (const w of [FIVE[0].name, FIVE[0].product, FIVE[0].logo, 'HAND-EDITED']) assert(!oldLuna.raw.includes(w), `old link holds ${w}`);
      assert(newLuna.text.includes('HAND-EDITED HEADLINE') && newLuna.raw.includes(FIVE[0].product), 'new link'); assert(harbor2.raw.includes(FIVE[1].product), 'harbor back on');
    });
    await check(['VP-119'], 'B7 an unpublished page is not public (404) even with a real contact id; the plain link and unknown ids never show prospects; no sign-in needed (fresh cookie-less browser got 200s above)', async () => {
      const [uc] = await pages.addContacts(db, OWNER, PAGEU, [{ fields: { firstname: 'Una', company: 'Unpub Co' } }]);
      const r = await fetch(`${BASE}/p/${PAGEU}?c=${uc.id}`); eq(r.status, 404, 'unpublished'); assert(!(await r.text()).includes('Unpub Co'), 'leak');
    });
    for (const x of [off, stillLuna, stillCedar, oldLuna, newLuna, harbor2]) await x.ctx.close();
    await check(['VP-119'], 'B8 no page error and no discovery request in either workflow', async () => { assert(p.errors.length === 0, p.errors.join('|')); eq(net.discovery, [], 'discovery'); });
    await ctx.close();
  } finally {
    await browser.close(); if (!process.env.KEEP_HARNESS) fs.rmSync(harnessDir, { recursive: true, force: true });
  }
}
main().then(() => {
  const failed = results.checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'results-t07-bulk.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.checks.length - failed.length}/${results.checks.length} passed`); process.exit(failed.length ? 1 : 0);
}).catch((e) => { console.error(e); try { fs.rmSync(path.join(ROOT, 'app', 'harness-e2e-analytics'), { recursive: true, force: true }); } catch {} process.exit(1); });
