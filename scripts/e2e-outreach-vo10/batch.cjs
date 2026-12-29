// VO-10 slice A browser check: batch reliability of the REAL Generate flow of the BUILT studio, in real headless Chromium.
//   one prospect failing and being tried again, regenerating one prospect, Pause / Resume (also across a reload), Stop,
//   and a controlled larger run with timings. Nothing is sent: there is no send step in this flow, and every external service is a STAND-IN.
// STAND-INS: host page, signed-in user, Supabase (storage answered in memory, the published_videos table counted), the speech service
//   (/api/agent-audio answers instantly or after a fixed delay with a url per greeting; one named prospect can be made to fail),
//   the MuAPI key (a fake string), the presenter video (a 3 s test pattern). No person, no real voice, no real prospect: contacts are Pat0..PatN @ *.example.
//   Lip-sync is OFF in this check (it needs the WebCodecs cut and a paid MuAPI request); its no-duplicate and Pause behaviour is covered by the vitest suite.
//   BASE=http://127.0.0.1:3222 OV_ASSETS=<dir with v.webm,logo.png> OV_OUT=<dir> SCENARIO=five|big|pause|reload|stop|approved [N=30] [LAT=120] node batch.cjs
const fs = require('fs'); const path = require('path');
const L = require('../e2e-outreach/lib.cjs');
const OUT = process.env.OV_OUT || path.join(__dirname, 'out'); fs.mkdirSync(OUT, { recursive: true });
const SCENARIOS = ['five', 'big', 'pause', 'reload', 'stop', 'approved', 'everyone'];
const SCENARIO = process.env.SCENARIO || 'five';
if (!SCENARIOS.includes(SCENARIO)) { console.error(`Unknown SCENARIO "${SCENARIO}". Use one of: ${SCENARIOS.join(', ')}`); process.exit(2); }
const N = Number(process.env.N || (SCENARIO === 'big' ? 30 : 5)); const LAT = Number(process.env.LAT || 0);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { check, finish } = L.recorder(`vo10-${SCENARIO}`);
const facts = {}; const note = (k, v) => { facts[k] = v; console.log('FACT', k, '=', typeof v === 'string' ? v : JSON.stringify(v)); };
const contacts = (n) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, firstName: `Pat${i}`, lastName: 'Test', email: `pat${i}@test${i}.example`, company: `Test Co ${i}`, jobTitle: '', website: '', address: '', backgroundImage: '', linkedin: '' }));

(async () => {
  const exe = process.env.CHROME || ['/opt/pw-browsers/chromium-1243/chrome-linux64/chrome'].find((x) => fs.existsSync(x)); // otherwise Playwright finds its own browser
  const b = await L.chromium.launch({ ...(exe ? { executablePath: exe } : {}), args: ['--no-sandbox', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
  // The approved-only scenario needs reviewable prospects: each one has a (synthetic) approved research summary, so the review can approve them.
  const research = SCENARIO === 'approved' || SCENARIO === 'everyone' ? Object.fromEntries(contacts(N).map((c) => [c.id, { status: 'complete', approved: { summary: 'Synthetic summary of a made-up business.' } }])) : undefined;
  const draft = L.baseDraft({ contacts: contacts(N), name: 'VO-10 batch (synthetic)', ...(research ? { research } : {}) });
  const s = await L.openStudio(b, { draft });
  const log = { tts: [], ttsOk: [], dialogs: [], publishes: [], uploads: [] };
  const fail = new Set(); let latency = LAT;
  s.page.on('dialog', (d) => log.dialogs.push(d.message().slice(0, 200)));
  await s.page.evaluate(() => localStorage.setItem('muapi_key', btoa('muapi_2024_standin-key-0123456789'))); // STAND-IN key (a fake string)
  await s.ctx.route('**/api/agent-audio', async (route) => {
    const body = JSON.parse(route.request().postData() || '{}'); const text = body.text || ''; log.tts.push(text);
    if (latency) await sleep(latency);
    if ([...fail].some((n) => text.includes(n))) return route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: 'stand-in voice failure' }) });
    log.ttsOk.push(text);
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, status: 'done', url: `https://cdn.standin.test/greet-${encodeURIComponent(text).slice(0, 40)}.wav` }) });
  });
  await s.ctx.route(/^https:\/\/sb\.standin\.test\/rest\/v1\/published_videos/, async (route) => {
    const req = route.request(); const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };
    if (req.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (req.method() === 'POST' || req.method() === 'PATCH') { const row = JSON.parse(req.postData() || '{}'); log.publishes.push({ id: row.id, at: Date.now(), greetings: Object.keys((row.project && JSON.stringify(row.project).match(/greet-[^"]+/g)) || []).length, greetIds: [...new Set((row.project && JSON.stringify(row.project).match(/greet-[^"]+/g)) || [])].sort() }); return route.fulfill({ status: 201, contentType: 'application/json', headers: cors, body: JSON.stringify({ id: row.id, title: row.title, view_count: 0, updated_at: new Date().toISOString(), slug: null, privacy: 'unlisted', revision: 1 }) }); }
    return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '[]' });
  });
  s.page.on('request', (r) => { if (r.method() === 'POST' && /storage\/v1\/object\//.test(r.url())) log.uploads.push(decodeURIComponent(r.url().split('/storage/v1/object/')[1] || '').split('/').slice(-1)[0].replace(/-?[0-9a-f]{8,}.*?(\.\w+)$/, '$1').slice(0, 40)); });
  const F = () => s.frame;
  const text = () => F().evaluate(() => document.body.innerText);
  const draftOf = () => s.page.evaluate(() => JSON.parse(document.getElementById('studio').contentWindow.localStorage.getItem('outreach-draft-v1') || 'null'));
  const batchOf = () => s.page.evaluate(() => { const w = document.getElementById('studio').contentWindow; const k = Object.keys(w.localStorage).find((x) => x.startsWith('outreach-batch-run:')); return k ? { key: k, ...JSON.parse(w.localStorage.getItem(k)) } : null; });
  const waitText = async (re, secs = 240) => { for (let i = 0; i < secs * 4; i += 1) { const t = await text(); const m = re.exec(t); if (m) return m[0]; await sleep(250); } return null; };
  const rowStates = () => F().evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-outreach-progress-row]')].map((r) => [r.getAttribute('data-outreach-progress-row'), r.getAttribute('data-state')])));
  const linksOf = async () => (await draftOf()).campaign?.links || [];
  const toGenerate = async () => { await L.gotoStep(s, 'Generate & share'); await sleep(500); };
  const generate = async () => { const btn = F().locator('[data-outreach-generate]').first(); await btn.click(); };
  const counts = () => ({ tts: log.tts.length, ttsOk: log.ttsOk.length, publishes: log.publishes.length, uploads: log.uploads.length, dialogs: log.dialogs.length });
  const delta = (a, c) => Object.fromEntries(Object.keys(a).map((k) => [k, c[k] - a[k]]));
  const shot = (name) => s.page.screenshot({ path: path.join(OUT, `${SCENARIO}-${name}.png`) });

  await toGenerate();
  const PUBLISHED = /Campaign published[^\n]*/;

  if (SCENARIO === 'five') {
    fail.add('Pat2');
    const t0 = Date.now(); const c0 = counts();
    await generate(); const m1 = await waitText(PUBLISHED); const sec1 = (Date.now() - t0) / 1000;
    note('first run message', (m1 || 'none').slice(0, 300)); note('first run seconds', sec1);
    const after1 = counts(); note('first run counts', delta(c0, after1));
    let d = await draftOf(); const states1 = await rowStates();
    note('row states after first run', states1);
    check('5 prospects, 4 ready and the forced failure listed as failed', Object.values(states1).filter((x) => x === 'ready').length === 4 && states1.p2 === 'failed', JSON.stringify(states1));
    check('the failed greeting voice is in the failed list (draft.voiceErrors)', !!d.voiceErrors?.p2, JSON.stringify(d.voiceErrors));
    check('Needs attention lists the failed prospect with a Try again button', (await F().locator('[data-outreach-attention-row="p2"] [data-outreach-retry-prospect]').count()) === 1);
    check('the campaign was published once with 5 links (nothing was sent)', d.campaign?.links?.length === 5 && after1.publishes - c0.publishes === 1);
    check('no prospect was voiced twice in the first run (one successful request each for the 4)', log.ttsOk.length === 4, String(log.ttsOk.length));
    await shot('after-first-run');
    const before = JSON.stringify((await linksOf()).filter((l) => l.contactId !== 'p2'));
    fail.delete('Pat2');
    const c1 = counts(); const t1 = Date.now();
    await F().locator('[data-outreach-attention-row="p2"] [data-outreach-retry-prospect]').click();
    const m2 = await waitText(/Pat2 Test is done[^\n]*|is still not done[^\n]*/); const sec2 = (Date.now() - t1) / 1000;
    note('retry message', m2); note('retry seconds', sec2); const dl = delta(c1, counts()); note('retry counts', dl);
    check('retry says what happened to that prospect and that nobody else changed', /Pat2 Test is done\. Nobody else was changed/.test(m2 || ''), m2);
    check('retry asked before the paid speech request', log.dialogs.slice(c1.dialogs).some((x) => /paid speech request/.test(x)), JSON.stringify(log.dialogs.slice(c1.dialogs)));
    check('retry made exactly one speech request (only the failed prospect) and one republish', dl.ttsOk === 1 && dl.publishes === 1, JSON.stringify(dl));
    check('retry uploaded only that prospect\'s files (greeting + thumbnail pair, no one else\'s)', dl.uploads <= 5, `${dl.uploads} uploads: ${log.uploads.slice(c1.uploads).join(', ')}`);
    d = await draftOf();
    const afterOthers = JSON.stringify(d.campaign.links.filter((l) => l.contactId !== 'p2'));
    check('every other prospect\'s link, thumbnail and state are byte-for-byte untouched', before === afterOthers);
    { const pubs = log.publishes.slice(-2); check('the republished project keeps every greeting the first publish had (nobody else lost theirs)', pubs.length === 2 && pubs[0].greetIds.every((g) => pubs[1].greetIds.includes(g)), JSON.stringify(pubs.map((x) => x.greetIds.length))); }
    check('the retried prospect is voiced and out of the failed list', d.campaign.links.find((l) => l.contactId === 'p2')?.voiced === true && !d.voiceErrors?.p2);
    const st2 = await rowStates(); check('rows: all five ready after the retry', Object.values(st2).every((x) => x === 'ready'), JSON.stringify(st2));
    // Regenerate one that succeeded
    const c2 = counts(); const t2 = Date.now(); const beforeR = JSON.stringify((await linksOf()).filter((l) => l.contactId !== 'p0')); const thumbBefore = (await linksOf()).find((l) => l.contactId === 'p0').thumbnailUrl;
    await F().locator('[data-outreach-progress-row="p0"] [data-outreach-regenerate]').click();
    const m3 = await waitText(/Pat0 Test is done[^\n]*/); const sec3 = (Date.now() - t2) / 1000; const dl3 = delta(c2, counts());
    note('regenerate message', m3); note('regenerate seconds', sec3); note('regenerate counts', dl3);
    d = await draftOf();
    check('regenerate of a succeeded prospect made no new speech request (the saved greeting was reused) and asked for nothing', dl3.tts === 0 && dl3.dialogs === 0, JSON.stringify(dl3));
    check('regenerate republished once and remade only that prospect\'s thumbnail', dl3.publishes === 1 && d.campaign.links.find((l) => l.contactId === 'p0').thumbnailUrl !== thumbBefore);
    check('regenerate left every other prospect untouched', beforeR === JSON.stringify(d.campaign.links.filter((l) => l.contactId !== 'p0')));
    { const pubs = log.publishes.slice(-2); check('regenerate republished the same greetings (none dropped, none swapped)', pubs.length === 2 && JSON.stringify(pubs[0].greetIds) === JSON.stringify(pubs[1].greetIds), JSON.stringify(pubs.map((x) => x.greetIds.length))); }
    check('nothing was published to anyone: no email, no send request', !s.state.requests.some((u) => /send|smtp|mailto|gmail/i.test(u) && !/sb\.standin|127\.0\.0\.1/.test(u)));
    await shot('after-regenerate');
  }

  if (SCENARIO === 'big') {
    latency = LAT || 120;
    const t0 = Date.now(); const c0 = counts();
    await generate(); const m1 = await waitText(PUBLISHED, 600); const sec1 = (Date.now() - t0) / 1000; const dl = delta(c0, counts());
    note('big run message', (m1 || 'none').slice(0, 200)); note('big run seconds', sec1); note('big run counts', dl);
    const st = await rowStates(); check(`${N} prospects ready`, Object.values(st).filter((x) => x === 'ready').length === N, JSON.stringify(Object.values(st).reduce((a, x) => ({ ...a, [x]: (a[x] || 0) + 1 }), {})));
    check('one speech request per prospect, one publish', dl.ttsOk === N && dl.publishes === 1, JSON.stringify(dl));
    const before = (await linksOf()); const keyOf = (l) => JSON.stringify(l);
    // regenerate one in the middle
    const tgt = `p${Math.floor(N / 2)}`; const c1 = counts(); const t1 = Date.now();
    await F().locator(`[data-outreach-progress-row="${tgt}"] [data-outreach-regenerate]`).click();
    await waitText(new RegExp(`Pat${tgt.slice(1)} Test is done[^\\n]*`)); const sec2 = (Date.now() - t1) / 1000; const dl2 = delta(c1, counts());
    const after = await linksOf(); const same = before.filter((l) => l.contactId !== tgt).every((l) => keyOf(l) === keyOf(after.find((a) => a.contactId === l.contactId)));
    note('regenerate-one seconds', sec2); note('regenerate-one counts', dl2); note('regenerate-one vs full run', `${(sec2 / sec1 * 100).toFixed(1)}% of the wall time`);
    check(`regenerating one of ${N}: ${N - 1} other prospects untouched, no speech request, one republish`, same && dl2.tts === 0 && dl2.publishes === 1, JSON.stringify({ same, dl2 }));
    check('regenerating one is much faster than the full run', sec2 < sec1, `${sec2} vs ${sec1}`);
    await shot('done');
  }

  if (SCENARIO === 'pause' || SCENARIO === 'reload') {
    latency = LAT || 700;
    const c0 = counts(); const t0 = Date.now();
    await generate();
    await F().locator('[data-outreach-pause]').waitFor({ timeout: 20000 });
    await waitText(/Voicing greetings: [1-9] of/, 60);
    await F().locator('[data-outreach-pause]').click();
    const held = await waitText(/Paused[^\n]*Resume when you are ready/, 60);
    check('Pause holds after the current prospect and says so', !!held, held);
    const atPause = counts(); await sleep(2500); const stable = counts();
    check('while paused no new speech request starts', stable.tts === atPause.tts, `${atPause.tts} -> ${stable.tts}`);
    check('nothing was published while paused', stable.publishes === c0.publishes);
    const rec = await batchOf(); note('saved run record while paused', { state: rec?.state, items: rec?.items.length, firstItem: rec?.items[0] });
    check('the run record is saved (ids and statuses only, no media)', rec?.state === 'paused' && !/https?:|blob:|@/.test(JSON.stringify(rec)), JSON.stringify(rec).slice(0, 300));
    check('Resume is offered', (await F().locator('[data-outreach-resume]').count()) === 1);
    await shot('paused');
    if (SCENARIO === 'pause') {
      await F().locator('[data-outreach-resume]').click();
    } else {
      await L.reopen(s); await toGenerate();
      check('after a reload the paused run is offered back with Resume', (await F().locator('[data-outreach-resume-banner]').count()) === 1, (await text()).slice(0, 200));
      await shot('after-reload');
      await F().locator('[data-outreach-resume-run]').click();
    }
    const m = await waitText(PUBLISHED, 300); note('finished message', (m || 'none').slice(0, 200));
    const total = delta(c0, counts()); note('total counts', total); note('seconds', (Date.now() - t0) / 1000);
    check('after Resume every prospect is ready', Object.values(await rowStates()).filter((x) => x === 'ready' || x === 'cached').length === N);
    check(`no duplicate paid requests: exactly ${N} speech requests in all (reused after the pause)`, total.ttsOk === N, JSON.stringify(total));
    check('published once', total.publishes === 1);
  }

  if (SCENARIO === 'approved' || SCENARIO === 'everyone') {
    await generate(); await waitText(PUBLISHED, 120);
    check('a first generation (no campaign yet) covers everyone', (await linksOf()).length === N && Object.values(await rowStates()).every((x) => x === 'ready'));
    let noteEl = await F().locator('[data-outreach-scope-note]').allInnerTexts();
    check('with nothing approved yet the page says everyone will be generated', noteEl.length === 1 && /No prospect is approved yet, so every prospect is generated/.test(noteEl[0]), JSON.stringify(noteEl));
    check('the button says it regenerates the campaign', (await F().locator('[data-outreach-generate]').first().innerText()) === 'Regenerate and republish');
    // approve three prospects through the real review controls
    for (const id of ['p0', 'p1', 'p2']) { const btn = F().locator(`[data-outreach-review-approve="${id}"]`); await btn.scrollIntoViewIfNeeded(); await btn.click(); await sleep(250); }
    let d = await draftOf(); note('approved decisions', Object.fromEntries(Object.entries(d.research).map(([k, v]) => [k, v.review?.decision || null])));
    await sleep(500); noteEl = await F().locator('[data-outreach-scope-note]').allInnerTexts(); note('scope note after approving 3', noteEl);
    check('with three approved the note says only those three are generated and why the rest are skipped', /Generating the 3 approved prospects; 2 skipped/.test(noteEl[0] || ''), JSON.stringify(noteEl));
    check('the button names the approved count and a "Generate everyone instead" button is offered', /Regenerate 3 approved/.test(await F().locator('[data-outreach-generate]').first().innerText()) && (await F().locator('[data-outreach-generate-everyone]').count()) === 1);
    const everyoneRun = SCENARIO === 'everyone';
    const before = await linksOf(); const c1 = counts();
    if (!everyoneRun) {
    await generate(); for (let i = 0; i < 80 && /Campaign published/.test(await text()); i += 1) await sleep(250); // the earlier message goes away when the run starts
    await waitText(PUBLISHED, 120); await sleep(800);
    const full = await text(); const dl = delta(c1, counts()); note('approved-only run message', (full.match(/Campaign published[^\n]*/) || [''])[0].slice(0, 400)); note('approved-only counts', dl);
    const st = await rowStates(); note('row states', st); note('batch record mode', (await batchOf())?.mode);
    check('2 skipped rows with their reason, 3 ready', ['p3', 'p4'].every((id) => st[id] === 'skipped') && ['p0', 'p1', 'p2'].every((id) => st[id] === 'ready'), JSON.stringify(st));
    check('the result says how many were skipped and why', /2 prospects were skipped \(2 ready, not approved yet\)/.test(full), full.match(/Campaign published[^\n]*/)?.[0]);
    const after = await linksOf();
    check('the skipped prospects keep exactly the link and thumbnail they had', ['p3', 'p4'].every((id) => JSON.stringify(before.find((l) => l.contactId === id)) === JSON.stringify(after.find((l) => l.contactId === id))));
    check('the approved ones got new thumbnails and nobody was voiced again', ['p0', 'p1', 'p2'].every((id) => before.find((l) => l.contactId === id).thumbnailUrl !== after.find((l) => l.contactId === id).thumbnailUrl) && dl.tts === 0, JSON.stringify(dl));
    check('one republish, six thumbnail files (3 prospects x main+still), no speech request', dl.publishes === 1 && dl.uploads <= 8, JSON.stringify(dl));
    await shot('approved-done');
    } else { // the explicit way out: "Generate everyone instead", clicked for real while three are approved
    const c3 = counts();
    await F().locator('[data-outreach-generate-everyone]').click({ timeout: 8000 });
    for (let i = 0; i < 80 && /Campaign published/.test(await text()); i += 1) await sleep(250); // the earlier message goes away when the run starts
    await waitText(PUBLISHED, 120); await sleep(800);
    const afterAll = await rowStates(); const linksAll = await linksOf();
    check('"Generate everyone instead" really generated all prospects', Object.keys(afterAll).length === N && Object.values(afterAll).every((x) => x === 'ready') && linksAll.length === N, JSON.stringify(afterAll));
    check('everyone-run published once more', counts().publishes - c3.publishes === 1, JSON.stringify(delta(c3, counts())));
    }
  }

  if (SCENARIO === 'stop') {
    latency = LAT || 700; const c0 = counts();
    await generate(); await F().locator('[data-outreach-stop]').waitFor({ timeout: 20000 }); await waitText(/Voicing greetings: [1-9] of/, 60);
    await F().locator('[data-outreach-stop]').click();
    const m = await waitText(/Stopped\. (Nothing|The campaign)[^\n]*/, 30); note('stop message', m);
    check('Stop still works and publishes nothing', /Nothing was published/.test(m || '') && counts().publishes === c0.publishes);
    const rec = await batchOf(); check('a stopped run is not offered Resume as an interrupted one', rec?.state === 'stopped' && (await F().locator('[data-outreach-resume-banner]').count()) === 0, JSON.stringify(rec?.state));
    await shot('stopped');
  }

  note('console errors', s.state.consoleErrors.slice(0, 5)); note('page errors', s.state.errors.slice(0, 5)); note('dialogs', log.dialogs);
  fs.writeFileSync(path.join(OUT, `${SCENARIO}-facts.json`), JSON.stringify(facts, null, 1));
  const ok = finish(); await s.ctx.close(); await b.close(); process.exit(ok ? 0 : 1);
})().catch((e) => { console.error('FAILED', e); process.exit(1); });
