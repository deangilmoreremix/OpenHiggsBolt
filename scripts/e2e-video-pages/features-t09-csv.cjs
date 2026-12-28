// Task 09 CSV route: a CSV of 5 businesses goes through the EXISTING Personal links importer (file chooser, column mapping, preview, Import) into the REAL campaign panel,
// then the REAL panel prepares, reviews, approves and saves one personal page per business and the REAL public page shows each business only its own words.
//   SPECS=t09-csv bash scripts/e2e-video-pages/run.sh   (see features-t09-bulk.cjs for the stand-ins; same ones here, NOT production verification)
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

const OWNER = 'user_bulk'; const PAGE5 = 'bulkT09CsvPage5';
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
  await seedPage(pageRow(PAGE5), true);

  const log = []; const net = { discovery: [], inflight: 0, maxInflight: 0, addInflight: 0, maxAdd: 0, putDelay: 0, putMaxSeen: 0 };
  const failPutOnce = new Set(); let storeThen500 = false;
  const asStatus = (route, e) => (e && e.status ? json(route, { error: e.message, code: e.code }, e.status) : json(route, { error: 'Something went wrong' }, 500));
  const svgFor = (url) => { const c = COLORS[Math.abs([...url].reduce((a, ch) => a + ch.charCodeAt(0), 0)) % COLORS.length]; return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${c}"/></svg>`; };
  async function newCtx(b, w, h, { api = true, businesses = null } = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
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
  try {
    const ctx = await newCtx(browser, 1500, 1000, { businesses: FIVE });
    const p = await openCampaign(ctx, PAGE5); const cp = () => p.locator('section[aria-label="Campaign preparation"]');
    const csvText = ['First name,Email,Company,City', ...FIVE.map((b, i) => `${b.first},${b.first.toLowerCase()}.${i}@csv-import.test,"${b.name}",Springfield`)].join('\n');
    await check(['VP-115'], 'the existing importer reads a CSV of 5 businesses: columns are mapped automatically and the preview says 5 ready, none skipped', async () => {
      await p.locator('input[type=file]').first().setInputFiles({ name: 'businesses.csv', mimeType: 'text/csv', buffer: Buffer.from(csvText) });
      await p.locator('button', { hasText: 'Import 5' }).waitFor({ timeout: 30000 });
      const t = await p.locator('body').innerText(); assert(/5 ready to import/.test(t), '5 ready: ' + t.slice(t.indexOf('ready') - 60, t.indexOf('ready') + 80)); assert(!/skipped/.test(t.slice(t.indexOf('ready to import'), t.indexOf('ready to import') + 120)), 'skipped shown');
    });
    await shot(p, 'browser-verify-t09-csv-preview');
    await p.locator('button', { hasText: 'Import 5' }).click();
    await check(['VP-115', 'VP-119'], 'Import stores 5 contacts, one per business, with their company and first name (stand-in database)', async () => {
      await sleep(1500); const cs = await contactsOf(PAGE5); eq(cs.length, 5, 'rows'); eq(cs.map((c) => c.fields.company).sort(), FIVE.map((b) => b.name).sort(), 'companies');
      eq(cs.map((c) => c.fields.firstname).sort(), FIVE.map((b) => b.first).sort(), 'first names'); eq(postCount(PAGE5), 1, 'one POST');
    });
    await check(['VP-120', 'VP-056'], 'the campaign panel picks the imported contacts up and finds each one\'s saved profile: 5 of 5 personal pages complete, no discovery request', async () => {
      await waitStatus(p, /5 of 5 personal pages are complete/); eq(net.discovery, [], 'discovery calls');
    });
    await check(['VP-116'], 'the review of an imported contact shows that business\'s own words and nothing of the others', async () => {
      const row = rowOf(cp(), 'Luna'); await row.locator('summary', { hasText: 'Review' }).click(); const t = await row.innerText(); const L0 = FIVE[0];
      for (const w of [`video for ${L0.name}`, `Subheading: ${L0.slogan}`, `Offer: ${L0.offer}`, L0.product, L0.service]) assert(t.includes(w), `missing ${w}`);
      assert(!/Harbor|Summit|Orchid|Cedar/.test(t), 'other business in review');
    });
    await cp().locator('button', { hasText: 'Approve all ready (5)' }).click(); await cp().locator('button', { hasText: 'Save 5 approved pages' }).click();
    await waitStatus(p, /5 of 5 personal pages saved · 0 failed/);
    await check(['VP-121', 'VP-123'], 'saving writes one variant per imported contact (5 requests, 5 contacts each with a headline)', async () => {
      await sleep(600); eq(putCount(PAGE5), 5, 'PUTs'); const cs = await contactsOf(PAGE5); assert(cs.every((c) => c.fields.variant && c.fields.variant.headline), 'variants');
    });
    await shot(p, 'browser-verify-t09-csv-saved', { fullPage: true });
    const by = await byCompany(PAGE5); const pubs = {};
    for (const b of FIVE) pubs[b.name] = await publicPage(browser, PAGE5, `?c=${by[b.name].id}`);
    await check(['VP-117', 'VP-056', 'VP-046'], 'each imported contact\'s link shows its own name, logo, colour, subheading, offer, product and service, and no generic words', async () => {
      for (const b of FIVE) {
        const x = pubs[b.name]; assert(x.status === 200, `${b.name} status ${x.status}`);
        for (const w of [`video for ${b.name}`, b.slogan, b.offer, b.product, b.service]) assert(x.text.includes(w) && x.raw.includes(w), `${b.name}: missing "${w}"`);
        assert(x.raw.includes(b.logo) && x.raw.includes(b.pic), `${b.name}: pictures`); assert(x.raw.toLowerCase().includes(b.accent), `${b.name}: accent`);
        assert(!x.text.includes('GENERIC-HEADLINE') && !x.text.includes('GENERIC-OFFER') && !x.text.includes('Generic product') && !x.text.includes('Generic service'), `${b.name}: generic text left`);
      }
    });
    await check(['VP-117', 'VP-056'], 'no business\'s words, pictures, logos, colours or links appear on another imported business\'s page (all 20 ordered pairs)', async () => {
      for (const a of FIVE) for (const o of FIVE) { if (a === o) continue; const x = pubs[a.name];
        for (const w of [o.name, o.slogan, o.offer, o.product, o.service, o.logo, o.pic, o.booking, o.buy]) assert(!x.raw.includes(w) && !x.text.includes(w), `${a.name}'s page holds ${o.name}'s "${w}"`);
        assert(!x.raw.toLowerCase().includes(o.accent), `${a.name}'s page holds ${o.name}'s colour`);
      }
    });
    await check(['VP-056'], 'the CSV e-mail addresses never appear on any public page; the plain link still shows the standard page', async () => {
      for (const b of FIVE) assert(!pubs[b.name].raw.includes('csv-import.test'), `${b.name}: e-mail leaked`);
      const plain = await publicPage(browser, PAGE5, ''); assert(plain.text.includes('GENERIC-HEADLINE') && !plain.raw.includes('csv-import.test'), 'plain page'); await plain.ctx.close();
    });
    await check(['VP-115', 'VP-123'], 'importing the same CSV again adds nothing: the importer marks all 5 as already in the list', async () => {
      await p.locator('input[type=file]').first().setInputFiles({ name: 'again.csv', mimeType: 'text/csv', buffer: Buffer.from(csvText) }); await sleep(800);
      const t = await p.locator('body').innerText(); assert(/0 ready to import/.test(t) && /skipped/.test(t), 'dupes: ' + t.slice(t.indexOf('ready') - 40, t.indexOf('ready') + 160));
      eq((await contactsOf(PAGE5)).length, 5, 'rows still 5');
    });
    await check(['VP-056'], 'no page error in the CSV run', async () => { assert(p.errors.length === 0, p.errors.join('|')); });
    for (const b of FIVE) await pubs[b.name].ctx.close(); await ctx.close();
  } finally {
    await browser.close(); if (!process.env.KEEP_HARNESS) fs.rmSync(harnessDir, { recursive: true, force: true });
  }
  results.notTestable.push({ vp: 'VP-115', reason: 'Stand-ins only: real Clerk, the real Supabase table and a live discovery worker are not available. The CSV is imported through the existing importer; saved businesses come from seeded localStorage.' });
}
main().then(() => {
  const failed = results.checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'results-t09-csv.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.checks.length - failed.length}/${results.checks.length} passed`); process.exit(failed.length ? 1 : 0);
}).catch((e) => { console.error(e); try { fs.rmSync(path.join(ROOT, 'app', 'harness-e2e-analytics'), { recursive: true, force: true }); } catch {} process.exit(1); });
