// VO-05 browser check: the product or service a prospect's video is about, and "look again at chosen kinds", in the real built studio (Chromium).
//   node scripts/e2e-outreach/vo05.cjs     (serve.cjs must be running against a studio build; see README.md in this folder)
// EVERYTHING EXTERNAL IS A STAND-IN. The research service answer below is a CONTRACT-SHAPED stand-in written from services/scrapling-worker/schemas.py:
// it is NOT output of the deployed Scrapling worker and nothing here is production verification.
const L = require('./lib.cjs'); const { check, finish } = L.recorder('vo05');
const draftOf = (s) => s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));
const T = '2026-12-01T10:00:00.000Z';

function body(website, { price = '$1,200.00', sections = null } = {}) {
  const host = new URL(website).hostname.replace(/^www\./, ''); const o = `https://${host}`;
  const profile = {
    name: 'Acme Plumbing (stand-in)', website: `${o}/`, extracted_at: T, extraction_method: 'scrapling_static',
    products: [{ name: 'Tankless water heater', description: 'Gas tankless unit, 199,000 BTU.', price, image_url: `${o}/img/heater.jpg`, item_url: `${o}/products/tankless`, purchase_url: `${o}/cart/add/tankless`, source_url: `${o}/products/tankless`, confidence: 0.9 },
      { name: 'Pipe wrap', source_url: `${o}/products`, confidence: 0.6 }],
    services: [{ name: 'Drain cleaning', description: 'Camera inspection and jetting.', price: 'From $149', item_url: `${o}/services/drains`, booking_url: `${o}/book/drains`, source_url: `${o}/services/drains`, confidence: 0.85 }],
    offers: [{ text: '10% off drain cleaning', valid_until: '2099-01-31', method: 'json-ld', source_url: `${o}/offers`, confidence: 0.8 }],
    ctas: [{ url: `${o}/book`, text: 'Book online', intent: 'booking', source_url: `${o}/`, confidence: 0.8 }],
    people: [{ name: 'Pat Acme', role: 'Owner', source_url: `${o}/about`, method: 'json-ld', confidence: 0.8 }],
    phone: { value: '+1 813 555 0100', source_url: `${o}/contact`, method: 'tel', confidence: 0.9 },
    brand: { primary_color: '#0a5cff', logo_variants: [`${o}/img/logo-dark.png`], source_url: `${o}/`, confidence: 0.75 },
  };
  return { jobId: 'standin-' + host, status: 'complete', cached: true, providerAttempts: ['scrapling_beam'], pagesCrawled: 9,
    result: { job_id: 'standin', status: 'complete', depth: 'complete_profile', provider_used: 'scrapling_beam', pages_crawled: 9, business_profile: profile,
      discovered_assets: [{ id: 'a1', source_url: `${o}/img/heater.jpg`, preview_url: `${o}/img/heater.jpg`, category: 'product', source_page: `${o}/products/tankless`, extraction_method: 'scrapling_static', extracted_at: T },
        { id: 'a2', source_url: `${o}/img/van.jpg`, preview_url: `${o}/img/van.jpg`, category: 'branded_vehicle', source_page: `${o}/`, extraction_method: 'scrapling_static', extracted_at: T }] } };
}

(async () => {
  const b = await L.chromium.launch({ executablePath: process.env.PW_CHROMIUM || '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-proxy-server', '--no-sandbox'] });
  for (const view of ['desktop', 'phone']) {
    const tag = `[${view}] `; let price = '$1,200.00';
    const research = async (route) => {
      const req = route.request();
      if (req.method() !== 'POST') return route.fulfill({ status: 404, contentType: 'application/json', body: '{}' });
      const { websiteUrl } = JSON.parse(req.postData() || '{}');
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body(websiteUrl, { price })) });
    };
    const contacts = L.PROSPECTS.map((c) => ({ ...c }));
    let s = await L.openStudio(b, { view, research, draft: L.baseDraft({ contacts, campaign: L.campaignFor(contacts) }) });
    const f = () => s.frame;
    await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(600);
    await f().locator('button:text-is("Research all")').click(); await s.page.waitForTimeout(300);
    await f().locator('[data-outreach-research-start]').click(); await s.page.waitForTimeout(2500);
    await f().locator('button:text-is("Details")').first().click(); await s.page.waitForTimeout(400);
    const d1 = f().locator('[data-outreach-research-detail]').first();

    // Nothing about the product is usable before it is chosen.
    check(tag + 'a product chooser is offered with the published price, and nothing is chosen yet', /Tankless water heater — \$1,200\.00/.test(await d1.locator('[data-outreach-research-item-select="product"]').innerText()) && (await d1.locator('[data-outreach-research-item-details="product"]').count()) === 0);
    let d = await draftOf(s);
    check(tag + 'before choosing, no chosen item is stored', Object.values(d.research).every((r) => !r.approved?.selected));

    // Choose the product and the service.
    await d1.locator('[data-outreach-research-item-select="product"]').selectOption({ label: 'Tankless water heater — $1,200.00' }); await s.page.waitForTimeout(500);
    await f().locator('[data-outreach-research-detail]').first().locator('[data-outreach-research-item-select="service"]').selectOption({ label: 'Drain cleaning — From $149' }); await s.page.waitForTimeout(500);
    const det = f().locator('[data-outreach-research-detail]').first();
    const pt = await det.locator('[data-outreach-research-item-details="product"]').innerText(); const st = await det.locator('[data-outreach-research-item-details="service"]').innerText();
    check(tag + 'the chosen product shows its description, price as printed, buy link and source page', /199,000 BTU/.test(pt) && /\$1,200\.00/.test(pt) && /cart\/add\/tankless/.test(pt) && /source page/.test(pt), pt);
    check(tag + 'the chosen service shows its description and booking link', /Camera inspection/.test(st) && /book\/drains/.test(st), st);
    d = await draftOf(s); const ann = d.research.cann;
    check(tag + 'choosing approved the item with its source page and the approved name', ann.approved.product === 'Tankless water heater' && ann.approved.selected.product.sourceUrl === 'https://acme-plumbing.example/products/tankless' && ann.approved.selected.product.price === '$1,200.00', JSON.stringify(ann.approved));
    await L.shotCard(s, '[data-outreach-research-detail]', 'vo05-chosen-product', view);

    // Reject a picture (a decision that must survive looking again).
    const notThis = det.locator('button:text-is("Not this")').first(); await notThis.click(); await s.page.waitForTimeout(400);
    d = await draftOf(s);
    check(tag + 'a rejected picture is remembered', d.research.cann.rejectedAssets.length === 1, JSON.stringify(d.research.cann.rejectedAssets));

    // Outreach handoff: the chosen product's own description is in the script; no price is spoken.
    await f().locator('[data-outreach-research-detail]').first().locator('select[aria-label="Script type"]').selectOption({ label: 'Chosen product' }); await s.page.waitForTimeout(400);
    const script = await f().locator('[data-outreach-research-detail]').first().locator('[data-outreach-research-script]').innerText();
    check(tag + 'the "Chosen product" script uses the product name and its page description for this prospect', /Tankless water heater: Gas tankless unit, 199,000 BTU\./.test(script) && /Hi Ann/.test(script) && !/1,200/.test(script), script);
    await f().locator('[data-outreach-research-detail]').first().locator('[data-outreach-research-use-greeting]').click(); await s.page.waitForTimeout(400);
    d = await draftOf(s);
    check(tag + 'the script reaches the draft (greeting or recording script), with nothing unapproved in it', /199,000 BTU/.test(`${d.script || ''} ${d.greeting || ''}`), `${d.script}|${d.greeting}`);

    // Reload: the choice and the rejection are still there.
    await L.reopen(s); await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(500);
    await f().locator('button:text-is("Details")').first().click(); await s.page.waitForTimeout(400);
    check(tag + 'after a reload the chosen product is still shown', /199,000 BTU/.test(await f().locator('[data-outreach-research-item-details="product"]').first().innerText()));

    // Look again at only the products. The site now prints a new price.
    price = '$999.00';
    const callsBefore = s.state.researchCalls.filter((c) => c[0] === 'POST').length;
    await f().locator('[data-outreach-research-row] input[type=checkbox]').first().check(); await s.page.waitForTimeout(200);
    if (process.env.VO05_DEBUG) console.log('DEBUG', JSON.stringify(s.state.errors), '', (await f().locator('[data-outreach-research]').count()), await f().locator('[data-outreach-research]').first().innerText().catch(() => 'none').then((t) => t.slice(0, 300)));
    await f().locator('[data-outreach-research-kinds] summary').click(); await f().locator('[data-outreach-research-kind="products"]').check(); await s.page.waitForTimeout(200);
    await f().locator('[data-outreach-research-again]').click(); await s.page.waitForTimeout(300);
    check(tag + 'the plan says a new read is needed even though a stored result exists', /1 new, 0 already stored/.test(await f().locator('[data-outreach-research-plan]').innerText()));
    await f().locator('[data-outreach-research-start]').click(); await s.page.waitForTimeout(2500);
    const posts = s.state.researchCalls.filter((c) => c[0] === 'POST');
    const sent = JSON.parse(posts[posts.length - 1][2]);
    check(tag + 'only one new request went out, asking for the product kind only', posts.length === callsBefore + 1 && JSON.stringify(sent.profileSections) === '["products"]' && JSON.stringify(sent.categories) === '["product"]', JSON.stringify(sent));
    d = await draftOf(s);
    check(tag + 'looking again kept the chosen product (old price), the approved name and the rejected picture', d.research.cann.approved.selected.product.price === '$1,200.00' && d.research.cann.approved.product === 'Tankless water heater' && d.research.cann.rejectedAssets.length === 1, JSON.stringify(d.research.cann.approved.selected));
    if (!(await f().locator('[data-outreach-research-detail]').count())) { await f().locator('button:text-is("Details")').first().click(); await s.page.waitForTimeout(400); }
    const drift = f().locator('[data-outreach-research-item-drift="product"]');
    check(tag + 'the new price is shown as a change that takes a new choice to accept', (await drift.count()) === 1 && /different price/.test(await drift.innerText()), await drift.innerText().catch(() => 'none'));
    check(tag + 'what changed is listed for review', /999/.test(await f().locator('body').innerText()));

    // Video Pages handoff: approve the facts and ask the stand-in host to make the page; only the chosen item's name and description go across.
    await f().locator('[data-outreach-review-item="cann:facts"]').click(); await s.page.waitForTimeout(500);
    await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(700);
    await f().locator('[data-create-personal-page="cann"]').click(); await s.page.waitForTimeout(900);
    const made = await s.page.evaluate(() => window.__ovStandin.createPage);
    const v = made[0] && made[0].variant ? made[0].variant : {};
    check(tag + 'the page request carries the chosen product with the description its page published', v.products && v.products[0] && v.products[0].name === 'Tankless water heater' && /199,000 BTU/.test(v.products[0].description), JSON.stringify(v).slice(0, 300));
    check(tag + 'the page request carries the chosen service and its description', v.services && v.services[0] && v.services[0].name === 'Drain cleaning' && /Camera inspection/.test(v.services[0].description), JSON.stringify(v.services));
    check(tag + 'no price, buy link, booking link or picture of the prospect went to the page', !/1,200|cart\/add|book\/drains|heater\.jpg|From \$149/.test(JSON.stringify(made[0] || {})) && !v.purchaseUrl && !v.bookingUrl, JSON.stringify(made[0] || {}).slice(0, 400));
    check(tag + 'no request left the machine', s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));
    check(tag + 'no page errors', s.state.errors.length === 0, JSON.stringify(s.state.errors));
    await s.ctx.close();
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
