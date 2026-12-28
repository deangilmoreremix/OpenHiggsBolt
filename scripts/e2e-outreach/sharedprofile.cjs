// Video Outreach browser check: the campaign editor's Personalize tool reads the Video Pages shared profile through the host (VP-012).
// STAND-IN data only: the host page (harness.html) answers window.__ovSharedProfile from window.__ovShared; the real host answers from the signed-in
// owner's saved profile (covered by scripts/e2e-video-pages/features-task04.cjs). Nothing leaves the machine.
const L = require('./lib.cjs'); const { check, finish } = L.recorder('sharedprofile');
const draftOf = (s) => s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));
const CDN = 'https://cdn.standin.test';
const payload = (over = {}) => ({
  kind: 'shared-business-profile', v: 1, host: 'acme-plumbing.example', website: 'https://acme-plumbing.example', revision: 3, updatedAt: '2026-12-10T10:00:00.000Z',
  business: { name: 'Acme Plumbing (shared)', phone: '+1 512 555 0100', email: 'hi@acme-plumbing.example', address: '1 Main St' },
  locations: [
    { id: 'a', name: 'Austin branch', approved: true, address: '9 Congress Ave, Austin', city: 'Austin', phone: '+1 512 555 0111' },
    { id: 'x', name: 'HIDDEN-BRANCH', approved: false, address: '7 Secret Rd' },
  ],
  testimonials: [
    { id: 't1', approved: true, permission: 'granted', quote: 'Fixed our leak in an hour.', by: 'Jane R.' },
    { id: 't2', approved: true, permission: 'unconfirmed', quote: 'NO-PERMISSION-QUOTE', by: 'Bob' },
  ],
  assets: [
    { id: 'l1', approved: true, rights: 'owned', url: `${CDN}/img/logo.png`, category: 'logo', isLogo: true },
    { id: 'p1', approved: true, rights: 'unreviewed', url: `${CDN}/img/unlicensed-product.png`, category: 'product' },
    { id: 'p2', approved: true, rights: 'licensed', url: `${CDN}/img/product.png`, category: 'product' },
  ],
  offers: [], brand: { colors: [], fonts: [] }, ...over,
});

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const view of ['desktop', 'phone']) {
    const tag = `[${view}] `;
    const s = await L.openStudio(b, { view, research: L.researchStandin }); const f = s.frame;
    await s.page.evaluate((p) => { window.__ovShared = { 'acme-plumbing.example': p, 'evergreen-dental.example': Object.assign({}, p, { host: 'acme-plumbing.example', website: 'https://acme-plumbing.example' }) }; }, payload());
    const before = await draftOf(s);
    await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(800);
    await f.locator('[data-editor-tool="personalize"]').click(); const pz = f.locator('[data-personalize]'); await pz.waitFor({ timeout: 10000 });
    await pz.locator('[data-personalize-edit="cann"]').click(); await s.page.waitForTimeout(250);
    const box = pz.locator('[data-shared-profile="cann"]');
    check(tag + 'a prospect whose website has a shared profile shows it in Personalize', (await box.count()) === 1, await pz.innerText());
    const txt = await box.innerText();
    check(tag + 'it shows the business name, address and the permitted quote (no branch is named: this prospect has no city, so none is made primary)', /Acme Plumbing \(shared\)/.test(txt) && /1 Main St/.test(txt) && /Fixed our leak/.test(txt) && !/Austin branch/.test(txt), txt);
    check(tag + 'unapproved branch, quote without permission are not shown', !/HIDDEN-BRANCH|NO-PERMISSION-QUOTE|Secret Rd/.test(txt), txt);
    const fills = await box.locator('[data-shared-fill]').evaluateAll((n) => n.map((x) => x.getAttribute('data-shared-fill')));
    check(tag + 'offers the name and the licensed pictures only (no unlicensed product picture, no call to action)', JSON.stringify(fills.sort()) === JSON.stringify(['businessName', 'logo', 'productImage']), JSON.stringify(fills));
    await box.locator('[data-shared-fill="businessName"]').click(); await box.locator('[data-shared-fill="logo"]').click(); await s.page.waitForTimeout(300);
    let d = await draftOf(s); const fl = (d.personalized?.experiences?.cann || {}).fields || {};
    check(tag + 'using them fills the prospect fields', fl.businessName === 'Acme Plumbing (shared)' && fl.logo === `${CDN}/img/logo.png`, JSON.stringify(fl));
    await box.locator('[data-shared-fill="productImage"]').click(); await s.page.waitForTimeout(250);
    d = await draftOf(s);
    check(tag + 'the product picture used is the licensed one', (d.personalized.experiences.cann.fields.productImage || '') === `${CDN}/img/product.png`, JSON.stringify(d.personalized.experiences.cann.fields));
    check(tag + 'the call to action and every sender destination are untouched', JSON.stringify(d.cta) === JSON.stringify(before.cta) && !JSON.stringify(d.personalized).includes('cal.com') && !/\bcta\b/.test(JSON.stringify(Object.keys(d.personalized.experiences.cann.fields))), JSON.stringify(d.cta));
    await pz.locator('[data-personalize-edit="cann"]').click(); await pz.locator('[data-personalize-edit="cdev"]').click(); await s.page.waitForTimeout(250);
    check(tag + 'another business is never given this profile (a host answering for the wrong business is refused)', (await pz.locator('[data-shared-profile="cdev"]').count()) === 0);
    await pz.locator('[data-personalize-edit="ccara"]').click(); await s.page.waitForTimeout(250);
    check(tag + 'a prospect with no shared profile shows nothing extra', (await pz.locator('[data-shared-profile="ccara"]').count()) === 0);
    check(tag + 'no page errors', s.state.errors.length === 0, s.state.errors.join('|'));
    await s.ctx.close();
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
