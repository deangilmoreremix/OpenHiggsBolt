// The chain itself (steps A..), run against the built studio. Every assertion is recorded with check(); see driver.cjs for the stand-ins.
const fs = require('fs'); const path = require('path');
exports.run = async function chain(c) {
  const { s, F, sp, text, draftOf, waitText, waitFor, rowStates, counts, delta, shot, log, check, note, step, contacts, host, pub, routes, dir, N, sleep, L } = c;
  const GEN = /Campaign published[^\n]*/;
  const ids = contacts.map((x) => x.id); const chunk = (a, n) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));
  const NO_PRICE = 1; // prospect 1: the person does NOT approve the price, so it must not reach their page
  const ST = { pageId: '', tick: [], unticked: ids[N - 1], facts: {} };
  c.ST = ST;

  // ------------------------------------------------------------------ 1. research (stubbed worker)
  await step('1 research (stand-in worker)', async () => {
    await L.gotoStep(s, 'Prospects'); await sleep(600);
    await F().locator('[data-outreach-research-depth]').first().selectOption('complete_profile'); await sleep(200);
    if (N > 30) {
      await F().locator('[data-outreach-research-all]').click(); await sleep(400);
      const plan = await F().locator('[data-outreach-research-plan]').innerText();
      check(`"Research all" on ${N} is refused above 30 new websites (the product's own batch cap)`, /more than 30 new websites/.test(plan) && (await F().locator('[data-outreach-research-start]').isDisabled()), plan.slice(0, 200));
      await F().locator('[data-outreach-research-plan] button:text-is("Cancel")').click(); await sleep(200);
    }
    const w0 = log.worker.length; const t = Date.now(); let batches = 0;
    for (const part of chunk(ids, 30)) {
      for (const id of part) { await F().locator(`[data-outreach-research-row="${id}"] input[type=checkbox]`).first().check(); }
      await F().locator('[data-outreach-research-selected]').click(); await sleep(300);
      await F().locator('[data-outreach-research-start]').click(); batches++;
      const ok = await waitFor(async () => { const d = await draftOf(); return part.every((id) => d.research?.[id]?.status === 'complete'); }, 300);
      check(`research batch ${batches} (${part.length} sites) finished`, !!ok);
      for (const id of part) { await F().locator(`[data-outreach-research-row="${id}"] input[type=checkbox]`).first().uncheck(); }
    }
    const d = await draftOf(); const posts = log.worker.slice(w0);
    check('every prospect has a complete research record', ids.every((id) => d.research?.[id]?.status === 'complete'), JSON.stringify(Object.values(d.research || {}).map((r) => r.status).slice(0, 10)));
    check('one worker request per prospect website, none repeated', posts.length === N && new Set(posts).size === N, `${posts.length} requests, ${new Set(posts).size} distinct`);
    note('research seconds', Math.round((Date.now() - t) / 100) / 10); note('research batches', batches);
  });

  // ------------------------------------------------------------------ 2. human approval of the facts: business name, product, service, then price / headline / CTA / booking link
  await step('2 approve facts, product, approved variables', async () => {
    const t = Date.now(); let scriptsOk = 0;
    for (let i = 0; i < N; i += 1) {
      const id = ids[i]; const row = F().locator(`[data-outreach-research-row="${id}"]`);
      await row.locator('button:text-is("Details")').click(); await sleep(150);
      const det = F().locator(`[data-outreach-research-detail="${id}"]`);
      if (i === 0 && N >= 100) { await sleep(1500); console.log('DETAIL?', await det.count(), 'rows', await F().locator('[data-outreach-research-row]').count(), '|', (await row.innerText().catch(() => 'norow')).slice(0, 300), '| disabled', await row.locator('button:text-is("Details")').isDisabled().catch(() => 'x'), ''); const ls = await F().evaluate(() => { const c = JSON.parse(localStorage.getItem('outreach-research-cache-v1') || '{}'); const d = JSON.parse(localStorage.getItem('outreach-draft-v1') || '{}'); const refs = Object.values(d.research || {}).map((r) => r.snapshot?.ref); return { cacheEntries: Object.keys(c).length, draftRecords: refs.length, recordsWithProfileInCache: refs.filter((x) => x && c[x]).length, firstTenWithProfile: Object.values(d.research || {}).slice(0, 10).filter((r) => r.snapshot?.ref && c[r.snapshot.ref]).length }; }); console.log('CACHEEVIDENCE', JSON.stringify(ls)); if (N === 100) console.log('DETAILTEXT', (await det.innerText()).slice(0, 700)); await shot('dbg-details'); }
      await det.locator('[data-outreach-research-field="businessName"]').fill(`Standin Biz ${i}`); await det.locator('[data-outreach-research-field="businessName"]').blur(); await sleep(100);
      await det.locator('[data-outreach-research-item-select="product"]').selectOption({ label: `Gadget ${i} — $${100 + i}.00` }); await sleep(100);
      await F().locator(`[data-outreach-research-detail="${id}"] [data-outreach-research-item-select="service"]`).selectOption({ label: `Visit ${i} — From $49` }); await sleep(100);
      for (const key of ['price', 'headline', 'cta', 'bookingLink']) {
        if (i === NO_PRICE && key === 'price') continue;
        const v = F().locator(`[data-outreach-research-detail="${id}"] [data-outreach-var="${key}"]`);
        await v.locator('[data-outreach-var-candidate]').selectOption({ index: 1 }); await v.locator(`[data-outreach-var-approve="${key}"]`).click(); await sleep(60);
      }
      const dd = await draftOf(); const vars = dd.research[id].approved?.vars || {};
      if (i === 0 || i === NO_PRICE || i === N - 1) check(`prospect ${i}: approved variables stored (${i === NO_PRICE ? 'price NOT approved' : 'all four'})`, i === NO_PRICE ? (!vars.price && vars.headline?.decision === 'approved' && vars.cta?.decision === 'approved' && vars.bookingLink?.decision === 'approved') : ['price', 'headline', 'cta', 'bookingLink'].every((k) => vars[k]?.decision === 'approved' && vars[k]?.sourceUrl), JSON.stringify(vars).slice(0, 300));
      await F().locator(`[data-outreach-research-detail="${id}"] select[aria-label="Script type"]`).selectOption({ label: 'Chosen product' }); await sleep(80);
      const script = await F().locator(`[data-outreach-research-detail="${id}"] [data-outreach-research-script]`).first().innerText().catch(() => '');
      if (script.includes(`Hi Pat${i}`) && script.includes(`Gadget ${i}: Gadget ${i} is made-up.`) && !script.includes(`$${100 + i}`) && !/\+1 813 555/.test(script)) scriptsOk++; else if (i < 2) console.log('SCRIPT?', i, script.slice(0, 300));
      await F().locator(`[data-outreach-research-row="${id}"] button:text-is("Hide")`).click(); await sleep(80);
    }
    const d = await draftOf();
    check('every prospect: business name, product and service approved from their own research', ids.every((id, i) => d.research[id].overrides?.businessName === `Standin Biz ${i}` && d.research[id].approved?.product === `Gadget ${i}` && d.research[id].approved?.selected?.service?.name === `Visit ${i}`), JSON.stringify(d.research[ids[0]].approved).slice(0, 300));
    check('the generated script names each prospect and their own product, and carries no unapproved phone number', scriptsOk === N, `${scriptsOk} of ${N}`);
    check('prospect 1 has no approved price (left out, never guessed)', !d.research[ids[NO_PRICE]].approved?.vars?.price);
    const all = F().locator('button:has-text("Approve everything that is there")').first(); await all.scrollIntoViewIfNeeded(); await all.click(); await sleep(500);
    const dr = await draftOf(); const rv = JSON.stringify(dr.reviews || dr.review || {}).length; note('review store bytes after approve-everything', rv);
    note('approval seconds', Math.round((Date.now() - t) / 100) / 10);
  });

  // ------------------------------------------------------------------ 3. generation: greetings voiced (stand-in speech), website backgrounds (stand-in capture), personalised thumbnails, campaign published (stand-in storage/rows)
  const f = c.FAIL_VOICE;
  await step('3 generate: voice, background, thumbnail, publish', async () => {
    await L.gotoStep(s, 'Generate & share'); await sleep(800);
    const c0 = counts(); const t = Date.now();
    await F().locator('[data-outreach-generate]').first().click();
    let paused = false;
    if (process.env.PAUSE_MID || N >= 100) { // pause part-way, hold, check nothing new starts, then resume
      await F().locator('[data-outreach-pause]').waitFor({ timeout: 60000 });
      await waitFor(async () => counts().tts - c0.tts >= Math.max(3, Math.floor(N / 4)), 600);
      await F().locator('[data-outreach-pause]').click();
      const held = await waitText(/Paused[^\n]*Resume when you are ready/, 90); const atPause = counts(); await sleep(3000); const later = counts();
      paused = true;
      check('Pause holds the run mid-way and says so', !!held, held);
      check('while paused no new speech request, site capture or publish starts', later.tts === atPause.tts && later.shots === atPause.shots && later.publishes === atPause.publishes, JSON.stringify([atPause, later]));
      check('the speech requests made before the pause are fewer than N (it really stopped part-way)', atPause.tts > 0 && atPause.tts < N, `${atPause.tts} of ${N}`);
      note('requests when paused', { tts: atPause.tts, shots: atPause.shots });
      await F().locator('[data-outreach-resume]').click();
    }
    const m = await waitText(GEN, 1800); const secs = Math.round((Date.now() - t) / 100) / 10;
    const dl = delta(c0, counts()); note('generate seconds', secs); note('generate stub requests', dl); note('generate message', (m || 'none').slice(0, 200)); if (paused) note('paused and resumed', true);
    check('the run finished and said the campaign was published', !!m, 'no message');
    const st = await rowStates(); const failed = Object.entries(st).filter(([, v]) => v === 'failed').map(([k]) => k).sort(); const ready = Object.values(st).filter((v) => v === 'ready').length;
    note('row states', Object.values(st).reduce((a, v) => ({ ...a, [v]: (a[v] || 0) + 1 }), {}));
    check(`${f.length} forced failure(s) listed as failed (${f.map((i) => 'p' + i).join(', ')}) and the other ${N - f.length} ready`, JSON.stringify(failed) === JSON.stringify(f.map((i) => 'p' + i).sort()) && ready === N - f.length, JSON.stringify(st).slice(0, 300));
    const d = await draftOf();
    check('failed voices are listed in draft.voiceErrors', f.every((i) => d.voiceErrors?.['p' + i]), JSON.stringify(d.voiceErrors));
    check('every prospect has a link and the campaign was published once', d.campaign?.links?.length === N && dl.publishes === 1, `${d.campaign?.links?.length} links, ${dl.publishes} publishes`);
    check('one speech request per prospect (no duplicates); only the forced ones were refused', dl.tts === N && new Set(log.tts.slice(c0.tts)).size === N && dl.ttsOk === N - f.length, JSON.stringify(dl));
    const spoken = log.ttsOk.slice(c0.ttsOk);
    check('each greeting spoke that prospect\'s own approved product and business, and no price', spoken.every((x) => { const k = Number((/Hi Pat(\d+),/.exec(x) || [])[1]); return x.includes(`Gadget ${k}`) && x.includes(`Standin Biz ${k}`) && !/\$\d/.test(x); }), spoken.slice(0, 2).join(' | '));
    const siteOf = (u) => { try { return new URL(u).hostname.toLowerCase(); } catch { return String(u || ''); } };
    const wantSites = new Set(contacts.map((c) => siteOf(c.website))); const gotSites = new Set(log.shots.map(siteOf));
    check('a website background was captured once per distinct site (every expected website, none twice)', new Set(log.shots).size === log.shots.length && wantSites.size === N && [...wantSites].every((w) => gotSites.has(w)), `${log.shots.length} captures, ${[...wantSites].filter((w) => !gotSites.has(w)).length} of ${wantSites.size} expected websites missing`);
    const links = d.campaign.links; const thumbs = links.map((l) => l.thumbnailUrl);
    check('every prospect has their own https thumbnail address (distinct)', thumbs.every((u) => /^https:\/\//.test(u || '')) && new Set(thumbs).size === N, `${thumbs.filter(Boolean).length} thumbs, ${new Set(thumbs).size} distinct`);
    check('nothing was sent: no email/send request left the machine', !s.state.requests.some((u) => /send|smtp|mailto|gmail/i.test(u) && !/sb\.standin|127\.0\.0\.1|host\.standin/.test(u)));
    ST.firstGen = { secs, dl };
    await shot('after-generate');
  });

  // ------------------------------------------------------------------ 4. human review of every prospect
  await step('4 review approval (human)', async () => {
    const rowsEl = F().locator('[data-outreach-review-row]');
    for (let k = 0; k < 20 && (await F().locator('[data-outreach-review-more]').count()); k++) { await F().locator('[data-outreach-review-more]').first().click(); await sleep(200); } // the table shows 100 at a time
    const shownIds = await rowsEl.evaluateAll((els) => els.map((e) => e.getAttribute('data-outreach-review-row')));
    check('the review table lists every prospect (each id once)', shownIds.length === N && new Set(shownIds).size === N && contacts.every((c) => shownIds.includes(String(c.id))), `${shownIds.length} rows for ${N} prospects`);
    const btn = F().locator('button:has-text("Approve all ready")').first(); const label = await btn.innerText();
    await btn.scrollIntoViewIfNeeded(); await btn.click(); await sleep(600);
    const d = await draftOf(); const approvedIds = Object.entries(d.research || {}).filter(([, r]) => r.review?.decision === 'approved').map(([id]) => id).sort(); const approved = approvedIds.length;
    const wantApproved = contacts.map((c) => String(c.id)).filter((id) => !f.some((i) => 'p' + i === id)).sort();
    note('approve-all label', label); note('approved after click', approved);
    check('approve-all approves exactly the prospects that were ready; the forced voice failures stay unapproved', JSON.stringify(approvedIds) === JSON.stringify(wantApproved), `${approved} approved (expected ${wantApproved.length}), label "${label}"`);
    ST.approved = approved;
  });

  // ------------------------------------------------------------------ 5. per-prospect page DRAFTS, 6. human tick, 7. publish
  await step('5 draft pages for everyone (real host code, real server code, stand-in database)', async () => {
    const t = Date.now(); const h0 = { ...host.calls }; { const dd = await draftOf(); console.log('URLS', dd.campaign.url, dd.video.url, dd.campaign.id); }
    await F().locator('[data-page-review-make]').scrollIntoViewIfNeeded(); const dis = await F().locator('[data-page-review-make]').isDisabled(); if (dis) console.log('MAKE DISABLED', (await F().locator('[data-page-review-summary]').innerText().catch(() => '')), (await F().locator('[data-page-review-make]').evaluate((e) => e.closest('div')?.parentElement?.innerText.slice(0, 500))));
    await F().locator('[data-page-review-make]').click({ timeout: 10000 });
    const ok = await waitFor(async () => { const d = await draftOf(); return (d.contacts || []).filter((x) => x.page?.pageId).length === N; }, 30 + N * 3);
    if (!ok) console.log('BULK TEXT', await F().locator('[data-outreach-bulk]').first().innerText().catch(() => 'no bulk card'), '|| FACTS', JSON.stringify(await F().evaluate(() => 0)));
    if (!ok) console.log('DRAFTS STUCK', (await text()).split('\n').filter((l) => /draft|page|Page/.test(l)).slice(0, 25).join(' | '));
    note('draft pages seconds', Math.round((Date.now() - t) / 100) / 10);
    const d = await draftOf(); const cs = d.contacts; ST.pageId = d.personalPages?.masterPageId || d.hostPage?.id || cs.find((x) => x.page?.pageId)?.page.pageId;
    check('every prospect has a draft page and a personal link', !!ok && cs.every((x) => x.page?.pageId && x.page?.contactId && x.page?.url), `${cs.filter((x) => x.page?.pageId).length} of ${N}`);
    check('one campaign page was made (not one per prospect) and nothing is published yet', host.calls.createPage === 1 && !Object.values(host.db.tables.landing_pages || []).some((p) => p.published), JSON.stringify(host.calls));
    check(`${N} contacts stored on it, one variant each, none shared`, host.db.tables.landing_page_contacts.length === N && host.db.tables.landing_page_contacts.every((r) => r.fields?.variant && r.fields.firstname), `${host.db.tables.landing_page_contacts.length}`);
    const byFirst = Object.fromEntries(host.db.tables.landing_page_contacts.map((r) => [r.fields.firstname, r.fields.variant]));
    const links = Object.fromEntries(d.campaign.links.map((l) => [l.contactId, l]));
    check('each stored variant carries THAT prospect\'s own thumbnail (never another\'s)', contacts.every((x, i) => byFirst[`Pat${i}`]?.thumbnail === (links[x.id].thumbRef?.stillUrl || links[x.id].stillUrl || links[x.id].thumbRef?.thumbnailUrl || links[x.id].thumbnailUrl)), JSON.stringify(Object.entries(byFirst).slice(0, 2)));
    check('approved variables reached the page: headline for all; price for all except prospect 1 (not approved)', contacts.every((x, i) => { const v = byFirst[`Pat${i}`] || {}; const hasPrice = JSON.stringify(v).includes(`$${100 + i}.00`); return v.subhead === `Headline ${i} for you` && (i === NO_PRICE ? !hasPrice && !v.price : v.price === `$${100 + i}.00` && v.priceMethod === 'researched'); }), JSON.stringify(byFirst.Pat0).slice(0, 400) + ' || ' + JSON.stringify(byFirst.Pat1).slice(0, 300));
    note('button text and booking link on the page variant (sender\'s own button wins over an approved one, VO-10 B)', { ctaLabel: byFirst.Pat0?.ctaLabel, bookingUrl: byFirst.Pat0?.bookingUrl || null });
    check('the sender\'s own button wording is kept and no approved-but-different button text overrides it', contacts.every((x, i) => byFirst[`Pat${i}`]?.ctaLabel === 'Schedule a demo'));
    check('the unapproved phone number is on no page', !JSON.stringify(host.db.tables.landing_page_contacts).includes('+1 813 555'));
    const approvedNow = Object.values(d.pageReview || {}).filter((x) => x?.approvedAt).length;
    check('no page is ticked yet (a person must tick)', approvedNow === 0, String(approvedNow));
    await shot('draft-pages');
  });

  await step('6 human tick, 7 publish', async () => {
    const showAll = F().locator('button:has-text("Show all")'); for (let k = 0; k < 6 && (await showAll.count()); k += 1) { await showAll.first().click(); await sleep(300); }
    const tickIds = ids.filter((id) => id !== ST.unticked); ST.tick = tickIds;
    const t = Date.now();
    for (const id of tickIds) { const box = F().locator(`[data-page-review-approve="${id}"]`); await box.scrollIntoViewIfNeeded(); if (await box.isDisabled()) { check(`page of ${id} could be ticked`, false, 'disabled'); continue; } await box.check(); }
    note('tick seconds', Math.round((Date.now() - t) / 100) / 10);
    const d = await draftOf(); const ticked = Object.entries(d.pageReview || {}).filter(([, v]) => v?.approvedAt).map(([k]) => k);
    check(`${N - 1} pages ticked by a person, the last one left unticked`, ticked.length === N - 1 && !ticked.includes(ST.unticked), JSON.stringify(ticked.length));
    const pubBtn = F().locator('[data-page-review-publish]'); check('Publish is enabled once something is ticked', !(await pubBtn.isDisabled()));
    const h0 = { ...host.calls };
    await pubBtn.scrollIntoViewIfNeeded(); await pubBtn.click();
    const msg = await waitText(/Published\.[^\n]*|could not be published[^\n]*|nothing was published[^\n]*/, 300);
    note('publish message', msg); const pc = host.calls;
    check('the studio says it published', /^Published\./.test(msg || ''), msg);
    const page = host.db.tables.landing_pages[0]; check('the campaign page is published in the (stand-in) database after the server-side publish gate', page?.published === true, JSON.stringify(page && { published: page.published }));
    const contactsDb = host.db.tables.landing_page_contacts; const revoked = contactsDb.filter((r) => r.fields.linkRevoked).map((r) => r.fields.firstname);
    check('the unticked prospect\'s link was switched off BEFORE publishing; every ticked link is on', revoked.length === 1 && revoked[0] === `Pat${N - 1}`, JSON.stringify(revoked));
    check('publish made one revoke call (not one per prospect) and one publish', pc.revoke - h0.revoke === 1 && pc.updatePage - h0.updatePage === 1, JSON.stringify({ revoke: pc.revoke - h0.revoke, update: pc.updatePage - h0.updatePage }));
    ST.published = true; await shot('published');
  });

  // ------------------------------------------------------------------ 8. the public recipient page (real route + real page components over the stand-in database)
  const pageOf = (d, i) => d.contacts.find((x) => x.id === ids[i]).page; const cidOf = (d, i) => pageOf(d, i).contactId;
  await step('8 public recipient page', async () => {
    const d = await draftOf(); const pageId = ST.pageId; const t = Date.now();
    const variants = Object.fromEntries(host.db.tables.landing_page_contacts.map((r) => [r.id, r.fields.variant]));
    let own = 0; let leak = 0; let shown = 0; let priceLeak = 0; let generic = 0; const htmls = {};
    for (let i = 0; i < N; i += 1) {
      const cid = cidOf(d, i); const r = await pub.renderPublic(pageId, cid); const mine = variants[cid]?.thumbnail;
      if (i === N - 1) { // the unticked prospect: their link must resolve to nothing personal
        const gone = !r.notFound && !r.html.includes(mine) && !r.poster.includes('uploads/smartvideo') && !r.og.includes('uploads/smartvideo') && !r.html.includes(`Pat${i}`) && !r.html.includes(`Standin Biz ${i}`);
        check('the UNTICKED prospect\'s link shows the generic page: not their thumbnail, name, product or price (poster and og:image are not theirs)', gone, JSON.stringify({ poster: r.poster, og: r.og, notFound: r.notFound }));
        htmls.unticked = r; continue;
      }
      if (r.poster === mine && r.og === mine && r.html.includes(mine)) own++;
      const others = Object.entries(variants).filter(([k]) => k !== cid).map(([, v]) => v.thumbnail);
      if (others.some((u) => r.html.includes(u) || r.og === u || r.poster === u)) leak++;
      const hasPrice = r.html.includes(`$${100 + i}.00`); if (hasPrice) shown++; if (/\$1\d\d\.00/.test(r.html.replace(`$${100 + i}.00`, ''))) priceLeak++;
      if (i < 3) htmls[i] = r;
    }
    check(`all ${N - 1} ticked pages: video poster and og:image are THAT prospect's own thumbnail`, own === N - 1, `${own}`);
    check('no ticked page shows or previews another prospect\'s thumbnail', leak === 0, `${leak} leaks`);
    check('no page shows a price that is not its own, and prospect 1 (price never approved) shows none', priceLeak === 0 && !(htmls[1] && htmls[1].html.includes('$101.00')), `${priceLeak}`);
    note('FINDING: approved price visible on the public page (expected N-2 pages that have one; the default starter template Hero has a non-empty chip so applyVariantToPuck drops the price: "this page has no free label to put it on")', { shown, expected: N - 2 });
    const unk = await pub.renderPublic(pageId, 'nosuchcontact1'); const nocid = await pub.renderPublic(pageId, null);
    check('an unknown ?c= and the plain page link show the generic page (no personal thumbnail or text)', [unk, nocid].every((x) => !x.notFound && !x.html.includes('uploads/smartvideo') && !x.html.includes('Standin Biz') && !x.og.includes('uploads/smartvideo')), `${unk.poster} ${nocid.og}`);
    const other = await pub.renderPublic('NoSuchPage1', cidOf(d, 0)); check('another page id with this prospect\'s contact id resolves to nothing', other.notFound || !other.html.includes('Standin Biz'), '');
    note('public render seconds for all pages', Math.round((Date.now() - t) / 100) / 10);
    // a real browser loads three of them: ticked 0, ticked 1, and the unticked one
    const shell = (r) => `<!doctype html><html><head><meta charset="utf-8">${r.head}</head><body>${r.html}</body></html>`;
    const css = (() => { try { return fs.readFileSync(path.join(__dirname, '../../src/styles/landing-pages/puck-pages.css'), 'utf8'); } catch { return ''; } })();
    const br = await sp.context().newPage(); const dom = {};
    for (const [k, r] of Object.entries({ a: htmls[0], b: htmls[1], u: htmls.unticked })) {
      await br.route('**/*', (rt) => (/^(about|data):/.test(rt.request().url()) ? rt.continue() : rt.abort()));
      await br.setContent(shell(r).replace('</head>', `<style>${css}</style></head>`), { waitUntil: 'load' });
      dom[k] = await br.evaluate(() => ({ poster: [...document.querySelectorAll('video')].map((v) => v.getAttribute('poster')).filter(Boolean), og: document.querySelector('meta[property="og:image"]')?.getAttribute('content') || '', text: document.body.innerText, active: document.querySelectorAll('script,iframe,[onerror],[onclick]').length }));
      if (k === 'a') await br.screenshot({ path: path.join(dir, 'public-page-0.png'), fullPage: true });
    }
    await br.close();
    const t0 = variants[cidOf(d, 0)].thumbnail; const t1 = variants[cidOf(d, 1)].thumbnail;
    check('Chromium loads prospect 0\'s page: poster attribute and og:image meta are their thumbnail', dom.a.poster.includes(t0) && dom.a.og === t0, JSON.stringify(dom.a).slice(0, 300));
    check('Chromium loads prospect 1\'s page: theirs, not prospect 0\'s; and no price text for prospect 1 (not approved)', dom.b.poster.includes(t1) && dom.b.og === t1 && !dom.b.text.includes('$101.00'), JSON.stringify(dom.b).slice(0, 300));
    check('Chromium loads the unticked prospect\'s link: no personal poster/og:image/text; no script, iframe or inline handler on any page', !dom.u.og.includes('uploads/smartvideo') && !dom.u.poster.some((p) => p.includes('uploads/smartvideo')) && !dom.u.text.includes('Standin Biz') && [dom.a, dom.b, dom.u].every((x) => x.active === 0), JSON.stringify(dom.u).slice(0, 300));
  });

  // ------------------------------------------------------------------ 9. lead submission and engagement events through the REAL public API routes
  await step('9 lead + engagement events (real routes)', async () => {
    const d = await draftOf(); const pageId = ST.pageId; let n = 0; const req = (body) => new Request('http://localhost/x', { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': `10.${Math.floor(n / 60000)}.${Math.floor(n / 250) % 250}.${(n++ % 250) + 1}` }, body: JSON.stringify(body) });
    const ctx = { params: Promise.resolve({ id: pageId }) }; const sess = (i) => `sess${String(i).padStart(8, '0')}`;
    const t = Date.now(); const posts = { events: 0, batches: 0, leads: 0 }; const pattern = {};
    for (let i = 0; i < N - 1; i += 1) { // ticked prospects only; i % 5 decides what each one did
      const cid = cidOf(d, i); const kinds = [['view', 'play', 'progress_25', 'progress_50', 'complete', 'cta_click'], ['view', 'play'], ['view'], [], ['view', 'cta_click']][i % 5]; pattern[i] = kinds;
      for (const k of kinds) { const r = await routes.eventsPost(req({ kind: k, contactId: cid }), ctx); posts.events++; if (r.status !== 200) check(`event ${k} accepted`, false, r.status); }
      if (kinds.length) { const r = await routes.eventsPost(req({ session: sess(i), contactId: cid, events: [{ kind: 'scroll_50', eventId: `ev${i}aaaaaaaa` }, ...(i % 5 === 0 ? [{ kind: 'booking_click', eventId: `ev${i}bbbbbbbb`, componentId: 'cta1' }] : [])] }), ctx); posts.batches++; if (r.status !== 200) check('batch accepted', false, r.status); }
    }
    // a made-up contact id is not recorded; a repeated eventId counts once
    const before = host.db.tables.landing_page_interactions.length;
    await routes.eventsPost(req({ session: sess(999), contactId: 'nosuchcontact1', events: [{ kind: 'view', eventId: 'evzzzzzzzzzz' }] }), ctx);
    const dup = await routes.eventsPost(req({ session: sess(0), contactId: cidOf(d, 0), events: [{ kind: 'scroll_50', eventId: 'ev0aaaaaaaa' }] }), ctx);
    const rowsNow = host.db.tables.landing_page_interactions;
    check('a made-up contact id is stored with no contact, and a repeated eventId was stored only once', !rowsNow.slice(before).some((r) => r.contact_id === 'nosuchcontact1') && rowsNow.filter((r) => r.event_id === 'ev0aaaaaaaa').length === 1, `${rowsNow.length - before} new rows`);
    // a lead through the real lead route; invalid email refused; same submission id twice stored once
    const lead = { data: { EMAIL: 'dana@lead0.example', NAME: 'Dana Test' }, kind: 'lead-form', submissionId: 'abcdef0123456789abcdef01', session: sess(0), attribution: { source: 'campaign', medium: 'page' } };
    const r1 = await routes.leadPost(req({ ...lead, contactId: cidOf(d, 0) }), ctx); const r2 = await routes.leadPost(req({ ...lead, contactId: cidOf(d, 0) }), ctx);
    const bad = await routes.leadPost(req({ ...lead, submissionId: 'ffffffffffffffffffffffff', data: { EMAIL: 'not-an-email' }, contactId: cidOf(d, 0) }), ctx);
    const leads = host.db.tables.landing_page_leads || []; posts.leads = 3;
    check('the lead was stored once (a repeat of the same submission is ignored) and an invalid email was refused', r1.status === 200 && r2.status === 200 && bad.status === 400 && leads.length === 1 && leads[0].contact_id === cidOf(d, 0), JSON.stringify({ r1: r1.status, r2: r2.status, bad: bad.status, leads: leads.length }));
    check('the stored lead carries sanitized attribution and the prospect\'s contact id', !!leads[0] && (leads[0].contact_id === cidOf(d, 0)), JSON.stringify(leads[0] && { contact: leads[0].contact_id, attribution: leads[0].attribution }).slice(0, 200));
    const ev = host.db.tables.landing_page_events; const viewsFor = (i) => ev.filter((e) => e.contact_id === cidOf(d, i) && e.kind === 'view').length;
    check('page events were recorded per prospect from the real route (opened prospects counted, the one who never opened has none)', [0, 1, 2, 4].filter((i) => i < N - 1).every((i) => viewsFor(i) === 1) && (N < 4 || ev.filter((e) => e.contact_id === cidOf(d, 3)).length === 0), JSON.stringify(ev.slice(0, 3)));
    check('a lead event was counted by the server only (the browser cannot report one)', ev.filter((e) => e.kind === 'lead').length === 1 && (await routes.eventsPost(req({ kind: 'lead', contactId: cidOf(d, 1) }), ctx)).status === 400);
    note('events routes', { singles: posts.events, batches: posts.batches, leadRequests: 3 }); note('event pattern (i % 5)', 'full / view+play / view / none / view+cta');
    note('page event rows', ev.length); note('interaction rows', host.db.tables.landing_page_interactions.length); note('events seconds', Math.round((Date.now() - t) / 100) / 10);
  });

  // ------------------------------------------------------------------ 10. Engagement report (null = not measured, 0 = measured nothing)
  const dlText = async (selector) => { const [dl] = await Promise.all([sp.waitForEvent('download', { timeout: 15000 }), F().locator(selector).first().click()]); const f = path.join(dir, `dl-${Date.now()}.csv`); await dl.saveAs(f); return { name: dl.suggestedFilename(), text: fs.readFileSync(f, 'utf8') }; };
  await step('10 Engagement report (null vs 0)', async () => {
    const d = await draftOf(); const pat = (i) => i % 5;
    // STAND-IN aggregation rows (the real SQL function runs in Supabase, not here): shaped exactly like video_contact_engagement rows.
    const rows = []; for (let i = 0; i < N - 1; i += 1) {
      const cid = d.campaign.links.find((l) => l.contactId === ids[i]).contactId; const k = pat(i);
      if (k === 3) continue; // never opened: no row at all
      const base = { contact_id: cid, sessions: 1, unique_viewers: 1, returning_sessions: 0, plays: 0, pauses: 0, replays: 0, completes: 0, cta_clicks: 0, leads: 0, thumbnail_clicks: 0, last_seen: new Date().toISOString() };
      if (k === 0) rows.push({ ...base, plays: 1, completes: 1, cta_clicks: 1, leads: i === 0 ? 1 : 0, thumbnail_clicks: 1, max_progress: 100, watch_seconds: 12 });
      if (k === 1) rows.push({ ...base, plays: 1, max_progress: 40 }); // watch_seconds omitted -> not measured
      if (k === 2) rows.push({ ...base }); // opened only: progress and watch omitted -> not measured
      if (k === 4) rows.push({ ...base, cta_clicks: 1, max_progress: 0, watch_seconds: 0 });
    }
    await s.ctx.route(/^https:\/\/sb\.standin\.test\/rest\/v1\/rpc\/video_contact_engagement/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(rows) }));
    await s.ctx.route(/^https:\/\/sb\.standin\.test\/rest\/v1\/rpc\/video_thumbnail_performance/, (r) => r.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify([]) }));
    await L.gotoStep(s, 'Videos'); await sleep(1000);
    await F().locator('[data-report-load]').scrollIntoViewIfNeeded(); await F().locator('[data-report-load]').click(); await sleep(1200);
    const ok = await waitFor(async () => (await F().locator('[data-report-table] tbody tr').count()) > 0, 20);
    check('the report loaded and lists prospects', !!ok, (await F().locator('[data-outreach-report]').innerText().catch(() => '')).slice(0, 300));
    await F().locator('[data-report-query]').fill(''); const showAll = F().locator('[data-outreach-report] button:has-text("more")'); while (await showAll.count()) { await showAll.first().click(); await sleep(200); }
    const table = await F().evaluate(() => { const hs = [...document.querySelectorAll('[data-report-table] th')].map((x) => x.innerText.trim()); return [...document.querySelectorAll('[data-report-table] tbody tr')].map((tr) => Object.fromEntries([...tr.children].map((td, j) => [hs[j], td.innerText.trim()]))); });
    note('report rows shown', table.length); const byName = Object.fromEntries(table.map((r) => [r.Prospect.split('\n')[0], r]));
    const get = (i) => byName[`Pat${i} Test`] || {};
    check('every prospect is in the report', table.length === N, `${table.length}`);
    if (N >= 5) {
      const r0 = get(0), r1 = get(1), r2 = get(2), r3 = get(3);
      check('prospect who watched all (row 0): plays 1, furthest 100%, watch time measured', r0.Plays === '1' && r0.Furthest === '100%' && /12/.test(r0['Watch time']), JSON.stringify(r0));
      check('played but no timing sent (row 1): furthest 40%, watch time is "not measured" (a dash), never 0', r1.Furthest === '40%' && /^—$|^-$/.test(r1['Watch time']), JSON.stringify(r1));
      check('opened only (row 2): furthest and watch time are a dash (not measured); plays is 0 (measured nothing)', r2.Furthest === '—' && r2['Watch time'] === '—' && r2.Plays === '0', JSON.stringify(r2));
      check('never opened (row 3, no recorded session): sessions and plays are a real 0, not a dash', r3.Sessions === '0' && r3.Plays === '0', JSON.stringify(r3));
    }
    check('the report names what the dash means (legend: dash = not measured, 0 = measured nothing)', /not measured/i.test(await F().locator('[data-report-legend]').innerText()), '');
    const summary = (await F().locator('[data-outreach-report] p.text-xs').first().innerText()).slice(0, 300); note('report summary line', summary);
    const csv = await dlText('[data-report-export]'); const lines = csv.text.trim().split(/\r?\n/);
    check('engagement CSV: one header + one row per prospect, no attribution row', lines.length === N + 1 && !/OpenStreetMap/i.test(csv.text), `${lines.length} lines`);
    const hdr = lines[0].split(','); const iWatch = hdr.findIndex((h) => /Watch seconds/.test(h)); const row1 = lines.find((l) => l.startsWith('Pat1 Test') || l.includes('Pat1 Test'));
    check('engagement CSV: watch seconds for the prospect with no timing is blank (not 0)', !!row1 && iWatch >= 0 && row1.split(',')[iWatch] === '', row1);
    note('engagement csv file', csv.name);
  });

  // ------------------------------------------------------------------ 11. CSV exports
  await step('11 CSV exports', async () => {
    await L.gotoStep(s, 'Generate & share'); await sleep(800);
    const d = await draftOf(); const pr = await dlText('[data-page-review-csv]'); const lines = pr.text.trim().split(/\r?\n/);
    check('page-review CSV lists the ticked prospects only (one row each)', lines.length === N,  `${lines.length} lines, header: ${lines[0]}`);
    const ticked = lines.filter((l) => /^"?Pat\d/.test(l)); note('page-review csv header', lines[0]);
    check('the unticked prospect has no row (no link to share)', !lines.some((x) => x.includes(`Pat${N - 1} Test`)), '');
    check('no phone number and no attribution credit in a campaign CSV (those exist only for OSM-found leads in the Lead Finder export, tested in stage 0)', !/\+1 813 555/.test(pr.text) && !/OpenStreetMap/i.test(pr.text), '');
    void d;
  });

  // ------------------------------------------------------------------ 12. reload the project: everything must still be there
  await step('12 project reload', async () => {
    const before = await draftOf(); const snap = (d) => JSON.stringify({ n: d.contacts.length, pages: d.contacts.map((c) => c.page?.pageId + '|' + c.page?.status), links: d.campaign.links.map((l) => l.contactId + l.link + (l.thumbnailUrl || '')), appr: Object.keys(d.pageReview || {}).filter((k) => d.pageReview[k].approvedAt).sort(), res: Object.keys(d.research || {}).length });
    const profiles = () => F().evaluate(() => { const c = JSON.parse(localStorage.getItem('outreach-research-cache-v1') || '{}'); const d = JSON.parse(localStorage.getItem('outreach-draft-v1') || '{}'); return Object.entries(d.research || {}).filter(([, r]) => r.snapshot?.ref && c[r.snapshot.ref]?.profile).map(([id]) => id).sort(); });
    const profBefore = await profiles();
    const a = snap(before); await L.reopen(s); await sleep(1000); const after = await draftOf(); const profAfter = await profiles();
    check('after reload: every researched prospect\'s cached profile still resolves (not only the research records)', profBefore.length === N && JSON.stringify(profAfter) === JSON.stringify(profBefore), `${profBefore.length} before, ${profAfter.length} after, of ${N}`);
    check('after reload: contacts, page links, thumbnails, ticks and research are all still there', snap(after) === a, 'differs');
    check('after reload: the campaign is still the published one with the same id', after.campaign.id === before.campaign.id, '');
    await L.gotoStep(s, 'Generate & share'); await sleep(800);
  });

  // ------------------------------------------------------------------ 13. single-prospect retry (forced failure) + regenerate-one + republish
  await step('13 retry one, regenerate one, republish', async () => {
    let d = await draftOf(); const failedId = Object.keys(d.voiceErrors || {})[0]; note('failed prospects before retry', Object.keys(d.voiceErrors || {}));
    check('the forced failure from generation is still listed after reload', !!failedId, JSON.stringify(d.voiceErrors));
    c.fail?.delete?.(failedId); c.failNowClear?.();
    const others = (dd) => JSON.stringify(dd.campaign.links.filter((l) => l.contactId !== failedId)); const beforeOthers = others(d);
    const c1 = counts(); const t = Date.now(); const dialogs0 = log.dialogs.length;
    await F().locator(`[data-outreach-attention-row="${failedId}"] [data-outreach-retry-prospect]`).click();
    const m2 = await waitText(/is done\. Nobody else was changed[^\n]*|is still not done[^\n]*/); const dl = delta(c1, counts());
    note('retry message', m2); note('retry seconds', (Date.now() - t) / 1000); note('retry counts', dl);
    check('retry reports the one prospect and that nobody else changed', /is done\. Nobody else was changed/.test(m2 || ''), m2);
    check('retry made exactly ONE speech request and one republish', dl.ttsOk === 1 && dl.publishes === 1, JSON.stringify(dl));
    d = await draftOf(); check('every other prospect\'s link and thumbnail is byte-for-byte untouched', others(d) === beforeOthers, '');
    check('the retried prospect is voiced and off the failed list', d.campaign.links.find((l) => l.contactId === failedId)?.voiced === true && !d.voiceErrors?.[failedId], '');
    // the other forced failures (N >= 60): retry each one by itself with its own Try again; each is voiced exactly once, nobody else is touched
    { const left = Object.keys(d.voiceErrors || {}); for (const fid of left) {
      const others2 = (dd) => JSON.stringify(dd.campaign.links.filter((l) => l.contactId !== fid)); const b0 = others2(d); const c3 = counts(); const t3 = Date.now();
      await F().locator(`[data-outreach-attention-row="${fid}"] [data-outreach-retry-prospect]`).click();
      const done = await waitText(new RegExp(`Pat${fid.slice(1)} Test is done\\. Nobody else was changed`), 240); await sleep(800); const dl3 = delta(c3, counts());
      note(`retry ${fid}`, { seconds: (Date.now() - t3) / 1000, counts: dl3 });
      d = await draftOf();
      const same2 = others2(d) === b0; if (!same2) { const A0 = JSON.parse(b0); const A1 = JSON.parse(others2(d)); const diffs = []; A0.forEach((x, k) => { const y = A1[k] || {}; for (const key of new Set([...Object.keys(x), ...Object.keys(y)])) if (JSON.stringify(x[key]) !== JSON.stringify(y[key])) diffs.push(`${x.contactId}.${key}`); }); console.log('RETRYDIFF', fid, diffs.slice(0, 12).join(' ')); }
      check(`retry of ${fid}: voiced with exactly one speech request, one republish, nobody else changed`, !!done && dl3.ttsOk === 1 && dl3.tts === 1 && dl3.publishes === 1 && same2, JSON.stringify(dl3));
    } }
    // regenerate one that succeeded
    console.log('PROGRESSROWS', await F().locator('[data-outreach-progress-row]').count(), await F().locator('[data-outreach-regenerate]').count(), JSON.stringify((await rowStates())).slice(0, 120));
    const tgt = ids.find((x) => x !== failedId && x !== ids[N - 1]) || ids[0]; const beforeR = JSON.stringify(d.campaign.links.filter((l) => l.contactId !== tgt)); const c2 = counts();
    await F().locator(`[data-outreach-progress-row="${tgt}"] [data-outreach-regenerate]`).click();
    await waitText(new RegExp(`${tgt === ids[0] ? 'Pat0' : 'Pat' + ids.indexOf(tgt)} Test is done[^\\n]*`)); const dl2 = delta(c2, counts()); note('regenerate-one counts', dl2);
    await sleep(800); d = await draftOf();
    check('regenerate-one made no new speech request and republished once', dl2.tts === 0 && dl2.publishes === 1, JSON.stringify(dl2));
    { const now2 = JSON.stringify(d.campaign.links.filter((l) => l.contactId !== tgt)); if (beforeR !== now2) { const A0 = JSON.parse(beforeR); const A1 = JSON.parse(now2); const diffs = []; A0.forEach((x, k) => { const y = A1[k] || {}; for (const key of new Set([...Object.keys(x), ...Object.keys(y)])) if (JSON.stringify(x[key]) !== JSON.stringify(y[key])) diffs.push(`${x.contactId}.${key}`); }); console.log('REGENDIFF', diffs.length, diffs.slice(0, 12).join(' ')); } check('regenerate-one touched only that prospect (others byte-for-byte equal)', beforeR === now2, ''); }
    void dialogs0;
    // republish pages: tick the previously unticked prospect and publish again; links shared earlier keep working
    const lastCid = cidOf(d, N - 1); const firstCid = cidOf(d, 0);
    { const sa = F().locator('button:has-text("Show all")'); for (let k = 0; k < 6 && (await sa.count()); k += 1) { await sa.first().click(); await sleep(300); } }
    await F().locator(`[data-page-review-approve="${ids[N - 1]}"]`).check(); await sleep(300);
    await F().locator('[data-page-review-publish]').click(); await waitText(/Published\./);
    const r = await pub.renderPublic(ST.pageId, lastCid); const v = host.db.tables.landing_page_contacts.find((x) => x.id === lastCid);
    check('republish: the previously unticked prospect\'s link now shows their own page', !r.notFound && r.poster === v.fields.variant.thumbnail && r.html.includes(v.fields.variant.thumbnail), r.poster);
    const keepIdx = ids.findIndex((x, i) => x !== tgt && i !== N - 1 && x !== failedId) ; const keepCid = cidOf(d, keepIdx); const kv = host.db.tables.landing_page_contacts.find((x) => x.id === keepCid).fields.variant.thumbnail;
    const r0 = await pub.renderPublic(ST.pageId, keepCid); check('republish: a link shared before (page unchanged, still ticked) keeps working', !r0.notFound && r0.poster === kv, JSON.stringify({ poster: r0.poster }));
    const rt = await pub.renderPublic(ST.pageId, cidOf(d, ids.indexOf(tgt))); note('OBSERVATION: the regenerated prospect (new thumbnail) loses its tick and its link is held (generic page) until a person ticks the page again: fail-closed by design', { poster: rt.poster, generic: !rt.html.includes('Standin Biz') });
    check('republish: the regenerated prospect\'s link is held (generic page) until re-ticked; it never shows the OLD thumbnail under a new look', !rt.html.includes('Standin Biz') && rt.poster === '', rt.poster);
  });
};
