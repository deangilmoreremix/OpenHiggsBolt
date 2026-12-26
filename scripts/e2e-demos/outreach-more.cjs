// More Video Outreach demos. STAND-IN DATA, NOT PRODUCTION: reuses scripts/e2e-outreach (host page, research service, canned Supabase answers, test video, .example prospects).
// The "Create personal page" host function is the harness's stand-in (it returns DRAFT pages and never publishes).
//   OV_BUILD=<built studio> PORT=3224 node scripts/e2e-outreach/serve.cjs   then   BASE=http://127.0.0.1:3224 node scripts/e2e-demos/outreach-more.cjs bulk|page
const fs = require('fs'); const path = require('path'); const os = require('os');
const L = require('../e2e-outreach/lib.cjs'); const demo = require('./lib.cjs');
const W = 1280, H = 720; const which = process.argv[2];
const draftWith = () => { const contacts = L.PROSPECTS.map((c) => ({ ...c })); return L.baseDraft({ contacts, campaign: L.campaignFor(contacts) }); };
(async () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-ov-')); const b = await L.chromium.launch({ args: ['--no-proxy-server'] }); const orig = b.newContext.bind(b);
  b.newContext = async (o) => { const ctx = await orig({ ...o, viewport: { width: W, height: H }, recordVideo: { dir: tmp, size: { width: W, height: H } } }); await ctx.addInitScript(demo.bannerInit, demo.LABEL); return ctx; };
  const s = await L.openStudio(b, { view: 'desktop', draft: draftWith(), research: L.researchStandin, rpcRows: L.RPC_ROWS }); const f = s.frame; const wait = (ms) => s.page.waitForTimeout(ms);
  const cap = (t) => s.page.evaluate((x) => { window.name = x; const e = document.getElementById('__demo_cap'); if (e) e.textContent = x; }, t);
  const scroll = (sel) => f.evaluate((q) => { const e = document.querySelector(q); if (e) { e.scrollIntoView({ block: 'start' }); const sc = document.querySelector('.studio-short-body'); if (sc) sc.scrollTop -= 8; } }, sel);
  const approveFacts = async (all) => {
    await L.gotoStep(s, 'Prospects'); await f.locator('button:text-is("Research all")').click(); await wait(400); await f.locator('[data-outreach-research-start]').click(); await wait(2800);
    if (all) { // type a business name for four prospects and approve their facts (a stand-in profile name is not auto-approved)
      const names = { cann: 'Acme Plumbing', ccara: 'Saved Bakery', cdev: 'Evergreen Dental', cbob: 'Acme Plumbing' };
      for (const [id, nm] of Object.entries(names)) {
        const det = f.locator('button:text-is("Details")'); const n = await det.count(); const idx = ['cann', 'cbob', 'ccara', 'cdev'].indexOf(id); if (idx >= n) continue;
        if (!(await det.nth(idx).isEnabled())) continue; await det.nth(idx).click({ timeout: 3000 }); await wait(500); const fld = f.locator('[data-outreach-research-detail] [data-outreach-research-field="businessName"]').first();
        await fld.fill(nm).catch(() => {}); await fld.dispatchEvent('change').catch(() => {}); await wait(400); await f.locator(`[data-outreach-review-item="${id}:facts"]`).click({ timeout: 3000 }).catch(() => {}); await wait(500);
      }
      return;
    }
    await f.locator('button:text-is("Details")').first().click(); await wait(500);
    const name = f.locator('[data-outreach-research-detail] [data-outreach-research-field="businessName"]').first(); await name.fill('Acme Plumbing'); await name.dispatchEvent('change'); await wait(500);
    await f.locator('[data-outreach-review-item="cann:facts"]').click(); await wait(800);
  };
  if (which === 'bulk') {
    await cap('1. Prospects: research all (stand-in service), then approve the facts that are there'); await approveFacts(true);
    await s.page.evaluate(() => { window.__ovPageDelay = 1100; });
    await cap('2. Generate and share: bulk run with "Make personal pages" on (draft pages only; nothing is published or sent)');
    await L.gotoStep(s, 'Generate & share'); await wait(800); await scroll('[data-outreach-bulk-run]'); await wait(1200);
    let blk = f.locator('[data-outreach-bulk-run]'); await blk.locator('[data-bulk-option="thumbnails"]').uncheck().catch(() => {}); await blk.locator('[data-bulk-option="pages"]').check().catch(() => {}); await wait(800);
    await blk.locator('[data-bulk-start]').click(); await wait(1800);

    await cap('3. Cancel mid-run: the prospects in progress finish, the rest stop and the card offers Continue');
    await f.locator('[data-bulk-cancel]').click(); await wait(3500); await scroll('[data-outreach-bulk-run]'); await wait(2500);
    await cap('4. Continue: finished prospects are not redone; Cara, Dev and Eli fail on purpose here: their facts were never approved (stand-in data)');
    await f.locator('[data-bulk-continue]').click(); await wait(7000); await scroll('[data-outreach-bulk-run]'); await wait(3000);
  } else {
    await cap('1. Prospects: research Ann (stand-in service), type her business name and approve her facts in the Review card'); await approveFacts(false);
    await cap('2. Generate and share: the Personal pages card; other prospects stay locked until their facts are approved');
    await L.gotoStep(s, 'Generate & share'); await wait(800); await scroll('[data-outreach-personal-pages]'); await wait(3000);
    const pp = f.locator('[data-outreach-personal-pages]');
    await cap('3. Create personal page for Ann: the stand-in host returns a DRAFT page link (never published)');
    await pp.locator('[data-create-personal-page="cann"]').click(); await wait(2500); await scroll('[data-outreach-personal-pages]'); await wait(4500);
  }
  const v = s.page.video(); await s.ctx.close(); await b.close();
  fs.mkdirSync(demo.OUT_DIR, { recursive: true }); const dest = path.join(demo.OUT_DIR, which === 'bulk' ? 'outreach-bulk-cancel-resume.webm' : 'outreach-prospect-personal-page.webm');
  await v.saveAs(dest).catch(() => fs.copyFileSync(path.join(tmp, fs.readdirSync(tmp)[0]), dest)); fs.rmSync(tmp, { recursive: true, force: true });
  const t = dest + '.t.webm'; require('child_process').execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', '1.5', '-i', dest, '-c:v', 'libvpx', '-crf', '10', '-b:v', '1500k', '-an', t]); fs.renameSync(t, dest);
  console.log(`saved ${dest} (${Math.round(fs.statSync(dest).size / 1024)} KB)`); process.exit(0);
})().catch((e) => { console.error(e); process.exit(1); });
