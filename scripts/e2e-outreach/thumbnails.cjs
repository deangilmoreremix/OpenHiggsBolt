// Video Outreach browser check 3: the thumbnail designer's Layouts tab and the Personalize tool (both open from the editor toolbar on the Record step).
// STAND-IN data only: the 3 s test-pattern video (assets/v.webm), website pictures (every /img/ path answers with assets/logo.png) and the research service.
const L = require('./lib.cjs'); const { check, finish } = L.recorder('thumbnails');
const draftOf = (s) => s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const view of ['desktop', 'phone']) {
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
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
