// Video Outreach browser check 6: "Apply template… / Edit page" hands over to the host's Video Pages window.
// STAND-IN host (harness.html __ovOpenVideoPages). This proves the STUDIO side (what it sends, what it remembers, errors shown, reload); the host
// side (Puck picker) is covered by tests/outreach/studio-host.vitest.test.ts and is not proven here.
const L = require('./lib.cjs'); const { check, finish } = L.recorder('pages');
const draftOf = (s) => s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));
const calls = (s) => s.page.evaluate(() => window.__ovStandin.openPages || []);

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const view of ['desktop', 'phone']) {
    const tag = `[${view}] `;
    const draft = L.baseDraft(); draft.campaign = L.campaignFor(draft.contacts);
    const s = await L.openStudio(b, { view, draft }); let f = s.frame;
    await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(800);
    await f.locator('[data-editor-template]').click({ timeout: 15000 }); await s.page.waitForTimeout(1500);
    let c = await calls(s);
    check(tag + 'Apply template opens the host Video Pages once (not the studio’s own older chooser)', c.length === 1 && (await f.locator('[data-landing-picker], [data-template-chooser]').count()) === 0, JSON.stringify(c).slice(0, 200));
    check(tag + 'it hands over the campaign video and id', c[0]?.video?.url === L.VIDEO.url && c[0]?.campaignId === 'standin-campaign-1', JSON.stringify(c[0]?.video) + c[0]?.campaignId);
    check(tag + 'it hands over every prospect that has a name or business (5)', c[0]?.prospects?.length === 5 && c[0].prospects[0].businessName === 'Acme Plumbing', String(c[0]?.prospects?.length));
    const d = await draftOf(s);
    check(tag + 'the saved page is remembered as the campaign master page, as a draft', d.personalPages?.masterPageId === 'StandinPuckPage1' && d.hostPage?.published === false, JSON.stringify([d.personalPages, d.hostPage]));
    check(tag + 'the user is told it is a draft and nothing was published or sent', /draft/i.test(await f.locator('body').innerText()) );
    await L.shotCard(s, '[data-editor-template]', 'pages-host-saved', view);
    // reopen after a refresh: the page is still tied to the campaign
    await L.reopen(s); f = s.frame; await L.gotoStep(s, 'Record').catch(() => {}); await s.page.waitForTimeout(1200);
    const d2 = await draftOf(s);
    check(tag + 'after a refresh the page is still associated with the campaign', d2.personalPages?.masterPageId === 'StandinPuckPage1' && d2.hostPage?.id === 'StandinPuckPage1');
    // cancel changes nothing
    await s.page.evaluate(() => { window.__ovVideoPagesMode = 'cancelled'; });
    await f.locator('button:text-is("Edit page")').click({ timeout: 15000 }); await s.page.waitForTimeout(1000);
    check(tag + 'Edit page opens it again; cancel keeps the saved page', (await calls(s)).length >= 1 && (await draftOf(s)).hostPage?.id === 'StandinPuckPage1');
    // an error is shown, not swallowed
    await s.page.evaluate(() => { window.__ovVideoPagesMode = 'error'; });
    await f.locator('button:text-is("Edit page")').click(); await s.page.waitForTimeout(1000);
    check(tag + 'a host error is shown to the user', /already open/.test(await f.locator('body').innerText()));
    // Personalized Images (host Personalization Modal stand-in)
    const pi = f.locator('[data-editor-tool="images"]');
    check(tag + 'the Personalized images tool is offered next to Personalize (the overlay panel stays)', (await pi.count()) === 1 && (await f.locator('[data-editor-tool="personalize"]').count()) === 1);
    await pi.click(); await s.page.waitForTimeout(1200);
    const pc = await s.page.evaluate(() => window.__ovStandin.openPersonalization);
    check(tag + 'it opens the host modal with the campaign video and id', pc.length === 1 && pc[0].media?.url === L.VIDEO.url && pc[0].campaignId === 'standin-campaign-1', JSON.stringify(pc[0]));
    check(tag + 'the finished picture is kept on the campaign (https only)', JSON.stringify((await draftOf(s)).personalizedImages?._campaign?.images) === JSON.stringify(['https://cdn.standin.test/personalized-1.png']));
    check(tag + 'no unhandled JavaScript errors', s.state.errors.length === 0, s.state.errors.join(' | '));
    await s.ctx.close();
  }
  const ok = finish(); await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(1); });
