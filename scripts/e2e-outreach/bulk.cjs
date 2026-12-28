// Video Outreach browser check 7: bulk personalized thumbnails at 1, 10, 30 and 100 prospects (VO-FIX-020), plus stop and resume.
// REAL: the thumbnail engine, canvas drawing, the upload loop with its progress, cancel and "make the missing" paths.
// STAND-IN: the 3 s test-pattern video, the website pictures, the storage upload (answered in memory so each file can be counted and read back).
const L = require('./lib.cjs'); const { check, finish } = L.recorder('bulk');
const draftOf = (s) => s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));
const SIZES = (process.env.SIZES || '1,10,30,100').split(',').map(Number);

async function start(b, n, type = 'static') {
  const s = await L.openStudio(b, { view: 'desktop', draft: L.baseDraft({ campaign: L.campaignFor(L.manyContacts(n)) }) });
  const bytes = [];
  await s.page.route('**/storage/v1/object/**', async (route) => { const body = route.request().postDataBuffer(); if (body) bytes.push(body); await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }); });
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  await s.frame.locator('[data-editor-tool="thumbnail"]').click();
  const dz = s.frame.locator('[data-thumb-designer]'); await dz.waitFor({ timeout: 10000 }); await s.page.waitForTimeout(1200);
  // one of the 30 template styles, drawn as a still, so every prospect's picture is drawn from their own name
  const ids = await dz.locator('[data-thumb-look] option').evaluateAll((o) => o.map((x) => x.value).filter((v) => v && v !== 'qr-card' && !/qr/i.test(v)));
  await dz.locator('[data-thumb-tab="preview"]').click(); await dz.locator(`[data-thumb-type="${type}"]`).click({ timeout: 5000 });
  await dz.locator('[data-thumb-tab="main"]').click(); await dz.locator('[data-thumb-look]').selectOption(ids[1]);
  return { s, dz, bytes, look: ids[1] };
}
const doneCount = (s) => s.page.evaluate(() => { const d = JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || '{}'); return ((d.campaign && d.campaign.links) || []).filter((l) => l.thumbnailUrl).length; });

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const n of SIZES) {
    const tag = `[${n} prospects] `;
    const { s, dz, bytes, look } = await start(b, n);
    const t0 = Date.now();
    await dz.locator('[data-thumb-make]').click();
    const seen = new Set(); let peak = 0;
    await s.page.waitForFunction((n) => { const d = JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || '{}'); const l = (d.campaign && d.campaign.links) || []; return l.length === n && l.every((x) => x.thumbnailUrl); }, n, { timeout: 15 * 60 * 1000, polling: 500 });
    const secs = Math.round((Date.now() - t0) / 1000);
    await s.page.waitForTimeout(1200);
    const links = (await draftOf(s)).campaign.links;
    check(tag + 'every prospect got a thumbnail address', links.length === n && links.every((l) => /^https:\/\//.test(l.thumbnailUrl || '')), `${links.filter((l) => l.thumbnailUrl).length}/${n} in ${secs}s`);
    check(tag + 'each address is its own (no prospect shares another\'s picture)', new Set(links.map((l) => l.thumbnailUrl)).size === n);
    check(tag + 'the chosen style was recorded on each', links.every((l) => l.thumbLook === look), look);
    const jpegs = bytes.filter((x) => x.toString('latin1').includes('\xff\xd8\xff'));
    check(tag + `${n} real JPEG files were uploaded`, jpegs.length >= n, String(jpegs.length));
    const hashes = new Set(jpegs.map((x) => require('crypto').createHash('sha1').update(x).digest('hex')));
    check(tag + 'each prospect\'s picture is different (their own name; whole-file hash)', hashes.size === n, `${hashes.size} distinct of ${n}`);
    const heap = await s.page.evaluate(() => (performance.memory ? Math.round(performance.memory.usedJSHeapSize / 1048576) : -1));
    check(tag + 'browser memory stays reasonable', heap < 0 || heap < 1500, `${heap} MB`);
    check(tag + 'no JavaScript errors', s.state.errors.length === 0, s.state.errors.slice(0, 3).join(' | '));
    console.log(`${tag}${secs}s, heap ${heap} MB`);
    await s.ctx.close();
  }
  // ---------- stop part-way, keep what was made, then make only the missing ones ----------
  {
    const n = 100; const tag = `[stop and resume, ${n}] `;
    const { s, dz } = await start(b, n, 'gif');
    await dz.locator('[data-thumb-make]').click();
    await s.page.waitForFunction(() => { const d = JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || '{}'); return (((d.campaign && d.campaign.links) || []).filter((l) => l.thumbnailUrl).length) >= 3; }, null, { timeout: 120000, polling: 30 }).catch(() => {});
    const stop = s.frame.locator("[data-outreach-stop-bulk]").first();
    check(tag + 'a Stop button is offered while it runs', (await stop.count()) > 0);
    if (await stop.count()) await stop.click();
    await s.page.waitForTimeout(2500);
    const part = await doneCount(s);
    check(tag + 'stopping keeps the thumbnails already made and leaves the rest', part >= 1 && part < n, `${part} of ${n}`);
    check(tag + 'the studio says it stopped', /Stopped/.test(await s.frame.locator('body').innerText()));
    await s.frame.locator('[data-editor-close]').first().click().catch(() => {}); await s.page.waitForTimeout(500); await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(800); // that step is where "make the missing" is offered
    const rest = s.frame.locator('[data-outreach-make-missing]');
    check(tag + 'it offers to make only the missing ones', (await rest.count()) === 1, await rest.first().innerText().catch(() => ''));
    const before = (await draftOf(s)).campaign.links.filter((l) => l.thumbnailUrl).map((l) => l.thumbnailUrl);
    await rest.first().click();
    await s.page.waitForFunction((n) => { const d = JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || '{}'); const l = (d.campaign && d.campaign.links) || []; return l.length === n && l.every((x) => x.thumbnailUrl); }, n, { timeout: 10 * 60 * 1000, polling: 500 });
    const after = (await draftOf(s)).campaign.links;
    check(tag + 'resuming finishes every prospect', after.every((l) => /^https:\/\//.test(l.thumbnailUrl)), String(after.filter((l) => l.thumbnailUrl).length));
    check(tag + 'the ones made before stopping were not redone', before.every((u) => after.some((l) => l.thumbnailUrl === u)), `${before.length} kept`);
    check(tag + 'no duplicates after resuming', new Set(after.map((l) => l.thumbnailUrl)).size === n);
    // survives a refresh
    await s.page.reload(); await s.page.waitForTimeout(2500);
    check(tag + 'the thumbnails survive a refresh', (await draftOf(s)).campaign.links.every((l) => /^https:\/\//.test(l.thumbnailUrl || '')));
    check(tag + 'no JavaScript errors', s.state.errors.length === 0, s.state.errors.slice(0, 3).join(' | '));
    await s.ctx.close();
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
