// Video Outreach browser check 2: Generate & share step: follow-up copy button, Engagement card, Readiness card + bulk run buttons,
// Personal pages card (host stand-in: window.__ovCreatePersonalPage in harness.html).
// STAND-IN data only: campaign ids/links, recorded activity (rpc rows), the host's page maker and visit events are test doubles.
const L = require('./lib.cjs'); const { check, finish } = L.recorder('insights');
const draftOf = (s) => s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));
const campaignDraft = (contacts = L.PROSPECTS.map((c) => ({ ...c })), extra = {}) => L.baseDraft({ contacts, campaign: L.campaignFor(contacts), ...extra });

// Research Ann (stand-in service), type her business name, approve her business facts in the Review card.
async function approveAnn(s) {
  const f = s.frame;
  await L.gotoStep(s, 'Prospects');
  await f.locator('button:text-is("Research all")').click(); await s.page.waitForTimeout(300);
  await f.locator('[data-outreach-research-start]').click(); await s.page.waitForTimeout(2500);
  await f.locator('button:text-is("Details")').first().click(); await s.page.waitForTimeout(300);
  const name = f.locator('[data-outreach-research-detail] [data-outreach-research-field="businessName"]').first();
  await name.fill('Acme Plumbing'); await name.dispatchEvent('change'); await s.page.waitForTimeout(400);
  await f.locator('[data-outreach-review-item="cann:facts"]').click(); await s.page.waitForTimeout(500);
}

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const view of ['desktop', 'phone']) {
    const tag = `[${view}] `;
    // ---------- Follow-up + Engagement + Readiness (generated campaign, stand-in stats) ----------
    let s = await L.openStudio(b, { view, draft: campaignDraft(), rpcRows: L.RPC_ROWS });
    await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(1500);
    const f = s.frame;
    check(tag + 'stats were read with the rpc (stand-in), none left the machine', s.state.rpc.some((r) => /video_events_by_contact/.test(r)) && s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state));
    const eng = f.locator('[data-outreach-engagement]');
    check(tag + 'Engagement card is shown', (await eng.count()) === 1);
    const stat = async (label) => (await eng.locator(`div:has(> div:text-is("${label}"))`).first().locator('div').first().innerText()).trim();
    const counts = { Opened: await stat('Opened'), Played: await stat('Played'), Finished: await stat('Finished'), Clicked: await stat('Clicked'), Form: await stat('Sent the form'), Prospects: await stat('Prospects') };
    check(tag + 'Engagement counts match the stand-in rows (3 opened, 2 played, 1 finished, 1 clicked, 1 form, 5 prospects)', JSON.stringify(counts) === JSON.stringify({ Opened: '3', Played: '2', Finished: '1', Clicked: '1', Form: '1', Prospects: '5' }), JSON.stringify(counts));
    const order = await eng.locator('[data-engagement-row]').evaluateAll((r) => r.map((x) => x.getAttribute('data-engagement-row')));
    const scores = await eng.locator('[data-engagement-row]').evaluateAll((r) => r.map((x) => Number(x.querySelectorAll('span')[1].textContent)));
    check(tag + 'Engagement ranks by score (a form submission outranks more plays), no-activity last', order[0] === 'cdev' && scores.every((v, i) => i === 0 || scores[i - 1] >= v) && ['ccara', 'celi'].includes(order[order.length - 1]), order.join(',') + ' ' + scores.join(','));
    check(tag + 'no-activity prospects say so', /No activity/.test(await eng.locator('[data-engagement-row="celi"]').innerText()));
    const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 5000 }).catch(() => null), eng.locator('button:has-text("Download engagement")').click()]);
    let csv = ''; if (dl) csv = require('fs').readFileSync(await dl.path(), 'utf8');
    check(tag + 'Engagement CSV downloads with a header and 5 rows', !!dl && csv.trim().split(/\r?\n/).length === 6, csv.slice(0, 200));
    check(tag + 'Engagement CSV has no email addresses', !/@/.test(csv));
    await L.shotCard(s, '[data-outreach-engagement]', 'engagement-card', view);

    // Follow-up copy button
    const fu = f.locator('[data-outreach-follow-up]');
    check(tag + 'Follow-up card lists prospects with activity first', (await fu.locator('[data-follow-up-row]').count()) >= 3 && (await fu.locator('[data-follow-up-row]').first().getAttribute('data-follow-up-row')) === 'cann');
    await fu.locator('[data-follow-up-copy="cann"]').click(); await s.page.waitForTimeout(400);
    const clip = await s.page.evaluate(() => navigator.clipboard.readText());
    check(tag + 'Copy suggested follow-up puts text for Ann on the clipboard', /Ann/.test(clip) && clip.length > 40, clip);
    check(tag + 'follow-up copy says nothing was sent', /Nothing was sent/.test(await f.locator('[data-outreach-busy]').innerText()));
    check(tag + 'follow-up text has no unfilled {{tokens}}', !/\{\{/.test(clip), clip);
    await fu.locator('[data-follow-up-row="cann"] button:has-text("Mark followed up")').click(); await s.page.waitForTimeout(300);
    check(tag + 'Mark followed up is saved on the campaign link', !!(await draftOf(s)).campaign.links.find((l) => l.contactId === 'cann').followedUpAt);
    await L.shotCard(s, '[data-outreach-follow-up]', 'follow-up-copy', view);

    // Readiness card
    const bulk = f.locator('[data-outreach-bulk]');
    check(tag + 'Readiness card shows ready/missing/blocked counts', /Missing something/.test(await bulk.innerText()) && (await bulk.locator('[data-readiness-row]').count()) > 0);
    check(tag + 'stage select defaults to 30 and everyone fits', (await bulk.locator('select[aria-label="Prospects per stage"]').inputValue()) === '30' && /Everyone fits/.test(await bulk.innerText()));
    await L.shotCard(s, '[data-outreach-bulk]', 'readiness-card', view);
    check(tag + 'no horizontal overflow on Generate step', Object.values(await L.noOverflow(s)).every((v) => v <= 1), JSON.stringify(await L.noOverflow(s)));
    check(tag + 'no page errors', s.state.errors.length === 0, s.state.errors.join('|'));
    await s.ctx.close();

    // ---------- Bulk run buttons ----------
    // 5 prospects, thumbnails off, pages off: Start -> done.
    s = await L.openStudio(b, { view, draft: campaignDraft(), rpcRows: [] });
    await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(800);
    let blk = s.frame.locator('[data-outreach-bulk-run]');
    await blk.locator('[data-bulk-option="thumbnails"]').uncheck(); await s.page.waitForTimeout(200);
    check(tag + 'idle bulk block: Start (5) enabled, no Continue/Cancel/Retry', (await blk.locator('[data-bulk-start]').isEnabled()) && /Start \(5\)/.test(await blk.locator('[data-bulk-start]').innerText()) && (await blk.locator('[data-bulk-continue],[data-bulk-cancel],[data-bulk-retry]').count()) === 0);
    check(tag + 'Make personal pages is a disabled-looking option only when the host cannot', (await blk.locator('[data-bulk-option="pages"]').isEnabled()));
    await blk.locator('[data-bulk-start]').click(); await s.page.waitForTimeout(1200);
    blk = s.frame.locator('[data-outreach-bulk-run]');
    check(tag + 'Start runs all 5 prospects to done', /5 of 5 done/.test(await blk.locator('[data-bulk-progress]').innerText()), await blk.innerText());
    check(tag + 'after a finished run the button reads Start over (5)', /Start over \(5\)/.test(await blk.locator('[data-bulk-start]').innerText()));
    let d = await draftOf(s);
    check(tag + 'the run recorded script and message draft checks for each prospect (no text kept)', Object.keys(d.prepared || {}).length === 5 && !JSON.stringify(d.prepared).includes('Hi Ann'));
    check(tag + 'nothing was sent, published or paid: only local requests', s.state.blocked.every((x) => /^api /.test(x)) && s.state.blocked.filter((x) => !/personalization/.test(x)).length === 0, JSON.stringify(s.state.blocked));
    await L.shotCard(s, '[data-outreach-bulk-run]', 'bulk-run-done', view);
    await s.ctx.close();

    // Thumbnails on (default), storage stand-in working: real canvas drawing in the browser, stand-in upload.
    s = await L.openStudio(b, { view, draft: campaignDraft(), rpcRows: [] });
    await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(800);
    blk = s.frame.locator('[data-outreach-bulk-run]');
    await blk.locator('[data-bulk-start]').click();
    await s.frame.locator('[data-bulk-progress]:has-text("5 of 5 done")').waitFor({ timeout: 40000 }).catch(() => {});
    d = await draftOf(s);
    check(tag + 'bulk with thumbnails: 5 of 5 done, every link got a thumbnail url (drawn in the browser, uploaded to the stand-in storage)', /5 of 5 done/.test(await s.frame.locator('[data-bulk-progress]').innerText()) && d.campaign.links.every((l) => /^https:\/\/sb\.standin\.test\/storage\/v1\/object\/public\/uploads\//.test(l.thumbnailUrl || '')), JSON.stringify(d.campaign.links.map((l) => l.thumbnailUrl)).slice(0, 300));
    check(tag + 'uploads went to the stand-in storage only', (s.state.uploads || 0) >= 1 && s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));
    await s.ctx.close();

    // Storage refuses: prospects fail with a reason, Retry failed appears, nothing crashes.
    s = await L.openStudio(b, { view, draft: campaignDraft(), rpcRows: [], storageFail: true });
    await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(800);
    blk = s.frame.locator('[data-outreach-bulk-run]');
    await blk.locator('[data-bulk-start]').click();
    await s.frame.locator('[data-bulk-retry]').waitFor({ timeout: 60000 }).catch(() => {});
    blk = s.frame.locator('[data-outreach-bulk-run]');
    const txt = await blk.innerText();
    check(tag + 'failures are listed by name with a reason; Retry failed (n) shows', (await blk.locator('[data-bulk-failures]').count()) === 1 && (await blk.locator('[data-bulk-retry]').count()) === 1, txt);
    check(tag + 'the failure reason says what went wrong (upload), not a generic message', /Upload|upload|storage/.test(await blk.locator('[data-bulk-failures]').innerText()), await blk.locator('[data-bulk-failures]').innerText());
    await L.shotCard(s, '[data-outreach-bulk-run]', 'bulk-run-failed', view);
    await blk.locator('[data-bulk-retry]').click(); await s.page.waitForTimeout(500);
    check(tag + 'Retry failed starts a run again (Cancel shows while it works)', (await s.frame.locator('[data-bulk-cancel]').count()) === 1);
    await s.frame.locator('[data-bulk-retry]').waitFor({ timeout: 60000 }).catch(() => {});
    check(tag + 'Retry failed runs again and counts stay consistent', /0 of 5 done, 5 failed|\d of 5 done/.test(await s.frame.locator('[data-bulk-progress]').innerText()), await s.frame.locator('[data-outreach-bulk-run]').innerText());
    check(tag + 'no page errors in the upload failure path', s.state.errors.length === 0, s.state.errors.join('|'));
    await s.ctx.close();

    // Cancel + Continue: slow stand-in page maker, so the run can be stopped part-way.
    s = await L.openStudio(b, { view, draft: campaignDraft(), research: L.researchStandin });
    await approveAnn(s);
    await s.page.evaluate(() => { window.__ovPageDelay = 700; });
    await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(600);
    blk = s.frame.locator('[data-outreach-bulk-run]');
    await blk.locator('[data-bulk-option="thumbnails"]').uncheck(); await blk.locator('[data-bulk-option="pages"]').check(); await s.page.waitForTimeout(200);
    await blk.locator('[data-bulk-start]').click(); await s.page.waitForTimeout(250);
    blk = s.frame.locator('[data-outreach-bulk-run]');
    check(tag + 'while running: Cancel shows, Start and options are disabled', (await blk.locator('[data-bulk-cancel]').count()) === 1 && (await blk.locator('[data-bulk-start]').isDisabled()) && (await blk.locator('[data-bulk-option="pages"]').isDisabled()), await blk.innerText());
    await blk.locator('[data-bulk-cancel]').click(); await s.page.waitForTimeout(2500);
    blk = s.frame.locator('[data-outreach-bulk-run]');
    const afterCancel = await blk.innerText();
    check(tag + 'Cancel stops the run: Continue appears, some prospects stopped', (await blk.locator('[data-bulk-continue]').count()) === 1 && /stopped|done/.test(afterCancel), afterCancel);
    await L.shotCard(s, '[data-outreach-bulk-run]', 'bulk-run-cancelled', view);
    const callsBefore = await s.page.evaluate(() => window.__ovStandin.createPage.length);
    await blk.locator('[data-bulk-continue]').click(); await s.page.waitForTimeout(5000);
    const calls = await s.page.evaluate(() => window.__ovStandin.createPage.map((c) => c.contact && c.contact.firstname));
    check(tag + 'Continue finishes the queue without redoing finished prospects (Ann is made at most once)', calls.filter((x) => x === 'Ann').length <= 1, JSON.stringify(calls));
    blk = s.frame.locator('[data-outreach-bulk-run]');
    check(tag + 'after Continue the run is complete (some failures allowed: facts not approved for the others)', /of 5 done/.test(await blk.locator('[data-bulk-progress]').innerText()), await blk.innerText());
    check(tag + 'no page was published: stand-in host answers published:false and studio records draft pages only', (await draftOf(s)).contacts.every((c) => !c.page || c.page.status === 'draft'));
    await s.ctx.close();

    // Add the next stage: 35 prospects, stage 30 -> 5 deferred -> Add the next stage.
    const many = L.manyContacts(35);
    s = await L.openStudio(b, { view, draft: campaignDraft(many) });
    await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(800);
    blk = s.frame.locator('[data-outreach-bulk-run]');
    await blk.locator('[data-bulk-option="thumbnails"]').uncheck();
    check(tag + '35 prospects: first stage says 5 wait for the next stage, Start (30)', /5 more wait for the next stage/.test(await s.frame.locator('[data-outreach-bulk]').innerText()) && /Start \(30\)/.test(await blk.locator('[data-bulk-start]').innerText()));
    await blk.locator('[data-bulk-start]').click(); await s.page.waitForTimeout(2500);
    blk = s.frame.locator('[data-outreach-bulk-run]');
    check(tag + 'stage 1 done: 30 of 30 done and 5 wait for the next stage, Add the next stage appears', /30 of 30 done\. 5 wait for the next stage/.test(await blk.locator('[data-bulk-progress]').innerText()) && (await blk.locator('[data-bulk-raise]').count()) === 1, await blk.innerText());
    await blk.locator('[data-bulk-raise]').click(); await s.page.waitForTimeout(2500);
    check(tag + 'Add the next stage finishes the remaining 5 (35 of 35 done), earlier results kept', /35 of 35 done/.test(await s.frame.locator('[data-bulk-progress]').innerText()), await s.frame.locator('[data-outreach-bulk-run]').innerText());
    await s.ctx.close();

    // Resume after reload: interrupt mid-run by reloading.
    s = await L.openStudio(b, { view, draft: campaignDraft(), research: L.researchStandin });
    await approveAnn(s);
    await s.page.evaluate(() => { window.__ovPageDelay = 1500; });
    await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(500);
    blk = s.frame.locator('[data-outreach-bulk-run]');
    await blk.locator('[data-bulk-option="thumbnails"]').uncheck(); await blk.locator('[data-bulk-option="pages"]').check();
    await blk.locator('[data-bulk-start]').click(); await s.page.waitForTimeout(500);
    await L.reopen(s); await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(1000);
    blk = s.frame.locator('[data-outreach-bulk-run]');
    check(tag + 'after a reload mid-run, the card says the run was interrupted and offers Continue', /interrupted/.test(await blk.innerText()) && (await blk.locator('[data-bulk-continue]').count()) === 1, await blk.innerText());
    await s.ctx.close();

    // ---------- Personal pages card ----------
    s = await L.openStudio(b, { view, draft: campaignDraft(), research: L.researchStandin });
    await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(800);
    let pp = s.frame.locator('[data-outreach-personal-pages]');
    check(tag + 'Personal pages card lists all 5 prospects', (await pp.locator('[data-personal-page-row]').count()) === 5);
    check(tag + 'buttons are disabled until facts are approved, with the reason shown', (await pp.locator('[data-create-personal-page="cann"]').isDisabled()) && /Facts not approved yet/.test(await pp.locator('[data-personal-page-row="cann"]').innerText()));
    await L.shotCard(s, '[data-outreach-personal-pages]', 'personal-pages-locked', view);
    await approveAnn(s); await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(600);
    pp = s.frame.locator('[data-outreach-personal-pages]');
    check(tag + 'after approving Ann\'s facts her button is enabled, others stay disabled', (await pp.locator('[data-create-personal-page="cann"]').isEnabled()) && (await pp.locator('[data-create-personal-page="cdev"]').isDisabled()));
    await pp.locator('[data-create-personal-page="cann"]').click(); await s.page.waitForTimeout(800);
    const msg = await pp.locator('[data-personal-page-message="cann"]').innerText().catch(() => '');
    check(tag + 'Create personal page makes a DRAFT (message says not published, lists what was included)', /Draft page saved\. It is not published/.test(msg), msg);
    const sent = await s.page.evaluate(() => window.__ovStandin.createPage);
    check(tag + 'the host was asked once, with Ann\'s contact and only the approved variant', sent.length === 1 && sent[0].contact.firstname === 'Ann' && sent[0].variant && Object.keys(sent[0].variant).length > 0, JSON.stringify(sent[0]).slice(0, 300));
    check(tag + 'the variant carries no email address or phone number from research', !/hello@|813 555|@acme/.test(JSON.stringify(sent[0].variant)), JSON.stringify(sent[0].variant).slice(0, 300));
    d = await draftOf(s);
    const ann = d.contacts.find((c) => c.id === 'cann');
    check(tag + 'the prospect keeps its page link as a draft (status draft) and the row offers Open + Update', ann.page && ann.page.url && ann.page.status === 'draft' && /Update personal page/.test(await s.frame.locator('[data-personal-page-row="cann"]').innerText()), JSON.stringify(ann.page));
    await L.shotCard(s, '[data-outreach-personal-pages]', 'personal-pages-created', view);
    // host refuses -> message, no crash
    await s.page.evaluate(() => { window.__ovCreatePageFail = 'Stand-in host says no'; });
    await s.frame.locator('[data-create-personal-page="cann"]').click(); await s.page.waitForTimeout(600);
    check(tag + 'a host failure shows its message on the row and the studio keeps working', /Stand-in host says no/.test(await s.frame.locator('[data-personal-page-message="cann"]').innerText()) && s.state.errors.length === 0);
    // visit events block
    const ev = s.frame.locator('[data-outreach-interactions]');
    check(tag + 'Page visit events block appears once a prospect has a personal page', (await ev.count()) === 1);
    await s.page.evaluate(() => { window.__ovEvents = [{ eventId: 'e1', session: 's1', kind: 'scroll_75', ts: new Date().toISOString(), contactId: 'standin1abcdef' }, { eventId: 'e2', session: 's1', kind: 'booking_click', ts: new Date().toISOString(), contactId: 'standin1abcdef' }]; });
    await s.frame.locator('[data-outreach-interactions] button:has-text("Read visit events")').click(); await s.page.waitForTimeout(700);
    check(tag + 'Read visit events asks the host and shows the event count', /2 visit events read/.test(await s.frame.locator('[data-outreach-interactions]').innerText()) && (await s.page.evaluate(() => window.__ovStandin.interactions.length)) === 1, await s.frame.locator('[data-outreach-interactions]').innerText());
    await s.ctx.close();

    // host without the Video Pages tools: card explains
    s = await L.openStudio(b, { view, draft: campaignDraft() });
    await s.page.evaluate(() => { delete window.__ovCreatePersonalPage; delete window.__ovPageInteractions; });
    await L.gotoStep(s, 'Prospects'); await L.gotoStep(s, 'Generate & share'); await s.page.waitForTimeout(600);
    check(tag + 'without the host tools the card says pages are not available and buttons are disabled', /not available/.test(await s.frame.locator('[data-outreach-personal-pages]').innerText()) && (await s.frame.locator('[data-create-personal-page="cann"]').isDisabled()) && /not available yet/i.test(await s.frame.locator('[data-outreach-interactions]').innerText()));
    await s.ctx.close();
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
