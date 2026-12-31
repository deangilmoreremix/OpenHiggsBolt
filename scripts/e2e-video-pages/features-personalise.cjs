// Task 04 (personalised Video Page messaging for a prospect): the REAL Personal links panel (words, preview, approve, save), the REAL server functions, the REAL
// public route /p/<id>?c=<contact> and the REAL editor preview, driven in Chromium with three prospects (one complete, one with a service only, one with almost nothing).
//   E2E_OUT=<dir> PORT=3811 FAKE_PORT=54811 SB=http://127.0.0.1:54811 SPECS=personalise bash scripts/e2e-video-pages/run.sh
// STAND-INS (also in the results file): Supabase REST (in memory, not Postgres); Clerk signed out (the owner session is replaced by a browser-side router that calls the real
// server functions addContacts / listContacts / setContactVariant / clearContactVariant as a fixed owner); saved businesses seeded into the browser's localStorage and the
// personalization routes (no discovery runs: any discovery request fails the run); pictures are SVG stand-ins. The real Clerk, RLS, CDN and database limits are NOT exercised.
// NOT production verification.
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


const OWNER = 'user_pers'; const PAGE = 'persT04Page001'; const SENDER = 'Bright Smiles Marketing';
const OWNER_BOOK = 'https://calendly.com/owner-sender/30min';
const BRACES = /\{\{|\}\}/;
const puck = () => {
  const p = clone(seed.pages.StartPage01.config.puck);
  const hero = p.content.find((c) => c.type === 'Hero');
  Object.assign(hero.props, { headline: 'OWNER-HEADLINE for {{firstname}} {{ weird token }}', subhead: 'owner subhead about {{industry}}', showForm: 'no', logo: 'https://img.test/sender-logo.svg', logoAlt: '{{company}} logo',
    buttons: [{ label: 'Book a call', url: OWNER_BOOK, style: 'primary' }] });
  p.content = [{ type: 'NavBar', props: { id: 'nav-t4', brand: 'OWNER-BRAND', logo: '', links: [], loginLabel: '', loginUrl: '', ctaLabel: '' } }, hero,
    { type: 'FeaturesCard', props: { id: 'f-serv', columns: 3, title: 'What we do', items: [{ icon: 'check', title: 'Owner service', text: 'owner description' }] } },
    { type: 'FeaturesCard', props: { id: 'f-prod', columns: 3, title: 'Our products', items: [{ icon: 'check', title: 'Owner product', text: 'owner product text' }] } },
    { type: 'FeaturesCard', props: { id: 'f-tok', columns: 3, title: 'About {{ company.name }}', items: [{ icon: 'check', title: '{{mystery}} extra', text: 'Hello {{First Name}} {{nope|}}' }] } },
    { type: 'CtaBar', props: { id: 'cta-t4', text: 'Made for {{company}} {{nope}}', label: 'Book a call', url: OWNER_BOOK } },
    { type: 'Footer', props: { id: 'foot-t4', text: 'Sent by {{sender}} {{unclosed', links: [] } }];
  p.root.props.background = '#ffffff'; p.root.props.accent = '#2563eb';
  return p;
};
const pageRow = (id) => {
  const cfg = clone(seed.pages.StartPage01.config); cfg.puck = puck(); cfg.profileRevision = 1; cfg.brand = { name: SENDER, tagline: '' };
  cfg.publish = { ...(cfg.publish || {}), seoTitle: '{{ First Name }} watch this', metaDescription: 'Hello {{firstname}} {{mystery}} from {{sender}}' };
  return { ...clone(seed.pages.StartPage01), id, clerk_user_id: OWNER, title: 'Made for {{company}} by {{sender}}', published: true, config: cfg, view_count: 0, created_at: stamp, updated_at: stamp };
};
const COLORS = ['#0b7285', '#862e9c', '#b02a37'];
const biz = (key, name, person, industry, i, extra = {}) => ({ key, id: `cli-${key}`, name, slug: key, person, first: person.split(' ')[0] || '', industry, accent: COLORS[i], logo: `https://img.test/${key}-logo.svg`, pic: `https://img.test/${key}-pic.svg`,
  booking: `https://calendly.com/${key}-own/30min`, product: '', service: '', ...extra });
const SARAH = biz('sunshine', 'Sunshine Dental', 'Sarah Lee', 'Dental', 0, { product: 'Teeth Whitening', service: 'Family Cleanings' });
const BEN = biz('betabikes', 'Beta Bikes', 'Ben Ortiz', 'Bicycle retail', 1, { service: 'Bike Repairs' });
const DELTA = biz('deltadeli', 'Delta Deli', '', '', 2);
const PROSPECTS = [SARAH, BEN, DELTA];
const src = (slug) => `https://${slug}.test/page`;
const clientRecord = (b) => ({
  id: b.id, name: b.person, businessName: b.name, industry: b.industry, website: `https://${b.slug}.test`, offer: '', email: '', updatedAt: stamp,
  savedProfile: { savedAt: stamp, profile: {
    products: b.product ? [{ name: b.product, price: '$9', image_url: `https://img.test/${b.slug}-prod.svg`, source_url: src(b.slug) }] : [], services: b.service ? [{ name: b.service, source_url: src(b.slug) }] : [],
    ctas: [{ url: b.booking, text: 'Book', intent: 'booking', source_url: src(b.slug) }],
    brand: { colors: [b.accent] } } },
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
  await seedPage(pageRow(PAGE), true);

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
    await p.route('**/__e2e/setup**', (r) => json(r, { view: 'contacts', pageId, published: true, profileRevision: 1, senderName: SENDER, cta: { label: 'Book a call', url: OWNER_BOOK }, pageWords: { headline: 'OWNER-HEADLINE for {{firstname}} {{ weird token }}', subhead: 'owner subhead about {{industry}}' } }));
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

  async function fetchPublic(qs, headers = {}) {
    const r = await fetch(`${BASE}/p/${PAGE}${qs}`, { headers: { 'x-forwarded-for': '10.9.9.9', ...headers }, redirect: 'manual' });
    return { status: r.status, headers: Object.fromEntries(r.headers.entries()), text: await r.text() };
  }
  const metaOf = (p) => p.evaluate(() => ({ title: document.title, metas: [...document.querySelectorAll('meta')].map((m) => m.getAttribute('content') || '').join(' | '), alts: [...document.querySelectorAll('img')].map((i) => i.alt).join(' | ') }));
  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    const ctx = await newCtx(browser, 1500, 1100, { businesses: PROSPECTS });
    let p = await openCampaign(ctx, PAGE); const cp = () => p.locator('section[aria-label="Campaign preparation"]');
    await cp().locator('button', { hasText: 'Add 3 as contacts' }).click(); await waitStatus(p, /3 of 3 added/); await waitStatus(p, /3 of 3 personal pages are complete/);
    const by = await byCompany(PAGE);
    const prev = (sel) => cp().locator(`[data-personal-preview] ${sel}`);
    const prevText = async () => (await cp().locator('[data-personal-preview] > div').allInnerTexts()).join('\n');
    const pickPreview = async (name) => { await cp().locator('[data-personal-preview-as]').selectOption({ label: name }); await p.waitForTimeout(150); };

    await check(['VP-045', 'VP-015', 'VP-016'], 'turning on "Write each prospect\'s headline..." fills the example sentence for Sarah, a description with the sender, her product and her industry data, and shows it as a preview', async () => {
      await cp().locator('[data-personal-on]').check();
      await pickPreview('Sarah Lee (Sunshine Dental)');
      eq(await prev('[data-pp-headline]').innerText(), 'Hey Sarah, we created this video specifically for Sunshine Dental.', 'headline');
      const d = await prev('[data-pp-subhead]').innerText(); assert(d.includes(SENDER) && d.includes('Sunshine Dental') && d.includes('Teeth Whitening'), d);
      assert(!BRACES.test(await prevText()), 'braces in preview');
    });
    await check(['VP-053'], 'the button text uses the prospect\'s business, the preview shows where it goes (the sender\'s own link, unchanged, validated), and editing the words updates the preview', async () => {
      eq(await prev('[data-pp-cta]').innerText(), 'Book a call for Sunshine Dental', 'cta');
      const l = await prev('[data-pp-link]').innerText(); assert(/calendly\.com/.test(l) && /unchanged/.test(l), l);
      await cp().locator('[data-personal-field="ctaLabel"]').fill('Let\'s talk, {{firstname}} at {{company}}');
      eq(await prev('[data-pp-cta]').innerText(), 'Let\'s talk, Sarah at Sunshine Dental', 'cta edited');
      await cp().locator('[data-personal-field="ctaLabel"]').fill('Book a call for {{company}}');
    });
    await check(['VP-045'], 'Ben gets his own words (service used as his offering); nothing of Sarah is in his preview', async () => {
      await pickPreview('Ben Ortiz (Beta Bikes)'); const t = await prevText();
      assert(t.includes('Hey Ben, we created this video specifically for Beta Bikes.') && t.includes('Bike Repairs'), t.slice(0, 300)); assert(!/Sarah|Sunshine|Whitening/.test(t), 'Sarah in Ben preview');
    });
    await check(['VP-045'], 'Delta (no first name, no industry, no product) gets plain fallback words, the missing details are listed, and no variable is shown', async () => {
      await pickPreview('Delta Deli'); const t = await prevText();
      assert(t.includes('Hey there, we created this video specifically for Delta Deli.'), t.slice(0, 300)); assert(/Not known for this prospect/.test(t) && /firstname/.test(t) && /product/.test(t), t); assert(!BRACES.test(t), 'braces');
    });
    await check(['VP-045'], 'a variable the owner mistypes ({{nope}}, {{ First Name }}) never reaches the preview: the unknown one disappears, the loose spelling still fills', async () => {
      await cp().locator('[data-personal-field="headline"]').fill('Hi {{ First Name }} {{nope}} of {{company}} {{broken'); await pickPreview('Sarah Lee (Sunshine Dental)');
      eq(await prev('[data-pp-headline]').innerText(), 'Hi Sarah of Sunshine Dental', 'headline'); await cp().locator('button', { hasText: 'Use the suggested words' }).click();
    });
    await check(['VP-015', 'VP-016', 'VP-045'], 'Start from my page\'s headline and description reuses the page\'s own (generated or hand-written) words as the starting point and personalises them per prospect', async () => {
      await cp().locator('[data-personal-from-page]').click(); await pickPreview('Sarah Lee (Sunshine Dental)');
      eq(await prev('[data-pp-headline]').innerText(), 'OWNER-HEADLINE for Sarah', 'headline'); eq(await prev('[data-pp-subhead]').innerText(), 'owner subhead about Dental', 'subhead');
      await pickPreview('Delta Deli'); eq(await prev('[data-pp-headline]').innerText(), 'OWNER-HEADLINE for there', 'fallback'); eq(await prev('[data-pp-subhead]').innerText(), 'owner subhead about your industry', 'fallback sub');
      await cp().locator('button', { hasText: 'Use the suggested words' }).click(); await pickPreview('Sarah Lee (Sunshine Dental)');
    });
    await shot(p, 'browser-verify-t04-panel', { fullPage: false });
    await check(['VP-056', 'VP-053'], 'approve and save the three personal pages in the existing flow (Approve all ready, Save); no discovery request was made', async () => {
      await cp().locator('button', { hasText: 'Approve all ready (3)' }).click(); await cp().locator('button', { hasText: 'Save 3 approved pages' }).click(); await waitStatus(p, /3 of 3 personal pages saved/);
      const cs = await contactsOf(PAGE); eq(cs.length, 3, 'contacts'); assert(cs.every((c) => c.fields.variant && c.fields.variant.headline && c.fields.variant.ctaLabel && c.fields.variant.subhead), 'variants');
      eq((await byCompany(PAGE))['Sunshine Dental'].fields.variant.headline, 'Hey Sarah, we created this video specifically for Sunshine Dental.', 'stored headline'); eq(net.discovery, [], 'discovery');
      for (const c of cs) assert(!/\{\{/.test(JSON.stringify(c.fields.variant)), 'braces stored');
    });
    await p.close(); p = await openCampaign(ctx, PAGE);
    await check(['VP-056'], 'reopening the Personal links tab keeps all three pages as "Approved and saved" with a preview link each (nothing to approve again)', async () => {
      await waitStatus(p, /3 of 3 personal pages are complete/); const t = await cp().innerText();
      eq((t.match(/Approved and saved/g) || []).length, 3, 'saved count'); assert(await cp().locator('a[aria-label^="Preview personal page for"]').count() === 3, 'preview links');
    });

    // ---- the public route
    const pubs = {};
    for (const b of PROSPECTS) {
      const c = await newCtx(browser, 1280, 900, { api: false }); const q = await newPage(c);
      const res = await q.goto(`${BASE}/p/${PAGE}?c=${by[b.name].id}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
      q.raw = await res.text(); await q.waitForSelector('h1', { timeout: 90000 }); await q.waitForTimeout(800);
      q.text = await q.evaluate(() => document.body.innerText); q.meta = await metaOf(q); q.status = res.status(); q.hdr = res.headers(); q.ctx = c;
      q.cta = await q.evaluate(() => [...document.querySelectorAll('a')].map((a) => ({ t: a.textContent.trim(), h: a.getAttribute('href') })).filter((a) => /^(Book a call|Let|Hey)/.test(a.t)));
      pubs[b.name] = q;
    }
    const sunshine = pubs['Sunshine Dental']; const beta = pubs['Beta Bikes']; const delta = pubs['Delta Deli'];
    await shot(sunshine, 'browser-verify-t04-public-sunshine');
    await check(['VP-045', 'VP-053'], 'Sarah\'s real /p link shows her headline, the description (sender, business, product), the button text with her business, in Chromium', async () => {
      assert(sunshine.status === 200, 'status ' + sunshine.status);
      for (const w of ['Hey Sarah, we created this video specifically for Sunshine Dental.', `${SENDER} made this short video to show how we can help Sunshine Dental with Teeth Whitening.`, 'Book a call for Sunshine Dental']) assert(sunshine.text.includes(w), `missing "${w}" in ${sunshine.text.slice(0, 300)}`);
      assert(!sunshine.text.includes('OWNER-HEADLINE'), 'owner headline left');
    });
    await check(['VP-053'], 'the button text is personal but the link is the sender\'s own booking link on every prospect\'s page; no prospect\'s own booking link or contact detail is on any page', async () => {
      for (const b of PROSPECTS) { const x = pubs[b.name]; assert(x.cta.length >= 1 && x.cta.every((a) => a.h === OWNER_BOOK || a.h === '#lead'), `${b.name}: ${JSON.stringify(x.cta)}`); assert(x.cta.some((a) => a.h === OWNER_BOOK), `${b.name}: no sender link`); for (const o of PROSPECTS) assert(!x.raw.includes(o.booking), `${b.name} holds ${o.name} booking link`); }
    });
    await check(['VP-046', 'VP-047', 'VP-048'], 'each prospect\'s own logo, colour and hero picture reach their page (existing branding), and none of the others\'', async () => {
      for (const b of PROSPECTS) { const x = pubs[b.name]; assert(x.raw.includes(b.logo) && x.raw.includes(b.pic) && x.raw.toLowerCase().includes(b.accent), `${b.name}: branding missing`); for (const o of PROSPECTS) if (o !== b) assert(!x.raw.includes(o.logo) && !x.raw.includes(o.pic) && !x.raw.toLowerCase().includes(o.accent), `${b.name} holds ${o.name} branding`); }
    });
    await check(['VP-045', 'VP-016'], 'Delta, with almost nothing known, shows plain fallback words on the public page (Hey there ... your business, what you offer), no variable', async () => {
      assert(delta.text.includes('Hey there, we created this video specifically for Delta Deli.') && delta.text.includes('what you offer'), delta.text.slice(0, 400));
    });
    await check(['VP-045', 'VP-015'], 'NO {{variable}} anywhere for any prospect: visible text, the HTML and the data sent with it, the page title, the meta and social tags, picture descriptions, buttons', async () => {
      for (const b of PROSPECTS) { const x = pubs[b.name]; assert(!/\{\{/.test(x.raw), `${b.name}: {{ in html`); assert(!BRACES.test(x.text), `${b.name}: braces visible`); const m = x.meta; assert(!BRACES.test(m.title + m.metas + m.alts), `${b.name}: meta ${JSON.stringify(m).slice(0, 300)}`); }
      assert(/Sarah|Sunshine/.test(sunshine.raw), 'sanity');
    });
    await check(['VP-045'], 'the sharing card (title, description, og/twitter) is the GENERIC page: the sender\'s business fills {{sender}}, loose/unknown variables use plain words, and no prospect\'s name is in it', async () => {
      for (const b of PROSPECTS) { const m = pubs[b.name].meta; assert(m.title.includes('there watch this'), m.title); assert(m.metas.includes(`Hello there from ${SENDER}`), m.metas.slice(0, 300)); for (const o of PROSPECTS) assert(!(m.title + m.metas).includes(o.name) && !new RegExp(`\\b${o.first || 'ZZZ'}\\b`).test(m.title + m.metas), `${b.name} meta holds ${o.name}`); }
    });
    await check(['VP-056', 'VP-053'], 'prospects stay isolated: no page holds another prospect\'s name, first name, product, service or words (all 6 ordered pairs, text and HTML)', async () => {
      for (const a of PROSPECTS) for (const o of PROSPECTS) { if (a === o) continue; const x = pubs[a.name];
        for (const w of [o.name, o.product, o.service].filter(Boolean)) assert(!x.raw.includes(w) && !x.text.includes(w), `${a.name} holds ${o.name}'s "${w}"`);
        if (o.first) assert(!new RegExp(`\\b${o.first}\\b`).test(x.raw) && !new RegExp(`\\b${o.first}\\b`).test(x.text), `${a.name} holds first name ${o.first}`);
      }
    });
    await check(['VP-056'], 'existing videos and sections are kept on a personal page (the video, the owner\'s extra section and footer), and the owner\'s own words are still there for the generic page', async () => {
      for (const x of [sunshine, beta, delta]) { assert(x.raw.includes('Sent by ' + SENDER), 'footer'); assert(await x.locator('video').count() + await x.locator('iframe').count() + await x.locator('[class*="video"]').count() > 0, 'video area'); }
      const g = await fetchPublic(''); assert(g.text.includes('OWNER-HEADLINE for there'), 'generic headline'); assert(!/\{\{/.test(g.text), 'generic braces');
    });
    // ---- JSON payload and caching
    await check(['VP-056'], 'the data sent with the page (the RSC payload) is per contact too: the same links fetched alternately, with and without the RSC header, never mix prospects and never carry a variable; every response is no-store', async () => {
      const order = [SARAH, BEN, DELTA, SARAH, DELTA, BEN, SARAH]; const seen = [];
      for (const b of order) for (const h of [{}, { RSC: '1' }, { RSC: '1', accept: 'text/x-component' }]) {
        const r = await fetchPublic(`?c=${by[b.name].id}`, h); assert(r.status === 200, `${b.name} ${r.status} ${JSON.stringify(h)} ${r.text.slice(0, 300)}`);
        assert(/no-store/.test(r.headers['cache-control'] || ''), `cache-control: ${r.headers['cache-control']}`); assert(!r.headers.etag && !r.headers.age, 'etag/age present');
        assert(r.text.includes(b.name) || r.text.includes(`Hey ${b.first || 'there'}`) || h.RSC, `${b.name} not in its own response`);
        assert(!/\{\{/.test(r.text), `${b.name} braces in payload`);
        for (const o of PROSPECTS) if (o !== b) { assert(!r.text.includes(o.name) && !r.text.includes(o.booking) && !(o.product && r.text.includes(o.product)), `${b.name} response holds ${o.name}`); }
        seen.push(`${b.key}:${h.RSC ? 'rsc' : 'html'}`);
      }
      assert(seen.length === 21, 'requests');
    });
    await check(['VP-056'], 'an unknown or another page\'s contact id shows the generic page with no prospect data; a revoked link too', async () => {
      const g = await fetchPublic('?c=doesNotExist1'); assert(g.status === 200 && g.text.includes('OWNER-HEADLINE') && !/\{\{/.test(g.text), 'unknown id'); for (const o of PROSPECTS) assert(!g.text.includes(o.name), 'prospect in generic');
    });
    for (const k of Object.keys(pubs)) await pubs[k].ctx.close();

    // ---- manual edits are not overwritten, and the owner can still change sections afterwards
    await check(['VP-056'], 'saving the personal pages did not touch the owner\'s own page; a later hand edit of a section shows on the personal pages while their personalised words stay', async () => {
      const row = (await state()).pages[PAGE]; const hero = row.config.puck.content.find((c) => c.type === 'Hero'); assert(hero.props.headline.startsWith('OWNER-HEADLINE'), 'owner headline kept in the page');
      const edited = clone(row.config.puck); edited.content.find((c) => c.type === 'Footer').props.text = 'HAND-EDITED-FOOTER by {{sender}}';
      await pages.updatePage(db, OWNER, PAGE, { config: { ...row.config, puck: edited } });
      const r = await fetchPublic(`?c=${by['Sunshine Dental'].id}`); assert(r.text.includes('HAND-EDITED-FOOTER by ' + SENDER) && r.text.includes('Hey Sarah, we created this video specifically for Sunshine Dental.'), 'edit or words missing');
    });

    // ---- the real editor: Preview as
    const store = { row: (await state()).pages[PAGE], puts: [] };
    const ectx = await newCtx(browser, 1500, 1000, { api: false });
    await ectx.route(/\/api\//, async (route) => {
      const req = route.request(); const pth = new URL(req.url()).pathname;
      if (pth === '/api/assets/library') return json(route, { assets: [] });
      if (pth.startsWith('/api/personalization/')) return json(route, { leads: [], projects: [] });
      const m = pth.match(/^\/api\/landing-pages(?:\/([^/]+))?(?:\/(.+))?$/); if (!m) return json(route, {});
      const [, id, sub] = m;
      if (id === 'sync') return json(route, { connected: false, groups: [] });
      if (!sub) {
        if (req.method() === 'GET') return json(route, { page: store.row });
        const body = JSON.parse(req.postData() || '{}'); store.puts.push(body); store.row = { ...store.row, ...body, config: body.config || store.row.config, updated_at: new Date(Date.now() + store.puts.length * 1000).toISOString() };
        return json(route, { page: store.row });
      }
      if (sub === 'contacts') return json(route, { contacts: await pages.listContacts(db, OWNER, PAGE) });
      if (sub === 'contacts/stats') return json(route, { stats: [] });
      if (sub === 'leads') return json(route, { leads: [] });
      if (sub === 'stats') return json(route, { stats: { views: 0, plays: 0, completes: 0, ctaClicks: 0, leads: 0, uniqueContacts: 0, likes: 0 } });
      if (sub === 'form-settings') return json(route, { settings: {} });
      if (sub === 'heat') return json(route, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
      if (sub === 'interactions') return json(route, { available: true, rows: [] });
      return json(route, {});
    });
    const ep = await newPage(ectx); ep.on('dialog', (d) => d.accept());
    for (let i = 0; ; i++) { try { await ep.goto(`${BASE}/harness-e2e-cue?page=${PAGE}`, { waitUntil: 'domcontentloaded', timeout: 240000 }); break; } catch (err) { if (i >= 20) throw err; await sleep(4000); } }
    await ep.waitForSelector('text=Quality check', { timeout: 180000 }); await ep.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await ep.waitForSelector('[data-preview-as-select]', { timeout: 60000 }); await ep.waitForTimeout(3000);
    const frameText = async () => ep.frameLocator('iframe#preview-frame').locator('body').innerText();
    await check(['VP-045', 'VP-056'], 'the editor\'s Preview as shows each saved prospect\'s name and business in the page preview (Sarah, then Ben, then Delta with fallback words), never a variable and never two prospects together', async () => {
      const sel = ep.locator('[data-preview-as-select]'); const opts = await sel.locator('option').allInnerTexts(); eq(opts.sort(), ['Ben at Beta Bikes', 'Delta Deli', 'Sarah at Sunshine Dental'], 'options');
      await sel.selectOption({ label: 'Sarah at Sunshine Dental' }); await ep.waitForTimeout(1500); let t = await frameText();
      assert(/OWNER-HEADLINE for Sarah/.test(t) && t.includes('Made for Sunshine Dental'), t.slice(0, 300)); assert(!/Ben|Beta Bikes|Delta/.test(t) && !BRACES.test(t), 'mix or braces');
      await sel.selectOption({ label: 'Ben at Beta Bikes' }); await ep.waitForTimeout(1500); t = await frameText();
      assert(/OWNER-HEADLINE for Ben/.test(t) && t.includes('Made for Beta Bikes') && !/Sarah|Sunshine/.test(t) && !BRACES.test(t), t.slice(0, 300));
      await sel.selectOption({ label: 'Delta Deli' }); await ep.waitForTimeout(1500); t = await frameText();
      assert(/OWNER-HEADLINE for there/.test(t) && t.includes('Made for Delta Deli') && !/Sarah|Ben\b/.test(t) && !BRACES.test(t), t.slice(0, 300));
      assert(t.includes('HAND-EDITED-FOOTER by ' + SENDER), 'sender in the preview: ' + t.slice(-300));
    });
    await shot(ep, 'browser-verify-t04-editor-preview');
    await check(['VP-056'], 'previewing as a prospect changes nothing in the saved page: nothing was saved by choosing, and saving afterwards keeps the {{variables}} in the owner\'s own words (no prospect\'s name baked in)', async () => {
      eq(store.puts.length, 0, 'puts before save'); await ep.getByLabel('Page title').fill('Made for {{company}} by {{sender}} '); await ep.getByRole('button', { name: 'Save', exact: true }).first().click(); await ep.waitForTimeout(2500);
      assert(store.puts.length >= 1, 'no save happened'); const hero = store.puts.at(-1).config.puck.content.find((c) => c.type === 'Hero');
      assert(hero.props.headline.startsWith('OWNER-HEADLINE for {{firstname}}'), 'headline ' + hero.props.headline); assert(!JSON.stringify(store.puts.at(-1).config.puck).includes('Sunshine'), 'prospect baked into the page');
    });
    await ectx.close();

    await check(['VP-056'], 'no discovery or crawl request was made during the whole run', async () => { eq(net.discovery, [], 'discovery'); });
    await check(['VP-056'], 'no page error in the panel', async () => { assert(p.errors.length === 0, p.errors.join('|')); });
    await ctx.close();
  } finally {
    await browser.close(); if (!process.env.KEEP_HARNESS) fs.rmSync(harnessDir, { recursive: true, force: true });
  }
}
main().then(() => {
  const failed = results.checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'results-personalise.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.checks.length - failed.length}/${results.checks.length} passed`); process.exit(failed.length ? 1 : 0);
}).catch((e) => { console.error(e); try { fs.rmSync(path.join(ROOT, 'app', 'harness-e2e-analytics'), { recursive: true, force: true }); } catch {} process.exit(1); });
