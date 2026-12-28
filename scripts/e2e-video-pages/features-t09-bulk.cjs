// Task 09 (bulk personalized Video Pages): the REAL campaign panel (Personal links tab) + the REAL server functions + the REAL public page,
// driven in Chromium with 5 businesses and then a controlled batch of 30.
//   E2E_OUT=<dir> PORT=3811 FAKE_PORT=54811 SB=http://127.0.0.1:54811 SPECS=t09-bulk bash scripts/e2e-video-pages/run.sh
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

const OWNER = 'user_bulk'; const PAGE5 = 'bulkT09Page05'; const PAGE30 = 'bulkT09Page30';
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
  await seedPage(pageRow(PAGE5), true); await seedPage(pageRow(PAGE30), true);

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
    // ================================================================ 5 businesses
    const ctx = await newCtx(browser, 1500, 1000, { businesses: FIVE });
    let p = await openCampaign(ctx, PAGE5); const cp = () => p.locator('section[aria-label="Campaign preparation"]');
    await check(['VP-115', 'VP-119'], 'the panel lists the 5 saved businesses to choose from (all ticked) and the button counts them', async () => {
      assert(await cp().locator('button', { hasText: 'Add 5 as contacts' }).count() === 1, 'button');
      await cp().locator('summary', { hasText: 'Choose which businesses' }).click();
      eq(await cp().locator('input[type=checkbox][aria-label^="Include "]').count(), 5, 'boxes'); eq(await cp().locator('input[type=checkbox][aria-label^="Include "]:checked').count(), 5, 'ticked');
    });
    await check(['VP-115'], 'unticking one business changes the button to 4; Select none disables it; Select all brings 5 back', async () => {
      await cp().locator('input[aria-label="Include Cedar Books"]').uncheck(); assert(await cp().locator('button', { hasText: 'Add 4 as contacts' }).count() === 1, 'button 4');
      await cp().locator('button', { hasText: 'Select none' }).click(); assert(await cp().locator('button', { hasText: 'Add 0 as contacts' }).isDisabled(), 'disabled');
      await cp().locator('button', { hasText: 'Select all' }).click(); await cp().locator('input[aria-label="Include Cedar Books"]').uncheck();
      assert(await cp().locator('button', { hasText: 'Add 4 as contacts' }).count() === 1, 'button 4 again');
    });
    // the server stores the first chunk but the answer is lost (a dropped connection): the batch says failed, Retry must not create duplicates
    storeThen500 = true;
    await cp().locator('button', { hasText: 'Add 4 as contacts' }).click(); await waitStatus(p, /0 of 4 added · 4 failed/);
    await check(['VP-123', 'VP-119'], 'a dropped answer shows 4 failed, but the contacts really were stored once (4 rows)', async () => { eq((await contactsOf(PAGE5)).length, 4, 'contact rows'); eq(postCount(PAGE5), 1, 'POSTs'); });
    await cp().locator('button', { hasText: /Retry failed \(4\)/ }).click(); await waitStatus(p, /4 of 4 added · 0 failed/);
    await check(['VP-123', 'VP-119'], 'Retry counts the stored contacts as added and sends nothing again: still 4 rows, still 1 POST, each business once', async () => {
      const cs = await contactsOf(PAGE5); eq(cs.length, 4, 'rows after retry'); eq(postCount(PAGE5), 1, 'POSTs after retry');
      eq(cs.map((c) => c.fields.company).sort(), ['Harbor Dental', 'Luna Trattoria', 'Orchid Spa', 'Summit Bikes'], 'companies');
    });
    await check(['VP-119'], 'the unticked business (Cedar Books) was not added; no email is sent to the contacts table', async () => {
      assert(!(await byCompany(PAGE5))['Cedar Books'], 'Cedar added'); assert((await contactsOf(PAGE5)).every((c) => !c.fields.email), 'email stored');
    });
    await waitStatus(p, /4 of 4 personal pages are complete/);
    await check(['VP-120', 'VP-056'], 'all four pages are complete from the cached profiles; no discovery request was made', async () => { eq(net.discovery, [], 'discovery calls'); });
    // review panel: fields are mapped per business
    await check(['VP-116', 'VP-056'], 'the review of Luna shows her own name, picture, colour, subheading, offer, product and service - and nothing of the others', async () => {
      const row = rowOf(cp(), 'Luna'); await row.locator('summary', { hasText: 'Review' }).click(); const t = await row.innerText(); const L = FIVE[0];
      for (const w of [`video for ${L.name}`, 'Picture:', 'Logo: included', L.accent, `Subheading: ${L.slogan}`, `Offer: ${L.offer}`, L.product, L.service]) assert(t.includes(w), `missing ${w} in ${t.slice(0, 500)}`);
      assert(!/ENDED-OFFER/.test(t), 'ended offer shown'); assert(!/Harbor|Summit|Orchid/.test(t), 'other business in review');
      assert(!/Booking link|Checkout link/.test(t), 'links shown while the option is off');
    });
    await shot(p, 'browser-verify-t09-bulk-review', { fullPage: true });

    // ---- save: one fails once, the others are kept, Retry sends only the failed one
    const by0 = await byCompany(PAGE5); failPutOnce.add(by0['Harbor Dental'].id);
    await cp().locator('button', { hasText: 'Approve all ready (4)' }).click(); await cp().locator('button', { hasText: 'Save 4 approved pages' }).click();
    await waitStatus(p, /3 of 4 personal pages saved · 1 failed/);
    await check(['VP-123', 'VP-121'], 'save of 4: Harbor fails once (reason and attempt shown), the other three are saved and kept', async () => { const ft = await cp().innerText(); assert(/Harbor[^\n]*: [^\n]*\(attempt 1 of 3\)/.test(ft), 'failure reason: ' + ft.slice(ft.indexOf('failed') - 50, ft.indexOf('failed') + 300)); eq(putCount(PAGE5), 4, 'PUTs so far'); });
    await cp().locator('button', { hasText: 'Retry failed pages (1)' }).click(); await waitStatus(p, /4 of 4 personal pages saved · 0 failed/); await p.waitForTimeout(600);
    await check(['VP-123', 'VP-121'], 'Retry sent exactly one more request (5 in all) and created no duplicate: 4 contacts, each with one variant', async () => {
      eq(putCount(PAGE5), 5, 'PUTs'); const cs = await contactsOf(PAGE5); eq(cs.length, 4, 'contacts'); assert(cs.every((c) => c.fields.variant && c.fields.variant.headline), 'variants');
    });

    // ---- every personal link shows its own business
    const by = await byCompany(PAGE5); const four = FIVE.slice(0, 4);
    const pubs = {}; for (const b of four) pubs[b.name] = await publicPage(browser, PAGE5, `?c=${by[b.name].id}`);
    await check(['VP-117', 'VP-056', 'VP-046'], 'each of the 4 links shows its own name, logo, colour, subheading, offer, product and service (server-rendered), and the generic words are gone', async () => {
      for (const b of four) {
        const x = pubs[b.name]; assert(x.status === 200, `${b.name} status ${x.status}`);
        for (const w of [`video for ${b.name}`, b.slogan, b.offer, b.product, b.service]) assert(x.text.includes(w) && x.raw.includes(w), `${b.name}: missing "${w}"`);
        assert(x.raw.includes(b.logo), `${b.name}: logo`); assert(x.raw.toLowerCase().includes(b.accent), `${b.name}: accent`);
        assert(!x.text.includes('GENERIC-HEADLINE') && !x.text.includes('GENERIC-OFFER') && !x.text.includes('Generic product') && !x.text.includes('Generic service'), `${b.name}: generic text left: ${x.text.slice(0, 200)}`);
        assert(x.raw.includes(b.pic), `${b.name}: picture`);
      }
    });
    await check(['VP-117', 'VP-056'], 'no business\'s words, pictures, logos, colours or links appear on another business\'s page (all 12 ordered pairs)', async () => {
      for (const a of four) for (const o of four) { if (a === o) continue; const x = pubs[a.name];
        for (const w of [o.name, o.slogan, o.offer, o.product, o.service, o.logo, o.pic, o.booking, o.buy]) assert(!x.raw.includes(w) && !x.text.includes(w), `${a.name}'s page holds ${o.name}'s "${w}"`);
        assert(!x.raw.toLowerCase().includes(o.accent), `${a.name}'s page holds ${o.name}'s colour`);
      }
    });
    await check(['VP-117'], 'the sender\'s own booking and checkout buttons are untouched while the option is off, and the offered links of the businesses are not on any page', async () => {
      for (const b of four) { const x = pubs[b.name]; assert(x.raw.includes(OWNER_BOOK) && x.raw.includes(OWNER_BUY), `${b.name}: owner links`); assert(!x.raw.includes(b.booking) && !x.raw.includes(b.buy), `${b.name}: own links on page`); assert(!x.raw.includes('evil.test'), 'unlisted host'); }
    });
    await shot(pubs['Luna Trattoria'], 'browser-verify-t09-luna-public', { fullPage: false });
    for (const k of Object.keys(pubs)) await pubs[k].ctx.close();
    const gen = await publicPage(browser, PAGE5, ''); const unknown = await publicPage(browser, PAGE5, '?c=doesNotExist1'); const cedar = FIVE[4];
    await check(['VP-117', 'VP-056'], 'the plain link and an unknown personal id show the generic page and none of the businesses\' content', async () => {
      for (const x of [gen, unknown]) { assert(x.text.includes('GENERIC-HEADLINE'), x.text.slice(0, 120)); for (const b of FIVE) for (const w of [b.name, b.offer, b.product, b.logo]) assert(!x.raw.includes(w), `generic page holds "${w}"`); }
    });
    await gen.ctx.close(); await unknown.ctx.close();

    // ---- existing pages are never overwritten; the 5th business is added later; its own page does not touch the others
    await admin.setContactVariant(db, OWNER, PAGE5, by['Luna Trattoria'].id, { ...by['Luna Trattoria'].fields.variant, headline: 'HAND-EDITED HEADLINE' });
    await p.close(); p = await openCampaign(ctx, PAGE5);
    if (await cp().locator('button', { hasText: 'Dismiss' }).count()) await cp().locator('button', { hasText: 'Dismiss' }).first().click();   // the finished batch of the first run is still shown after a reload
    await check(['VP-116', 'VP-121'], 'after a reload only the business not yet a contact is offered (Cedar Books), nothing is re-added', async () => { assert(await cp().locator('button', { hasText: 'Add 1 as contacts' }).count() === 1, await cp().innerText()); });
    const putsBefore = putCount(PAGE5);
    await cp().locator('button', { hasText: 'Add 1 as contacts' }).click(); await waitStatus(p, /1 of 1 added/); await waitStatus(p, /5 of 5 personal pages are complete/);
    await check(['VP-116', 'VP-121'], 'Approve all ready offers ONLY the new page (Cedar); the four saved pages are not offered again, and the hand-edited one stays as it is', async () => {
      eq(await cp().locator('button', { hasText: /Approve all ready \(1\)/ }).count(), 1, 'approve all label'); eq((await contactsOf(PAGE5)).length, 5, 'contacts');
      await cp().locator('button', { hasText: 'Approve all ready (1)' }).click(); await cp().locator('button', { hasText: 'Save 1 approved page' }).click(); await waitStatus(p, /1 of 1 personal pages saved · 0 failed/); await p.waitForTimeout(500);
      eq(putCount(PAGE5) - putsBefore, 1, 'PUTs for the 5th'); const now = await byCompany(PAGE5); eq(now['Luna Trattoria'].fields.variant.headline, 'HAND-EDITED HEADLINE', 'hand-edited kept');
      for (const b of four.slice(1)) eq(now[b.name].fields.variant, by[b.name].fields.variant, `${b.name} unchanged`);
    });
    const hand = await publicPage(browser, PAGE5, `?c=${by['Luna Trattoria'].id}`);
    await check(['VP-117'], 'Luna\'s page still shows the hand-edited headline; the new Cedar page shows Cedar only', async () => {
      assert(hand.text.includes('HAND-EDITED HEADLINE'), hand.text.slice(0, 150)); const ced = await publicPage(browser, PAGE5, `?c=${(await byCompany(PAGE5))['Cedar Books'].id}`);
      assert(ced.text.includes(cedar.product) && ced.raw.includes(cedar.logo) && !ced.raw.includes(FIVE[0].product), 'cedar page'); await ced.ctx.close();
    });
    await hand.ctx.close();

    // ---- booking / purchase links of each business, only when turned on and only on calendar / checkout buttons
    await cp().locator('button', { hasText: 'Remove' }).first().waitFor();
    await rowOf(cp(), 'Harbor').locator('button', { hasText: 'Remove' }).click(); await status(p, /Removed\. That personal link now shows your standard page/).waitFor();
    await cp().locator('label', { hasText: 'Use each business' }).locator('input').check(); await p.waitForTimeout(500);
    await rowOf(cp(), 'Harbor').locator('summary', { hasText: 'Review' }).click();
    await check(['VP-116', 'VP-117'], 'with the option on, Harbor\'s review lists its own booking and checkout link; the unlisted host is not offered', async () => {
      const t = await rowOf(cp(), 'Harbor').innerText(); assert(t.includes(`Booking link: ${FIVE[1].booking}`) && t.includes(`Checkout link: ${FIVE[1].buy}`) && !t.includes('evil.test'), t.slice(0, 600));
    });
    await rowOf(cp(), 'Harbor').locator('input[type=checkbox]').check(); await cp().locator('button', { hasText: 'Save 1 approved page' }).click(); await waitStatus(p, /1 of 1 personal pages saved · 0 failed/); await p.waitForTimeout(500);
    const harbor = await publicPage(browser, PAGE5, `?c=${by['Harbor Dental'].id}`); const luna2 = await publicPage(browser, PAGE5, `?c=${by['Luna Trattoria'].id}`);
    await check(['VP-117', 'VP-086'], 'Harbor\'s page now carries Harbor\'s calendar and checkout links in place of the sender\'s; Luna\'s page still has the sender\'s; the plain "Learn more" button is unchanged on both', async () => {
      assert(harbor.raw.includes(FIVE[1].booking) && harbor.raw.includes(FIVE[1].buy) && !harbor.raw.includes(OWNER_BOOK) && !harbor.raw.includes(OWNER_BUY), 'harbor links');
      assert(luna2.raw.includes(OWNER_BOOK) && luna2.raw.includes(OWNER_BUY) && !luna2.raw.includes(FIVE[1].booking), 'luna links'); assert(harbor.raw.includes('https://example.com/learn') && luna2.raw.includes('https://example.com/learn'), 'learn more');
    });
    await harbor.ctx.close(); await luna2.ctx.close();
    await check(['VP-056'], 'no page error in the panel for the 5-business run', async () => { assert(p.errors.length === 0, p.errors.join('|')); });
    await ctx.close();

    // ================================================================ 30 businesses, bounded concurrency, cancel, resume
    const ctx30 = await newCtx(browser, 1500, 1000, { businesses: THIRTY });
    net.putDelay = 400; net.maxInflight = 0; net.maxAdd = 0;
    const p30 = await openCampaign(ctx30, PAGE30); const c30 = () => p30.locator('section[aria-label="Campaign preparation"]');
    const t0 = Date.now(); await c30().locator('button', { hasText: 'Add 30 as contacts' }).click(); await waitStatus(p30, /30 of 30 added · 0 failed/, 120000);
    await check(['VP-115', 'VP-121'], 'adding 30 businesses: 6 requests of 5 (never two at once), 30 distinct contacts, no discovery', async () => {
      eq(postCount(PAGE30), 6, 'POSTs'); eq(net.maxAdd, 1, 'max add in flight'); const cs = await contactsOf(PAGE30); eq(cs.length, 30, 'rows'); eq(new Set(cs.map((c) => c.fields.company)).size, 30, 'distinct'); eq(net.discovery, [], 'discovery');
    });
    await waitStatus(p30, /30 of 30 personal pages are complete/);
    await c30().locator('button', { hasText: 'Approve all ready (30)' }).click(); await c30().locator('button', { hasText: 'Save 30 approved pages' }).click();
    await waitStatus(p30, /(?:[1-9]|1\d) of 30 personal pages saved/, 60000);
    await c30().locator('button', { hasText: 'Cancel saving' }).click(); await sleep(1500);
    const afterCancel = await waitStatus(p30, /cancelled/, 30000); const savedAtCancel = Number((/(\d+) of 30 personal pages saved/.exec(afterCancel) || [])[1]); const putsAtCancel = putCount(PAGE30);
    await check(['VP-122', 'VP-121'], 'Cancel stops after the running chunk: some pages saved, the rest waiting ("cancelled (saved pages are kept)"), saved pages kept', async () => {
      assert(savedAtCancel >= 5 && savedAtCancel < 30, afterCancel); assert(/cancelled \(saved pages are kept\)/.test(afterCancel), afterCancel);
      const cs = await contactsOf(PAGE30); eq(cs.filter((c) => c.fields.variant).length, savedAtCancel, 'variants stored = reported'); eq(putsAtCancel, savedAtCancel, 'PUTs = saved');
    });
    await c30().locator('button', { hasText: 'Resume saving' }).click(); await waitStatus(p30, /30 of 30 personal pages saved · 0 failed/, 120000); await p30.waitForTimeout(500);
    const secs = Math.round((Date.now() - t0) / 1000);
    await check(['VP-122', 'VP-121', 'VP-123'], 'Resume finishes the rest only: exactly 30 saves in all (no page saved twice), all 30 contacts have a variant', async () => {
      eq(putCount(PAGE30), 30, 'PUTs'); const cs = await contactsOf(PAGE30); eq(cs.filter((c) => c.fields.variant).length, 30, 'variants');
    });
    await check(['VP-121'], `concurrency stayed within the limit of 5 requests at once (max ${net.maxInflight}; the batch took ${secs}s with 400 ms per save)`, async () => { assert(net.maxInflight >= 2 && net.maxInflight <= 5, `max in flight ${net.maxInflight}`); });
    await shot(p30, 'browser-verify-t09-bulk-30', { fullPage: false });
    const by30 = await byCompany(PAGE30);
    await check(['VP-117', 'VP-056'], 'first, middle and last of the 30 each show their own business and none of the others (checked against all 30 names)', async () => {
      for (const b of [THIRTY[0], THIRTY[14], THIRTY[29]]) {
        const x = await publicPage(browser, PAGE30, `?c=${by30[b.name].id}`);
        assert(x.text.includes(`video for ${b.name}`) && x.raw.includes(b.logo) && x.text.includes(b.product) && x.text.includes(b.offer), `${b.name}: ${x.text.slice(0, 150)}`);
        for (const o of THIRTY) { if (o === b) continue; assert(!x.raw.includes(o.logo) && !x.text.includes(o.product) && !x.text.includes(o.offer), `${b.name} page holds ${o.name}`); }
        await x.ctx.close();
      }
    });
    await check(['VP-056'], 'no page error in the 30-business run', async () => { assert(p30.errors.length === 0, p30.errors.join('|')); });
    await ctx30.close();

    // ================================================================ access control on the real routes
    const sctx = await newCtx(browser, 800, 600, { api: false }); const sp = await newPage(sctx); await sp.goto(`${BASE}/p/${PAGE5}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await check(['VP-056'], 'the real owner routes refuse a signed-out browser (401) for adding contacts and saving a variant, and another owner cannot save one (404)', async () => {
      const cid = (await byCompany(PAGE5))['Luna Trattoria'].id; const before = JSON.stringify((await state()).contacts);
      const r = await sp.evaluate(async ({ id, cid }) => ({ add: (await fetch(`/api/landing-pages/${id}/contacts`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ contacts: [{ fields: { company: 'Hijack' } }] }) })).status, put: (await fetch(`/api/landing-pages/${id}/contacts/${cid}/variant`, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ variant: { headline: 'x' } }) })).status }), { id: PAGE5, cid });
      eq(r, { add: 401, put: 401 }, 'statuses'); let st = 0; try { await admin.setContactVariant(db, 'user_other', PAGE5, cid, { headline: 'hijack' }); } catch (e) { st = e.status; } eq(st, 404, 'other owner');
      assert(JSON.stringify((await state()).contacts) === before, 'database changed');
    });
    await sctx.close();
  } finally {
    await browser.close(); if (!process.env.KEEP_HARNESS) fs.rmSync(harnessDir, { recursive: true, force: true });
  }
  results.notTestable.push({ vp: 'VP-115', reason: 'CSV import of businesses is driven in features-t09-csv.cjs (the existing Personal links importer into this same panel), not here; real Clerk, the real Supabase table and a live discovery worker are not available in this environment.' });
}
main().then(() => {
  const failed = results.checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'results-t09-bulk.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.checks.length - failed.length}/${results.checks.length} passed`); process.exit(failed.length ? 1 : 0);
}).catch((e) => { console.error(e); try { fs.rmSync(path.join(ROOT, 'app', 'harness-e2e-analytics'), { recursive: true, force: true }); } catch {} process.exit(1); });
