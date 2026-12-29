// Tasks 05 + 06 owner workflows A-E, end to end, one pass/fail line per step.
//   A saved profile -> personalised page -> video + thumbnail -> products / services / offers -> save, reopen
//   B publish -> public route -> play -> the right prospect -> 1280 px and 390 px
//   C lead form -> saved for the right owner -> confirmation -> booking destination (the SENDER's, never the prospect's)
//   E two prospects stay isolated (video, logo, information, leads)   (run before D, which unpublishes the page)
//   D update the published page -> change appears -> unpublish -> public 404
//   Extra: owner switches OFF a card's price (VP-017/018/050/051): saved, reopened, absent on the public page and on every prospect's page.
//   E2E_OUT=<dir> CLIP=<webm> SPECS=t0506-workflows bash scripts/e2e-video-pages/run.sh
// STAND-INS (also in the results file): Supabase REST (in memory, not Postgres, no RLS); Clerk signed out, so owner actions call the REAL server functions
// (createPage / updatePage / addContacts / listContacts / pageLeads) directly as a fixed owner; the saved-profile -> variant step uses the REAL storableVariant
// sanitiser with approved profile facts (the discovery and the thumbnail canvas are covered by features-site2page.cjs / features-t05-content.cjs); videos and pictures are
// a generated clip and SVG stand-ins on fake hosts. The PUBLIC pages and the lead route are the REAL Next routes in real Chromium. NOT production verification.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const L = require('./scenarios-lib.cjs');
const CLIP = [process.env.CLIP, path.join(require('node:os').tmpdir(), 'vp-clip.webm')].find((f) => f && fs.existsSync(f)) || '';
const OWNER = 'owner_t0506'; const OTHER = 'owner_t0506_other';
const SENDER_BOOKING = 'https://calendly.com/sender-own/30min';
const SLUG = `wf0506-${L.RUN}`.slice(0, 30);

const SUN = { key: 'sun', name: 'Sunshine Dental', person: 'Sarah Lee', email: `sarah.${L.RUN}@example.org`, video: 'https://cdn.test/sun-video.webm', poster: 'https://img.test/sun-thumb.svg', logo: 'https://img.test/sun-logo.svg', accent: '#0b7285',
  product: { name: 'Teeth Whitening', description: 'SUN-WHITEN-DESC', price: '$99', image: 'https://img.test/sun-prod.svg', url: 'https://sunshine.test/whitening', approved: true },
  service: { name: 'Family Cleanings', description: 'SUN-CLEAN-DESC', approved: true }, offer: { name: 'SUN-FREE-CHECKUP', description: 'Free check-up', by: 'Sunshine Dental' } };
const BET = { key: 'bet', name: 'Beta Bikes', person: 'Ben Ortiz', email: `ben.${L.RUN}@example.org`, video: 'https://cdn.test/bet-video.webm', poster: 'https://img.test/bet-thumb.svg', logo: 'https://img.test/bet-logo.svg', accent: '#862e9c',
  product: { name: 'Commuter Bike', description: 'BET-BIKE-DESC', price: '$450', image: 'https://img.test/bet-prod.svg', url: 'https://betabikes.test/bike', approved: true },
  service: { name: 'Bike Repairs', description: 'BET-REPAIR-DESC', approved: true }, offer: null };
const variantOf = (b) => ({ headline: `Made for ${b.name}`, subhead: `${b.person}, a short video about ${b.name}`, logo: b.logo, accent: b.accent, video: b.video, poster: b.poster, products: [b.product], services: [b.service], ...(b.offer ? { offer: b.offer } : {}) });

const puck = (headline) => {
  const p = L.clone(L.seedJson.pages.StartPage01.config.puck);
  const hero = p.content.find((c) => c.type === 'Hero');
  Object.assign(hero.props, { headline, subhead: 'Owner subhead', showForm: 'yes', slotVideo: '', buttons: [{ label: 'Book a call', url: SENDER_BOOKING, style: 'primary' }] });
  p.content = [{ type: 'NavBar', props: { id: 'nav-wf', brand: 'SENDER-BRAND', logo: 'https://img.test/sender-logo.svg', links: [], loginLabel: '', loginUrl: '', ctaLabel: '' } }, hero,
    { type: 'ProfileCards', props: { id: 'wf-products', role: 'products', title: 'Products', items: [{ title: 'Owner product', text: 'OWNER-PRODUCT-DESC', meta: '$1', url: 'https://sender.test/p', linkLabel: 'Learn more' }] } },
    { type: 'ProfileCards', props: { id: 'wf-services', role: 'services', title: 'Services', items: [{ title: 'Owner service', text: 'OWNER-SERVICE-DESC' }] } },
    { type: 'Footer', props: { id: 'foot-wf', text: 'Sent by the sender', links: [] } }];
  p.root.props = { ...p.root.props, afterSubmit: 'calendar', afterSubmitUrl: SENDER_BOOKING };
  return p;
};

(async () => {
  const R = L.recorder('t0506-workflows', 'Tasks 05+06 workflows A-E', ['Supabase REST (in memory, not Postgres, no RLS)', 'Clerk signed out; owner actions are the REAL server functions called as a fixed owner', 'saved-profile facts enter through the REAL storableVariant sanitiser; discovery and thumbnail canvas are covered by other specs', 'generated clip + SVG stand-ins on fake hosts']);
  let step = 0; const ck = (wf, label, ok, detail) => { step += 1; R.check(label, ok, detail, `${wf}${step}`); };
  const S = await import('../../src/lib/landingPages/server/pages.js'); const LS = await import('../../src/lib/landingPages/server/leadsHeat.js');
  const V = await import('../../src/lib/landingPages/enhance/variants.js');
  const { createClient } = require('@supabase/supabase-js'); const mk = () => createClient(L.DB, 'fake', { auth: { persistSession: false } });
  const db = mk(); const rej = async (p) => { try { await p; return null; } catch (e) { return e; } };
  const browser = await chromium.launch();
  const open = async (size, qs = '', id = SLUG, opts = {}) => { const ctx = await L.context(browser, { size, clip: CLIP || null, ...opts }); const p = await L.newPage(ctx); const r = await L.openPublic(p, id, qs, { video: !!opts.video }); return { ctx, p, ...r }; };
  const visible = (p) => p.locator('body').innerText();
  let page; let contacts = {};
  try {
    // ============================================================ A
    // A1 saved profile -> an approved variant for each prospect (the sanitiser the Personal links panel uses)
    const sv = V.storableVariant(variantOf(SUN), 1);
    ck('A', 'saved profile: approved facts become a storable personalised variant (video, thumbnail, logo, products, services, offer)', sv && !sv.error && sv.variant.video === SUN.video && sv.variant.poster === SUN.poster && sv.variant.products.length === 1 && sv.variant.services.length === 1 && sv.variant.offer && sv.variant.offer.name === SUN.offer.name, JSON.stringify(sv).slice(0, 300));
    const unapproved = V.storableVariant({ ...variantOf(SUN), products: [{ ...SUN.product, approved: false }, { name: 'Invented', description: 'x', approved: false }] }, 1);
    ck('A', 'saved profile: an unapproved product never enters the variant', !unapproved.error && !(unapproved.variant.products || []).length, JSON.stringify(unapproved).slice(0, 200));
    // A2 create the page, add the two prospects
    page = await S.createPage(db, OWNER, { title: 'Made for you', videoUrl: 'https://cdn.test/clip.webm', posterUrl: 'https://img.test/page-poster.svg', duration: 6, config: { puck: puck('OWNER-HEADLINE-ONE') } });
    ck('A', 'personalised page created as a private draft for the owner', !!page.id && page.published === false, JSON.stringify(page).slice(0, 200));
    const stored = await S.addContacts(db, OWNER, page.id, [SUN, BET].map((b) => ({ fields: { name: b.person, email: b.email, company: b.name }, variant: variantOf(b) })));
    contacts = { sun: stored.find((c) => c.fields.company === SUN.name).id, bet: stored.find((c) => c.fields.company === BET.name).id };
    ck('A', 'two prospects saved, each with its own variant (video, thumbnail, products, services)', stored.length === 2 && stored.every((c) => c.fields.variant && c.fields.variant.video && c.fields.variant.poster && (c.fields.variant.products || []).length === 1), JSON.stringify(stored.map((c) => Object.keys(c.fields))).slice(0, 300));
    // A3 save the page with the owner's choice of card details (price off on the products section), then reopen with a fresh client
    const cfg = L.clone(page.config); cfg.puck.content.find((c) => c.props.id === 'wf-products').props.showPrice = false;
    cfg.publish = { slug: SLUG, visibility: 'public', seoTitle: 'Made for you', seoDescription: 'A short video made for your business.' };
    await S.updatePage(db, OWNER, page.id, { title: 'Made for you', config: cfg });
    const re = await S.getOwnedPage(mk(), OWNER, page.id); const reCards = re.config.puck.content.find((c) => c.props.id === 'wf-products');
    ck('A', 'save + reopen (fresh client): the page, its headline and the "price off" choice come back', re.config.puck.content.find((c) => c.type === 'Hero').props.headline === 'OWNER-HEADLINE-ONE' && reCards.props.showPrice === false && reCards.props.showImage !== false, JSON.stringify(reCards.props).slice(0, 200));
    const reContacts = await S.listContacts(mk(), OWNER, page.id);
    ck('A', 'reopen: each prospect still has its own video and thumbnail', reContacts.length === 2 && reContacts.every((c) => c.fields.variant && c.fields.variant.video && c.fields.variant.poster) && reContacts.find((c) => c.id === contacts.sun).fields.variant.video === SUN.video, JSON.stringify(reContacts.map((c) => c.fields.variant && c.fields.variant.video)));
    ck('A', 'another owner cannot open the page or its prospects', !!(await rej(S.getOwnedPage(mk(), OTHER, page.id))) && !!(await rej(S.listContacts(mk(), OTHER, page.id))), 'no error for the other owner');

    // ============================================================ B
    const pub = await rej(S.updatePage(db, OWNER, page.id, { published: true }));
    ck('B', 'publish: accepted through the real publish gate', pub === null, pub && pub.message);
    const sunDesk = await open('desktop', `?c=${contacts.sun}`, SLUG, { video: true });
    ck('B', 'public route /p/<slug>?c= renders for Sunshine (200, the video element, the owner headline)', sunDesk.status === 200 && (await sunDesk.p.locator('video').count()) >= 1, sunDesk.status);
    const vsrc = await sunDesk.p.evaluate(() => [...document.querySelectorAll('video')].map((v) => v.currentSrc || v.getAttribute('src') || ''));
    ck('B', 'the right prospect: Sunshine\'s own video plays, not the page\'s and not Beta\'s', vsrc.some((s) => s.includes('sun-video.webm')) && !vsrc.some((s) => s.includes('bet-video') || s.includes('clip.webm')), JSON.stringify(vsrc));
    await sunDesk.p.locator('video').first().evaluate((v) => { v.muted = true; return v.play().catch(() => {}); });
    const moved = await L.waitFor(() => sunDesk.p.evaluate(() => { const v = document.querySelector('video'); return v && v.currentTime > 0.3 && !v.paused; }), 15000);
    ck('B', 'play: the video starts and its time advances', !!moved || !CLIP, CLIP ? 'time did not advance' : 'no CLIP (ffmpeg missing): not run');
    const sunTxt = await visible(sunDesk.p);
    ck('B', 'the page shows Sunshine\'s products and approved price (the owner\'s own price switch is OFF, so the price is hidden)', /SUN-WHITEN-DESC/.test(sunTxt) && !/\$99/.test(sunTxt) && /SUN-CLEAN-DESC/.test(sunTxt), sunTxt.slice(0, 300));
    ck('B', '1280 px: no sideways scroll', (await L.overflow(sunDesk.p)) <= 1, await L.overflow(sunDesk.p));
    await sunDesk.p.setViewportSize({ width: 1280, height: 900 });
    await sunDesk.ctx.close();
    const sunPhone = await open('phone', `?c=${contacts.sun}`, SLUG, { mobile: true, video: true });
    ck('B', '390 px: renders, no sideways scroll, own video, form reachable', sunPhone.status === 200 && (await L.overflow(sunPhone.p)) <= 1 && (await sunPhone.p.evaluate(() => [...document.querySelectorAll('video')].some((v) => (v.currentSrc || v.src).includes('sun-video')))) && (await sunPhone.p.locator('form.pk-form').count()) >= 1, `${sunPhone.status} overflow=${await L.overflow(sunPhone.p)}`);
    await sunPhone.ctx.close();

    // ============================================================ C
    const cs = await open('desktop', `?c=${contacts.sun}`);
    const f = cs.p.locator('form.pk-form').first();
    const nm = f.locator('input[name=name]'); if (await nm.count() && !(await nm.inputValue())) await nm.fill('Sarah Lee');
    const em = f.locator('input[name=email]'); await em.fill(SUN.email);
    const consent = f.locator('input[name=pk-consent]'); if (await consent.count()) await consent.check();
    await f.locator('button[type=submit]').click();
    const done = await L.waitFor(async () => /thank|inbox/i.test(await cs.p.locator('.pk-form--done, .pk-thanks').first().innerText().catch(() => '')), 20000);
    ck('C', 'lead form: the visitor sees the confirmation message', !!done, 'no thank-you');
    const link = cs.p.locator('.pk-form--done a[data-booking-fallback]');
    const href = (await link.count()) ? await link.first().getAttribute('href') : '';
    ck('C', 'booking destination: an ordinary new-tab link to the SENDER\'s booking page (rel noopener), never the prospect\'s', href === SENDER_BOOKING, `href=${href}`);
    ck('C', 'booking link opens in a new tab with rel noopener', (await link.count()) ? ((await link.first().getAttribute('target')) === '_blank' && /noopener/.test(await link.first().getAttribute('rel'))) : false, 'no link');
    await cs.ctx.close();
    const leads = await LS.pageLeads(mk(), OWNER, page.id);
    const mine = leads.find((l) => JSON.stringify(l).includes(SUN.email));
    ck('C', 'the lead is saved for the right owner, page and prospect (Sunshine)', !!mine && mine.contactId === contacts.sun, JSON.stringify(leads).slice(0, 300));
    ck('C', 'another owner gets not-found and no lead', !!(await rej(LS.pageLeads(mk(), OTHER, page.id))), 'other owner could read');

    // ============================================================ E (before D unpublishes the page)
    const be = await open('desktop', `?c=${contacts.bet}`, SLUG, { video: true });
    const beHtml = be.html; const beTxt = await visible(be.p);
    const bsrc = await be.p.evaluate(() => [...document.querySelectorAll('video')].map((v) => v.currentSrc || v.getAttribute('src') || ''));
    ck('E', 'Beta\'s page: its own video, logo, products and services', bsrc.some((s) => s.includes('bet-video')) && beHtml.includes('bet-logo.svg') && /BET-BIKE-DESC/.test(beTxt) && /BET-REPAIR-DESC/.test(beTxt), JSON.stringify(bsrc));
    ck('E', 'isolation: nothing of Sunshine in Beta\'s HTML, text or videos (video, logo, info, name)', !/sun-video|sun-logo|sun-thumb|sun-prod|SUN-|Sunshine|Sarah/.test(beHtml + beTxt + bsrc.join()), 'Sunshine content leaked into Beta page');
    ck('E', 'isolation: Beta\'s price switch is the owner\'s (off) too, so Beta\'s price is hidden as well', !/\$450/.test(beTxt), beTxt.slice(0, 200));
    await be.ctx.close();
    const su = await open('desktop', `?c=${contacts.sun}`);
    const suHtml = su.html; const suTxt = await visible(su.p);
    ck('E', 'isolation: nothing of Beta in Sunshine\'s HTML or text', !/bet-video|bet-logo|bet-thumb|bet-prod|BET-|Beta Bikes|Ben Ortiz/.test(suHtml + suTxt), 'Beta content leaked into Sunshine page');
    ck('E', 'isolation: the sender\'s own booking link is unchanged on both prospects\' pages', suHtml.includes(SENDER_BOOKING) && beHtml.includes(SENDER_BOOKING) && !/sunshine\.test\/book|betabikes\.test\/book/.test(suHtml + beHtml), 'sender booking link missing');
    await su.ctx.close();
    const cb = await open('desktop', `?c=${contacts.bet}`);
    const fb = cb.p.locator('form.pk-form').first(); const bem = `bet.${L.RUN}@example.org`;
    const bn = fb.locator('input[name=name]'); if (await bn.count() && !(await bn.inputValue())) await bn.fill('Ben Ortiz');
    await fb.locator('input[name=email]').fill(bem); const bc = fb.locator('input[name=pk-consent]'); if (await bc.count()) await bc.check();
    await fb.locator('button[type=submit]').click();
    await L.waitFor(async () => /thank|inbox/i.test(await cb.p.locator('.pk-form--done, .pk-thanks').first().innerText().catch(() => '')), 20000);
    await cb.ctx.close();
    const leads2 = await LS.pageLeads(mk(), OWNER, page.id);
    const ls = leads2.find((l) => JSON.stringify(l).includes(SUN.email)); const lb = leads2.find((l) => JSON.stringify(l).includes(bem));
    ck('E', 'leads stay with their own prospect (Sunshine\'s lead -> Sunshine, Beta\'s -> Beta)', !!ls && !!lb && ls.contactId === contacts.sun && lb.contactId === contacts.bet, JSON.stringify(leads2).slice(0, 300));

    // ============================================================ D
    const cfg2 = L.clone((await S.getOwnedPage(db, OWNER, page.id)).config); cfg2.puck.content.find((c) => c.type === 'Hero').props.headline = 'OWNER-HEADLINE-TWO'; delete cfg2.puck.content.find((c) => c.props.id === 'wf-products').props.showPrice;   // price switched back on
    const upd = await rej(S.updatePage(db, OWNER, page.id, { config: cfg2 }));
    ck('D', 'update the published page: save accepted', upd === null, upd && upd.message);
    const d1 = await open('desktop', ''); const t1 = await visible(d1.p); await d1.ctx.close();
    ck('D', 'the change appears on the public page (new headline, old one gone)', /OWNER-HEADLINE-TWO/.test(t1) && !/OWNER-HEADLINE-ONE/.test(t1), t1.slice(0, 200));
    const d2 = await open('desktop', `?c=${contacts.sun}`); const t2 = await visible(d2.p);
    ck('D', 'price switched back on: Sunshine\'s published price now shows (positive control for the price switch)', /\$99/.test(t2) && !/\$450/.test(t2), t2.slice(0, 300));
    await d2.ctx.close();
    const un = await rej(S.updatePage(db, OWNER, page.id, { published: false }));
    ck('D', 'unpublish: accepted', un === null, un && un.message);
    const ctx404 = await L.context(browser, { size: 'desktop' }); const p404 = await L.newPage(ctx404);
    const r404 = await p404.goto(`${L.BASE}/p/${SLUG}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    const r404b = await p404.goto(`${L.BASE}/p/${SLUG}?c=${contacts.sun}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    ck('D', 'the public page is gone (404) by slug and by personal link', r404.status() === 404 && r404b.status() === 404, `${r404.status()} ${r404b.status()}`);
    await ctx404.close();
  } catch (e) { ck('X', 'workflow run finished without an unexpected error', false, e && e.stack || e); }
  await browser.close();
  process.exit(R.save() ? 1 : 0);
})();
