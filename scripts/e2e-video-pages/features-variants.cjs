// Real-browser checks for per-contact variants on the public page (VP-047, 048, 050, 051, 052, 053, 056 variant halves).
//   E2E_OUT=<dir> node scripts/e2e-video-pages/features-variants.cjs
// Needs Next dev on :3111 and the stand-in Supabase on :54399 (run.sh). Seeds pages "var*" through POST /__seed.
// Writes $E2E_OUT/results-variants.json and screenshots var-*.png. No migrations, no real database.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const SB = process.env.SB || 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const seed = JSON.parse(fs.readFileSync(__dirname + '/seed.json', 'utf8'));
const clone = (v) => JSON.parse(JSON.stringify(v)); const stamp = new Date().toISOString();
const checks = [];
const check = (vp, name, ok, detail = '') => { checks.push({ vp: [].concat(vp), name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 500) }); console.log(`${ok ? 'PASS' : 'FAIL'}  [${[].concat(vp).join(',')}] ${name}${!ok && detail ? '  [' + String(detail).slice(0, 300) + ']' : ''}`); };
const SIZES = [[1500, 1000, 'desktop'], [768, 1024, 'tablet'], [390, 844, 'mobile']];
const PAGE = 'varPage00001'; const PAGE2 = 'varPage00002';
const FUT = new Date(Date.now() + 30 * 864e5).toISOString(); const PAST = new Date(Date.now() - 864e5).toISOString();
const SVG = '<svg xmlns="http://www.w3.org/2000/svg" width="800" height="400"><rect width="800" height="400" fill="#0a7"/></svg>';

const card = (id, title, icon, item) => ({ type: 'FeaturesCard', props: { id, columns: 3, title, items: [{ icon, title: item, text: 'generic description' }] } });
const tb = (id, title, showWhen) => ({ type: 'TextBlock', props: { id, eyebrow: '', title, text: 'Section body text.', align: 'center', ...(showWhen ? { showWhen } : {}) } });
function puck() {
  const p = clone(seed.pages.StartPage01.config.puck);
  const hero = p.content.find((c) => c.type === 'Hero'); hero.props.headline = 'GENERIC-HEADLINE'; hero.props.showForm = 'no'; hero.props.subhead = 'generic subhead';
  p.content = [hero, card('f-serv', 'What we do', 'check', 'Generic service'), card('f-prod', 'Our products', 'star', 'Generic product'),
    tb('t-bright', 'BRIGHTLINE-ONLY-SECTION', { key: 'company', op: 'equals', value: 'Brightline' }), tb('t-open', 'OPEN-SECTION-MARK')];
  p.root.props.background = '#ffffff';
  return p;
}
const page = (id) => { const cfg = clone(seed.pages.StartPage01.config); cfg.puck = puck(); return { ...clone(seed.pages.StartPage01), id, title: 'Variants ' + id, published: true, config: cfg, view_count: 0, created_at: stamp, updated_at: stamp }; };
const contact = (id, pageId, fields) => ({ id, page_id: pageId, fields, created_at: stamp });
const VARIANT = { headline: 'VARIANT-HEADLINE-MAYA', subhead: 'VARIANT-SUBHEAD-MAYA', accent: '#0a5d3a', video: 'https://cdn.test/maya.mp4', heroImage: 'https://img.test/maya-hero.svg',
  services: [{ name: 'VARIANT-SERVICE-ONE', description: 'svc desc' }, { name: 'VARIANT-SERVICE-TWO', description: 'svc desc 2' }],
  products: [{ name: 'VARIANT-PRODUCT-ONE', description: 'prod desc' }], approvedProfileRevision: 2 };
const SECRET = ['maya-private@example.com', 'SECRET-NOTE-MAYA', 'VARIANT-HEADLINE-MAYA', 'VARIANT-SERVICE-ONE', 'VARIANT-PRODUCT-ONE', 'VARIANT-SUBHEAD-MAYA', 'maya.mp4', 'maya-hero.svg'];
const OFFER_GONE = 'EXPIRED-OFFER-NAME';

async function seedAll() {
  const pages = { [PAGE]: page(PAGE), [PAGE2]: page(PAGE2) };
  const contacts = {
    varMaya000001: contact('varMaya000001', PAGE, { firstname: 'Maya', company: 'Brightline', email: 'maya-private@example.com', notes: 'SECRET-NOTE-MAYA', variant: VARIANT }),
    varJoe0000001: contact('varJoe0000001', PAGE, { firstname: 'Joe', company: "Joe's Pizza", email: 'joe-private@example.com' }),
    varJoeCmp0001: contact('varJoeCmp0001', PAGE, { firstname: 'Joe', company: "Joe's Pizza", variant: { headline: 'VARIANT-HEADLINE-JOE', approvedProfileRevision: 1 } }),
    varStale00001: contact('varStale00001', PAGE, { firstname: 'Sam', company: 'Stale Co', profileRevision: 5, variant: { headline: 'VARIANT-STALE-HEADLINE', approvedProfileRevision: 2 } }),
    varBad0000001: contact('varBad0000001', PAGE, { firstname: 'Bo', company: 'Bad Co', variant: 'not-an-object' }),
    varBig0000001: contact('varBig0000001', PAGE, { firstname: 'Big', company: 'Big Co', variant: { headline: 'VARIANT-BIG-HEADLINE', filler: 'x'.repeat(40000) } }),
    varInsec00001: contact('varInsec00001', PAGE, { firstname: 'Ina', company: 'Insec Co', variant: { headline: 'VARIANT-INSECURE-HEADLINE', video: 'http://insecure.test/v.mp4', logo: 'javascript:alert(1)' } }),
    varOffer00001: contact('varOffer00001', PAGE, { firstname: 'Ola', company: 'Offer Co', variant: { headline: 'VARIANT-OFFER-HEADLINE', ctaLabel: 'VARIANT-CTA-LABEL', offer: { name: OFFER_GONE, terms: 'ended', endsAt: PAST } } }),
    // another page's contact id must not leak into this page
    varOther00001: contact('varOther00001', PAGE2, { firstname: 'Zed', company: 'Other Co', variant: { headline: 'VARIANT-OTHER-PAGE-HEADLINE', approvedProfileRevision: 1 } }),
  };
  const r = await fetch(SB + '/__seed', { method: 'POST', body: JSON.stringify({ pages, contacts }) }); if (!r.ok) throw new Error('seed failed ' + r.status);
}

async function open(b, qs, [w, h], id = PAGE) {
  const ctx = await b.newContext({ viewport: { width: w, height: h } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  await ctx.route('https://img.test/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: SVG }));
  await ctx.route('https://cdn.test/**', (r) => r.fulfill({ status: 200, contentType: 'video/webm', body: Buffer.alloc(16) }));
  const p = await ctx.newPage(); p.errs = [];
  p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  const res = await p.goto(`${BASE}/p/${id}${qs}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
  const raw = await res.text();   // the server's HTML, before any script runs
  await p.waitForSelector('h1', { timeout: 90000 }); await p.waitForTimeout(1200);
  p.raw = raw; p.ctx = ctx; p.status = res.status();
  return p;
}
const ovf = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const body = (p) => p.evaluate(() => document.body.innerText);
const hasAny = (s, list) => list.filter((m) => s.includes(m));

(async () => {
  await seedAll();
  const b = await chromium.launch();
  try {
    for (const size of SIZES) {
      const tag = size[2];
      const maya = await open(b, '?c=varMaya000001', size); const mt = await body(maya);
      check(['VP-050', 'VP-051', 'VP-056'], `${tag}: Maya's link shows her headline, subhead, services and products`, ['VARIANT-HEADLINE-MAYA', 'VARIANT-SUBHEAD-MAYA', 'VARIANT-SERVICE-ONE', 'VARIANT-SERVICE-TWO', 'VARIANT-PRODUCT-ONE'].every((s) => mt.includes(s)) && !mt.includes('GENERIC-HEADLINE') && !mt.includes('Generic service') && !mt.includes('Generic product'), mt.slice(0, 300));
      const vsrc = await maya.locator('video').first().getAttribute('src').catch(() => null);
      check(['VP-049', 'VP-056'], `${tag}: Maya's video is her https video`, vsrc === 'https://cdn.test/maya.mp4', `src=${vsrc}`);
      const hero = await maya.evaluate(() => [...document.querySelectorAll('img, video')].map((e) => [e.currentSrc, e.src, e.getAttribute('poster')].join(' ')).join('|'));
      check(['VP-048'], `${tag}: Maya's hero picture is used`, hero.includes('maya-hero.svg'), hero.slice(0, 300));
      const accent = await maya.evaluate(() => { const r = document.querySelector('.pk-page'); return r ? getComputedStyle(r).getPropertyValue('--pk-accent') || getComputedStyle(r).getPropertyValue('--accent') : ''; });
      const html = await maya.content();
      check(['VP-047'], `${tag}: Maya's accent colour reaches the page`, /0a5d3a/i.test(html) || /0a5d3a/i.test(accent), `accent=${accent}`);
      check(['VP-054', 'VP-056'], `${tag}: Maya (Brightline) still sees the company-only section; no overflow or page errors`, mt.includes('BRIGHTLINE-ONLY-SECTION') && (await ovf(maya)) <= 0 && maya.errs.length === 0, `${await ovf(maya)} ${maya.errs}`);
      check(['VP-056'], `${tag}: her own page never carries her email or private notes`, !hasAny(maya.raw + html, ['maya-private@example.com', 'SECRET-NOTE-MAYA']).length, hasAny(maya.raw + html, ['maya-private@example.com', 'SECRET-NOTE-MAYA']).join());
      await maya.screenshot({ path: path.join(OUT, `var-maya-${tag}.png`) }).catch(() => {});
      await maya.ctx.close();

      // Joe (no variant), a contact of another page, an unknown contact, a bad id and the plain URL: generic page, no variant text in the raw HTML
      for (const [label, qs, id] of [['another contact without a variant', '?c=varJoe0000001'], ['the plain URL', ''], ['an unknown contact id', '?c=varNobody0001'], ['a malformed contact id', '?c=%3Cscript%3E'], ['a contact id of a different page', '?c=varOther00001']].map((r) => [...r, PAGE])) {
        const p = await open(b, qs, size, id); const t = await body(p); const all = p.raw + (await p.content());
        const leaked = hasAny(all, [...SECRET, 'VARIANT-STALE', 'VARIANT-BIG', 'VARIANT-OTHER-PAGE', 'VARIANT-HEADLINE-JOE']);
        check(['VP-056', 'VP-047'], `${tag}: ${label} shows the generic page and none of the variant text is in its HTML`, t.includes('GENERIC-HEADLINE') && !t.includes('BRIGHTLINE-ONLY-SECTION') && leaked.length === 0 && (await ovf(p)) <= 0, `leaked=${leaked.join()} text=${t.slice(0, 120)}`);
        if (label === 'the plain URL') await p.screenshot({ path: path.join(OUT, `var-generic-${tag}.png`) }).catch(() => {});
        await p.ctx.close();
      }
      const joe = await open(b, '?c=varJoeCmp0001', size); const jt = await body(joe);
      check(['VP-056'], `${tag}: a section hidden for this contact stays hidden when the contact has a variant`, jt.includes('VARIANT-HEADLINE-JOE') && !jt.includes('BRIGHTLINE-ONLY-SECTION') && jt.includes('OPEN-SECTION-MARK'), jt.slice(0, 200));
      check(['VP-056'], `${tag}: Joe's page does not contain Maya's variant`, !hasAny(joe.raw, SECRET).length, hasAny(joe.raw, SECRET).join());
      await joe.ctx.close();

      for (const [label, qs, mark] of [['a stale variant (newer business profile)', '?c=varStale00001', 'VARIANT-STALE-HEADLINE'], ['a variant that is not an object', '?c=varBad0000001', ''], ['an oversized variant', '?c=varBig0000001', 'VARIANT-BIG-HEADLINE']]) {
        const p = await open(b, qs, size); const t = await body(p);
        check(['VP-056'], `${tag}: ${label} falls back to the generic page (status 200, no error)`, p.status === 200 && t.includes('GENERIC-HEADLINE') && (!mark || (!t.includes(mark) && !p.raw.includes(mark))) && p.errs.length === 0, `status=${p.status} ${t.slice(0, 100)}`);
        await p.ctx.close();
      }
      const insec = await open(b, '?c=varInsec00001', size); const it = await body(insec); const isrc = await insec.locator('video').first().getAttribute('src').catch(() => null);
      check(['VP-049', 'VP-056'], `${tag}: an insecure (http) variant video is dropped and the page video plays; the text part still applies`, it.includes('VARIANT-INSECURE-HEADLINE') && isrc !== 'http://insecure.test/v.mp4' && !(insec.raw.includes('insecure.test')) && !insec.raw.includes('javascript:alert'), `src=${isrc}`);
      await insec.ctx.close();
      const offer = await open(b, '?c=varOffer00001', size); const ot = await body(offer);
      check(['VP-052', 'VP-053'], `${tag}: an ended offer is not shown; the headline still applies (button text applies only where the design has a button bar)`, ot.includes('VARIANT-OFFER-HEADLINE') && !ot.includes(OFFER_GONE) && !offer.raw.includes(OFFER_GONE), ot.slice(0, 200));
      await offer.ctx.close();
    }
    // the page is still dynamic and personal links stay out of search results
    const ctx = await b.newContext(); const r = await ctx.request.get(`${BASE}/p/${PAGE}?c=varMaya000001`); const h = await r.text();
    check(['VP-056'], 'personal-link page with a variant is noindex', /<meta name="robots" content="[^"]*noindex/i.test(h), (h.match(/<meta name="robots"[^>]*>/i) || ['no robots tag'])[0]);
    check(['VP-056'], 'raw server HTML of a contact page contains that contact\'s variant (rendered on the server, not injected later) and not the generic headline', h.includes('VARIANT-HEADLINE-MAYA') && !h.includes('GENERIC-HEADLINE'), 'headline not in server HTML');
    await ctx.close();
  } finally { await b.close(); }
  const failed = checks.filter((c) => !c.ok);
  fs.writeFileSync(path.join(OUT, 'results-variants.json'), JSON.stringify({ checks, notTestable: [] }, null, 2));
  console.log(`\n${checks.length - failed.length}/${checks.length} passed`); process.exit(failed.length ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(1); });
