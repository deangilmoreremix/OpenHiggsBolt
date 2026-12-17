// Browser checks for AUTHORING per-contact variants in the Personal links tab (VP-046..056 storing half, VP-120..124 campaign).
//   E2E_OUT=<dir> node scripts/e2e-video-pages/features-variant-authoring.cjs
// Needs Next dev on :3111 and the stand-in Supabase on :54399 (run.sh). Real pieces: the campaign UI (ContactsTab + CampaignPanel in
// /harness-e2e-analytics), the REAL server functions (addContacts, listContacts, setContactVariant, clearContactVariant, run in this
// process through supabase-js against the stand-in), and the REAL public page /p/<id>?c=<id> served by the dev server from the same
// stand-in. Only the Clerk session is replaced: the owner API calls are answered in the browser by a router that calls those
// server functions as 'user_auth'. Writes $E2E_OUT/results-variant-authoring.json and screenshots auth-*.png. No migrations, no real database.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const SB = process.env.SB || 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const seed = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const ROOT = path.join(__dirname, '..', '..');
const clone = (v) => JSON.parse(JSON.stringify(v)); const stamp = new Date().toISOString();
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const results = { checks: [], notTestable: [] };
const assert = (c, m) => { if (!c) throw new Error(m || 'assertion failed'); };
const eq = (a, b, what) => assert(JSON.stringify(a) === JSON.stringify(b), `${what}: expected ${JSON.stringify(b)} got ${JSON.stringify(a)}`);
async function check(vp, name, fn) {
  const ids = [].concat(vp);
  try { await fn(); results.checks.push({ vp: ids, name, ok: true, detail: '' }); console.log(`PASS  [${ids.join(',')}] ${name}`); }
  catch (e) { const detail = String(e && e.message || e).slice(0, 600); results.checks.push({ vp: ids, name, ok: false, detail }); console.log(`FAIL  [${ids.join(',')}] ${name}\n      ${detail}`); }
}
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
const shot = (p, name, opts = {}) => p.screenshot({ path: path.join(OUT, name + '.png'), ...opts }).catch(() => {});
const state = async () => (await fetch(SB + '/__state')).json();
const seedPage = (page, resetContacts = false) => fetch(SB + '/__seed', { method: 'POST', body: JSON.stringify({ pages: { [page.id]: page }, resetContacts }) });   // resetContacts only on the first seed: the run starts with no contacts left by an earlier run

const PAGE = 'authPage00001'; const OWNER = 'user_auth';
const puck = () => {
  const p = clone(seed.pages.StartPage01.config.puck);
  const hero = p.content.find((c) => c.type === 'Hero'); hero.props.headline = 'GENERIC-HEADLINE'; hero.props.showForm = 'no'; hero.props.subhead = 'generic subhead';
  p.content = [hero, { type: 'FeaturesCard', props: { id: 'f-serv', columns: 3, title: 'What we do', items: [{ icon: 'check', title: 'Generic service', text: 'generic description' }] } }];
  p.root.props.background = '#ffffff';
  return p;
};
const pageRow = (profileRevision) => { const cfg = clone(seed.pages.StartPage01.config); cfg.puck = puck(); if (profileRevision) cfg.profileRevision = profileRevision; return { ...clone(seed.pages.StartPage01), id: PAGE, clerk_user_id: OWNER, title: 'Authoring page', published: true, config: cfg, view_count: 0, created_at: stamp, updated_at: stamp }; };

const lead = (name) => ({ id: `lead-${name.toLowerCase().replace(/[^a-z0-9]+/g, '')}`, business: { name, city: 'Austin' } });
const projectFor = (name) => ({ client: { id: `lead-${name.toLowerCase().replace(/[^a-z0-9]+/g, '')}` }, generation: { outputUrls: [`https://img.test/${name.replace(/[^A-Za-z0-9]/g, '')}.png`], outputGeneratedAt: '2026-01-01T00:00:00Z' }, output_type: 'image' });
const CUSTOMERS = ['Acme Bakery', 'Beta Cafe', 'Gamma Gym'];   // Gamma has no picture, so its page is not complete

async function main() {
  const { createClient } = require(path.join(ROOT, 'node_modules', '@supabase', 'supabase-js'));
  const db = createClient(SB, 'fake', { auth: { persistSession: false, autoRefreshToken: false } });
  const pages = await import(path.join(ROOT, 'src/lib/landingPages/server/pages.js'));
  const admin = await import(path.join(ROOT, 'src/lib/landingPages/server/contactVariantAdmin.js'));

  const harnessDir = path.join(ROOT, 'app', 'harness-e2e-analytics');
  fs.mkdirSync(harnessDir, { recursive: true }); fs.copyFileSync(path.join(__dirname, 'harness-analytics.tsx'), path.join(harnessDir, 'page.tsx'));
  await seedPage(pageRow(1), true);

  const log = []; const failOnce = new Set();
  const asStatus = (route, e) => (e && e.status ? json(route, { error: e.message, code: e.code }, e.status) : json(route, { error: 'Something went wrong' }, 500));
  async function newCtx(b, w, h, { api = true } = {}) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|img\.test/, (r) => r.abort());
    if (!api) return ctx;
    // The owner API, answered by the REAL server functions as the signed-in owner.
    await ctx.route(/\/api\//, async (route) => {
      const req = route.request(); const u = new URL(req.url()); const m = req.method(); const pth = u.pathname;
      if (pth === '/api/assets/library') return json(route, { assets: u.searchParams.get('kind') === 'video' ? [{ id: 'lib1', kind: 'video', url: 'https://cdn.test/library-clip.mp4', name: 'Library clip' }, { id: 'lib2', kind: 'video', url: 'http://cdn.test/insecure.mp4', name: 'Insecure clip' }] : [] });
      if (pth === '/api/personalization/leads') return json(route, { leads: CUSTOMERS.map(lead) });
      if (pth === '/api/personalization/project') return json(route, { projects: CUSTOMERS.filter((n) => n !== 'Gamma Gym').map(projectFor) });
      const mm = pth.match(/^\/api\/landing-pages\/([^/]+)\/(.+)$/); if (!mm) return json(route, { connected: false, groups: [] });
      const [, id, sub] = mm; log.push({ m, sub });
      try {
        if (sub === 'contacts/stats') return json(route, { stats: [] });
        if (sub === 'contacts') {
          if (m === 'GET') return json(route, { contacts: await pages.listContacts(db, OWNER, id) });
          if (m === 'POST') return json(route, { contacts: await pages.addContacts(db, OWNER, id, JSON.parse(req.postData() || '{}').contacts) }, 201);
        }
        const vm = sub.match(/^contacts\/([^/]+)\/variant$/);
        if (vm) {
          if (m === 'PUT') {
            if (failOnce.has(vm[1])) { failOnce.delete(vm[1]); return json(route, { error: 'Server busy' }, 500); }
            return json(route, { contact: await admin.setContactVariant(db, OWNER, id, vm[1], JSON.parse(req.postData() || '{}').variant) });
          }
          if (m === 'DELETE') return json(route, { contact: await admin.clearContactVariant(db, OWNER, id, vm[1]) });
        }
      } catch (e) { return asStatus(route, e); }
      return json(route, {});
    });
    return ctx;
  }
  async function newPage(ctx) { const p = await ctx.newPage(); p.setDefaultTimeout(60000); p.errors = []; p.on('pageerror', (e) => { if (!/Clerk|failed_to_load_clerk/.test(String(e))) p.errors.push(String(e).slice(0, 200)); }); return p; }
  async function openCampaign(ctx, rev) {
    const p = await newPage(ctx);
    await p.route('**/__e2e/setup**', (r) => json(r, { view: 'contacts', pageId: PAGE, published: true, profileRevision: rev }));
    // A freshly created dev-only route can make the Turbopack dev server drop its first compile: load it again before giving up.
    for (let attempt = 1; ; attempt += 1) {
      try {
        await p.goto(`${BASE}/harness-e2e-analytics`, { waitUntil: 'domcontentloaded', timeout: 240000 });
        await p.waitForSelector('section[aria-label="Campaign preparation"]', { timeout: attempt < 3 ? 70000 : 180000 }); break;
      } catch (e) { if (attempt >= 3) throw e; await sleep(3000); }
    }
    await p.waitForTimeout(1500);
    return p;
  }
  async function publicPage(b, qs) {
    const ctx = await newCtx(b, 1280, 900, { api: false });
    const p = await newPage(ctx); const res = await p.goto(`${BASE}/p/${PAGE}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
    p.raw = await res.text(); await p.waitForSelector('h1', { timeout: 90000 }); await p.waitForTimeout(800);
    p.text = await p.evaluate(() => document.body.innerText); p.status = res.status(); await ctx.close(); return p;
  }
  const status = (p, re) => p.locator('section[aria-label="Campaign preparation"] p[role=status]', { hasText: re }).first();
  const waitStatus = async (p, re, ms = 30000) => { await status(p, re).waitFor({ timeout: ms }); return status(p, re).innerText(); };
  const rowOf = (cp, name) => cp.locator('tbody tr', { hasText: name }).last();
  const contactsByCompany = async () => { const st = await state(); return Object.fromEntries(Object.values(st.contacts).filter((c) => c.page_id === PAGE).map((c) => [c.fields.company, c])); };

  const browser = await chromium.launch({ args: ['--no-proxy-server'] });
  try {
    const ctx = await newCtx(browser, 1500, 1000);
    let p = await openCampaign(ctx, 1); const cp = () => p.locator('section[aria-label="Campaign preparation"]');
    // ---- add the customers as contacts (real addContacts), then see readiness
    await cp().locator('button', { hasText: 'Add 3 as contacts' }).click(); await waitStatus(p, /3 of 3 added/);
    await waitStatus(p, /2 of 3 personal pages are complete/);
    await check(['VP-120', 'VP-056'], 'only complete pages offer review and approval: Acme and Beta have an Approve box and a Review panel, Gamma (no picture) has neither', async () => {
      eq(await cp().locator('input[type=checkbox][aria-label^="Approve personal page for"]').count(), 2, 'approve boxes');
      assert(await rowOf(cp(), 'Gamma').locator('input[type=checkbox]').count() === 0, 'Gamma has an approve box');
      const acme = rowOf(cp(), 'Acme'); await acme.locator('summary', { hasText: 'Review' }).click();
      const t = await acme.innerText(); assert(/Headline: .*video for Acme Bakery/.test(t) && /Picture:/.test(t) && /Button destinations stay as you set them/.test(t), t.slice(0, 400));
    });
    await check(['VP-118', 'VP-056'], 'library videos are offered for each contact but never matched by themselves; readiness does not change until one is picked; an http video is not offered', async () => {
      const sel = cp().locator('select[aria-label="Video for Acme Bakery"]'); await sel.waitFor({ timeout: 8000 });
      const opts = await sel.locator('option').allInnerTexts(); eq(opts, ['No video', 'Library clip'], 'options');
      for (const c of ['Acme Bakery', 'Beta Cafe', 'Gamma Gym']) eq(await cp().locator(`select[aria-label="Video for ${c}"]`).inputValue(), '', `${c} has no video picked`);
      assert(/2 of 3 personal pages are complete/.test(await p.locator('body').innerText()), 'readiness changed');
      assert(!/No contact for this video/.test(await cp().innerText()), 'noise about a video with no company');
    });
    await shot(p, 'auth-review-desktop', { fullPage: true });

    // ---- approve ONE contact and save: only it is stored
    await rowOf(cp(), 'Acme').locator('input[type=checkbox]').check();
    await check(['VP-056'], 'Save N approved pages counts only what the owner ticked', async () => { assert(await cp().locator('button', { hasText: 'Save 1 approved page' }).count() === 1, 'button label'); });
    await cp().locator('button', { hasText: 'Save 1 approved page' }).click(); await waitStatus(p, /1 of 1 personal pages saved · 0 failed · 0 waiting · finished/); await p.waitForTimeout(800);
    let by = await contactsByCompany(); const acme = by['Acme Bakery']; const beta = by['Beta Cafe'];
    await check(['VP-056', 'VP-122'], 'the variant is stored on that contact only, with the saved profile revision, and the contact\'s other fields are kept', async () => {
      assert(acme.fields.variant && /video for Acme Bakery/.test(acme.fields.variant.headline), JSON.stringify(acme.fields));
      eq([acme.fields.profileRevision, acme.fields.variant.approvedProfileRevision], [1, 1], 'revision stamp'); assert(acme.fields.company === 'Acme Bakery', 'company kept');
      assert(!beta.fields.variant, 'Beta must not have a variant'); assert(!by['Gamma Gym'].fields.variant, 'Gamma must not have a variant');
      assert(log.filter((l) => l.m === 'PUT').length === 1, `PUT requests: ${log.filter((l) => l.m === 'PUT').length}`);
    });
    await check(['VP-056', 'VP-120'], 'the row now says approved and saved, with a preview link to that contact\'s own link and a Remove button', async () => {
      const row = rowOf(cp(), 'Acme'); assert(/Approved and saved/.test(await row.innerText()), 'status');
      eq(await row.locator('a', { hasText: 'Preview personal page' }).getAttribute('href'), `/p/${PAGE}?c=${acme.id}`, 'preview href');
      assert(await row.locator('button', { hasText: 'Remove' }).count() === 1, 'remove'); assert(await row.locator('input[type=checkbox]').count() === 0, 'still offers approve');
      assert(await rowOf(cp(), 'Beta').locator('a', { hasText: 'Preview personal page' }).count() === 0, 'preview shown for a contact without a saved page');
    });

    // ---- the real public page
    const pa = await publicPage(browser, `?c=${acme.id}`); const pb = await publicPage(browser, `?c=${beta.id}`); const pn = await publicPage(browser, '');
    await check(['VP-056', 'VP-050'], 'Acme\'s own link shows the approved headline, rendered by the server; Beta\'s link and the plain link still show the generic page and carry none of it', async () => {
      const h = acme.fields.variant.headline;
      assert(pa.status === 200 && pa.text.includes(h) && pa.raw.includes(h) && !pa.text.includes('GENERIC-HEADLINE'), pa.text.slice(0, 200));
      for (const [label, x] of [['Beta', pb], ['plain', pn]]) assert(x.text.includes('GENERIC-HEADLINE') && !x.raw.includes(h) && !x.text.includes(h), `${label}: ${x.text.slice(0, 150)}`);
    });

    // ---- failure then retry (only the failed page is sent again)
    p = await openCampaign(ctx, 1);
    await check(['VP-123', 'VP-056'], 'approve all ready, one save fails: the other is kept, Retry sends only the failed one, and its page then applies on its own link', async () => {
      failOnce.add(beta.id); const before = log.filter((l) => l.m === 'PUT').length;
      await cp().locator('button', { hasText: 'Approve all ready (1)' }).click(); await cp().locator('button', { hasText: 'Save 1 approved page' }).click();
      await waitStatus(p, /0 of 1 personal pages saved · 1 failed/); assert(/Beta.*Server busy \(attempt 1 of 3\)/.test(await cp().innerText()), 'failure reason shown');
      await cp().locator('button', { hasText: 'Retry failed pages (1)' }).click(); await waitStatus(p, /1 of 1 personal pages saved · 0 failed/);
      eq(log.filter((l) => l.m === 'PUT').length - before, 2, 'PUT requests (fail + retry)'); await p.waitForTimeout(500);
      const b2 = (await contactsByCompany())['Beta Cafe']; assert(b2.fields.variant && /Beta Cafe/.test(b2.fields.variant.headline), 'Beta variant stored');
      const pb2 = await publicPage(browser, `?c=${beta.id}`); assert(pb2.text.includes(b2.fields.variant.headline), pb2.text.slice(0, 150));
    });

    // ---- the saved business profile changes: both variants are out of date
    await seedPage(pageRow(2));
    p = await openCampaign(ctx, 2);
    await check(['VP-056'], 'after the business profile changes (revision 1 to 2) both saved pages say out of date, the Contacts list says so too, and Approve again is offered', async () => {
      const t = await cp().innerText(); assert((t.match(/Out of date: your business details changed/g) || []).length === 2, t.slice(0, 600));
      eq(await cp().locator('input[type=checkbox][aria-label^="Approve personal page for"]').count(), 2, 'approve again boxes');
      const list = await p.locator('body').innerText(); assert((list.match(/Personal page out of date/g) || []).length === 2, 'contacts list badges');
    });
    await shot(p, 'auth-outofdate-desktop', { fullPage: true });
    const stale = await publicPage(browser, `?c=${acme.id}`);
    await check(['VP-056'], 'the public link of an out-of-date contact shows the generic page (status 200) and none of the old variant', async () => {
      assert(stale.status === 200 && stale.text.includes('GENERIC-HEADLINE') && !stale.raw.includes(acme.fields.variant.headline), stale.text.slice(0, 150));
    });
    await cp().locator('button', { hasText: 'Approve all ready (2)' }).click(); await cp().locator('button', { hasText: 'Save 2 approved pages' }).click(); await waitStatus(p, /2 of 2 personal pages saved · 0 failed/); await p.waitForTimeout(800);
    const fresh = await publicPage(browser, `?c=${acme.id}`); by = await contactsByCompany();
    await check(['VP-056'], 'approving again stamps revision 2 and the contact\'s page applies again', async () => {
      eq([by['Acme Bakery'].fields.profileRevision, by['Acme Bakery'].fields.variant.approvedProfileRevision], [2, 2], 'revision'); assert(fresh.text.includes(by['Acme Bakery'].fields.variant.headline), fresh.text.slice(0, 150));
      assert(!/Out of date/.test(await cp().innerText()), 'still says out of date');
    });

    // ---- remove
    await rowOf(cp(), 'Acme').locator('button', { hasText: 'Remove' }).click(); await status(p, /Removed\. That personal link now shows your standard page/).waitFor(); await p.waitForTimeout(600);
    by = await contactsByCompany(); const gone = await publicPage(browser, `?c=${acme.id}`);
    await check(['VP-056'], 'Remove clears the variant and its revision, keeps the contact\'s other fields, and the link is generic again', async () => {
      eq(Object.keys(by['Acme Bakery'].fields).filter((k) => ['variant', 'profileRevision'].includes(k)), [], 'variant keys'); assert(by['Acme Bakery'].fields.company === 'Acme Bakery', 'company kept');
      assert(gone.text.includes('GENERIC-HEADLINE') && !gone.raw.includes('video for Acme Bakery'), gone.text.slice(0, 150));
      assert(await rowOf(cp(), 'Acme').locator('input[type=checkbox]').count() === 1, 'can be approved again');
    });
    await check(['VP-124'], 'the approved-links CSV is untouched: still no email column and no variant text', async () => {
      const [d] = await Promise.all([p.waitForEvent('download', { timeout: 20000 }), cp().locator('button', { hasText: /Export \d+ approved link/ }).click()]);
      const t = fs.readFileSync(await d.path(), 'utf8'); assert(t.split('\r\n')[0] === 'firstname,lastname,company,link,status', t.split('\r\n')[0]); assert(!/variant|headline/.test(t), 'variant text in the CSV');
    });
    await check(['VP-056'], 'customer wording is plain: no credit or AI claims and no tool names in the panel', async () => {
      const t = await cp().innerText(); assert(!/credit|\bAI\b|Scrapling|Beam|Python/i.test(t), (t.match(/credit|\bAI\b|Scrapling|Beam|Python/i) || [])[0]);
      assert(p.errors.length === 0, p.errors.join('|'));
    });
    await ctx.close();

    // ---- access control: another owner, and a signed-out browser, on the real route
    const before = JSON.stringify((await state()).contacts);
    await check(['VP-056'], 'another owner cannot set or clear a variant (404) and nothing in the stand-in database changes', async () => {
      for (const fn of [() => admin.setContactVariant(db, 'user_other', PAGE, acme.id, { headline: 'hijack' }), () => admin.clearContactVariant(db, 'user_other', PAGE, beta.id)]) { let st = 0; try { await fn(); } catch (e) { st = e.status; } eq(st, 404, 'status'); }
      assert(JSON.stringify((await state()).contacts) === before, 'database changed');
    });
    const sctx = await newCtx(browser, 800, 600, { api: false }); const sp = await newPage(sctx); await sp.goto(`${BASE}/p/${PAGE}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await check(['VP-056'], 'the real route refuses a signed-out browser with 401 for PUT and DELETE, and the contacts list too', async () => {
      const r = await sp.evaluate(async ({ id, cid }) => { const o = {}; const u = `/api/landing-pages/${id}/contacts/${cid}/variant`; o.put = (await fetch(u, { method: 'PUT', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ variant: { headline: 'x' } }) })).status; o.del = (await fetch(u, { method: 'DELETE' })).status; o.list = (await fetch(`/api/landing-pages/${id}/contacts`)).status; return o; }, { id: PAGE, cid: acme.id });
      eq(r, { put: 401, del: 401, list: 401 }, 'statuses'); assert(JSON.stringify((await state()).contacts) === before, 'database changed');
    });
    await sctx.close();

    // ---- layout on tablet and phone (saved variants present: Beta approved, Acme removed above)
    for (const [tag, w, h] of [['tablet', 768, 1024], ['mobile', 390, 844]]) {
      const c2 = await newCtx(browser, w, h); const q = await openCampaign(c2, 2);
      await check(['VP-056', 'VP-120'], `${tag}: the personal page column fits (no page-level horizontal overflow, table scrolls inside its box)`, async () => {
        const o = await q.evaluate(() => document.documentElement.scrollWidth - window.innerWidth); assert(o <= 1, `overflow ${o}`);
        assert(await q.locator('section[aria-label="Campaign preparation"] a', { hasText: 'Preview personal page' }).count() >= 1, 'preview link');
      });
      await shot(q, `auth-${tag}`, { fullPage: true }); await c2.close();
    }
  } finally {
    await browser.close(); if (!process.env.KEEP_HARNESS) fs.rmSync(harnessDir, { recursive: true, force: true });
  }
  results.notTestable.push({ vp: 'VP-056', reason: 'Clerk sign-in and the real Supabase table (including its 8 KB fields check) are not available here: the owner session is replaced by a browser-side router calling the real server functions, and the size limit is covered by the unit test.' });
}
main().then(() => {
  const failed = results.checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'results-variant-authoring.json'), JSON.stringify(results, null, 2));
  console.log(`\n${results.checks.length - failed.length}/${results.checks.length} passed`); process.exit(failed.length ? 1 : 0);
}).catch((e) => { console.error(e); try { fs.rmSync(path.join(ROOT, 'app', 'harness-e2e-analytics'), { recursive: true, force: true }); } catch {} process.exit(1); });
