// Video Outreach browser check 1: the Prospects step (duplicate notice, saved-profile chips, Review card, Research detail + Website insights).
//   node scripts/e2e-outreach/prospects.cjs     (serve.cjs must be running; see README.md in this folder)
// STAND-IN data only: host page, saved profiles, research service and Supabase rpc are test doubles (see lib.cjs, harness.html).
const L = require('./lib.cjs'); const { check, finish } = L.recorder('prospects');
const draftOf = (s) => s.page.evaluate(() => { const f = document.getElementById('studio').contentWindow; return JSON.parse(f.localStorage.getItem('outreach-draft-v1') || 'null'); });
const names = (d) => (d.contacts || []).map((c) => c.firstName);

(async () => {
  const b = await L.chromium.launch({ args: ['--no-proxy-server'] });
  for (const view of ['desktop', 'phone']) {
    const tag = `[${view}] `;
    // ---------- duplicate notice, saved-profile chips, Review card ----------
    let d; let s = await L.openStudio(b, { view, research: L.researchStandin });
    await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(800);
    const f = s.frame;
    const notice = f.locator('[data-outreach-duplicates]');
    check(tag + 'duplicate notice shows for the two Acme prospects', (await notice.count()) === 1 && /Ann Baker/.test(await notice.innerText()) && /Bob Chen/.test(await notice.innerText()));
    check(tag + 'duplicate notice says it does not block', /does not stop you/.test(await notice.innerText()));
    const badge = (id) => f.locator(`[data-outreach-review-badges="${id}"]`);
    check(tag + 'Duplicate business chip on Ann and Bob only', /Duplicate business/.test(await badge('cann').innerText()) && /Duplicate business/.test(await badge('cbob').innerText()) && (await badge('cdev').count()) === 0);
    check(tag + 'Saved profile chip on Cara (saved website), not on Dev', /Saved profile/.test(await badge('ccara').innerText()) && !(await badge('cdev').count()));
    check(tag + 'no horizontal overflow on Prospects step', Object.values(await L.noOverflow(s)).every((v) => v <= 1), JSON.stringify(await L.noOverflow(s)));
    await L.shotCard(s, '[data-outreach-duplicates]', 'duplicate-notice-and-saved-chips', view);

    // Keep both: dismisses the notice and the chip, keeps all five, and the dismissal survives a reload.
    await f.locator('[data-outreach-dup-keep]').click(); await s.page.waitForTimeout(400);
    check(tag + 'Keep both hides the notice and chips, keeps 5 prospects', (await notice.count()) === 0 && (await badge('cann').innerText().catch(() => '')).indexOf('Duplicate') < 0 && (await draftOf(s)).contacts.length === 5);
    await L.reopen(s); await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(800);
    check(tag + 'dismissed notice stays dismissed after reload', (await s.frame.locator('[data-outreach-duplicates]').count()) === 0);
    await s.ctx.close();

    // Merge into one
    s = await L.openStudio(b, { view });
    await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(800);
    await s.frame.locator('[data-outreach-dup-merge]').click(); await s.page.waitForTimeout(500);
    d = await draftOf(s);
    check(tag + 'Merge into one leaves 4 prospects, Ann kept', d.contacts.length === 4 && names(d).includes('Ann') && !names(d).includes('Bob'), JSON.stringify(names(d)));
    check(tag + 'notice gone after merge', (await s.frame.locator('[data-outreach-duplicates]').count()) === 0);
    await s.ctx.close();

    // Skip the extra ones
    s = await L.openStudio(b, { view });
    await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(800);
    await s.frame.locator('[data-outreach-dup-skip]').click(); await s.page.waitForTimeout(500);
    d = await draftOf(s);
    check(tag + 'Skip the extra ones removes Bob only', d.contacts.length === 4 && !names(d).includes('Bob') && names(d).includes('Ann'), JSON.stringify(names(d)));
    await s.ctx.close();

    // Saved profile variants: stale shows a tooltip, device-local profile is not used silently
    const base = { host: 'saved-bakery.example', website: 'https://saved-bakery.example/', fields: { my_company: 'Saved Bakery (stand-in)' }, brand: { colors: [], logoUrl: '', tagline: '' }, offers: [], sellingPoints: [], ctas: [], freshness: 'saved 400 days ago', savedAt: new Date(Date.now() - 400 * 864e5).toISOString(), stale: true, deviceLocal: false };
    s = await L.openStudio(b, { view, saved: [base] });
    await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(800);
    const chip = s.frame.locator('[data-outreach-review-badges="ccara"] span:text-is("Saved profile")');
    check(tag + 'stale saved profile still shows the chip, with the out-of-date tooltip', (await chip.count()) === 1 && /out of date/.test((await chip.getAttribute('title')) || ''));
    await s.ctx.close();
    s = await L.openStudio(b, { view, saved: [{ ...base, stale: false, deviceLocal: true }] });
    await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(800);
    const devChip = await s.frame.locator('[data-outreach-review-badges="ccara"]').count();
    check(tag + 'device-local profile (maybe another person\'s) gets no Saved profile chip', devChip === 0, `badge count ${devChip}`);
    await s.ctx.close();

    // ---------- Review card ----------
    s = await L.openStudio(b, { view });
    await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(1500);
    const rv = s.frame.locator('[data-outreach-review]');
    const item = (id, k) => rv.locator(`[data-outreach-review-item="${id}:${k}"]`);
    check(tag + 'Review card lists all 5 prospects with 6 items each', (await rv.locator('[data-outreach-review-row]').count()) === 5 && (await rv.locator('[data-outreach-review-item]').count()) === 30);
    check(tag + 'starts at 0 of 5 fully reviewed', /0 of 5 prospects fully reviewed/.test(await rv.innerText()));
    check(tag + 'script and message start as Needs review; business facts without research are Missing (exception)', /Needs review/.test(await item('cdev', 'script').innerText()) && /Needs review/.test(await item('cdev', 'message').innerText()) && /Missing|Exception/i.test(await item('cdev', 'facts').innerText()), await item('cdev', 'facts').innerText());
    await item('cdev', 'script').click(); await s.page.waitForTimeout(300);
    check(tag + 'clicking an item approves it and the summary counts it', /Approved/.test(await item('cdev', 'script').innerText()) && /1 approved/.test(await rv.innerText()), await rv.innerText());
    d = await draftOf(s);
    check(tag + 'the approval is saved in the draft, tied to the prospect and the text it covered', Object.keys(d.reviews || {}).length === 1 && JSON.stringify(d.reviews).includes('script'), JSON.stringify(d.reviews).slice(0, 200));
    await item('cdev', 'script').click(); await s.page.waitForTimeout(300);
    check(tag + 'clicking again takes the approval back', /Needs review/.test(await item('cdev', 'script').innerText()) && /0 approved/.test(await rv.innerText()));
    await item('celi', 'facts').click(); await s.page.waitForTimeout(400);
    check(tag + 'a missing item asks why (prompt) and becomes Overridden with the reason kept', /Overridden/.test(await item('celi', 'facts').innerText()) && /Go ahead without it/.test(s.state.lastDialog || '') && JSON.stringify((await draftOf(s)).reviews).includes('stand-in reason'), (s.state.lastDialog || '') + JSON.stringify((await draftOf(s)).reviews).slice(0, 200));
    await rv.locator('[data-outreach-review-approve-all]').click(); await s.page.waitForTimeout(400);
    const sumTxt = (await rv.innerText()).match(/(\d+) of 5 prospects fully reviewed · (\d+) approved · (\d+) need review · (\d+) missing · (\d+) overridden/);
    check(tag + 'Approve everything that is there approves what exists and leaves missing items missing', !!sumTxt && Number(sumTxt[2]) > 0 && Number(sumTxt[3]) === 0 && Number(sumTxt[4]) > 0 && Number(sumTxt[5]) === 1, sumTxt && sumTxt[0]);
    const syncState = await rv.locator('[data-outreach-review-sync]').getAttribute('data-outreach-review-sync');
    check(tag + 'sync status line is shown (value recorded, the account store is a stand-in)', !!syncState, String(syncState));
    await L.shotCard(s, '[data-outreach-review]', 'review-card', view);
    check(tag + 'row chips show reviewed counts', /\d\/6 reviewed/.test(await s.frame.locator('[data-outreach-review-badges="cdev"]').innerText()), await s.frame.locator('[data-outreach-review-badges="cdev"]').innerText().catch(() => 'none'));
    await L.reopen(s); await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(1500);
    check(tag + 'approvals survive a reload', /Approved/.test(await s.frame.locator('[data-outreach-review-item="cdev:script"]').innerText()) && /Overridden/.test(await s.frame.locator('[data-outreach-review-item="celi:facts"]').innerText()));
    check(tag + 'no horizontal overflow with the Review card', Object.values(await L.noOverflow(s)).every((v) => v <= 1), JSON.stringify(await L.noOverflow(s)));
    check(tag + 'no page errors (review)', s.state.errors.length === 0, s.state.errors.join('|'));
    await s.ctx.close();

    // ---------- research: saved website not read again; Details + Website insights ----------
    s = await L.openStudio(b, { view, research: L.researchStandin });
    await L.gotoStep(s, 'Prospects');
    await s.frame.locator('button:text-is("Research all")').click(); await s.page.waitForTimeout(400);
    const plan = await s.frame.locator('[data-outreach-research-plan]').innerText();
    check(tag + 'plan: Cara\'s saved website is "already stored", Eli (no website) skipped', /1 already stored/.test(plan) && /Skipped Eli Fox/.test(plan), plan);
    await s.frame.locator('[data-outreach-research-start]').click(); await s.page.waitForTimeout(2500);
    const hostsRead = s.state.researchCalls.filter((c) => c[0] === 'POST').map((c) => JSON.parse(c[2]).websiteUrl);
    check(tag + 'service asked for Acme and Evergreen only, once each (Acme shared by Ann and Bob; saved Bakery not read again)', hostsRead.length === 2 && !hostsRead.some((h) => /saved-bakery/.test(h)) && hostsRead.filter((h) => /acme/.test(h)).length === 1, JSON.stringify(hostsRead));
    check(tag + 'no request left the machine', s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));
    await s.frame.locator('button:text-is("Details")').first().click(); await s.page.waitForTimeout(400);
    const ins = s.frame.locator('[data-outreach-site-insights]').first();
    check(tag + 'Website insights card is in the research detail, closed by default', (await ins.count()) === 1 && !(await ins.evaluate((e) => e.open)));
    await ins.locator('summary').click(); await s.page.waitForTimeout(300);
    const txt = await ins.innerText();
    check(tag + 'insights show observations, ideas, script and drafts', /What their pages show/i.test(txt) && /Video ideas from these observations/i.test(txt) && /Personalized recording script/i.test(txt) && (await ins.locator('[data-outreach-draft]').count()) > 5);
    check(tag + 'every observation has a source link to their own page', await ins.locator('[data-outreach-observation]').evaluateAll((rows) => rows.length > 0 && rows.every((r) => !!r.querySelector('a[href^="https://"]'))));
    check(tag + 'card says drafts are copy only, nothing is sent', /copy only, nothing is sent/i.test(txt));
    // tick an observation -> approved on the draft
    const first = ins.locator('[data-outreach-observation] input').first(); const obsId = await ins.locator('[data-outreach-observation]').first().getAttribute('data-outreach-observation');
    await first.check(); await s.page.waitForTimeout(400);
    d = await draftOf(s);
    check(tag + 'ticking an observation approves it for that prospect only', Object.values(d.research).filter((r) => (r.approved?.observations || []).includes(obsId)).length === 1, JSON.stringify(Object.values(d.research).map((r) => r.approved)));
    check(tag + 'the details stay open after the re-render', await s.frame.locator('[data-outreach-site-insights]').first().evaluate((e) => e.open));
    // script into the teleprompter
    await s.frame.locator('[data-outreach-site-script-use]').first().click(); await s.page.waitForTimeout(400);
    d = await draftOf(s);
    check(tag + 'Put in my recording script replaces draft.script with the personalized script', /Hi Ann/.test(d.script || '') || /made this short video/.test(d.script || ''), (d.script || '').slice(0, 120));
    // copy
    await s.frame.locator('[data-outreach-draft]').first().locator('button:text-is("Copy")').click(); await s.page.waitForTimeout(300);
    const clip = await s.page.evaluate(() => navigator.clipboard.readText().catch((e) => 'ERR ' + e));
    const dr = await s.frame.locator('[data-outreach-draft]').first().locator('p').first().innerText();
    check(tag + 'Copy puts the draft text on the clipboard', clip && !/^ERR/.test(clip) && clip.length > 10, clip);
    check(tag + 'status line says nothing was sent', /nothing was sent/.test(await s.frame.locator('[data-outreach-research-detail]').first().innerText() + await s.frame.locator('body').innerText()));
    check(tag + 'Download text produces a file', await (async () => { const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 4000 }).catch(() => null), s.frame.locator('[data-outreach-site-insights] button:text-is("Download text")').first().click()]); return !!dl && dl.suggestedFilename() === 'drafts.txt'; })());
    await L.shotCard(s, '[data-outreach-site-insights]', 'website-insights', view);
    check(tag + 'no horizontal overflow with the research detail open', Object.values(await L.noOverflow(s)).every((v) => v <= 1), JSON.stringify(await L.noOverflow(s)));
    check(tag + 'no page errors', s.state.errors.length === 0, s.state.errors.join('|'));
    await s.ctx.close();
  }
  await b.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
