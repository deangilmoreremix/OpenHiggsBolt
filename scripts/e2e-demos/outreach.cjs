// Records the Video Outreach demo: prospects with a duplicate notice, saved-profile chip, Review card, Website insights,
// thumbnail layouts, readiness / engagement and a bulk run.
// STAND-IN DATA, NOT PRODUCTION: reuses scripts/e2e-outreach (stand-in host page, stand-in research service, canned Supabase
// answers, 3 s test-pattern video). Nothing leaves the machine. Needs the stand-in server running:
//   OV_BUILD=<built studio> PORT=3222 node scripts/e2e-outreach/serve.cjs      (build with scripts/e2e-outreach/build.sh)
//   node scripts/e2e-demos/outreach.cjs
const fs = require('fs'); const path = require('path'); const os = require('os');
const L = require('../e2e-outreach/lib.cjs'); const demo = require('./lib.cjs');
const campaign = L.baseDraft({ campaign: L.campaignFor(L.PROSPECTS.map((c) => ({ ...c }))) });
const saved = [{ host: 'saved-bakery.example', website: 'https://saved-bakery.example/', fields: { my_company: 'Saved Bakery (stand-in)' }, brand: { colors: [], logoUrl: '', tagline: '' }, offers: [], sellingPoints: [], ctas: [], freshness: 'saved 2 days ago', savedAt: new Date(Date.now() - 2 * 864e5).toISOString(), stale: false, deviceLocal: false }];
const W = 1280, H = 720; const wait = (s, ms) => s.page.waitForTimeout(ms);
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-ov-'));
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  const orig = b.newContext.bind(b);
  b.newContext = async (o) => { const ctx = await orig({ ...o, viewport: { width: W, height: H }, recordVideo: { dir: tmp, size: { width: W, height: H } } }); await ctx.addInitScript(demo.bannerInit || (() => {}), demo.LABEL); return ctx; };
  const s = await L.openStudio(b, { view: 'desktop', draft: campaign, saved, research: L.researchStandin, rpcRows: L.RPC_ROWS });
  const f = s.frame; const cap = (t) => s.page.evaluate((x) => { window.name = x; const e = document.getElementById('__demo_cap'); if (e) e.textContent = x; }, t);
  const goto = async (name) => { await f.locator(`button:has(span:text-is("${name}"))`).first().evaluate((e) => e.click()); await wait(s, 500); };
  const scroll = (sel) => f.evaluate((q) => { const e = document.querySelector(q); if (e) { e.scrollIntoView({ block: 'start' }); const sc = document.querySelector('.studio-short-body'); if (sc) sc.scrollTop -= 8; } }, sel);

  await cap('1. Prospects: a duplicate-business notice and a saved-profile chip (stand-in prospects)');
  await goto('Prospects'); await wait(s, 1500); await scroll('[data-outreach-duplicates]'); await wait(s, 3500);
  await cap('The notice offers Merge into one, Skip the extra ones or Keep both; nothing is merged unless you choose it');
  await f.locator('[data-outreach-dup-merge]').hover(); await wait(s, 3000);

  await cap('2. Review card: approve each item per prospect, or approve everything that is there');
  await scroll('[data-outreach-review]'); await wait(s, 2000);
  const rv = f.locator('[data-outreach-review]');
  await rv.locator('[data-outreach-review-item="cdev:script"]').click(); await wait(s, 1000);
  await rv.locator('[data-outreach-review-item="cdev:message"]').click(); await wait(s, 1000);
  await rv.locator('[data-outreach-review-approve-all]').click(); await wait(s, 3000);

  await cap('3. Research all (stand-in service), then Website insights: observations with sources, video ideas, copy-only drafts');
  await f.locator('button:text-is("Research all")').click(); await wait(s, 1200);
  await f.locator('[data-outreach-research-start]').click(); await wait(s, 3500);
  await f.locator('button:text-is("Details")').first().click(); await wait(s, 800);
  const ins = f.locator('[data-outreach-site-insights]').first(); await ins.locator('summary').click(); await wait(s, 500);
  await scroll('[data-outreach-site-insights]'); await wait(s, 5000);

  await cap('4. Thumbnail designer, Layouts tab: layouts from the prospect\'s logo, colours and pictures');
  await goto('Record'); await wait(s, 1200);
  await f.locator('[data-editor-tool="thumbnail"]').evaluate((e) => e.click()); const dz = f.locator('[data-thumb-designer]'); await dz.waitFor({ timeout: 10000 });
  await dz.locator('[data-thumb-tab="layouts"]').click(); await wait(s, 800);
  const pane = dz.locator('[data-thumb-layouts]'); await pane.locator('[data-thumb-layouts-on]').check(); await pane.locator('[data-thumb-variations]').selectOption('2'); await wait(s, 1500);
  await pane.locator('[data-thumb-preview-variants]').click(); await wait(s, 4000);
  await scroll('[data-thumb-variant-list]'); await wait(s, 3500);
  await pane.locator('[data-thumb-check-all]').click(); await wait(s, 6000);
  await dz.press('Escape').catch(() => {}); await wait(s, 500);

  await cap('5. Generate and share: engagement (stand-in numbers), readiness and a bulk run');
  await goto('Generate & share'); await wait(s, 2000);
  await scroll('[data-outreach-engagement]'); await wait(s, 3500);
  await scroll('[data-outreach-bulk]'); await wait(s, 3000);
  const blk = f.locator('[data-outreach-bulk-run]'); await scroll('[data-outreach-bulk-run]');
  await blk.locator('[data-bulk-option="thumbnails"]').uncheck().catch(() => {}); await wait(s, 800);
  await s.page.screenshot({ path: '/tmp/claude-0/s/071577131382/scratchpad/fr/ovdbg.png' });
  await blk.locator('[data-bulk-start]').click(); await f.locator('[data-bulk-progress]:has-text("of")').first().waitFor({ timeout: 20000 }).catch(() => {});
  await wait(s, 5000);

  const v = s.page.video(); await s.ctx.close(); await b.close();
  fs.mkdirSync(demo.OUT_DIR, { recursive: true });
  const dest = path.join(demo.OUT_DIR, 'video-outreach-demo.webm'); await v.saveAs(dest).catch(() => fs.copyFileSync(path.join(tmp, fs.readdirSync(tmp)[0]), dest));
  fs.rmSync(tmp, { recursive: true, force: true });
  console.log(`saved ${dest} (${Math.round(fs.statSync(dest).size / 1024)} KB)`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
