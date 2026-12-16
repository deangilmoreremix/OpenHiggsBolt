// Video Outreach browser check 5: "Choose landing page" / "Edit page" hand off to the host's own Video Pages window (VO-FIX-001/006/018/019/021/022).
// STAND-IN host: window.__ovOpenVideoPages (harness.html) records what the studio sent and answers with a page; the real Video Pages window is
// the host's src/apps/video-pages and is NOT exercised here (see docs/VIDEO_OUTREACH_INTEGRATION_TRACKER.md).
const L = require('./lib.cjs'); const { check, finish } = L.recorder('videopages');
const draftOf = (s) => s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));
const sent = (s) => s.page.evaluate(() => window.__ovStandin.openPages);

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const view of ['desktop', 'phone']) {
    const tag = `[${view}] `;
    let s = await L.openStudio(b, { view, draft: L.baseDraft({ campaign: null }) });
    // Without the host window the embedded chooser is still there (no regression for hosts that do not offer it).
    await L.gotoStep(s, 'Page'); await s.page.waitForTimeout(600);
    check(tag + 'without the host window the embedded picker still shows', (await s.frame.locator('[data-outreach-choose-page]').count()) === 1 && (await s.frame.locator('[data-outreach-host-pages]').count()) === 0);

    await s.page.evaluate(() => window.__ovInstallHostModals());
    await L.gotoStep(s, 'Prospects'); await L.gotoStep(s, 'Page'); await s.page.waitForTimeout(600);
    check(tag + 'with the host window the Video Pages picker shows (no blank embedded chooser)', (await s.frame.locator('[data-outreach-host-pages]').count()) >= 1);
    check(tag + 'no page is chosen yet and there is no Edit button', (await s.frame.locator('[data-outreach-edit-page]').count()) === 0);

    await s.page.evaluate(() => { window.__ovPageDelay = 500; });
    await s.frame.locator('[data-outreach-choose-page]').first().click(); await s.page.waitForTimeout(150);
    check(tag + 'the buttons are disabled while the Video Pages window is open (no second window)', await s.frame.locator('[data-outreach-choose-page]').first().isDisabled());
    await s.page.waitForTimeout(1200);
    const req = (await sent(s))[0] || {};
    check(tag + 'the host was asked once', (await sent(s)).length === 1, JSON.stringify(await sent(s)).slice(0, 200));
    check(tag + 'the campaign video went with the request (https link, title)', /^https:\/\//.test(req.video?.url || '') && !!req.video?.title, JSON.stringify(req.video));
    check(tag + 'the prospects went with the request', Array.isArray(req.customers) && req.customers.length === L.PROSPECTS.length && req.customers.every((c) => c.firstName && c.company), JSON.stringify((req.customers || []).slice(0, 1)));
    let d = await draftOf(s);
    check(tag + 'the saved page is remembered in the draft (id, draft not published)', d.hostPage?.id === 'HostPage01' && d.hostPage.published === false, JSON.stringify(d.hostPage));
    check(tag + 'the master page for prospect pages is that page', d.personalPages?.masterPageId === 'HostPage01', JSON.stringify(d.personalPages));
    const txt = await s.frame.locator('[data-outreach-host-pages]').first().innerText();
    check(tag + 'the picker names the page and says it is a draft', /Stand-in page/.test(txt) && /Draft/.test(txt) && /Nothing is published/.test(txt), txt);
    check(tag + 'there is no "live page" link while it is a draft', (await s.frame.locator('[data-outreach-host-pages] a').count()) === 0);
    await L.shot(s.page, 'vo-pages-host-chosen', view);

    // Edit page reopens the same page.
    await s.frame.locator('[data-outreach-edit-page]').first().click(); await s.page.waitForTimeout(1200);
    const second = (await sent(s))[1] || {};
    check(tag + 'Edit page asks for the same page again', second.masterPageId === 'HostPage01', JSON.stringify(second.masterPageId));

    // Refresh keeps it.
    s = await L.reopen(s);
    await s.page.evaluate(() => window.__ovInstallHostModals()); await L.gotoStep(s, 'Prospects'); await L.gotoStep(s, 'Page'); await s.page.waitForTimeout(600);
    d = await draftOf(s);
    check(tag + 'after a refresh the page is still chosen', d.hostPage?.id === 'HostPage01' && /Stand-in page/.test(await s.frame.locator('[data-outreach-host-pages]').first().innerText()));
    check(tag + 'after a refresh Edit page is offered', (await s.frame.locator('[data-outreach-edit-page]').count()) >= 1);

    // Closing without saving keeps the earlier page.
    await s.page.evaluate(() => { window.__ovPickPage = null; window.__ovPageDelay = 0; });
    await s.frame.locator('[data-outreach-choose-page]').first().click(); await s.page.waitForTimeout(800);
    d = await draftOf(s);
    check(tag + 'closing without saving keeps the earlier page', d.hostPage?.id === 'HostPage01');

    // A failure is said out loud.
    await s.page.evaluate(() => { window.__ovPagesFail = 'Stand-in: Video Pages is offline'; });
    await s.frame.locator('[data-outreach-choose-page]').first().click(); await s.page.waitForTimeout(800);
    check(tag + 'a failed open is shown to the user', /Video Pages could not open: Stand-in: Video Pages is offline/.test(await s.frame.locator('body').innerText()));
    check(tag + 'no JavaScript errors', s.state.errors.length === 0, s.state.errors.join(' | '));
    const ov = await L.noOverflow(s);
    check(tag + 'no sideways overflow', ov.doc <= 1 && (ov.scroller || 0) <= 1, JSON.stringify(ov));
    await s.ctx.close();
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
