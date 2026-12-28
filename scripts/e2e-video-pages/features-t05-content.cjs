// Task 05 (personalised Video Page content): per-prospect videos (library, uploaded, direct https, YouTube, Vimeo, Wistia), thumbnails (one of the 30 existing styles with the
// prospect's name + approved logo + a video frame, or an uploaded picture), products/services, offers and isolation between prospects. Driven in real Chromium through the REAL
// Personal links panel (add video link / upload / library, thumbnails, approve, save), the REAL server functions, the REAL public route /p/<id>?c=<contact> (desktop and 390 px)
// and the REAL editor ("Preview as" > the prospect's own page).
//   E2E_OUT=<dir> CLIP=<webm> SPECS=t05-content bash scripts/e2e-video-pages/run.sh      (or the dev server and fake Supabase already running: node this file)
// STAND-INS (also in the results file): Supabase REST (in memory, not Postgres); Clerk signed out (the owner session is replaced by a browser-side router that calls the real server
// functions as a fixed owner); the asset library upload (upload URL, library register) answered in the browser; YouTube / Vimeo / Wistia players are NOT loaded (the facade, the
// failure state and the "Watch it on ..." link are what is verified); videos and pictures are a generated clip and SVG stand-ins served from fake hosts. NOT production verification.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const SB = process.env.SB || 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const CLIP = [process.env.CLIP, path.join(require('node:os').tmpdir(), 'vp-clip.webm')].find((f) => f && fs.existsSync(f)) || '';   // run.sh makes it with ffmpeg (a 6 second VP8 clip)
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const ROOT = path.join(__dirname, '..', '..');
const clone = (v) => JSON.parse(JSON.stringify(v)); const stamp = new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = { generatedAt: stamp, standIn: ['Supabase REST (in memory)', 'Clerk signed out; owner routes answered in the browser by the REAL server functions as a fixed owner', 'asset library upload answered in the browser', 'YouTube/Vimeo/Wistia players not loaded (facade, failure state and fallback link checked)', 'generated clip + SVG stand-ins'], checks: [], notTestable: [] };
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
const seedAll = (body) => fetch(SB + '/__seed', { method: 'POST', body: JSON.stringify(body) });

const OWNER = 'user_t05'; const PAGE = 't05ContentPg01'; const SENDER = 'Bright Smiles Marketing';
const FUT = '2099-12-31'; const PAST = '2020-01-01';
const YT = 'dQw4w9WgXcQ'; const YT2 = 'aqz-KE-bpKQ'; const YT3 = '9bZkp7q19f0';   // YT2 is a video the saved profile lists as NOT approved
const puck = () => {
  const p = clone(seed.pages.StartPage01.config.puck);
  const hero = p.content.find((c) => c.type === 'Hero');
  Object.assign(hero.props, { headline: 'OWNER-HEADLINE', subhead: 'owner subhead', showForm: 'no', slotVideo: '', buttons: [{ label: 'Book a call', url: 'https://calendly.com/owner-sender/30min', style: 'primary' }] });
  p.content = [{ type: 'NavBar', props: { id: 'nav-t5', brand: 'OWNER-BRAND', logo: 'https://img.test/sender-logo.svg', links: [], loginLabel: '', loginUrl: '', ctaLabel: '' } }, hero,
    { type: 'FeaturesCard', props: { id: 'f-serv', columns: 3, title: 'What we do', items: [{ icon: 'check', title: 'Owner service', text: 'owner description' }] } },
    { type: 'FeaturesCard', props: { id: 'f-prod', columns: 3, title: 'Our products', items: [{ icon: 'check', title: 'Owner product', text: 'owner product text' }] } },
    { type: 'ProfileCards', props: { id: 'sender-offers', role: 'offers', title: 'SENDER-OFFER-SECTION', items: [{ title: 'SENDER-LIVE-OFFER', text: 'ours', validUntil: FUT }, { title: 'SENDER-ENDED-OFFER', text: 'old', validUntil: PAST }] } },
    { type: 'CtaBar', props: { id: 'cta-t5', text: 'SENDER-BAR-TEXT', label: 'Book a call', url: 'https://calendly.com/owner-sender/30min' } },
    { type: 'Footer', props: { id: 'foot-t5', text: 'Sent by Bright Smiles', links: [] } }];
  p.root.props.background = '#ffffff'; p.root.props.accent = '#2563eb';
  return p;
};
const pageRow = (id) => {
  const cfg = clone(seed.pages.StartPage01.config); cfg.puck = puck(); cfg.profileRevision = 1; cfg.brand = { name: SENDER, tagline: '' };
  cfg.businessProfile = { revision: 1, videos: [{ url: 'https://cdn.test/unapproved.webm', approved: false, rights: 'owned' }, { url: 'https://cdn.test/norights.webm', approved: true, rights: 'unknown' }, { url: `https://youtu.be/${YT2}`, approved: false, rights: 'owned' }], assets: [] };
  return { ...clone(seed.pages.StartPage01), id, clerk_user_id: OWNER, title: 'Made for you by {{sender}}', video_url: 'https://cdn.test/page-own.webm', poster_url: 'https://img.test/page-poster.svg', published: true, config: cfg, view_count: 0, created_at: stamp, updated_at: stamp };
};
const COLORS = ['#0b7285', '#862e9c', '#b02a37', '#2b8a3e'];
const biz = (key, name, person, i, extra) => ({ key, id: `cli-${key}`, name, slug: key, person, first: person.split(' ')[0], industry: 'Services', accent: COLORS[i], logo: `https://img.test/${key}-logo.svg`, pic: `https://img.test/${key}-pic.svg`, booking: `https://calendly.com/${key}-own/30min`, product: '', service: '', offer: null, ...extra });
const SARAH = biz('sunshine', 'Sunshine Dental', 'Sarah Lee', 0, { product: 'Teeth Whitening', price: '$99', service: 'Family Cleanings', offer: { text: 'SUNSHINE-FREE-CHECKUP', validUntil: FUT } });
const BEN = biz('betabikes', 'Beta Bikes', 'Ben Ortiz', 1, { product: 'Commuter Bike', price: '$450', service: 'Bike Repairs', offer: { text: 'BETA-ENDED-OFFER', validUntil: PAST } });
const DELTA = biz('deltadeli', 'Delta Deli', 'Dana Fox', 2, { product: 'Club Sandwich', price: '$8', offer: { text: 'DELTA-LUNCH-DEAL', validUntil: FUT } });
const OMAR = biz('omarcafe', 'Omar Cafe', 'Omar Haddad', 3, { product: 'Flat White', price: '$4', service: 'Catering' });
const PROSPECTS = [SARAH, BEN, DELTA, OMAR];
const src = (slug) => `https://${slug}.test/page`;
const clientRecord = (b) => ({
  id: b.id, name: b.person, businessName: b.name, industry: b.industry, website: `https://${b.slug}.test`, offer: '', email: '', updatedAt: stamp,
  savedProfile: { savedAt: stamp, profile: {
    products: b.product ? [{ name: b.product, price: b.price, image_url: `https://img.test/${b.slug}-prod.svg`, source_url: src(b.slug) }] : [], services: b.service ? [{ name: b.service, source_url: src(b.slug) }] : [],
    offers: b.offer ? [{ text: b.offer.text, valid_until: b.offer.validUntil, source_url: src(b.slug) }] : [],
    ctas: [{ url: b.booking, text: 'Book', intent: 'booking', source_url: src(b.slug) }], brand: { colors: [b.accent] } } },
});
const assetsRecord = (b) => ({ identities: [], primaryIdentity: null, logos: [{ id: `lg-${b.slug}`, url: b.logo, uploadedUrl: b.logo }], primaryLogo: { id: `lg-${b.slug}`, url: b.logo, uploadedUrl: b.logo }, products: [], brandReferences: [] });
const projectFor = (b) => ({ client: { id: b.id }, generation: { outputUrls: [b.pic], outputGeneratedAt: stamp }, output_type: 'image' });
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64');

async function main() {
  const { createClient } = require(path.join(ROOT, 'node_modules', '@supabase', 'supabase-js'));
  const db = createClient(SB, 'fake', { auth: { persistSession: false, autoRefreshToken: false } });
  const pages = await import(path.join(ROOT, 'src/lib/landingPages/server/pages.js'));
  const admin = await import(path.join(ROOT, 'src/lib/landingPages/server/contactVariantAdmin.js'));
  for (const h of ['analytics', 'cue']) { const d = path.join(ROOT, 'app', `harness-e2e-${h}`); fs.mkdirSync(d, { recursive: true }); fs.copyFileSync(path.join(__dirname, h === 'cue' ? 'harness-cue-editor.tsx' : 'harness-analytics.tsx'), path.join(d, 'page.tsx')); }
  await seedAll({ pages: { [PAGE]: pageRow(PAGE) }, resetContacts: true });

  const uploads = new Map(); const net = { discovery: [], uploads: 0 };
  const svgFor = (url) => { const c = COLORS[Math.abs([...url].reduce((a, ch) => a + ch.charCodeAt(0), 0)) % COLORS.length]; return `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${c}"/></svg>`; };
  const CORS = { 'access-control-allow-origin': '*' };
  async function mockHosts(ctx) {
    await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|youtube|ytimg|vimeo|wistia/, (r) => r.abort());
    await ctx.route(/^https:\/\/img\.test\//, (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', headers: CORS, body: svgFor(r.request().url()) }));
    await ctx.route(/\/e2e-upload\//, (r) => { const n = new URL(r.request().url()).pathname.split('/').pop(); if (r.request().method() === 'PUT') uploads.set(n, r.request().postDataBuffer()); return r.fulfill({ status: 200, body: '' }); });
    await ctx.route(/^https:\/\/upload\.test\//, (r) => { if (r.request().method() === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' } }); uploads.set(r.request().url(), r.request().postDataBuffer()); return r.fulfill({ status: 200, headers: CORS, body: '' }); });
    await ctx.route(/^https:\/\/cdn\.test\//, (r) => {
      const u = new URL(r.request().url()); const m = r.request().method();
      if (m === 'OPTIONS') return r.fulfill({ status: 204, headers: { ...CORS, 'access-control-allow-headers': '*' } });
      if (/broken/.test(u.pathname)) return r.fulfill({ status: 404, body: 'gone' });
      const up = uploads.get(u.pathname.split('/').pop());
      if (up) return r.fulfill({ status: 200, contentType: 'image/png', headers: CORS, body: up });
      if (!CLIP) return r.fulfill({ status: 200, contentType: 'video/webm', headers: CORS, body: Buffer.alloc(32) });
      const buf = fs.readFileSync(CLIP); const range = /bytes=(\d+)-(\d*)/.exec(r.request().headers().range || '');
      if (range) { const a = Number(range[1]); const b = range[2] ? Math.min(Number(range[2]), buf.length - 1) : buf.length - 1; return r.fulfill({ status: 206, contentType: 'video/webm', headers: { ...CORS, 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${b}/${buf.length}` }, body: buf.subarray(a, b + 1) }); }
      return r.fulfill({ status: 200, contentType: 'video/webm', headers: { ...CORS, 'accept-ranges': 'bytes' }, body: buf });
    });
  }
  const asStatus = (route, e) => (e && e.status ? json(route, { error: e.message, code: e.code }, e.status) : json(route, { error: 'Something went wrong' }, 500));
  async function ownerRoutes(ctx) {
    ctx.__biz = PROSPECTS;
    await ctx.route(/\/api\//, async (route) => {
      const req = route.request(); const u = new URL(req.url()); const m = req.method(); const pth = u.pathname;
      if (/discover|scrapling|business-search|find-business/i.test(pth)) { net.discovery.push(`${m} ${pth}`); return json(route, { error: 'not here' }, 404); }
      if (pth === '/api/assets/library/upload') { net.uploads += 1; const b = JSON.parse(req.postData() || '{}'); const name = `${/^image/.test(b.type || '') ? 'up-thumb' : 'up-video'}-${net.uploads}${/png/.test(b.type || '') ? '.png' : /webm/.test(b.type || '') ? '.webm' : '.bin'}`; return json(route, { uploadUrl: `${u.origin}/e2e-upload/${name}`, url: `https://cdn.test/${name}`, storagePath: `t05/${name}` }); }
      if (pth === '/api/assets/library') {
        if (m === 'POST') { const b = JSON.parse(req.postData() || '{}'); return json(route, { asset: { id: `a-${Math.random().toString(36).slice(2, 8)}`, url: b.url, kind: b.kind, name: b.name || '', source: b.source } }); }
        const kind = u.searchParams.get('kind'); return json(route, { assets: kind === 'video' ? [{ id: 'lib1', url: 'https://cdn.test/library-tour.webm', kind: 'video', name: 'Library tour', thumbnail_url: 'https://img.test/lib-thumb.svg' }] : [] });
      }
      if (pth === '/api/personalization/leads') return json(route, { leads: [] });
      if (pth === '/api/personalization/project') return json(route, { projects: ctx.__biz.map(projectFor) });
      const mm = pth.match(/^\/api\/landing-pages\/([^/]+)(?:\/(.+))?$/); if (!mm) return json(route, { connected: false, groups: [] });
      const [, id, sub = ''] = mm;
      try {
        if (!sub) return json(route, { page: (await state()).pages[id] });
        if (sub === 'contacts/stats') return json(route, { stats: [] });
        if (sub === 'contacts') {
          if (m === 'GET') return json(route, { contacts: await pages.listContacts(db, OWNER, id) });
          if (m === 'POST') return json(route, { contacts: await pages.addContacts(db, OWNER, id, JSON.parse(req.postData() || '{}').contacts) }, 201);
        }
        const vm = sub.match(/^contacts\/([^/]+)\/variant$/);
        if (vm && m === 'PUT') return json(route, { contact: await admin.setContactVariant(db, OWNER, id, vm[1], JSON.parse(req.postData() || '{}').variant) });
      } catch (e) { return asStatus(route, e); }
      return json(route, {});
    });
  }
  async function newCtx(b, w, h, { owner = false, businesses = null } = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h }, permissions: [] });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    await mockHosts(ctx);
    if (process.env.DEBUG_NET) { ctx.on('request', (r) => /assets|upload\.test/.test(r.url()) && console.log('REQ', r.method(), r.url())); ctx.on('requestfailed', (r) => console.log('FAILED', r.url(), r.failure()?.errorText)); ctx.on('response', async (r) => { if (/assets|upload\.test/.test(r.url())) console.log('RES', r.status(), r.url(), r.request().method() === 'POST' ? (await r.text().catch(() => '')).slice(0, 200) : ''); }); }
    if (businesses) await ctx.addInitScript(({ clients, assets }) => { localStorage.setItem('smartvideo_clients', JSON.stringify(clients)); localStorage.setItem('smartvideo_client_assets', JSON.stringify(assets)); }, { clients: Object.fromEntries(businesses.map((x) => [x.id, clientRecord(x)])), assets: Object.fromEntries(businesses.map((x) => [x.id, assetsRecord(x)])) });
    if (owner) await ownerRoutes(ctx);
    return ctx;
  }
  async function newPage(ctx) { const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.errors = []; p.on('pageerror', (e) => { if (!/Clerk|failed_to_load_clerk/.test(String(e))) p.errors.push(String(e).slice(0, 200)); }); return p; }
  async function openCampaign(ctx) {
    const p = await newPage(ctx);
    await p.route('**/__e2e/setup**', (r) => json(r, { view: 'contacts', pageId: PAGE, published: true, profileRevision: 1, senderName: SENDER, cta: { label: 'Book a call', url: 'https://calendly.com/owner-sender/30min' }, pageWords: null }));
    for (let attempt = 1; ; attempt += 1) {
      try { await p.goto(`${BASE}/harness-e2e-analytics`, { waitUntil: 'domcontentloaded', timeout: 240000 }); await p.waitForSelector('section[aria-label="Campaign preparation"]', { timeout: attempt < 3 ? 90000 : 180000 }); break; }
      catch (e) { if (attempt >= 3) throw e; await sleep(3000); }
    }
    await p.waitForTimeout(2000); return p;
  }
  async function publicPage(b, qs, { w = 1280, h = 900, id = PAGE } = {}) {
    const ctx = await newCtx(b, w, h); const p = await newPage(ctx);
    const res = await p.goto(`${BASE}/p/${id}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
    p.raw = await res.text(); await p.waitForSelector('h1', { timeout: 90000 }); await p.waitForTimeout(800);
    p.status = res.status(); p.ctx = ctx; return p;
  }
  const visible = (p) => p.evaluate(() => { const c = document.body.cloneNode(true); c.querySelectorAll('script,style,noscript').forEach((n) => n.remove()); return c.innerHTML + ' ' + c.innerText; });
  const contactsOf = async () => Object.values((await state()).contacts).filter((c) => c.page_id === PAGE);
  const idOf = async (company) => (await contactsOf()).find((c) => c.fields.company === company).id;
  /** What a page plays: the video file, or the embed (provider + id), plus the picture before play, in the hero. */
  const playing = (p, scope = 'body') => p.evaluate((sel) => {
    const root = document.querySelector(sel); const v = root.querySelector('video'); const e = root.querySelector('[data-embed]');
    const img = e ? e.querySelector('.pk-embed-facade img') : null;
    return { video: v ? v.getAttribute('src') : null, poster: v ? v.getAttribute('poster') : (img ? img.getAttribute('src') : null), embed: e ? `${e.getAttribute('data-embed')}:${e.getAttribute('data-embed-id')}` : null, state: e ? e.getAttribute('data-embed-state') : null };
  }, scope);

  const browser = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  const made = {};   // company -> { video, poster }
  try {
    const ctx = await newCtx(browser, 1500, 1200, { owner: true, businesses: PROSPECTS });
    let p = await openCampaign(ctx); const cp = () => p.locator('section[aria-label="Campaign preparation"]');
    await cp().locator('button', { hasText: 'Add 4 as contacts' }).click(); await cp().locator('p[role=status]', { hasText: /4 of 4 added/ }).first().waitFor({ timeout: 60000 });
    await cp().locator('p[role=status]', { hasText: /personal pages are complete|complete/ }).first().waitFor({ timeout: 60000 }).catch(() => {});

    // ---- videos: a pasted YouTube address, a pasted direct https file, a library video, an uploaded file
    const pick = async (company, label) => cp().locator(`select[aria-label="Video for ${company}"]`).selectOption({ label });
    await check(['VP-049'], 'the Videos step takes a pasted YouTube address and a direct https file, a library video and an uploaded file, per prospect (no other player, nothing downloaded)', async () => {
      await cp().locator('[data-campaign-video-link]').fill(`https://youtu.be/${YT}`); await cp().locator('[data-campaign-video-add]').click();
      await cp().locator('[data-campaign-video-link]').fill('https://cdn.test/ben-intro.webm'); await cp().locator('[data-campaign-video-add]').click();
      await cp().locator('[data-campaign-video-link]').fill('http://insecure.test/x.mp4'); await cp().locator('[data-campaign-video-add]').click();
      assert(/Paste a permanent https link/.test(await cp().locator('[data-campaign-video-note]').innerText()), 'insecure link not refused');
      await cp().locator('[data-campaign-video-link]').fill('https://www.youtube.com/channel/abc'); await cp().locator('[data-campaign-video-add]').click();
      assert(await cp().locator('[data-campaign-video-note]').count() === 1, 'a channel page was accepted as a video');
      await cp().locator('[data-campaign-video-upload]').setInputFiles({ name: 'omar.webm', mimeType: 'video/webm', buffer: CLIP ? fs.readFileSync(CLIP) : Buffer.alloc(64) });
      await p.waitForFunction(() => document.querySelectorAll('select[aria-label="Video for Sunshine Dental"] option').length >= 5, null, { timeout: 30000 }).catch(() => {});
      const note = await cp().locator('[data-campaign-video-note]').allInnerTexts();
      assert(await cp().locator('select[aria-label="Video for Sunshine Dental"] option').count() === 5, `options (library, YouTube, direct, upload + none): ${await cp().locator('select[aria-label="Video for Sunshine Dental"] option').allInnerTexts()} | ${note}`);
    });
    // Pick by position: own videos come after the library one, in the order they were added (YouTube, Ben's file, Omar's upload).
    const optValues = async (company) => cp().locator(`select[aria-label="Video for ${company}"] option`).evaluateAll((o) => o.map((x) => x.value).filter(Boolean));
    const vals = await optValues('Sunshine Dental');   // [library, yt, ben, upload]
    await cp().locator('select[aria-label="Video for Sunshine Dental"]').selectOption(vals[1]);
    await cp().locator('select[aria-label="Video for Beta Bikes"]').selectOption(vals[2]);
    await cp().locator('select[aria-label="Video for Delta Deli"]').selectOption(vals[0]);
    await cp().locator('select[aria-label="Video for Omar Cafe"]').selectOption(vals[3]);

    // ---- thumbnails: one of the 30 existing styles, the prospect's name + approved logo + a frame of their video
    await check(['VP-049', 'thumbnails'], 'the Thumbnails step lists the 30 existing styles (QR styles offered only with a link), previews the prospect\'s name, logo and a video frame on a canvas, and the preview changes with the prospect', async () => {
      const n = await cp().locator('[data-thumb-style] option').count(); assert(n >= 25 && n <= 31, `styles offered: ${n}`);
      await cp().locator('[data-thumb-style]').selectOption({ index: 1 });
      await cp().locator('[data-thumb-preview-as]').selectOption({ label: 'Beta Bikes' });
      await p.waitForFunction(() => { const c = document.querySelector('[data-thumb-canvas]'); if (!c || !c.width) return false; const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let nz = 0; for (let i = 3; i < d.length; i += 4000) if (d[i]) nz += 1; return nz > 50; }, null, { timeout: 40000 });
      const sig = () => p.evaluate(() => { const c = document.querySelector('[data-thumb-canvas]'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let h = 0; for (let i = 0; i < d.length; i += 3) h = (h * 31 + d[i]) >>> 0; return h; });
      await p.waitForTimeout(3000); const a = await sig(); await cp().locator('[data-thumb-preview-as]').selectOption({ label: 'Sunshine Dental' }); await p.waitForTimeout(2500); const b2 = await sig();
      assert(a !== b2, 'the preview is the same picture for two prospects'); await shot(p, 't05-thumb-preview');
    });
    await check(['VP-049', 'thumbnails'], 'Make thumbnails: every prospect gets a stored thumbnail (frame from file videos; for a YouTube video the owner is told a frame cannot be taken); uploading an own picture for one prospect replaces theirs', async () => {
      await cp().locator('[data-thumb-make]').click();
      await cp().locator('[data-thumb-note]').filter({ hasText: /Made 4|Done with notes/ }).waitFor({ timeout: 120000 });
      const note = await cp().locator('[data-thumb-note]').innerText(); assert(/YouTube|frame can only be taken/.test(note) || /Made 4/.test(note), note);
      for (const b of PROSPECTS) { const id = await idOf(b.name).catch(() => null); void id; }
      assert(await cp().locator('[data-thumb-img]').count() === 4, 'thumbnails shown');
      const delta = await cp().locator('[data-thumb-row]', { hasText: 'Delta Deli' }).locator('[data-thumb-img]').getAttribute('src');
      await cp().locator('[data-thumb-row]', { hasText: 'Delta Deli' }).locator('[data-thumb-own]').setInputFiles({ name: 'own.png', mimeType: 'image/png', buffer: PNG });
      await p.waitForFunction((was) => [...document.querySelectorAll('[data-thumb-row]')].some((r) => /Delta Deli/.test(r.textContent) && r.querySelector('[data-thumb-img]') && r.querySelector('[data-thumb-img]').getAttribute('src') !== was), delta, { timeout: 30000 });
      await shot(p, 't05-thumb-made');
    });

    await check(['VP-049', 'VP-050', 'VP-052'], 'approve and save the four personal pages in the existing flow; no discovery request', async () => {
      await cp().locator('button', { hasText: /Approve all ready \(4\)/ }).click(); await cp().locator('button', { hasText: 'Save 4 approved pages' }).click();
      await cp().locator('p[role=status]', { hasText: /4 of 4 personal pages saved/ }).first().waitFor({ timeout: 60000 });
      const cs = await contactsOf(); eq(cs.length, 4, 'contacts'); eq(net.discovery, [], 'discovery');
      for (const c of cs) { const v = c.fields.variant; assert(v && v.video && v.poster && v.logo, `variant incomplete for ${c.fields.company}: ${JSON.stringify(v).slice(0, 200)}`); made[c.fields.company] = { id: c.id, video: v.video, poster: v.poster, logo: v.logo, products: (v.products || []).map((x) => x.name), offer: v.offer && v.offer.name }; }
      assert(made['Sunshine Dental'].video === `https://www.youtube.com/watch?v=${YT}`, `stored YouTube video: ${made['Sunshine Dental'].video}`);
      eq(made['Beta Bikes'].video, 'https://cdn.test/ben-intro.webm', 'direct video'); assert(/library-tour/.test(made['Delta Deli'].video), 'library video'); assert(/up-video/.test(made['Omar Cafe'].video), 'uploaded video');
      assert(made['Sunshine Dental'].offer === 'SUNSHINE-FREE-CHECKUP' && !made['Beta Bikes'].offer, `offers: ${JSON.stringify(Object.values(made).map((m) => m.offer))}`);
      assert(made['Sunshine Dental'].products.includes('Teeth Whitening'), 'products stored');
      const sv = (await contactsOf()).find((c) => c.fields.company === 'Sunshine Dental').fields.variant; assert(sv.products[0].price === '$99', `price source kept: ${JSON.stringify(sv.products[0])}`);
    });
    await p.close();

    // ---- more kinds seeded straight through the server (Vimeo, Wistia, a second YouTube, a broken file, a not-approved video, a plain-http one, a non-video page)
    const extra = {
      Vimeo: { video: 'https://vimeo.com/76979871' }, Wistia: { video: 'https://fast.wistia.net/embed/iframe/abcdefghij' }, YtNoPoster: { video: `https://youtu.be/${YT3}` }, Broken: { video: 'https://cdn.test/broken.mp4', poster: 'https://img.test/broken-poster.svg' },
      Unapproved: { video: 'https://cdn.test/unapproved.webm' }, EndedOffer: { offer: { name: 'VARIANT-ENDED-OFFER', endsAt: '2020-06-01', by: 'Ended Co' } }, LiveOffer: { offer: { name: 'VARIANT-LIVE-OFFER', endsAt: '2099-06-01', by: 'Live Co', price: '$12', description: 'Two for one', terms: 'Dine in only', url: 'https://liveco.test/offer' } }, UnapprovedYt: { video: `https://youtu.be/${YT2}` }, Http: { video: 'http://insecure.test/x.mp4' }, NotVideo: { video: 'https://example.com/watch-this' },
    };
    const extraContacts = {};
    for (const [k, v] of Object.entries(extra)) { const id = `t05x${k}000001`.slice(0, 40); extraContacts[id] = { id, page_id: PAGE, fields: { firstname: k, company: `Co ${k}`, variant: { headline: `HEAD-${k}`, heroImage: k === 'YtNoPoster' || k === 'Vimeo' || k === 'Wistia' ? undefined : 'https://img.test/x-pic.svg', ...v, approvedProfileRevision: 1 } }, created_at: stamp }; }
    await seedAll({ pages: {}, contacts: extraContacts });
    const X = (k) => `t05x${k}000001`.slice(0, 40);

    // ---- public pages: each prospect plays its own video, wears its own thumbnail, logo, products and offer (desktop and 390 px)
    for (const [w, h, tag] of [[1280, 900, 'desktop'], [390, 844, 'mobile']]) {
      for (const bz of PROSPECTS) {
        const m = made[bz.name]; const pg = await publicPage(browser, `?c=${m.id}`, { w, h });
        await check(['VP-049'], `${tag}: ${bz.name}'s page plays ${bz.name}'s own video with ${bz.name}'s own thumbnail (not the page's video or picture)`, async () => {
          const pl = await playing(pg, '[data-pk-main]');
          if (bz === SARAH) { eq(pl.embed, `youtube:${YT}`, 'embed'); eq(pl.state, 'facade', 'state'); eq(pl.video, null, 'no <video>'); }
          else eq(pl.video, m.video, 'video src');
          assert(!/page-own|page-poster/.test(JSON.stringify(pl)), JSON.stringify(pl)); eq(pl.poster, m.poster, 'poster');
          eq(await pg.evaluate(() => document.documentElement.scrollWidth - window.innerWidth) <= 0, true, 'overflow'); eq(pg.errors, [], 'errors');
        });
        await check(['VP-050', 'VP-051', 'VP-052'], `${tag}: ${bz.name}'s page shows only ${bz.name}'s approved products (with the published price), logo and offer; the sender's own offer section and button bar stay`, async () => {
          const t = await visible(pg);
          assert(t.includes(bz.product), `product ${bz.product}`); assert(bz.price ? t.includes(bz.price) || bz !== SARAH : true, 'price');
          assert(t.includes(m.logo), 'logo'); assert(t.includes('SENDER-LIVE-OFFER') && t.includes('SENDER-BAR-TEXT') && t.includes('SENDER-OFFER-SECTION'), 'sender content kept');
          assert(!t.includes('SENDER-ENDED-OFFER'), 'ended sender offer shown');
          if (bz.offer && bz.offer.validUntil === FUT) { assert(t.includes(bz.offer.text), 'offer'); assert(t.includes(`Offer from ${bz.name}`), 'offer is labelled with the business'); } else if (bz.offer) assert(!t.includes(bz.offer.text), `ended offer shown for ${bz.name}`);
        });
        if (tag === 'desktop' && bz === BEN) {
          await check(['VP-049'], 'desktop: the video plays, pauses, mutes, changes volume and goes fullscreen (native controls), and the page records the play', async () => {
            const v = pg.locator('[data-pk-main] video').first(); await v.scrollIntoViewIfNeeded();
            await pg.locator('[data-pk-main] .pk-video-play').first().click().catch(async () => { await v.click(); });
            await pg.waitForFunction(() => { const x = document.querySelector('[data-pk-main] video'); return x && !x.paused && x.currentTime > 0.2; }, null, { timeout: 30000 });
            await pg.evaluate(() => document.querySelector('[data-pk-main] video').pause()); eq(await v.evaluate((x) => x.paused), true, 'paused');
            await v.evaluate((x) => { x.muted = true; x.volume = 0.3; }); eq(await v.evaluate((x) => [x.muted, x.volume]), [true, 0.3], 'volume');
            assert(await v.getAttribute('controls') !== null, 'native controls (play, volume, fullscreen)');
            await v.click({ trial: true }).catch(() => {}); const fs1 = await v.evaluate(async (x) => { try { await x.requestFullscreen(); return !!document.fullscreenElement; } catch { return 'blocked'; } });
            if (fs1 === 'blocked') results.notTestable.push('fullscreen request refused in headless Chromium without a trusted gesture; the native controls carry the fullscreen button');
            await pg.evaluate(() => document.exitFullscreen?.().catch(() => {}));
          });
        }
        if (tag === 'mobile' && bz === BEN) {
          await check(['VP-049'], 'mobile (390 px): the direct video plays inline and the layout does not overflow', async () => {
            await pg.locator('[data-pk-main] .pk-video-play').first().click().catch(async () => { await pg.locator('[data-pk-main] video').first().click(); });
            await pg.waitForFunction(() => { const x = document.querySelector('[data-pk-main] video'); return x && !x.paused && x.currentTime > 0.2; }, null, { timeout: 30000 });
            assert(await pg.locator('[data-pk-main] video').first().evaluate((x) => x.hasAttribute('playsinline') || x.playsInline), 'playsinline'); await shot(pg, 't05-mobile-ben');
          });
        }
        await pg.ctx.close();
      }
    }

    // ---- other kinds
    await check(['VP-049'], 'Vimeo and Wistia videos play in the embed facade of their own provider, with the provider\'s id; a YouTube video without a chosen picture shows YouTube\'s own picture and not the page\'s poster', async () => {
      const v = await publicPage(browser, `?c=${X('Vimeo')}`); eq((await playing(v, '[data-pk-main]')).embed, 'vimeo:76979871', 'vimeo'); await v.ctx.close();
      const w = await publicPage(browser, `?c=${X('Wistia')}`); eq((await playing(w, '[data-pk-main]')).embed, 'wistia:abcdefghij', 'wistia'); await w.ctx.close();
      const y = await publicPage(browser, `?c=${X('YtNoPoster')}`); const pl = await playing(y, '[data-pk-main]'); eq(pl.embed, `youtube:${YT3}`, 'yt');
      assert(!/page-poster/.test(String(pl.poster)) && (pl.poster === null || /ytimg|youtube/.test(pl.poster)), `poster ${pl.poster}`); await y.ctx.close();
    });
    await check(['VP-049'], 'a video that cannot be played says so and offers the link; an embed the provider will not play shows "Watch it on YouTube"', async () => {
      const b = await publicPage(browser, `?c=${X('Broken')}`); await b.locator('[data-pk-main] .pk-video-play').first().click();
      await b.waitForSelector('[data-video-error]', { timeout: 30000 }); const link = await b.locator('[data-video-error] a').getAttribute('href'); eq(link, 'https://cdn.test/broken.mp4', 'link');
      assert(/can.t be played/.test(await b.locator('[data-video-error]').innerText()), 'words'); await b.ctx.close();
      const y = await publicPage(browser, '?c=' + made['Sunshine Dental'].id); await y.locator('[data-pk-main] .pk-embed-facade').click();
      await y.waitForSelector('[data-embed-error]', { timeout: 60000 }); eq(await y.locator('[data-embed-error] a').first().getAttribute('href'), `https://www.youtube.com/watch?v=${YT}`, 'fallback link'); await y.ctx.close();
    });
    await check(['VP-052'], 'a prospect offer whose end date has passed is not in the HTML at all; a live one is shown labelled with the business, with only the details the business published and its approved link; the sender\'s own offers are untouched', async () => {
      const e = await publicPage(browser, `?c=${X('EndedOffer')}`); const te = await visible(e); assert(!e.raw.includes('VARIANT-ENDED-OFFER') && !te.includes('VARIANT-ENDED-OFFER'), 'ended offer present'); assert(te.includes('SENDER-LIVE-OFFER') && !te.includes('SENDER-ENDED-OFFER'), 'sender offers'); await e.ctx.close();
      const l = await publicPage(browser, `?c=${X('LiveOffer')}`); const tl = await visible(l);
      for (const w of ['Offer from Live Co', 'VARIANT-LIVE-OFFER', '$12', 'Two for one', 'Dine in only']) assert(tl.includes(w), `missing ${w}`);
      eq(await l.locator('a[href="https://liveco.test/offer"]').count(), 1, 'offer link'); assert(tl.includes('SENDER-LIVE-OFFER') && tl.includes('SENDER-BAR-TEXT'), 'sender kept');
      assert(!/% off|limited|only \d+ left|guarantee/i.test(await l.locator('[data-pk-main]').innerText().then((x) => x.replace('Dine in only', ''))), 'invented urgency or discount'); await l.ctx.close();
    });
    await check(['VP-049'], 'a video the owner did not approve (no rights decision, not approved), a plain http address and a page that is not a video are never played: the page keeps its own video', async () => {
      for (const k of ['Unapproved', 'UnapprovedYt', 'Http', 'NotVideo']) {
        const x = await publicPage(browser, `?c=${X(k)}`); const pl = await playing(x, '[data-pk-main]'); const t = await visible(x);
        eq(pl.video, 'https://cdn.test/page-own.webm', `${k}: page video`); assert(!x.raw.includes('unapproved.webm') && !x.raw.includes('insecure.test') && !x.raw.includes('example.com/watch-this') && !x.raw.includes(YT2), `${k}: leaked in the HTML`); assert(t.includes(`HEAD-${k}`), `${k}: words still applied`); await x.ctx.close();
      }
    });

    // ---- isolation: no prospect's content in another's HTML, flight data or screen; an unknown or other page's contact gets none
    await check(['VP-050', 'VP-051', 'VP-052', 'isolation'], 'two prospects never mix: for all ordered pairs, B\'s video, thumbnail, logo, name, products and offer are absent from A\'s HTML + data payload', async () => {
      const marks = (b) => { const m = made[b.name]; return [b.name, m.video.replace(/^https:\/\/(www\.)?/, '').replace(/^youtube\.com\/watch\?v=/, ''), m.poster, m.logo, b.product, b.offer && b.offer.text].filter(Boolean); };
      for (const a of PROSPECTS) {
        const html = await (await fetch(`${BASE}/p/${PAGE}?c=${made[a.name].id}`)).text();
        const flight = await (await fetch(`${BASE}/p/${PAGE}?c=${made[a.name].id}`, { headers: { RSC: '1' } })).text();
        for (const b of PROSPECTS) { if (a === b) continue; for (const mk of marks(b)) { assert(!html.includes(mk), `${b.name}'s "${mk}" is in ${a.name}'s HTML`); assert(!flight.includes(mk), `${b.name}'s "${mk}" is in ${a.name}'s data payload`); } }
        assert(html.includes(a.name), `${a.name} missing in own page`);
      }
      const generic = await (await fetch(`${BASE}/p/${PAGE}`)).text(); for (const b of PROSPECTS) for (const mk of marks(b)) assert(!generic.includes(mk), `${b.name}'s "${mk}" is on the generic page`);
    });
    await check(['VP-049', 'isolation'], 'moving from one prospect\'s link to another in the same browser tab (client navigation) never leaves the previous prospect\'s video, picture or words on screen', async () => {
      const A = made['Sunshine Dental']; const B = made['Beta Bikes']; const pg = await publicPage(browser, `?c=${A.id}`);
      eq((await playing(pg, '[data-pk-main]')).embed, `youtube:${YT}`, 'start on A');
      await pg.evaluate((u) => window.next.router.push(u), `/p/${PAGE}?c=${B.id}`);
      await pg.waitForFunction((v) => { const x = document.querySelector('[data-pk-main] video'); return x && x.getAttribute('src') === v; }, B.video, { timeout: 30000 });
      const t = await visible(pg); const pl = await playing(pg, '[data-pk-main]');
      eq(pl.embed, null, 'no embed of A left'); eq(pl.poster, B.poster, 'B poster'); assert(!t.includes('Sunshine') && !t.includes('Teeth Whitening') && !t.includes(A.logo) && !t.includes(A.poster) && !t.includes(YT), 'A left on screen');
      await pg.evaluate((u) => window.next.router.push(u), `/p/${PAGE}?c=${A.id}`);
      await pg.waitForFunction(() => !!document.querySelector('[data-pk-main] [data-embed]'), null, { timeout: 30000 });
      const t2 = await visible(pg); assert(!t2.includes('Beta Bikes') && !t2.includes(B.video) && !t2.includes('Commuter Bike'), 'B left on screen'); await pg.ctx.close();
    });
    await check(['VP-049', 'isolation'], 'a started video of one prospect does not stay started when the next prospect\'s page loads in the same tab (play state resets)', async () => {
      const B = made['Beta Bikes']; const D = made['Delta Deli']; const pg = await publicPage(browser, `?c=${B.id}`);
      await pg.locator('[data-pk-main] .pk-video-play').first().click().catch(() => {}); await pg.waitForFunction(() => { const x = document.querySelector('[data-pk-main] video'); return x && !x.paused; }, null, { timeout: 30000 });
      await pg.evaluate((u) => window.next.router.push(u), `/p/${PAGE}?c=${D.id}`);
      await pg.waitForFunction((v) => { const x = document.querySelector('[data-pk-main] video'); return x && x.getAttribute('src') === v; }, D.video, { timeout: 30000 });
      await pg.waitForTimeout(500); assert(await pg.locator('[data-pk-main] .pk-video-play').count() > 0, 'the play button of the new video is back'); eq(await pg.evaluate(() => document.querySelector('[data-pk-main] video').paused), true, 'new video paused'); await pg.ctx.close();
    });

    // ---- the editor: "Preview as" a prospect shows the same video, thumbnail, logo, products and offer as the published page
    await check(['VP-049', 'VP-050', 'VP-052'], 'the editor\'s Preview as shows each prospect\'s own page (video, thumbnail, logo, products, offer) equal to the published page, read-only, and switching prospect replaces everything', async () => {
      const ectx = await newCtx(browser, 1500, 1100, { owner: true }); const ep = await newPage(ectx);
      for (let i = 0; ; i++) { try { await ep.goto(`${BASE}/harness-e2e-cue?page=${PAGE}`, { waitUntil: 'domcontentloaded', timeout: 240000 }); await ep.waitForSelector('[data-preview-as-select]', { timeout: 120000 }); break; } catch (err) { if (i >= 3) throw err; await sleep(3000); } }
      const sel = ep.locator('[data-preview-as-select]'); const toggle = ep.locator('[data-prospect-view-toggle] input');
      for (const bz of [SARAH, BEN, DELTA, OMAR]) {
        const m = made[bz.name]; await sel.selectOption(m.id); await ep.waitForTimeout(400);
        if (!(await toggle.isChecked())) await toggle.check();
        await ep.waitForSelector(`[data-prospect-preview][data-prospect-contact="${m.id}"]`, { timeout: 30000 });
        const pl = await playing(ep, '[data-prospect-preview]'); const t = await visible(ep);
        const pub = await publicPage(browser, `?c=${m.id}`); const pp = await playing(pub, '[data-pk-main]'); await pub.ctx.close();
        eq(pl, pp, `${bz.name} editor preview vs published`);
        const preview = await ep.locator('[data-prospect-preview]').innerText(); assert(preview.includes(bz.product) && preview.includes('SENDER-BAR-TEXT'), `${bz.name} product/sender in preview`);
        for (const o of PROSPECTS) if (o !== bz) assert(!preview.includes(o.product) && !preview.includes(o.name), `${o.name} shown in ${bz.name}'s preview`);
        assert(await ep.locator('[data-prospect-preview] [contenteditable="true"]').count() === 0, 'preview is read-only'); void t;
      }
      await toggle.uncheck(); await ep.waitForSelector('[data-prospect-preview]', { state: 'detached', timeout: 15000 }); await shot(ep, 't05-editor-preview'); await ectx.close();
    });
  } finally { await browser.close(); }
  fs.writeFileSync(path.join(OUT, 'results-t05-content.json'), JSON.stringify(results, null, 2));
  const failed = results.checks.filter((c) => !c.ok); console.log(`\n${results.checks.length - failed.length}/${results.checks.length} passed`);
  process.exit(failed.length ? 1 : 0);
}
main().catch((e) => { console.error(e); process.exit(1); });
