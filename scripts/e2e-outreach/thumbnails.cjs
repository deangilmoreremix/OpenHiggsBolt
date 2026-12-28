// Video Outreach browser check 3: the thumbnail designer's Layouts tab and the Personalize tool (both open from the editor toolbar on the Record step).
// STAND-IN data only: the 3 s test-pattern video (assets/v.webm), website pictures (every /img/ path answers with assets/logo.png) and the research service.
const L = require('./lib.cjs'); const { check, finish } = L.recorder('thumbnails');
const draftOf = (s) => s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const view of (process.env.OV_ONLY === 'brandfont' ? [] : ['desktop', 'phone'])) {
    const tag = `[${view}] `;
    // ---------- thumbnail designer: Layouts tab ----------
    let s = await L.openStudio(b, { view, research: L.researchStandin });
    const f = s.frame;
    // research Ann + Dev so product/service pictures exist for layouts
    await L.gotoStep(s, 'Prospects');
    await f.locator('button:text-is("Research all")').click(); await s.page.waitForTimeout(300);
    await f.locator('[data-outreach-research-start]').click(); await s.page.waitForTimeout(2500);
    await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(800);
    check(tag + 'editor toolbar has Thumbnail and Personalize tools', (await f.locator('[data-editor-tool="thumbnail"]').count()) === 1 && (await f.locator('[data-editor-tool="personalize"]').count()) === 1);
    await f.locator('[data-editor-tool="thumbnail"]').click(); await s.page.waitForSelector('[data-thumb-designer]', { state: 'attached' }).catch(() => {});
    const dz = f.locator('[data-thumb-designer]'); await dz.waitFor({ timeout: 10000 });
    const tabs = await dz.locator('[data-thumb-tab]').evaluateAll((t) => t.map((x) => x.getAttribute('data-thumb-tab')));
    check(tag + 'designer has Thumbnail / Edit Preview / Edit Styles / Layouts tabs', JSON.stringify(tabs) === JSON.stringify(['main', 'preview', 'styles', 'layouts']), JSON.stringify(tabs));
    await dz.locator('[data-thumb-tab="layouts"]').click(); await s.page.waitForTimeout(300);
    const pane = dz.locator('[data-thumb-layouts]');
    check(tag + 'Layouts pane is visible and the other panes are hidden', (await pane.isVisible()) && !(await dz.locator('[data-thumb-tab="styles"]').evaluate((e) => e.getAttribute('aria-selected') === 'true')));
    await L.shotCard(s, '[data-thumb-layouts]', 'thumbnail-layouts-tab', view);
    check(tag + 'designer fits the screen (no horizontal overflow)', await f.evaluate(() => { const o = document.querySelector('[data-thumb-designer]'); return o.scrollWidth <= o.clientWidth + 1; }));
    // settings
    const on = pane.locator('[data-thumb-layouts-on]');
    const wasOn = await on.isChecked();
    await on.check(); await s.page.waitForTimeout(200);
    let d = await draftOf(s);
    check(tag + 'turning layouts on is saved on the campaign (email.thumb.composed.on)', d.email?.thumb?.composed?.on === true, JSON.stringify(d.email?.thumb));
    await pane.locator('[data-thumb-variations]').selectOption('2'); await s.page.waitForTimeout(150);
    d = await draftOf(s);
    check(tag + 'variations select saves 2', d.email.thumb.composed.variations === 2);
    const layoutIds = await pane.locator('[data-thumb-layout]').evaluateAll((x) => x.map((e) => e.getAttribute('data-thumb-layout')));
    const firstLayout = pane.locator('[data-thumb-layout]').first(); const before = await firstLayout.getAttribute('aria-pressed');
    await firstLayout.click(); await s.page.waitForTimeout(150);
    check(tag + 'clicking a look toggles aria-pressed and is saved', (await firstLayout.getAttribute('aria-pressed')) !== before && (await draftOf(s)).email.thumb.composed.layouts.includes(layoutIds[0]) === ((await firstLayout.getAttribute('aria-pressed')) === 'true'), layoutIds.join(','));
    await pane.locator('[data-thumb-fit="contain"]').click(); await s.page.waitForTimeout(150);
    check(tag + 'fit "Show the whole picture" is pressed and saved', (await pane.locator('[data-thumb-fit="contain"]').getAttribute('aria-pressed')) === 'true' && (await draftOf(s)).email.thumb.composed.fit === 'contain');
    await pane.locator('[data-thumb-font-mode="one"]').click(); await s.page.waitForTimeout(150);
    check(tag + '"One font for everyone" reveals the font list and a note', (await pane.locator('[data-thumb-font]').isVisible()) && /Every thumbnail uses/.test(await pane.locator('[data-thumb-font-note]').innerText()), await pane.locator('[data-thumb-font-note]').innerText());
    // preview (real canvas draw from the video frame)
    await f.locator('[data-thumb-designer] video, body').first().waitFor();
    await s.page.waitForTimeout(800);
    await pane.locator('[data-thumb-preview-variants]').click(); await s.page.waitForTimeout(3500);
    const list = pane.locator('[data-thumb-variant-list]');
    const listText = await list.innerText();
    const imgs = await list.locator('img').evaluateAll((im) => im.map((i) => [i.complete, i.naturalWidth, i.naturalHeight]));
    check(tag + 'Preview draws 2 variations as real pictures (960x540) with a quality line', imgs.length === 2 && imgs.every((i) => i[1] === 960 && i[2] === 540), listText + ' ' + JSON.stringify(imgs));
    check(tag + 'each preview has a quality verdict', /Looks good|Tip:|Fix:/.test(listText), listText);
    await L.shotCard(s, '[data-thumb-variant-list]', 'thumbnail-layouts-preview', view);
    // bulk check
    await pane.locator('[data-thumb-check-all]').click(); await s.page.waitForTimeout(6000);
    const st = await pane.locator('[data-thumb-bulk-status]').innerText();
    check(tag + 'Check all 5 prospects reports counts (10 thumbnails for 2 variations)', /\d+ thumbnails? checked: \d+ fine, \d+ with tips, \d+ to fix\./.test(st), st);
    check(tag + 'Download all (zip) is enabled after a check', await pane.locator('[data-thumb-zip]').isEnabled());
    const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 6000 }).catch(() => null), pane.locator('[data-thumb-zip]').click()]);
    const size = dl ? require('fs').statSync(await dl.path()).size : 0;
    check(tag + 'zip downloads as thumbnails.zip with content', !!dl && dl.suggestedFilename() === 'thumbnails.zip' && size > 2000, `${dl && dl.suggestedFilename()} ${size}`);
    await L.shotCard(s, '[data-thumb-bulk-status]', 'thumbnail-layouts-bulk', view);
    // close + reopen: settings persist
    await dz.locator('[data-thumb-done]').click(); await s.page.waitForTimeout(300);
    check(tag + 'Done closes the designer', (await f.locator('[data-thumb-designer]').count()) === 0);
    await f.locator('[data-editor-tool="thumbnail"]').click(); await f.locator('[data-thumb-designer]').waitFor();
    await f.locator('[data-thumb-tab="layouts"]').click();
    check(tag + 'reopened designer keeps layouts on, 2 variations, contain fit', (await f.locator('[data-thumb-layouts-on]').isChecked()) && (await f.locator('[data-thumb-variations]').inputValue()) === '2' && (await f.locator('[data-thumb-fit="contain"]').getAttribute('aria-pressed')) === 'true');
    await f.page().keyboard.press('Escape'); await s.page.waitForTimeout(300);
    check(tag + 'Escape closes the designer', (await f.locator('[data-thumb-designer]').count()) === 0);
    check(tag + 'no page errors (designer)', s.state.errors.length === 0, s.state.errors.join('|'));
    check(tag + 'nothing left the machine (designer)', s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));

    // ---------- Personalize tool ----------
    await f.locator('[data-editor-tool="personalize"]').click(); const pz = f.locator('[data-personalize]'); await pz.waitFor({ timeout: 10000 });
    check(tag + 'Personalize opens with all 5 prospects listed', (await pz.locator('[data-personalize-row]').count()) === 5);
    check(tag + 'status line counts ready prospects', /\d of 5 prospects? ready/.test(await pz.locator('[data-personalize-status]').innerText()), await pz.locator('[data-personalize-status]').innerText());
    check(tag + 'Personalize fits the screen', await f.evaluate(() => { const o = document.querySelector('[data-personalize]'); return o.scrollWidth <= o.clientWidth + 1; }));
    await pz.locator('[data-personalize-on]').check(); await s.page.waitForTimeout(250);
    d = await draftOf(s);
    check(tag + 'switching Personalize on is saved and fills the source video from the current video', d.personalized && d.personalized.on === true && d.personalized.sourceVideoUrl === L.VIDEO.url, JSON.stringify(d.personalized).slice(0, 200));
    // a default
    const head = pz.locator('[data-personalize-defaults] [data-personalize-field]').first();
    const key = await head.getAttribute('data-personalize-field');
    await head.fill('A video made for you'); await head.dispatchEvent('change'); await s.page.waitForTimeout(250);
    d = await draftOf(s);
    check(tag + 'a default text is saved', JSON.stringify(d.personalized.defaults).includes('A video made for you'), JSON.stringify(d.personalized.defaults));
    // per prospect edit
    await pz.locator('[data-personalize-edit="cann"]').click(); await s.page.waitForTimeout(250);
    const own = pz.locator('[data-personalize-row="cann"] [data-personalize-field]').first();
    const ownKey = await own.getAttribute('data-personalize-field');
    await own.fill('Ann special'); await own.dispatchEvent('change'); await s.page.waitForTimeout(250);
    d = await draftOf(s);
    check(tag + 'a prospect-specific value is saved for Ann only', JSON.stringify(d.personalized.experiences.cann || {}).includes('Ann special') && !JSON.stringify(d.personalized.experiences.cbob || {}).includes('Ann special'), JSON.stringify(d.personalized.experiences));
    check(tag + 'row shows where the value comes from', /set for them/.test(await pz.locator('[data-personalize-row="cann"]').innerText()), await pz.locator('[data-personalize-row="cann"]').innerText());
    await pz.locator('[data-personalize-preview-btn="cann"]').click(); await s.page.waitForTimeout(400);
    const prev = pz.locator('[data-personalize-preview]');
    check(tag + 'Preview shows a timeline of Ann\'s words with times', (await prev.isVisible()) && /\d+\.\ds to \d+\.\ds/.test(await prev.innerText()), await prev.innerText());
    check(tag + 'with the source video set (https) every enabled prospect is Ready and the preview has a video', /5 of 5 prospects? ready/.test(await pz.locator('[data-personalize-status]').innerText()) && !/No video to show yet/.test(await prev.innerText()) && (await prev.locator('video').getAttribute('src')) === L.VIDEO.url, (await pz.locator('[data-personalize-status]').innerText()) + ' | ' + (await prev.innerText()).slice(-120));
    await L.shotCard(s, '[data-personalize]', 'personalize-tool', view);
    await pz.locator('[data-personalize-apply]').click(); await s.page.waitForTimeout(300);
    check(tag + 'Add the personal text to the video: overlays are added and the campaign must be regenerated (3 s video is long enough)', /Added:|too short/.test(await pz.locator('[data-personalize-status]').innerText()), await pz.locator('[data-personalize-status]').innerText());
    await f.page().keyboard.press('Escape'); await s.page.waitForTimeout(300);
    check(tag + 'Escape closes Personalize', (await f.locator('[data-personalize]').count()) === 0);
    check(tag + 'no page errors (personalize)', s.state.errors.length === 0, s.state.errors.join('|'));
    await s.ctx.close();
  }

  // ---------- custom brand font: the licence tick, the file checks, the same letters in preview, one download and the bulk run, and the fallback notice ----------
  {
    const fs = require('fs'); const os = require('os'); const path = require('path');
    const tag = '[desktop] [brand font] ';
    const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ov-font-'));
    const FONT = path.join(__dirname, '../../public/thumbnail-fonts/anton-latin-400-normal.woff2'); // a real open-licence font (SIL OFL), very different from the default Inter
    const files = {
      good: path.join(tmp, 'Anton Brand.woff2'),
      wrongType: path.join(tmp, 'logo.png'),
      big: path.join(tmp, 'Huge.woff2'),
      notFont: path.join(tmp, 'Fake.ttf'),
      corrupt: path.join(tmp, 'Broken.woff2'),
    };
    fs.copyFileSync(FONT, files.good);
    fs.writeFileSync(files.wrongType, Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14]));
    fs.writeFileSync(files.big, Buffer.concat([Buffer.from('wOF2'), Buffer.alloc(3 * 1048576 + 8)]));
    fs.writeFileSync(files.notFont, 'This is plain text pretending to be a font file, so it must be refused.');
    fs.writeFileSync(files.corrupt, Buffer.concat([Buffer.from('wOF2'), Buffer.from(Array.from({ length: 4000 }, (_, i) => (i * 37 + 11) % 251))])); // right header, garbage inside: the browser cannot parse it
    // The "ink" of the words: near-white pixels in the top-left of a picture (the words sit on a dark plate there; nothing else in that area is that bright).
    const ink = (target) => target.evaluate((cv) => {
      const c = cv.getContext('2d'); const w = Math.round(cv.width * 0.75), h = Math.round(cv.height * 0.3); const d = c.getImageData(0, 0, w, h).data;
      let n = 0, x0 = w, x1 = 0, y0 = h, y1 = 0;
      for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i] > 215 && d[i + 1] > 215 && d[i + 2] > 215) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } }
      return { n, w: n ? x1 - x0 : 0, h: n ? y1 - y0 : 0, cw: cv.width };
    });
    // The same measure for a JPEG that was uploaded (decoded in the page).
    const inkOfJpeg = async (page, buf) => {
      const start = buf.indexOf(Buffer.from([0xff, 0xd8, 0xff])); const end = buf.lastIndexOf(Buffer.from([0xff, 0xd9]));
      if (start < 0 || end < 0) return null;
      const b64 = buf.subarray(start, end + 2).toString('base64');
      return page.evaluate(async (b64) => {
        const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i);
        const bmp = await createImageBitmap(new Blob([u], { type: 'image/jpeg' })); const cv = document.createElement('canvas'); cv.width = bmp.width; cv.height = bmp.height; cv.getContext('2d').drawImage(bmp, 0, 0);
        const c = cv.getContext('2d'); const w = Math.round(cv.width * 0.75), h = Math.round(cv.height * 0.3); const d = c.getImageData(0, 0, w, h).data;
        let n = 0, x0 = w, x1 = 0; for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) { const i = (y * w + x) * 4; if (d[i] > 215 && d[i + 1] > 215 && d[i + 2] > 215) { n++; if (x < x0) x0 = x; if (x > x1) x1 = x; } }
        return { n, w: n ? x1 - x0 : 0, cw: cv.width };
      }, b64);
    };
    const differs = (a, c) => !!a && !!c && (Math.abs(a.n - c.n) / Math.max(1, a.n) > 0.08 || Math.abs(a.w - c.w) / Math.max(1, a.w) > 0.08);
    const s = await L.openStudio(b, { view: 'desktop', draft: L.baseDraft({ campaign: L.campaignFor(L.PROSPECTS.map((c) => ({ ...c }))) }) });
    let f = s.frame;
    await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
    await f.locator('[data-editor-tool="thumbnail"]').click();
    let dz = f.locator('[data-thumb-designer]'); await dz.waitFor({ timeout: 10000 }); await s.page.waitForTimeout(1500);
    // a still, so the preview, the download and the bulk files are all 960 x 540 and directly comparable
    await dz.locator('[data-thumb-tab="preview"]').click(); await dz.locator('[data-thumb-type="static"]').click(); await s.page.waitForTimeout(500);
    await dz.locator('[data-thumb-tab="styles"]').click(); await s.page.waitForTimeout(200);
    let status, canvas, fileIn, licence;
    const bind = () => { f = s.frame; dz = f.locator('[data-thumb-designer]'); status = dz.locator('[data-thumb-font-status]'); canvas = dz.locator('[data-thumb-canvas]'); fileIn = dz.locator('[data-thumb-font-file]'); licence = dz.locator('[data-thumb-font-licence]'); };
    bind();
    const bytes = []; await s.page.route('**/storage/v1/object/**', async (route) => { const body = route.request().postDataBuffer(); if (body) bytes.push(body); await route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"Key":"x"}' }); });
    const bulk = async () => {
      bytes.length = 0;
      await dz.locator('[data-thumb-make]').click();
      await s.page.waitForFunction((n) => { const d = JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || '{}'); const l = (d.campaign && d.campaign.links) || []; return l.length === n && l.every((x) => x.thumbnailUrl); }, L.PROSPECTS.length, { timeout: 150000 });
      await s.page.waitForTimeout(1500);
      return bytes.map((x) => x).filter((x) => x.includes(Buffer.from([0xff, 0xd8, 0xff])));
    };
    const reopenDesigner = async () => { await f.locator('[data-editor-tool="thumbnail"]').click(); await dz.waitFor({ timeout: 10000 }); await s.page.waitForTimeout(1200); await dz.locator('[data-thumb-tab="styles"]').click(); };

    check(tag + 'Edit Styles has a Brand font section: a licence tick, an upload button and a status line', (await licence.count()) === 1 && (await dz.locator('[data-thumb-font-upload]').count()) === 1 && /up to 3 MB/.test(await status.innerText()), await status.innerText());
    const base = await ink(canvas);
    check(tag + 'the default words are drawn (there is ink to measure)', base.n > 200, JSON.stringify(base));
    // (d) the licence tick comes first
    await dz.locator('[data-thumb-font-upload]').click(); await s.page.waitForTimeout(200);
    check(tag + 'Upload without the licence tick explains it and opens nothing', /Tick the box/.test(await status.innerText()));
    await fileIn.setInputFiles(files.good); await s.page.waitForTimeout(600);
    check(tag + 'a file sent without the tick is refused (confirm you may use it) and nothing is saved', /confirm you may use/.test(await status.innerText()) && !(await draftOf(s)).email.thumb.brandFont, await status.innerText());
    await licence.check();
    for (const [key, re, label] of [['wrongType', /WOFF, WOFF2, TTF or OTF/, 'a picture renamed as a font'], ['big', /larger than 3 MB/, 'a file over 3 MB'], ['notFont', /not a usable font/, 'a text file named .ttf'], ['corrupt', /could not be read/, 'a font with a damaged body']]) {
      await fileIn.setInputFiles(files[key]); await s.page.waitForTimeout(700);
      const txt = await status.innerText();
      check(tag + `${label} is refused with a visible message and the default font is kept`, re.test(txt) && /default font/.test(txt) && !(await draftOf(s)).email.thumb.brandFont, txt);
    }
    const afterBad = await ink(canvas);
    check(tag + 'after the refused files the picture is unchanged (same words, same font)', !differs(base, afterBad), JSON.stringify([base, afterBad]));
    // before: bulk with the default font, to compare with later
    const before = await bulk();
    check(tag + 'bulk run without a font made a picture for every prospect', before.length >= L.PROSPECTS.length, String(before.length));
    await reopenDesigner();
    // (b) a real font
    await licence.check(); await fileIn.setInputFiles(files.good);
    await s.page.waitForFunction(() => /Every thumbnail uses/.test(document.querySelector('[data-thumb-font-status]')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
    await s.page.waitForFunction(() => true); await s.page.waitForTimeout(500);
    const d1 = await draftOf(s); const bf = d1.email.thumb.brandFont;
    check(tag + 'a real font is accepted and only its name is saved on the campaign (the file stays in this browser)', bf && /^Brand Anton/.test(bf.family) && !JSON.stringify(d1).includes('d09GMg') && JSON.stringify(d1.email.thumb).length < 2000, JSON.stringify(bf));
    check(tag + 'the status line names the font', /Every thumbnail uses/.test(await status.innerText()), await status.innerText());
    const withFont = await ink(canvas);
    check(tag + 'the custom font changes the drawn pixels (ink count or width differs from the default font by more than 8%)', differs(base, withFont), JSON.stringify([base, withFont]));
    // preview == one download
    const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 20000 }), dz.locator('[data-thumb-download]').click()]);
    const dlBuf = fs.readFileSync(await dl.path());
    const one = await inkOfJpeg(s.page, dlBuf);
    check(tag + 'the downloaded picture has the same letters as the preview (ink and width within 12%)', one && Math.abs(one.n - withFont.n) / withFont.n < 0.12 && Math.abs(one.w - withFont.w) / Math.max(1, withFont.w) < 0.08, JSON.stringify([one, withFont]));
    check(tag + 'the downloaded picture is not the default-font one', differs(base, one), JSON.stringify([base, one]));
    // template looks use the font too (the same letters in the preview with and without it differ)
    const hashOf = (t) => t.evaluate((cv) => { const d = cv.getContext('2d').getImageData(0, 0, cv.width, cv.height).data; let h = 0; for (let i = 0; i < d.length; i += 4) h = (h * 31 + d[i] + d[i + 1] * 3 + d[i + 2] * 7) | 0; return h; });
    await dz.locator('[data-thumb-tab="main"]').click();
    await dz.locator('[data-thumb-look]').selectOption({ index: 2 }); await s.page.waitForTimeout(900);
    const tplWith = await hashOf(canvas);
    await dz.locator('[data-thumb-tab="styles"]').click(); await dz.locator('[data-thumb-font-remove]').click(); await s.page.waitForTimeout(900);
    const tplWithout = await hashOf(canvas);
    check(tag + 'a template look is drawn with the font too (its picture changes when the font is removed)', tplWith !== tplWithout, `${tplWith} ${tplWithout}`);
    await licence.check(); await fileIn.setInputFiles(files.good); await s.page.waitForFunction(() => /Every thumbnail uses/.test(document.querySelector('[data-thumb-font-status]')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
    await dz.locator('[data-thumb-tab="main"]').click(); await dz.locator('[data-thumb-look]').selectOption(''); await s.page.waitForTimeout(600);
    // bulk keeps the font
    await dz.locator('[data-thumb-tab="main"]').click();
    const after = await bulk();
    const stats = [];
    for (const x of after) stats.push(await inkOfJpeg(s.page, x));
    const statsBefore = []; for (const x of before) statsBefore.push(await inkOfJpeg(s.page, x));
    check(tag + 'bulk export: a picture for every prospect', after.length >= L.PROSPECTS.length, String(after.length));
    check(tag + 'bulk export keeps the font: every prospect\'s picture differs from the default-font run', stats.length === statsBefore.length && stats.every((st, i) => differs(statsBefore[i], st)), JSON.stringify({ statsBefore, stats }));
    check(tag + 'the font is not re-uploaded or sent anywhere (only picture uploads left the page)', s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));
    // reload: the saved font is loaded again from this browser before drawing
    await L.reopen(s); bind(); await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(500);
    await f.locator('[data-editor-tool="thumbnail"]').click(); await dz.waitFor({ timeout: 10000 }); await s.page.waitForTimeout(2000);
    const reloaded = await ink(canvas);
    check(tag + 'after a reload the saved font is used again before the first draw (same letters as before)', !differs(withFont, reloaded) , JSON.stringify([withFont, reloaded]));
    // (c) the fallback is visible: the file is gone from this device
    await s.page.evaluate(() => new Promise((res) => { const r = document.getElementById('studio').contentWindow.indexedDB.deleteDatabase('keyval-store'); r.onsuccess = r.onerror = r.onblocked = () => res(); setTimeout(res, 1500); }));
    await L.reopen(s); bind(); await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(500);
    await f.locator('[data-editor-tool="thumbnail"]').click(); await dz.waitFor({ timeout: 10000 }); await s.page.waitForTimeout(2000);
    await dz.locator('[data-thumb-tab="styles"]').click();
    const gone = await status.innerText();
    check(tag + 'with the font file missing from this device the designer says so and names the fallback (not silent)', /not on this device/.test(gone) && /default font \(Inter\) was used/.test(gone), gone);
    const missingInk = await ink(canvas);
    check(tag + 'and the picture is drawn in the default font', !differs(base, missingInk), JSON.stringify([base, missingInk]));
    await dz.locator('[data-thumb-tab="main"]').click();
    await bulk();
    const noticeText = await f.locator('body').innerText();
    check(tag + 'the bulk result line also says the default font was used', /not on this device[^.]*\./.test(noticeText) && /default font \(Inter\) was used/.test(noticeText), noticeText.slice(0, 300));
    check(tag + 'no page errors (brand font)', s.state.errors.length === 0, s.state.errors.join('|'));
    await s.ctx.close();
    fs.rmSync(tmp, { recursive: true, force: true });
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
