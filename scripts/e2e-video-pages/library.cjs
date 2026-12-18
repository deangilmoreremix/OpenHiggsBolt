// Saved sections, templates (VP-038/039) and proposal acceptance (VP-089) in a real browser.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); const results = [];
const check = (n, ok, x = '') => { results.push(!!ok); console.log(`${ok ? 'PASS' : 'FAIL'}  ${n}${x && !ok ? '  [' + x + ']' : ''}`); };
const state = async () => (await fetch('http://127.0.0.1:54399/__state')).json();
(async () => {
  const b = await chromium.launch({ args: ['--no-proxy-server'] });
  // ---------- proposal acceptance on a published page ----------
  for (const [w, h, tag] of [[1500, 1000, 'desktop'], [768, 1024, 'tablet'], [390, 844, 'mobile']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => { if (!/Clerk/.test(String(e))) errs.push(String(e).slice(0, 200)); });
    await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test/, (r) => r.abort());
    await p.goto(`${BASE}/p/ProposalPg01`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await p.waitForSelector('.pk-proposal', { timeout: 60000 });
    await p.locator('.pk-proposal').scrollIntoViewIfNeeded(); await p.waitForTimeout(600);
    check(`${tag}: the proposal text and the not-a-signature notice are shown`, (await p.locator('.pk-proposal').innerText()).includes('six personalised videos') && (await p.locator('.pk-proposal').innerText()).includes('not a legally binding'));
    await p.click('.pk-proposal button[type=submit]');
    check(`${tag}: it asks for the tick box first`, (await p.locator('.pk-proposal [role=alert]').innerText()) === 'Tick the box to confirm');
    await p.check('.pk-proposal input[type=checkbox]'); await p.click('.pk-proposal button[type=submit]');
    check(`${tag}: it then asks for a name`, (await p.locator('.pk-proposal [role=alert]').innerText()) === 'Type your name');
    const before = (await state()).leads.length;
    await p.fill('.pk-proposal input:not([type])', `Maya Chen ${tag}`); await p.screenshot({ path: path.join(OUT, `proposal-${tag}.png`) });
    await p.click('.pk-proposal button[type=submit]'); await p.waitForSelector('.pk-proposal-done', { timeout: 15000 });
    const leads = (await state()).leads; const lead = leads[leads.length - 1];
    check(`${tag}: the acknowledgment is saved as a lead for this page`, leads.length === before + 1 && lead.page_id === 'ProposalPg01', JSON.stringify(lead).slice(0, 240));
    check(`${tag}: it records name, version, time and text id`, lead.data['ACKNOWLEDGED BY'] === `Maya Chen ${tag}` && lead.data['PROPOSAL VERSION'] === '2' && /^\d{4}-\d\d-\d\dT/.test(lead.data['ACKNOWLEDGED AT']) && /^[0-9a-f]{8}$/.test(lead.data['PROPOSAL TEXT ID']), JSON.stringify(lead.data));
    check(`${tag}: it says it is not a binding signature in the saved record`, /not a legally binding/.test(lead.data.NOTICE || ''));
    check(`${tag}: the form is replaced by a thank-you`, (await p.locator('.pk-proposal form').count()) === 0 && /recorded/.test(await p.locator('.pk-proposal-done').innerText()));
    await p.screenshot({ path: path.join(OUT, `proposal-done-${tag}.png`) });
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${tag}: no horizontal overflow`, ov <= 0, String(ov)); check(`${tag}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  // ---------- saved sections and templates in a real browser ----------
  for (const [w, h, tag] of [[1400, 1500, 'desktop'], [390, 1400, 'mobile']]) {
    const ctx = await b.newContext({ viewport: { width: w, height: h } });
    await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
    const p = await ctx.newPage(); const errs = [];
    p.on('pageerror', (e) => errs.push(String(e).slice(0, 200)));
    await p.route(/clerk\.accounts\.dev|clerk\.go\.smartvid|cdn\.test|v\.test/, (r) => r.abort());
    await p.goto(`${BASE}/harness-e2e-library?owner=owner_a`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await p.waitForSelector('[data-library-panel]', { timeout: 90000 });
    const n0 = Number(await p.locator('[data-section-count]').innerText());
    await p.fill('input[aria-label="Section name"]', 'My pricing band'); await p.click('button:has-text("Save section")');
    check(`${tag}: a section can be saved`, (await p.locator('text=Saved “My pricing band”').count()) > 0 && (await p.locator('text=version 1').count()) > 0);
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-library-panel]');
    check(`${tag}: it is still there after a reload (kept in this browser)`, (await p.locator('li:has-text("My pricing band")').count()) === 1);
    await p.click('button[aria-label="Add My pricing band to this page"]');
    check(`${tag}: it can be added to a page`, Number(await p.locator('[data-section-count]').innerText()) === n0 + 1);
    await p.fill('input[aria-label="Template name"]', 'Spring offer'); await p.click('button:has-text("Save as template")');
    check(`${tag}: a whole design can be saved as a template`, (await p.locator('text=Saved template “Spring offer”').count()) > 0);
    const raw = await p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('vp-library:'))));
    const stored = JSON.stringify(raw);
    check(`${tag}: the template keeps no publish settings, video link or contacts`, !/private-slug|v\.test|a@b\.co/.test(stored), stored.slice(0, 120));
    check(`${tag}: nothing is kept without an owner key`, Object.keys(raw).every((k) => k === 'vp-library:owner_a'), Object.keys(raw).join(','));
    await p.screenshot({ path: path.join(OUT, `library-${tag}.png`), fullPage: true });
    await p.goto(`${BASE}/harness-e2e-library?owner=owner_b`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-library-panel]');
    check(`${tag}: another owner sees none of it`, (await p.locator('li:has-text("My pricing band")').count()) === 0 && (await p.locator('li:has-text("Spring offer")').count()) === 0);
    await p.goto(`${BASE}/harness-e2e-library?owner=owner_a`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-my-templates]');
    check(`${tag}: the template shows in the picker list`, (await p.locator('[data-my-templates] button:has-text("Spring offer")').count()) === 1);
    await p.click('[data-my-templates] button:has-text("Spring offer")');
    check(`${tag}: choosing it hands the template to the picker`, !!(await p.evaluate(() => window.__chosen)));
    await p.click('button[aria-label="Delete template Spring offer"]'); await p.click('button[aria-label="Delete My pricing band"]');
    check(`${tag}: both can be deleted`, (await p.locator('li:has-text("Spring offer")').count()) === 0 && (await p.locator('li:has-text("My pricing band")').count()) === 0);
    // ---------- reusable brand kit (VP-031): saved by one page, applied on another, private to the owner ----------
    await p.fill('input[aria-label="Brand kit name"]', 'Joe brand'); await p.click('button:has-text("Save brand kit")');
    check(`${tag}: a brand kit can be saved`, (await p.locator('text=Saved brand kit “Joe brand”').count()) > 0);
    await p.reload({ waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-library-panel]');
    check(`${tag}: the kit is still there on a fresh page load`, (await p.locator('li:has-text("Joe brand")').count()) === 1);
    await p.click('button[aria-label="Use Joe brand on this page"]');
    check(`${tag}: using it sets the page accent colour and hands the kit to the page`, (await p.locator('[data-accent]').innerText()) === '#b91c1c' && (await p.evaluate(() => window.__kit && window.__kit.name === 'Joe brand' && window.__kit.sourceProfileRevision === 0)));
    const kitRaw = await p.evaluate(() => Object.fromEntries(Object.entries(localStorage).filter(([k]) => k.startsWith('vp-brand-kits:'))));
    check(`${tag}: the kit is stored under the owner key only`, Object.keys(kitRaw).join() === 'vp-brand-kits:owner_a', Object.keys(kitRaw).join(','));
    await p.goto(`${BASE}/harness-e2e-library?owner=owner_b`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-library-panel]');
    check(`${tag}: another owner does not see the kit`, (await p.locator('li:has-text("Joe brand")').count()) === 0);
    await p.goto(`${BASE}/harness-e2e-library?owner=owner_a`, { waitUntil: 'domcontentloaded' }); await p.waitForSelector('[data-library-panel]');
    await p.click('button[aria-label="Delete brand kit Joe brand"]');
    check(`${tag}: the kit can be deleted`, (await p.locator('li:has-text("Joe brand")').count()) === 0);
    const ov = await p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    check(`${tag}: no horizontal overflow`, ov <= 0, String(ov)); check(`${tag}: no page errors`, errs.length === 0, errs.join(' | '));
    await ctx.close();
  }
  await b.close(); const ok = results.filter(Boolean).length; console.log(`${ok}/${results.length} checks passed`); process.exit(ok === results.length ? 0 : 1);
})();
