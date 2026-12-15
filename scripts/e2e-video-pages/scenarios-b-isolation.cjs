// Scenario B: ONE base design personalised for THREE businesses, with no leakage between them.
//   E2E_OUT=<dir> node scripts/e2e-video-pages/scenarios-b-isolation.cjs
// Real route /p/<page>?c=<contact> (server rendering) against the stand-in Supabase; contacts and their approved variants are seeded
// straight into the stand-in (STAND-IN: the owner's approve/save screens are covered by features-variant-authoring.cjs).
// For each business (and the plain page, and a fourth contact with no variant) it asserts:
//   * the raw server HTML (what view-source or a crawler sees) holds that business's own logo, headline, subhead, hero picture, video,
//     accent colour, offer, button text, services and products, and NONE of the other businesses' strings (including their private e-mail/notes);
//   * the hydrated DOM (text, every attribute value, the <video> source, computed button colour) says the same;
//   * no network request of the visit names another business's picture or video;
//   * visiting the three links one after another in the SAME browser context (shared storage and cache) leaks nothing forward;
//   * each business has its own individual link and a link never works on another page.
const { chromium } = require('playwright');
const L = require('./scenarios-lib.cjs');
const { check, save } = L.recorder('b-isolation', 'B', ['Supabase REST (stand-in server, in memory)', 'contacts and approved variants seeded directly (the approve/save UI is covered in features-variant-authoring.cjs)', 'Clerk signed out (dummy keys)', 'pictures/videos served by Playwright routes (img.test, cdn.test)']);

const PAGE = 'scbPage000001'; const OTHER_PAGE = 'scbPage000002';
const B = [
  { key: 'acme', id: 'scbK7x9Qm2A1b', name: 'Acme Plumbing', first: 'Ada', accent: '#0a5d3a', rgb: 'rgb(10, 93, 58)' },
  { key: 'beta', id: 'scbT4n8Wz5C2d', name: 'Beta Bakery', first: 'Bo', accent: '#7a1fa2', rgb: 'rgb(122, 31, 162)' },
  { key: 'gamma', id: 'scbR6p3Yv9E3f', name: 'Gamma Gym', first: 'Gus', accent: '#b4530a', rgb: 'rgb(180, 83, 10)' },
];
const FUTURE = new Date(Date.now() + 30 * 864e5).toISOString();
const tok = (b) => ({
  headline: `HEADLINE-${b.key.toUpperCase()}-ONLY`, subhead: `SUBHEAD-${b.key.toUpperCase()}-ONLY`, cta: `BUTTON-${b.key.toUpperCase()}-ONLY`,
  logo: `https://img.test/logo-${b.key}.svg`, hero: `https://img.test/hero-${b.key}.svg`, video: `https://cdn.test/video-${b.key}.webm`,
  offer: `OFFER-${b.key.toUpperCase()}-ONLY`, terms: `TERMS-${b.key.toUpperCase()}-ONLY`,
  services: [`SERVICE-${b.key.toUpperCase()}-ONE`, `SERVICE-${b.key.toUpperCase()}-TWO`], products: [`PRODUCT-${b.key.toUpperCase()}-ONE`],
  email: `private-${b.key}@example.org`, notes: `PRIVATE-NOTE-${b.key.toUpperCase()}`, company: b.name,
});
const variantOf = (b) => { const t = tok(b); return { headline: t.headline, subhead: t.subhead, ctaLabel: t.cta, logo: t.logo, accent: b.accent, heroImage: t.hero, video: t.video, offer: { name: t.offer, terms: t.terms, endsAt: FUTURE }, services: t.services.map((n) => ({ name: n, description: `desc ${n}` })), products: t.products.map((n) => ({ name: n, description: `desc ${n}` })) }; };
// everything that identifies one business and must never be seen on another's page
const idsOf = (b) => { const t = tok(b); return [t.headline, t.subhead, t.cta, t.logo, t.hero, t.video, `logo-${b.key}.svg`, `hero-${b.key}.svg`, `video-${b.key}.webm`, t.offer, t.terms, ...t.services, ...t.products, t.email, t.notes, t.company, b.accent]; };
const ownVisible = (b) => { const t = tok(b); return [t.headline, t.subhead, t.cta, t.logo, t.hero, t.video, t.offer, ...t.services, ...t.products]; };

function puck() {
  const p = L.clone(L.seedJson.pages.StartPage01.config.puck);
  const hero = p.content.find((c) => c.type === 'Hero'); Object.assign(hero.props, { headline: 'BASE-HEADLINE-GENERIC', subhead: 'BASE-SUBHEAD-GENERIC', showForm: 'no', slotImage: '', slotVideo: '' });
  const nav = p.content.find((c) => c.type === 'NavBar'); Object.assign(nav.props, { brand: 'BASE-BRAND', logo: '' });
  const card = (id, title, item) => ({ type: 'FeaturesCard', props: { id, columns: 3, title, items: [{ icon: 'check', title: item, text: 'generic description' }] } });
  p.content = [nav, hero, card('f-serv', 'What we do', 'BASE-SERVICE-GENERIC'), card('f-prod', 'What we sell', 'BASE-PRODUCT-GENERIC'), { type: 'CtaBar', props: { id: 'cta-1', text: 'BASE-OFFER-GENERIC', label: 'BASE-BUTTON-GENERIC', url: '#lead', icon: 'calendar', icons: [] } }];
  p.root.props.background = '#ffffff'; p.root.props.accent = '#2563eb';
  return p;
}

async function visit(b, qs, { size = 'desktop', ctx = null, id = PAGE } = {}) {
  const own = !ctx; const c = ctx || await L.context(b, { size });
  const p = await L.newPage(c); const reqs = []; p.on('request', (r) => reqs.push(r.url()));
  const res = await L.openPublic(p, id, qs, { video: false });
  const dom = res.status === 200 ? await p.evaluate(() => {
    const attrs = []; document.querySelectorAll('*').forEach((el) => { for (const a of el.attributes) attrs.push(a.value); });
    const vid = document.querySelector('video'); const btn = document.querySelector('.pk-btn--primary, .pk-btn, a.pk-btn');
    return { html: document.documentElement.outerHTML, text: document.body.innerText, attrs: attrs.join('\n'), videoSrc: vid ? [vid.currentSrc, vid.getAttribute('src'), ...[...vid.querySelectorAll('source')].map((s) => s.src)].join(' ') : '', btnColor: btn ? getComputedStyle(btn).backgroundColor : '', storage: JSON.stringify({ l: { ...localStorage }, s: { ...sessionStorage } }), overflow: document.documentElement.scrollWidth - innerWidth };
  }) : null;
  return { p, ctx: c, own, status: res.status, ssr: res.html, dom, reqs };
}

(async () => {
  const browser = await chromium.launch();
  const eventsBefore = (await L.state()).events.length;   // the stand-in keeps events between runs: only look at this run's
  const contacts = {}; const pages = { [PAGE]: L.pageRow(PAGE, puck()), [OTHER_PAGE]: L.pageRow(OTHER_PAGE, puck()) };
  B.forEach((b) => { const t = tok(b); contacts[b.id] = L.contactRow(b.id, PAGE, { firstname: b.first, company: t.company, email: t.email, notes: t.notes, variant: variantOf(b) }); });
  contacts.scbPlain00001 = L.contactRow('scbPlain00001', PAGE, { firstname: 'Pat', company: 'Plain Co', email: 'private-plain@example.org', notes: 'PRIVATE-NOTE-PLAIN' });
  await L.seed(pages, contacts);

  const everyId = B.flatMap(idsOf);
  const leaks = (text, mine) => everyId.filter((s) => !mine.includes(s) && text.includes(s));

  for (const size of ['desktop', 'phone']) {
    for (const b of B) {
      const mine = idsOf(b); const v = await visit(browser, `?c=${b.id}`, { size });
      const tag = `${b.name} ${size}`;
      check(`own link answers 200 and renders (no page error, no sideways scroll)`, v.status === 200 && !v.p.errs.length && v.dom && v.dom.overflow <= 0, `${v.status} ${v.p.errs.join('|')} overflow=${v.dom && v.dom.overflow}`, tag);
      if (v.status !== 200) { await v.ctx.close(); continue; }
      const missingSsr = ownVisible(b).filter((s) => !v.ssr.includes(s));
      check(`server HTML holds ${b.name}'s own logo, headline, subhead, hero picture, video, offer, button text, services and products`, !missingSsr.length, `missing in HTML: ${missingSsr.join(', ')}`, tag);
      check(`server HTML holds NONE of the other businesses' strings (names, pictures, videos, offers, colours, e-mail, notes)`, !leaks(v.ssr, mine).length, `leaked in HTML: ${leaks(v.ssr, mine).join(', ')}`, tag);
      check(`server HTML never carries this business's own e-mail or private notes either`, !v.ssr.includes(tok(b).email) && !v.ssr.includes(tok(b).notes), '', tag);
      const missingDom = ownVisible(b).filter((s) => !(v.dom.html.includes(s) || v.dom.attrs.includes(s) || v.dom.text.includes(s) || v.dom.videoSrc.includes(s)));
      check(`rendered DOM shows ${b.name}'s own strings and pictures`, !missingDom.length, `missing in DOM: ${missingDom.join(', ')}`, tag);
      const domLeaks = leaks(`${v.dom.html}\n${v.dom.text}\n${v.dom.attrs}\n${v.dom.videoSrc}\n${v.dom.storage}`, mine);
      check(`rendered DOM, attributes, video source and browser storage hold none of the other businesses' strings`, !domLeaks.length, `leaked in DOM/storage: ${domLeaks.join(', ')}`, tag);
      check(`the page video is ${b.name}'s own clip`, v.dom.videoSrc.includes(`video-${b.key}.webm`) || v.dom.html.includes(`video-${b.key}.webm`), v.dom.videoSrc, tag);
      check(`the logo picture is ${b.name}'s own`, await v.p.evaluate((u) => [...document.images].some((i) => i.src === u), tok(b).logo), '', tag);
      check(`the accent colour is ${b.name}'s own (${b.accent})`, v.dom.html.toLowerCase().includes(b.accent) || v.dom.btnColor === b.rgb, `button=${v.dom.btnColor}`, tag);
      const otherReq = v.reqs.filter((u) => B.some((o) => o !== b && (u.includes(`-${o.key}.svg`) || u.includes(`-${o.key}.webm`))));
      check(`no network request of the visit names another business's picture or video`, !otherReq.length, otherReq.join(', '), tag);
      check(`the base design's generic words are replaced where the variant has a value (no generic headline, offer, button, service or product left)`, !/BASE-(HEADLINE|SUBHEAD|OFFER|BUTTON|SERVICE|PRODUCT)-GENERIC/.test(v.dom.text), v.dom.text.slice(0, 200), tag);
      await v.ctx.close();
    }
  }

  // the plain page and a contact with no variant: generic, and none of any business's strings
  for (const [label, qs] of [['plain page (no personal link)', ''], ['contact without an approved page', '?c=scbPlain00001'], ['unknown contact id', '?c=scbNobody0001'], ['a contact id of another page', `?c=${B[0].id}`]]) {
    const v = await visit(browser, qs, { id: label.startsWith('a contact id') ? OTHER_PAGE : PAGE });
    const all = [...everyId, 'private-plain@example.org', 'PRIVATE-NOTE-PLAIN'];
    const bad = all.filter((s) => (v.ssr || '').includes(s) || (v.dom && (v.dom.html.includes(s) || v.dom.attrs.includes(s))));
    check(`${label}: generic page, none of the three businesses' strings and no private data in the HTML or DOM`, v.status === 200 && !bad.length && /BASE-HEADLINE-GENERIC/.test(v.ssr), `${v.status} ${bad.join(', ')}`, 'desktop');
    await v.ctx.close();
  }

  // same browser context, links opened one after another, then back to the first (shared storage, cache and service state)
  const ctx = await L.context(browser, { size: 'desktop' }); const seq = [B[0], B[1], B[2], B[0], B[1]];
  for (let i = 0; i < seq.length; i++) {
    const b = seq[i]; const v = await visit(browser, `?c=${b.id}`, { ctx });
    const bad = leaks(`${v.ssr}\n${v.dom.html}\n${v.dom.attrs}\n${v.dom.storage}`, idsOf(b));
    check(`one browser, visit ${i + 1} (${b.name}): own headline shown, nothing from the previous visits`, v.dom.html.includes(tok(b).headline) && !bad.length, `leaked: ${bad.join(', ')}`, 'desktop');
    await v.p.close();
  }
  // client-side navigation inside one tab (a link swap without a full reload)
  const p = await L.newPage(ctx); await L.openPublic(p, PAGE, `?c=${B[0].id}`);
  await p.goto(`${L.BASE}/p/${PAGE}?c=${B[2].id}`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('.pk-page'); await p.waitForTimeout(800);
  await p.goBack({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('.pk-page'); await p.waitForTimeout(800);
  let t = await p.evaluate(() => document.documentElement.outerHTML);
  check('back/forward in one tab: the page shown for the first link has the first business and nothing of the third', t.includes(tok(B[0]).headline) && !leaks(t, idsOf(B[0])).length, leaks(t, idsOf(B[0])).join(', '), 'desktop');
  await ctx.close();

  // individual links
  const links = B.map((b) => `${L.BASE}/p/${PAGE}?c=${b.id}`);
  check('each business has its own individual link on the same page design (three distinct opaque links)', new Set(links).size === 3 && links.every((l) => /\/p\/scbPage000001\?c=scb[A-Za-z0-9]{10}$/.test(l)), links.join(' '), 'desktop');
  check('no link carries a name, company or e-mail', links.every((l) => !/acme|beta|gamma|@/i.test(l)), links.join(' '), 'desktop');

  // events and leads from each business's visit stay with its own contact id
  const sx = await L.state(); const mine = sx.events.slice(eventsBefore).filter((e) => e.p_page_id === PAGE);
  const known = new Set([...B.map((b) => b.id), 'scbPlain00001']);
  check('every view event of the three businesses and the plain contact names that contact (no event names another business)', mine.length > 0 && mine.filter((e) => e.p_contact_id && e.p_contact_id !== 'scbNobody0001').every((e) => known.has(e.p_contact_id)), JSON.stringify(mine.filter((e) => e.p_contact_id && !known.has(e.p_contact_id)).slice(0, 3)), 'desktop');
  // Found by this spec and fixed (server/knownContact.js): the SQL event function only checks the id's FORMAT, so a visit to ?c=<made-up id> used to be
  // stored under that id and could add a phantom "unique contact" to the owner's totals. Only contacts of this page are recorded now.
  check('a visit with a made-up contact id is not recorded under that id (only contacts of this page are)', !mine.some((e) => e.p_contact_id === 'scbNobody0001'), 'a view event was stored for the unknown contact id scbNobody0001', 'regression');
  check('each business has its own recorded visits (a view event with its contact id)', B.every((b) => mine.some((e) => e.p_kind === 'view' && e.p_contact_id === b.id)), '', 'desktop');

  await browser.close();
  process.exit(save() ? 1 : 0);
})().catch((e) => { console.error(e); process.exit(2); });
