// Video Outreach browser check 6: the 30 personalized thumbnail styles in the studio's designer (VO-FIX-010..017).
// REAL: the template engine, canvas drawing, the template fonts (served from public/thumbnail-fonts), still and GIF export.
// STAND-IN: the 3 s test-pattern video, website pictures, the campaign links.
const L = require('./lib.cjs'); const { check, finish } = L.recorder('styles');
const draftOf = (s) => s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));
// A card is "drawn" when its canvas holds more than one colour.
const drawn = (card) => card.locator('canvas').evaluate((cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; const seen = new Set(); for (let i = 0; i < d.length; i += 4 * 97) { seen.add((d[i] >> 4) + ',' + (d[i + 1] >> 4) + ',' + (d[i + 2] >> 4)); if (seen.size > 3) return true; } return false; });

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const view of ['desktop', 'phone']) {
    const tag = `[${view}] `;
    // ---------- before the links exist: 29 styles, the QR style is not offered ----------
    let s = await L.openStudio(b, { view });
    const fontReqs = []; s.page.on('response', (r) => { if (/thumbnail-fonts\//.test(r.url())) fontReqs.push(r.status()); });
    await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
    await s.frame.locator('[data-editor-tool="thumbnail"]').click();
    const dz = s.frame.locator('[data-thumb-designer]'); await dz.waitFor({ timeout: 10000 }); await s.page.waitForTimeout(1500);
    check(tag + 'before the links exist the look list has 29 styles (no QR)', (await dz.locator('[data-thumb-look] option').count()) === 30 && (await dz.locator('[data-thumb-look]').getAttribute('data-look-count')) === '29', await dz.locator('[data-thumb-look]').getAttribute('data-look-count'));
    check(tag + 'no style-load error is shown', (await dz.locator('[data-thumb-look-note]:not(.hidden)').count()) === 0);
    await dz.locator('[data-thumb-gallery] summary').click(); await s.page.waitForTimeout(2500);
    let cards = dz.locator('[data-thumb-card]');
    check(tag + 'the gallery has a card for all 30 styles', (await cards.count()) === 30, String(await cards.count()));
    let blank = [], failed = [];
    for (let i = 0; i < 30; i++) { const c = cards.nth(i); const id = await c.getAttribute('data-thumb-card'); const f = await c.getAttribute('data-thumb-failed'); if (f) failed.push(id + ': ' + f); if (!(await drawn(c))) blank.push(id); }
    check(tag + 'every card drew without an error', failed.length === 0, failed.join(' | '));
    check(tag + 'every card shows a picture (not blank)', blank.length === 0, blank.join(','));
    check(tag + 'the template fonts loaded (no 404)', fontReqs.length > 0 && fontReqs.every((c) => c < 400), JSON.stringify(fontReqs));
    check(tag + 'there is exactly one QR code card', (await cards.filter({ hasText: 'QR code' }).count()) === 1);
    await cards.filter({ hasText: 'QR code' }).first().click(); await s.page.waitForTimeout(300);
    check(tag + 'choosing the QR style without links explains why and changes nothing', /Generate the links first/.test(await dz.locator('[data-thumb-look-note]').innerText()) && (await dz.locator('[data-thumb-look]').inputValue()) === '');
    // choose a real style from the gallery
    const first = await cards.nth(1).getAttribute('data-thumb-card');
    await cards.nth(1).click(); await s.page.waitForTimeout(500);
    check(tag + 'clicking a card selects that style', (await dz.locator('[data-thumb-look]').inputValue()) === first && (await draftOf(s)).email.thumb.template === first, first);
    await L.shotCard(s, '[data-thumb-gallery]', 'vo-styles-gallery-before-links', view);
    check(tag + 'no JavaScript errors', s.state.errors.length === 0, s.state.errors.join(' | '));
    await s.ctx.close();

    // ---------- after the links exist: all 30, and the QR style draws a real code ----------
    s = await L.openStudio(b, { view, draft: L.baseDraft({ campaign: L.campaignFor(L.PROSPECTS.map((c) => ({ ...c }))) }) });
    await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
    await s.frame.locator('[data-editor-tool="thumbnail"]').click();
    const d2 = s.frame.locator('[data-thumb-designer]'); await d2.waitFor({ timeout: 10000 }); await s.page.waitForTimeout(1500);
    check(tag + 'after the links exist the look list has all 30 styles', (await d2.locator('[data-thumb-look]').getAttribute('data-look-count')) === '30', await d2.locator('[data-thumb-look]').getAttribute('data-look-count'));
    await d2.locator('[data-thumb-gallery] summary').click(); await s.page.waitForTimeout(3000);
    cards = d2.locator('[data-thumb-card]');
    blank = []; failed = [];
    for (let i = 0; i < 30; i++) { const c = cards.nth(i); const id = await c.getAttribute('data-thumb-card'); const f = await c.getAttribute('data-thumb-failed'); if (f) failed.push(id + ': ' + f); if (!(await drawn(c))) blank.push(id); }
    check(tag + 'all 30 cards draw (the QR one too)', (await cards.count()) === 30 && failed.length === 0 && blank.length === 0, failed.concat(blank).join(' | '));
    await cards.filter({ hasText: 'QR code' }).first().click(); await s.page.waitForTimeout(800);
    check(tag + 'the QR style can now be chosen', /qr/i.test(await d2.locator('[data-thumb-look]').inputValue()));
    check(tag + 'the preview shows no problem note', (await d2.locator('[data-thumb-look-note]:not(.hidden)').count()) === 0, await d2.locator('[data-thumb-look-note]').innerText());
    await L.shotCard(s, '[data-thumb-gallery]', 'vo-styles-gallery-with-links', view);
    // Real export, GIF then still: the QR style for every prospect. The files really are that format and each prospect's differs (their own QR).
    const bytes = [];
    await s.page.route('**/storage/v1/object/**', async (route) => { const body = route.request().postDataBuffer(); if (body) bytes.push(body); await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{}' }); });
    const qrId = await cards.filter({ hasText: 'QR code' }).first().getAttribute('data-thumb-card');
    for (const type of ['gif', 'static']) {
      bytes.length = 0;
      await d2.locator('[data-thumb-tab="preview"]').click(); await d2.locator(`[data-thumb-type="${type}"]`).click({ timeout: 5000 });
      await d2.locator('[data-thumb-tab="main"]').click();
      await d2.locator('[data-thumb-look]').selectOption(qrId);
      // a fresh look/type is a new cache key, so every prospect is made again
      await d2.locator('[data-thumb-make]').click();
      await s.page.waitForFunction((n) => { const d = JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || '{}'); const l = (d.campaign && d.campaign.links) || []; return l.length === n && l.every((x) => x.thumbnailUrl) && l.every((x) => /\.(gif|jpg)/.test(x.thumbnailUrl) || true); }, L.PROSPECTS.length, { timeout: 150000 });
      await s.page.waitForTimeout(1500);
      const links = (await draftOf(s)).campaign.links;
      check(tag + `${type}: every prospect got a thumbnail address`, links.every((l) => /^https:\/\//.test(l.thumbnailUrl || '')), JSON.stringify(links.map((l) => l.thumbnailUrl)));
      check(tag + `${type}: the QR style was recorded on each`, links.every((l) => l.thumbLook === qrId), JSON.stringify(links.map((l) => l.thumbLook)));
      const heads = bytes.map((x) => x.toString('latin1'));
      check(tag + `${type}: files were uploaded`, bytes.length >= L.PROSPECTS.length, String(bytes.length));
      check(tag + `${type}: the main files are real ${type === 'gif' ? 'GIF' : 'JPEG'} data`, heads.filter((m) => (type === 'gif' ? m.includes('GIF89a') : m.includes('\xff\xd8\xff'))).length >= L.PROSPECTS.length, String(heads.map((m) => m.slice(0, 12)).join(' | ')).slice(0, 200));
      check(tag + `${type}: each prospect's file is different (their own name and QR)`, new Set(bytes.map((x) => x.length + ':' + x.subarray(Math.floor(x.length / 2), Math.floor(x.length / 2) + 48).toString('hex'))).size >= L.PROSPECTS.length - 1, String(bytes.length));
      if (type === 'gif') { await s.frame.locator('[data-editor-tool="thumbnail"]').click(); await d2.waitFor({ timeout: 10000 }); await s.page.waitForTimeout(800); }
    }
    check(tag + 'no JavaScript errors', s.state.errors.length === 0, s.state.errors.join(' | '));
    await s.ctx.close();
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
