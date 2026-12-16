// Real-Chromium verification of the interactive video runtime on the PUBLISHED page (/p/<id>), plus save -> reload in the editor.
//   VP-062 interactive transcript (click-to-seek, active line follows playback, WebVTT <track>)
//   VP-064 questions (pause, answer recorded as a lead + analytics event, consent, choices)
//   VP-065 branching (source switch, replay, start over, loops, analytics once per choice)
//   VP-066 playlist (next / previous / Up next)
//   cue re-arm and disarm on seek, replay resets, desktop (1500) and phone (390)
//   VP-057..061 cue config survives editor save -> reload -> published page
//
//   CLIP_DIR=<dir with intro.webm buyer.webm seller.webm> E2E_OUT=<dir> BASE=http://localhost:3503 SB=http://127.0.0.1:54603 node features-interactive-verify.cjs
//   (ONLY=question,branch,playlist,transcript,cues,replay,persist runs a subset)
// Needs the dev server and the stand-in Supabase (see run.sh; the stand-in port is FAKE_PORT, default 54399).
// STAND-INS (also written into the results file): Supabase is the in-memory REST server (not Postgres); Clerk is signed out (dummy keys), so the OWNER
// routes (/api/landing-pages/<id> read and save) are answered inside the browser (the save keeps the exact body the real editor sent, and the published page
// is read back from the stand-in database by the REAL public route); the three clips are real tiny WebM files served from https://cdn.test by Playwright.
// Chromium only; "phone" is a 390 px viewport, not a real phone or Safari.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const L = require('./scenarios-lib.cjs');
const CLIP_DIR = process.env.CLIP_DIR; const ONLY = (process.env.ONLY || '').split(',').filter(Boolean);
if (!CLIP_DIR || !['intro', 'buyer', 'seller'].every((n) => fs.existsSync(path.join(CLIP_DIR, `${n}.webm`)))) { console.error('Set CLIP_DIR to a folder with intro.webm, buyer.webm and seller.webm'); process.exit(2); }
const CLIPS = Object.fromEntries(['intro', 'buyer', 'seller'].map((n) => [n, fs.readFileSync(path.join(CLIP_DIR, `${n}.webm`))]));
const R = L.recorder('interactive-verify', 'Interactive video runtime verification (questions, branching, playlist, transcript, cues, replay, editor round trip)',
  ['Supabase REST (stand-in server, in memory, not Postgres)', 'Clerk signed out (dummy keys)', 'owner API routes answered in the browser for the editor round trip', 'three real tiny WebM clips served from https://cdn.test by Playwright (Range supported)', 'Chromium only; phone = 390 px viewport']);
const J = JSON.stringify; const wait = L.wait;
// Every check carries the VP ids it proves (read from the "VP-nnn" words at the start of its name, else `fallbackVp`), as the browser report expects.
let fallbackVp = [];
function check(name, ok, detail = '', tag = '', vp = null) {
  const ids = vp || ((/^((?:VP-\d+[ ,]*)+)/.exec(name) || [])[1] || '').match(/VP-\d+/g) || fallbackVp;
  R.checks.push({ scenario: R.checks.scenario || 'interactive-verify', vp: ids, name, tag, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 600) });
  console.log(`${ok ? 'PASS' : 'FAIL'}  [${ids.join(',')}${tag ? ' ' + tag : ''}] ${name}${!ok && detail ? '  -> ' + String(detail).slice(0, 300) : ''}`);
}
const run = (n) => !ONLY.length || ONLY.includes(n);
const SIZES = [['desktop', [1500, 1000]], ['phone', [390, 844]]];
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'Interactive verification', subhead: 'Watch the video.', bullets: [], buttons: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', viewerStart: 0, viewerEnd: 0, viewerPosterAt: 0, viewerSubtitles: '', viewerOverlay: '', viewerCtaAt: 0, viewerCtaLabel: '', viewerCtaUrl: '', viewerCues: '', viewerBranching: '', viewerPlaylist: '', viewerExtras: 'no', showForm: 'no', formTitle: 'Talk to us', formSubtitle: '', formFields: [{ key: 'name', label: 'Your Name', type: 'text', required: true }, { key: 'email', label: 'Your Email', type: 'email', required: true }], submitLabel: 'Send', privacy: '' };
const ROOT = { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } };
let uid = 0;
const heroOf = (props) => ({ type: 'Hero', props: { id: `hero-v${++uid}`, ...HERO, ...props } });
const puckOf = (props) => ({ content: [heroOf(props)], root: ROOT, zones: {} });
const U = (n) => `https://cdn.test/${n}.webm`;
const link = (v) => ({ kind: 'link', value: v });

// ------------------------------------------------------------------------------------------------ pages
const VTT = 'WEBVTT\n\n00:00:00.500 --> 00:00:02.000\nFirst line\n\n00:00:02.500 --> 00:00:04.000\nSecond line\n\n00:00:04.500 --> 00:00:06.000\nThird line\n\n00:00:06.500 --> 00:00:07.800\nFourth line';
const SUBS = 'WEBVTT\n\n00:00:01.000 --> 00:00:03.000\nCaption alpha\n\n00:00:03.500 --> 00:00:05.000\nCaption beta\n';
const BRANCH = { start: 'intro', nodes: [
  { id: 'intro', title: 'Intro', url: U('intro'), choices: [{ label: 'Right answer', to: 'buyer' }, { label: 'Wrong answer', to: 'seller' }] },
  { id: 'buyer', title: 'Buyer', url: U('buyer'), choices: [{ label: 'Start over', to: 'intro', restart: true }] },
  { id: 'seller', title: 'Seller', url: U('seller'), choices: [] }] };
const QUESTION_CUES = [
  { id: 'q1', type: 'question', start: 1.5, end: 4.5, label: 'Which describes you?', choices: ['Buyer (right)', 'Seller (wrong)'], consent: 'I agree to be contacted' },
  { id: 'q2', type: 'question', start: 5, label: 'Anything else?' },
  { id: 'cuePlain', type: 'cta', start: 0.5, end: 1.2, label: 'Early button', action: link('https://example.com/early') },
];
const PAGES = {
  ivQuestion001: puckOf({ viewerCues: J(QUESTION_CUES) }),
  ivBranch00001: puckOf({ viewerBranching: J(BRANCH) }),
  ivBranchLoop1: puckOf({ viewerBranching: J({ start: 'a', nodes: [{ id: 'a', title: 'A', url: U('intro'), choices: [{ label: 'Go B', to: 'b' }] }, { id: 'b', title: 'B', url: U('buyer'), choices: [{ label: 'Back to A', to: 'a' }] }] }) }),
  ivPlaylist001: puckOf({ viewerPlaylist: J([{ title: 'Welcome', url: U('intro') }, { title: 'Features', url: U('buyer') }, { title: 'Pricing', url: U('seller') }]) }),
  ivTranscript1: puckOf({ viewerTranscript: VTT, viewerTranscriptShow: 'yes' }),
  ivTrack000001: puckOf({ viewerSubtitles: 'https://inter-subs.supabase.co/storage/v1/c.vtt', viewerTranscriptShow: 'yes' }),
  ivRearm000001: puckOf({ viewerCues: J([
    { id: 'ctaA', type: 'cta', start: 2, end: 4, label: 'Window button', action: link('https://example.com/a') },
    { id: 'ctaB', type: 'cta', start: 5.5, label: 'Late button', action: link('https://example.com/b') },
    { id: 'hs1', type: 'hotspot', start: 2, end: 4, x: 0.3, y: 0.4, label: 'Hotspot one', action: link('https://example.com/h') },
    { id: 'ch1', type: 'chapter', start: 0, label: 'Start' }]) }),
  ivReplay00001: puckOf({ viewerCues: J([
    { id: 'f1', type: 'form', start: 3, label: 'Get the guide' },
    { id: 'ctaR', type: 'cta', start: 1, end: 2.5, label: 'Replay button', action: link('https://example.com/r') },
    { id: 'end1', type: 'end', start: 0, label: 'Thanks for watching' }]) }),
  ivBadAnswer01: puckOf({ viewerCues: J([{ id: 'qb', type: 'question', start: 1, label: 'Pick one', choices: ['One', 'Two'] }]) }),
};

// ------------------------------------------------------------------------------------------------ browser helpers
async function mk(b, [tag, size]) {
  const ctx = await L.context(b, { size });
  await ctx.route('https://cdn.test/**', (r) => {   // honours Range requests, otherwise the clip is not seekable
    const name = (/\/(\w+)\.webm/.exec(r.request().url()) || [])[1]; const bytes = CLIPS[name] || CLIPS.intro; const n = bytes.length;
    if (ctx.hits) ctx.hits.push(name);
    const rg = /bytes=(\d*)-(\d*)/.exec(r.request().headers().range || '');
    if (!rg) return r.fulfill({ status: 200, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-length': String(n) }, body: bytes });
    const a = rg[1] === '' ? Math.max(0, n - Number(rg[2])) : Number(rg[1]); const z = rg[1] === '' || rg[2] === '' ? n - 1 : Math.min(Number(rg[2]), n - 1);
    return r.fulfill({ status: 206, contentType: 'video/webm', headers: { 'accept-ranges': 'bytes', 'content-range': `bytes ${a}-${z}/${n}`, 'content-length': String(z - a + 1) }, body: bytes.subarray(a, z + 1) });
  });
  await ctx.route('https://inter-subs.supabase.co/**', (r) => r.fulfill({ status: 200, contentType: 'text/vtt', headers: { 'access-control-allow-origin': '*' }, body: SUBS }));
  await ctx.route('https://example.com/**', (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>stub</title>' }));
  const p = await L.newPage(ctx); p.tag = tag; p.posts = [];
  await ctx.route('**/api/landing-pages/*/lead', async (r) => { if (r.request().method() === 'POST') { try { p.posts.push(JSON.parse(r.request().postData() || '{}')); } catch { /* ignore */ } } return r.continue(); });
  return p;
}
async function openVideo(p, id) {
  await L.openPublic(p, id, '', { video: true });
  await p.waitForFunction(() => document.querySelector('video').readyState >= 1, null, { timeout: 30000 }).catch(() => {});
  await p.waitForFunction(() => Object.keys(document.querySelector('video')).some((k) => k.startsWith('__reactProps')), null, { timeout: 60000 });
}
const logSeeks = (p) => p.evaluate(() => { window.__seeks = []; document.querySelector('video').addEventListener('seeking', (e) => window.__seeks.push(Math.round(e.target.currentTime * 10) / 10)); });
const lastSeek = (p) => p.evaluate(() => window.__seeks.at(-1));
const vs = (p) => p.evaluate(() => { const v = document.querySelector('video'); return { t: v.currentTime, paused: v.paused, ended: v.ended, src: v.currentSrc, dur: v.duration }; });
const startPlay = async (p) => { await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; return v.play(); }); await p.waitForFunction(() => document.querySelector('video').currentTime > 0.2, null, { timeout: 15000 }); };
const seekTo = async (p, t) => { await p.evaluate((x) => { document.querySelector('video').currentTime = x; }, t); await p.waitForFunction((x) => Math.abs(document.querySelector('video').currentTime - x) < 0.4, t, { timeout: 8000 }); await p.waitForTimeout(600); };
const toEnd = async (p) => { await p.evaluate(() => { const v = document.querySelector('video'); v.muted = true; v.currentTime = Math.max(0, v.duration - 0.4); return v.play(); }); await waitFor(async () => (await p.locator('.pk-endscreen').count()) > 0, 9000); };
const waitFor = async (fn, ms = 6000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (await fn()) return true; await wait(150); } return false; };
const seen = {};   // rows that existed when this page was opened (desktop and phone runs share the stand-in database)
const mark = async (id) => { const s = await L.state(); seen[id] = { i: s.interactions.filter((r) => r.page_id === id).length, l: s.leads.filter((l) => l.page_id === id).length }; };
const interactions = async (id) => (await L.state()).interactions.filter((r) => r.page_id === id).slice(seen[id]?.i || 0);
const leadsOf = async (id) => (await L.state()).leads.filter((l) => l.page_id === id).slice(seen[id]?.l || 0);
const overflow = (p) => p.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
const inView = (p, sel) => p.locator(sel).first().evaluate((el) => { const r = el.getBoundingClientRect(); return r.left >= -1 && r.right <= window.innerWidth + 1 && r.width > 0; });
const finish = async (p, what) => { check(`${what}: no horizontal overflow`, (await overflow(p)) <= 0, String(await overflow(p)), p.tag); check(`${what}: no page errors`, p.errs.length === 0, p.errs.join(' | '), p.tag); };
const stamp = Date.now().toString(36);

// ------------------------------------------------------------------------------------------------ question
async function scenarioQuestion(b, size) {
  fallbackVp = ['VP-064'];
  const id = 'ivQuestion001'; await mark(id); const p = await mk(b, size); await openVideo(p, id); const q = p.locator('.pk-question');
  check('VP-064 a question is not shown before the video starts or before its time', (await q.count()) === 0, '', p.tag);
  await startPlay(p);
  check('VP-064 the early button (0.5-1.2 s) shows first, the question does not yet', await waitFor(async () => (await p.locator('a.pk-cuebox-cta', { hasText: 'Early button' }).count()) === 1, 3000) && (await q.count()) === 0, '', p.tag);
  const shown = await waitFor(async () => (await q.count()) === 1, 6000);
  check('VP-064 the question appears at its time as a labelled group with answer buttons and a consent box', shown && (await q.getAttribute('aria-label')) === 'Which describes you?' && (await q.locator('input[type=radio]').count()) === 2 && (await q.locator('input[type=checkbox]').count()) === 1, '', p.tag);
  await p.waitForTimeout(900);
  const s = await vs(p);
  check('VP-064 the video PAUSES while the question is open (it stays at the question time)', s.paused && s.t >= 1.3 && s.t < 3, J(s), p.tag);
  if (p.tag === 'phone') check('VP-064 phone: the question box sits under the picture, inside the screen, controls reachable', await inView(p, '.pk-question') && await inView(p, '.pk-question button[type=submit]'), '', p.tag);
  await p.screenshot({ path: path.join(L.OUT, `verify-question-${p.tag}.png`) }).catch(() => {});
  // sending with nothing chosen, then choosing but not ticking consent: nothing is sent
  await q.locator('button[type=submit]').click(); await p.waitForTimeout(400);
  check('VP-064 sending with no answer is refused with a message and nothing is posted', /Choose or type an answer/.test(await q.locator('[role=status]').innerText()) && p.posts.length === 0, J(p.posts), p.tag);
  await q.locator('label', { hasText: 'Buyer (right)' }).click(); await q.locator('button[type=submit]').click(); await p.waitForTimeout(400);
  check('VP-064 an answer without the required consent is refused and nothing is posted', /tick the box/i.test(await q.locator('[role=status]').innerText()) && p.posts.length === 0, J(p.posts), p.tag);
  await q.locator('label', { hasText: 'I agree to be contacted' }).click(); await q.locator('button[type=submit]').click();
  await waitFor(async () => p.posts.length > 0, 20000); await waitFor(async () => /Thanks, your answer was sent/.test(await q.locator('[role=status]').innerText().catch(() => '')), 30000);
  const post = p.posts[0] || {};
  check('VP-064 the right-path answer is posted once to the lead route with the question, answer and consent', p.posts.length === 1 && post.kind === 'lead-generator' && JSON.stringify(post.fields || post).includes('Buyer (right)') && JSON.stringify(post).includes('Yes') && /^[a-f0-9]{24}$/.test(post.submissionId || ''), J(p.posts), p.tag);
  const sentInfo = await q.first().evaluate((el) => ({ label: el.getAttribute('aria-label'), t: document.querySelector('video').currentTime, status: el.querySelector('[role=status]')?.textContent, btn: el.querySelector('button[type=submit]')?.textContent, dis: el.querySelector('button[type=submit]')?.disabled })).catch((e) => ({ err: String(e).slice(0, 80) }));
  check('VP-064 the box then says it was sent and the button reads Sent (disabled)', /Thanks, your answer was sent/.test(sentInfo.status || '') && sentInfo.btn === 'Sent' && sentInfo.dis === true, J(sentInfo), p.tag);
  const lead = (await waitFor(async () => (await leadsOf(id)).length > 0, 15000)) ? (await leadsOf(id))[0] : null;
  check('VP-064 the stand-in database holds the lead: answer under the question text, Consent Yes, a "Video question" message', !!lead && lead.data['Which describes you'] === 'Buyer (right)' && lead.data.Consent === 'Yes' && /Video question: Which describes you\?/.test(lead.data.message || ''), J(lead && lead.data), p.tag);
  check('VP-064 the video resumes after the answer is sent', await waitFor(async () => !(await vs(p)).paused, 4000), J(await vs(p)), p.tag);
  // analytics: answer event, ids only
  await p.waitForTimeout(4500);
  let rows = await interactions(id);
  const ans = rows.filter((r) => r.kind === 'cue_click' && /^answer-q1/.test(r.detail?.componentId || ''));
  check('VP-064 an "answer" analytics event (cue_click answer-q1) is recorded once, without the answer text', ans.length === 1 && !JSON.stringify(rows).includes('Buyer (right)'), J(ans), p.tag);
  check('VP-064 analytics: each question or cue is counted as shown once per visit (cue_shown for q1, cuePlain)', ['cue-q1', 'cue-cuePlain'].every((c) => rows.filter((r) => r.kind === 'cue_shown' && r.detail?.componentId === c).length === 1), J(rows.filter((r) => r.kind === 'cue_shown').map((r) => r.detail?.componentId)), p.tag);
  // the box leaves at its end time (4.5), q2 (text) arrives at 5 and pauses too
  await waitFor(async () => (await p.locator('.pk-question[aria-label="Anything else?"]').count()) === 1, 9000);
  await p.waitForTimeout(700);
  const s2 = await vs(p);
  check('VP-064 the next question (typed answer) replaces it at its time and pauses the video again', (await q.count()) === 1 && s2.paused && s2.t >= 4.8 && s2.t < 7, J(s2), p.tag);
  const before = p.posts.length;
  await q.locator('input[type=text]').fill('Installation please'); await q.locator('button[type=submit]').click(); await waitFor(async () => p.posts.length > before, 20000);
  const l2 = (await waitFor(async () => (await leadsOf(id)).length > 1, 15000)) ? (await leadsOf(id)).find((l) => l.data['Anything else']) : null;
  check('VP-064 a typed answer is saved as a second lead under its question text', !!l2 && l2.data['Anything else'] === 'Installation please' && !l2.data.Consent, J(l2 && l2.data), p.tag);
  // wrong path: seek back, pick the other choice
  await seekTo(p, 2); await q.first().waitFor({ timeout: 5000 });
  check('VP-064 seeking back to the question time re-arms it: it is shown again, unanswered', (await p.locator('.pk-question[aria-label="Which describes you?"]').count()) === 1 && (await p.locator('.pk-question input[type=radio]:checked').count()) === 0, '', p.tag);
  await p.waitForTimeout(500);
  const s3 = await vs(p);
  check('VP-064 re-arming the question pauses the video again', s3.paused, J(s3), p.tag);
  const nPosts = p.posts.length;
  await q.locator('label', { hasText: 'Seller (wrong)' }).click(); await q.locator('label', { hasText: 'I agree to be contacted' }).click(); await q.locator('button[type=submit]').click(); await waitFor(async () => p.posts.length > nPosts, 20000);
  const wrong = (await waitFor(async () => (await leadsOf(id)).some((l) => l.data['Which describes you'] === 'Seller (wrong)'), 15000));
  check('VP-064 the wrong-path answer is a separate lead (answer text distinguishes right from wrong; no scoring in the runtime)', wrong && p.posts.at(-1).submissionId !== p.posts[0].submissionId, J(p.posts.map((x) => x.submissionId)), p.tag);
  // seeking before the question: disarmed
  await seekTo(p, 0.2);
  check('VP-064 seeking back before the question time removes it again (disarmed)', (await p.locator('.pk-question').count()) === 0, '', p.tag);
  await finish(p, 'question page'); await p.context().close();
  // a bad answer value cannot be sent (answer must be one of the choices) is covered by unit tests; here: the question with choices and no consent just needs a choice
  const p2 = await mk(b, size); await openVideo(p2, 'ivBadAnswer01'); await startPlay(p2);
  await waitFor(async () => (await p2.locator('.pk-question').count()) === 1, 6000);
  await p2.locator('.pk-question button[type=submit]').click(); await p2.waitForTimeout(400);
  check('VP-064 a choice question without a choice posts nothing', p2.posts.length === 0, J(p2.posts), p2.tag);
  await p2.locator('.pk-question label', { hasText: 'Two' }).click(); await p2.locator('.pk-question button[type=submit]').click(); await waitFor(async () => p2.posts.length === 1, 6000);
  check('VP-064 a choice question without a consent box sends on one choice', p2.posts.length === 1 && !JSON.stringify(p2.posts[0]).includes('Consent'), J(p2.posts), p2.tag);
  await p2.context().close();
}

// ------------------------------------------------------------------------------------------------ branching
async function scenarioBranch(b, size) {
  fallbackVp = ['VP-065'];
  const id = 'ivBranch00001'; await mark(id); const p = await mk(b, size); await openVideo(p, id);
  const completeBefore = (await L.state()).events.filter((e) => e.p_kind === 'complete' && e.p_page_id === id).length;
  check('VP-065 the first clip plays first', /\/intro\.webm$/.test((await vs(p)).src), (await vs(p)).src, p.tag);
  await startPlay(p); await seekTo(p, 3);
  check('VP-065 a native seek inside a clip keeps the same clip and shows no choices yet', /\/intro\.webm$/.test((await vs(p)).src) && (await p.locator('.pk-endscreen').count()) === 0, '', p.tag);
  await toEnd(p);
  let btn = await p.locator('.pk-endscreen button').allInnerTexts();
  check('VP-065 at the end of the clip the choices and Watch again are offered', ['Right answer', 'Wrong answer', 'Watch again'].every((t) => btn.includes(t)), btn.join('|'), p.tag);
  if (p.tag === 'phone') check('VP-065 phone: the choice buttons fit the screen', await inView(p, '.pk-endscreen') && (await overflow(p)) <= 0, '', p.tag);
  await p.screenshot({ path: path.join(L.OUT, `verify-branch-choices-${p.tag}.png`) }).catch(() => {});
  // replay on a clip that still has choices replays that clip (not a restart of the path)
  await p.locator('.pk-endscreen button', { hasText: 'Watch again' }).click(); await p.waitForTimeout(1200);
  let s = await vs(p);
  check('VP-065 Watch again on a clip with choices replays the same clip from 0 and hides the choices', /\/intro\.webm$/.test(s.src) && s.t < 1.5 && !s.paused && (await p.locator('.pk-endscreen').count()) === 0, J(s), p.tag);
  await toEnd(p);
  await p.locator('.pk-endscreen button', { hasText: 'Right answer' }).click(); await p.waitForTimeout(1500);
  s = await vs(p);
  check('VP-065 choosing the right answer switches the source to the buyer clip and plays it', /\/buyer\.webm$/.test(s.src) && !s.paused && (await p.locator('.pk-endscreen').count()) === 0, J(s), p.tag);
  await toEnd(p);
  btn = await p.locator('.pk-endscreen button').allInnerTexts();
  check('VP-065 the buyer clip offers only Start over and Watch again', btn.includes('Start over') && !btn.includes('Right answer') && !btn.includes('Wrong answer'), btn.join('|'), p.tag);
  await p.locator('.pk-endscreen button', { hasText: 'Start over' }).click(); await p.waitForTimeout(1500);
  s = await vs(p);
  check('VP-065 Start over (the "back" path) returns to the first clip and plays it', /\/intro\.webm$/.test(s.src) && !s.paused && (await p.locator('.pk-endscreen').count()) === 0, J(s), p.tag);
  await toEnd(p); await p.locator('.pk-endscreen button', { hasText: 'Wrong answer' }).click(); await p.waitForTimeout(1500);
  s = await vs(p);
  check('VP-065 the loop (intro, buyer, start over, intro) can be walked again and the wrong answer switches to the seller clip', /\/seller\.webm$/.test(s.src) && !s.paused, J(s), p.tag);
  await toEnd(p);
  btn = await p.locator('.pk-endscreen button').allInnerTexts();
  check('VP-065 the final clip has no choices, only Watch again', btn.join('|') === 'Watch again', btn.join('|'), p.tag);
  await p.locator('.pk-endscreen button', { hasText: 'Watch again' }).click(); await p.waitForTimeout(1500);
  s = await vs(p);
  check('VP-065 Watch again on the final clip restarts the whole path from the first clip', /\/intro\.webm$/.test(s.src) && !s.paused && (await p.locator('.pk-endscreen').count()) === 0, J(s), p.tag);
  await p.waitForTimeout(4500);
  const rows = await interactions(id);
  const seek = (cid) => rows.filter((r) => r.kind === 'seek' && r.detail?.clipId === cid).length;
  check('VP-065 branch analytics: one event per choice (buyer 1, seller 1, intro 1 from Start over), none duplicated', seek('buyer') === 1 && seek('seller') === 1 && seek('intro') === 1, J({ buyer: seek('buyer'), seller: seek('seller'), intro: seek('intro') }), p.tag);
  const complete = (await L.state()).events.filter((e) => e.p_kind === 'complete' && e.p_page_id === id).length - completeBefore;
  check('VP-065 completion is recorded once, on the final clip only', complete === 1, String(complete), p.tag);
  await finish(p, 'branching page'); await p.context().close();
  const p2 = await mk(b, size); await openVideo(p2, 'ivBranchLoop1');
  await toEnd(p2).catch(() => {});
  check('VP-065 a graph with a loop (no restart flag) is rejected: the page video plays and no choices show', /\/page\.webm$/.test((await vs(p2)).src) && (await p2.locator('.pk-endscreen button', { hasText: /Go B|Back to A/ }).count()) === 0, (await vs(p2)).src, p2.tag);
  await p2.context().close();
}

// ------------------------------------------------------------------------------------------------ playlist
async function scenarioPlaylist(b, size) {
  fallbackVp = ['VP-066'];
  const id = 'ivPlaylist001'; await mark(id); const p = await mk(b, size); p.context().hits = []; await openVideo(p, id);
  const nav = p.locator('nav[aria-label="Playlist"] button');
  check('VP-066 the playlist lists Welcome, Features, Pricing; the first is current and loaded', (await nav.allInnerTexts()).join('|') === 'Welcome|Features|Pricing' && (await nav.nth(0).getAttribute('aria-current')) === 'true' && /\/intro\.webm$/.test((await vs(p)).src), '', p.tag);
  if (p.tag === 'phone') check('VP-066 phone: the playlist fits the screen', await inView(p, 'nav[aria-label="Playlist"]') && (await overflow(p)) <= 0, '', p.tag);
  await toEnd(p);
  const upNext = p.locator('.pk-endscreen button', { hasText: 'Up next: Features' });
  check('VP-066 at the end of clip 1 the end screen offers "Up next: Features" (no timer: advancing is the viewer\'s click)', (await upNext.count()) === 1, await p.locator('.pk-endscreen').innerText(), p.tag);
  await upNext.click(); await p.waitForTimeout(1500);
  let s = await vs(p);
  check('VP-066 next: Up next loads the second clip and plays it by itself, marker moves', /\/buyer\.webm$/.test(s.src) && !s.paused && (await nav.nth(1).getAttribute('aria-current')) === 'true' && (await nav.nth(0).getAttribute('aria-current')) === null, J(s), p.tag);
  await nav.nth(0).click(); await p.waitForTimeout(1500);
  s = await vs(p);
  check('VP-066 previous: choosing the first entry goes back to clip 1 and plays it', /\/intro\.webm$/.test(s.src) && !s.paused && (await nav.nth(0).getAttribute('aria-current')) === 'true', J(s), p.tag);
  await nav.nth(2).click(); await p.waitForTimeout(1500);
  check('VP-066 jumping forward to the third clip works', /\/seller\.webm$/.test((await vs(p)).src), (await vs(p)).src, p.tag);
  await toEnd(p);
  check('VP-066 the last clip offers no "Up next", only Watch again', (await p.locator('.pk-endscreen button', { hasText: 'Up next' }).count()) === 0 && (await p.locator('.pk-endscreen button', { hasText: 'Watch again' }).count()) === 1, '', p.tag);
  await p.locator('.pk-endscreen button', { hasText: 'Watch again' }).click(); await p.waitForTimeout(1500);
  s = await vs(p);
  check('VP-066 Watch again on the last clip starts the playlist from clip 1', /\/intro\.webm$/.test(s.src) && !s.paused && (await nav.nth(0).getAttribute('aria-current')) === 'true', J(s), p.tag);
  await p.waitForTimeout(4500);
  const rows = await interactions(id);
  const seek = (cid) => rows.filter((r) => r.kind === 'seek' && /^(clip\d|buyer|seller|intro|clip)/.test(r.detail?.clipId || '') && r.detail.clipId === cid).length;
  check('VP-066 playlist analytics: one event per chosen switch (clip2 once via Up next, clip1 once via the list, clip3 once); the automatic restart at the end is not a choice and sends none', seek('clip2') === 1 && seek('clip3') === 1 && seek('clip1') === 1, J(rows.filter((r) => r.kind === 'seek').map((r) => r.detail?.clipId)), p.tag);
  await finish(p, 'playlist page'); await p.context().close();
}

// ------------------------------------------------------------------------------------------------ transcript
async function scenarioTranscript(b, size) {
  fallbackVp = ['VP-062'];
  const id = 'ivTranscript1'; await mark(id); const p = await mk(b, size); await openVideo(p, id);
  const lines = p.locator('.pk-transcript-line');
  check('VP-062 the transcript lists the 4 WebVTT lines in time order with a clock', (await lines.count()) === 4 && /0:00\s*First line/.test(await lines.nth(0).innerText()) && /0:06\s*Fourth line/.test(await lines.nth(3).innerText()), (await lines.allInnerTexts()).join('|'), p.tag);
  check('VP-062 before playing, no line is highlighted', (await p.locator('.pk-transcript-line[aria-current="true"]').count()) === 0, '', p.tag);
  if (p.tag === 'phone') check('VP-062 phone: the transcript box fits the screen', await inView(p, '.pk-transcript') && (await overflow(p)) <= 0, '', p.tag);
  // active line follows real playback (timeupdate), not a seek
  await startPlay(p);
  const cur = async () => p.locator('.pk-transcript-line[aria-current="true"] .pk-transcript-text').allInnerTexts();
  const first = await waitFor(async () => (await cur()).join() === 'First line', 5000);
  const second = await waitFor(async () => (await cur()).join() === 'Second line', 5000);
  check('VP-062 the highlighted line moves with playback (First line, then Second line) and only one is highlighted', first && second && (await p.locator('.pk-transcript-line.is-active').count()) === 1, J(await cur()), p.tag);
  await p.screenshot({ path: path.join(L.OUT, `verify-transcript-${p.tag}.png`) }).catch(() => {});
  // click to seek
  await logSeeks(p);
  await lines.nth(3).click(); await p.waitForTimeout(900);
  let s = await vs(p);
  check('VP-062 clicking the 4th line seeks to its time (6.5 s) and plays', (await lastSeek(p)) === 6.5 && (!s.paused || s.ended || s.t >= 7.5), J({ s, seeks: await p.evaluate(() => window.__seeks) }), p.tag);
  check('VP-062 the clicked line becomes the highlighted one (right after the click)', (await cur()).join() === 'Fourth line' || s.ended, J(await cur()), p.tag);
  await lines.nth(0).click(); await p.waitForTimeout(900);
  s = await vs(p);
  check('VP-062 clicking an earlier line seeks backwards (0.5 s) and the highlight moves back with it', (await lastSeek(p)) === 0.5 && (await cur()).join() === 'First line', J({ s, c: await cur(), seeks: await p.evaluate(() => window.__seeks) }), p.tag);
  // keyboard
  await lines.nth(0).focus(); await p.keyboard.press('ArrowDown'); await p.keyboard.press('ArrowDown'); await p.keyboard.press('Enter'); await p.waitForTimeout(900);
  check('VP-062 keyboard: Arrow keys move between lines and Enter seeks to the third line (4.5 s)', (await lastSeek(p)) === 4.5, J(await p.evaluate(() => window.__seeks)), p.tag);
  await p.waitForTimeout(4500);
  const rows = await interactions(id);
  check('VP-062 each transcript click sends a seek event labelled "transcript" (no text)', rows.filter((r) => r.kind === 'seek' && r.detail?.componentId === 'transcript').length === 3 && !JSON.stringify(rows).includes('Fourth line'), J(rows.filter((r) => r.kind === 'seek').map((r) => r.detail)), p.tag);
  await finish(p, 'transcript page'); await p.context().close();
  // the subtitles file: a real <track>, and the transcript built from the same file
  const p2 = await mk(b, size); await openVideo(p2, 'ivTrack000001');
  await waitFor(async () => (await p2.locator('video track').count()) === 1, 8000);
  const tr = await p2.evaluate(async () => {
    const v = document.querySelector('video'); const t = v.textTracks[0]; if (!t) return null;
    t.mode = 'showing'; await new Promise((r) => setTimeout(r, 600));
    return { kind: t.kind, mode: t.mode, label: t.label, lang: t.language, cues: t.cues ? [...t.cues].map((c) => `${c.startTime}:${c.text}`) : null, src: v.querySelector('track').getAttribute('src').slice(0, 5) };
  });
  check('VP-062 the WebVTT subtitles file becomes a real <track kind=subtitles> served from a same-origin blob with its 2 cues', !!tr && tr.kind === 'subtitles' && tr.src === 'blob:' && tr.cues && tr.cues.length === 2 && /Caption alpha/.test(tr.cues[0]), J(tr), p2.tag);
  check('VP-062 with "Clickable transcript" on and no pasted text, the transcript is built from the same file', (await p2.locator('.pk-transcript-line').count()) === 2 && /Caption beta/.test(await p2.locator('.pk-transcript-line').nth(1).innerText()), (await p2.locator('.pk-transcript-line').allInnerTexts()).join('|'), p2.tag);
  await startPlay(p2); await logSeeks(p2); await p2.locator('.pk-transcript-line').nth(1).click(); await p2.waitForTimeout(800);
  check('VP-062 clicking a transcript line built from the subtitles file seeks to its time (3.5 s)', (await lastSeek(p2)) === 3.5, J(await p2.evaluate(() => window.__seeks)), p2.tag);
  await finish(p2, 'subtitles page'); await p2.context().close();
}

// ------------------------------------------------------------------------------------------------ cues re-arm / disarm and replay reset
async function scenarioCues(b, size) {
  fallbackVp = ['VP-057'];
  await mark('ivRearm000001'); const p = await mk(b, size); await openVideo(p, 'ivRearm000001'); await startPlay(p);
  const btn = (t) => p.locator('a.pk-cuebox-cta', { hasText: t }); const hs = p.locator('button.pk-hotspot', { hasText: 'Hotspot one' });
  await seekTo(p, 0.3);
  check('VP-057 before its time the cues are not shown', (await btn('Window button').count()) === 0 && (await hs.count()) === 0, '', p.tag);
  await seekTo(p, 3);
  check('VP-057 seeking FORWARD into the window arms the button and hotspot', (await btn('Window button').count()) === 1 && (await hs.count()) === 1 && (await btn('Late button').count()) === 0, '', p.tag);
  await seekTo(p, 4.6);
  check('VP-057 seeking forward past the end time disarms them', (await btn('Window button').count()) === 0 && (await hs.count()) === 0, '', p.tag);
  await seekTo(p, 6.2);
  check('VP-057 a cue with no end time stays up once reached', (await btn('Late button').count()) === 1, '', p.tag);
  await seekTo(p, 3);
  check('VP-057 seeking BACKWARD removes the later cue and re-arms the earlier window', (await btn('Late button').count()) === 0 && (await btn('Window button').count()) === 1 && (await hs.count()) === 1, '', p.tag);
  await seekTo(p, 0.3);
  check('VP-057 seeking back before everything clears all cues', (await btn('Window button').count()) === 0 && (await btn('Late button').count()) === 0, '', p.tag);
  if (p.tag === 'phone') { await seekTo(p, 3); check('VP-057 phone: the timed button sits under the picture inside the screen', await inView(p, 'a.pk-cuebox-cta') && (await p.locator('.pk-cuebox--below').count()) === 1, '', p.tag); }
  const chapter = p.locator('nav[aria-label="Chapters"] button').first();
  await chapter.click(); await p.waitForTimeout(600);
  check('VP-061 a chapter button seeks back to its time', (await vs(p)).t < 1.2, J(await vs(p)), p.tag);
  await p.waitForTimeout(4500);
  const rows = await interactions('ivRearm000001');
  check('VP-057 analytics: re-arming a cue does not count it as shown again (cue_shown once per cue per visit)', ['cue-ctaA', 'cue-ctaB', 'cue-hs1'].every((c) => rows.filter((r) => r.kind === 'cue_shown' && r.detail?.componentId === c).length === 1), J(rows.filter((r) => r.kind === 'cue_shown').map((r) => r.detail?.componentId)), p.tag);
  await finish(p, 'cue page'); await p.context().close();
}

async function scenarioReplay(b, size) {
  fallbackVp = ['VP-063'];
  const id = 'ivReplay00001'; const p = await mk(b, size); await openVideo(p, id); await startPlay(p);
  const btn = (t) => p.locator('a.pk-cuebox-cta', { hasText: t });
  check('VP-057 the timed button shows in its window on the first run', await waitFor(async () => (await btn('Replay button').count()) === 1, 4000), '', p.tag);
  await waitFor(async () => (await p.locator('form.pk-cueform').count()) === 1, 6000); await p.waitForTimeout(500);
  const s = await vs(p);
  check('VP-060 the in-video form opens at 3 s and pauses the video', (await p.locator('form.pk-cueform').count()) === 1 && s.paused, J(s), p.tag);
  await p.locator('form.pk-cueform button', { hasText: 'Skip' }).click(); await p.waitForTimeout(500);
  check('VP-060 Skip closes the form and the video resumes', (await p.locator('form.pk-cueform').count()) === 0 && await waitFor(async () => !(await vs(p)).paused, 3000), '', p.tag);
  await toEnd(p);
  check('VP-063 the end screen shows the end cue and Watch again', /Thanks for watching/.test(await p.locator('.pk-endscreen').innerText()) && (await p.locator('.pk-endscreen button', { hasText: 'Watch again' }).count()) === 1, '', p.tag);
  await p.locator('.pk-endscreen button', { hasText: 'Watch again' }).click(); await p.waitForTimeout(1000);
  const s2 = await vs(p);
  check('VP-063 replay resets: end screen gone, playhead back near 0, playing', (await p.locator('.pk-endscreen').count()) === 0 && s2.t < 1.8 && !s2.paused && !s2.ended, J(s2), p.tag);
  check('VP-057 replay re-arms the timed button (shows again in its window)', await waitFor(async () => (await btn('Replay button').count()) === 1, 4000), '', p.tag);
  check('VP-060 replay re-arms the form: it opens again at 3 s (dismissal is cleared)', await waitFor(async () => (await p.locator('form.pk-cueform').count()) === 1, 6000), '', p.tag);
  await finish(p, 'replay page'); await p.context().close();
}

// ------------------------------------------------------------------------------------------------ editor: save -> reload -> published
const EDIT = 'ivEditPage0001'; const store = { row: null, puts: [] };
async function ownerRoutes(ctx) {
  await ctx.route(/\/api\//, async (route) => {
    const req = route.request(); const pth = new URL(req.url()).pathname;
    if (pth === '/api/assets/library') return L.json(route, { assets: [] });
    if (pth.startsWith('/api/personalization/')) return L.json(route, { leads: [], projects: [] });
    const m = pth.match(/^\/api\/landing-pages(?:\/([^/]+))?(?:\/(.+))?$/); if (!m) return L.json(route, {});
    const [, pid, sub] = m;
    if (pid === 'sync') return L.json(route, { connected: false, groups: [] });
    if (!pid) return L.json(route, { pages: [store.row] });
    if (!sub) {
      if (req.method() === 'GET') return L.json(route, { page: store.row });
      const body = JSON.parse(req.postData() || '{}'); store.puts.push(body);
      store.row = { ...store.row, ...body, config: body.config || store.row.config, updated_at: new Date(Date.now() + store.puts.length * 1000).toISOString() };
      return L.json(route, { page: store.row });
    }
    if (sub === 'leads') return L.json(route, { leads: [] });
    if (sub === 'stats') return L.json(route, { stats: { views: 0, plays: 0, completes: 0, ctaClicks: 0, leads: 0, uniqueContacts: 0, likes: 0 } });
    if (sub === 'contacts') return L.json(route, { contacts: [] });
    if (sub === 'contacts/stats') return L.json(route, { stats: [] });
    if (sub === 'form-settings') return L.json(route, { settings: {} });
    if (sub === 'heat') return L.json(route, { heat: { clicks: [], scroll: [], watch: [], contacts: [] } });
    if (sub === 'interactions') return L.json(route, { available: true, rows: [] });
    return L.json(route, {});
  });
}
const esc = (t) => t.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const field = (p, start) => p.locator('[class*="_InputWrapper_"]:visible', { hasText: new RegExp('^\\s*' + esc(start)) }).first();
async function openEditor(b, size = 'desktop') {
  const ctx = await L.context(b, { size }); await ownerRoutes(ctx); const p = await L.newPage(ctx); p.tag = size;
  p.on('dialog', (d) => d.accept());
  for (let i = 0; i < 40; i++) { try { await p.goto(`${L.BASE}/harness-e2e`, { waitUntil: 'domcontentloaded', timeout: 240000 }); break; } catch (e) { if (i === 39 || !/REFUSED|RESET/.test(String(e))) throw e; await wait(5000); } }   // the dev server may be restarting
  await p.waitForSelector('text=Interactive edit page', { timeout: 180000 }); await p.waitForTimeout(1500);
  await p.click('text=Interactive edit page'); await p.waitForSelector('text=Quality check', { timeout: 180000 });
  await p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await p.waitForTimeout(3500);
  return { ctx, p, fr: p.frameLocator('iframe#preview-frame') };
}
async function scenarioPersist(b) {
  fallbackVp = ['VP-057', 'VP-061', 'VP-064', 'VP-065'];
  const cues = [{ id: 'qE', type: 'question', start: 1.5, label: 'Editor question?', choices: ['Yes', 'No'], consent: 'I agree' }, { id: 'ctaE', type: 'cta', start: 3, end: 5, label: 'Editor button', action: link('https://example.com/e') }, { id: 'chE', type: 'chapter', start: 0, label: 'Editor chapter' }];
  const branching = J(BRANCH); const playlist = J([{ title: 'P1', url: U('intro') }, { title: 'P2', url: U('buyer') }]);
  store.row = L.pageRow(EDIT, puckOf({ headline: 'Edit me' }), { title: 'Interactive edit page', published: false, video_url: U('page'), duration: 8 });
  await L.seed({ [EDIT]: store.row });
  const e1 = await openEditor(b);
  await e1.fr.locator(`[data-puck-component]`).first().click(); await e1.p.waitForTimeout(900);
  const ta = (label) => field(e1.p, label).locator('textarea').first();
  await ta('Interactive moments').scrollIntoViewIfNeeded(); await ta('Interactive moments').fill(J(cues)); await e1.p.waitForTimeout(600);
  await ta('Choose-your-path clips').fill(branching); await e1.p.waitForTimeout(600);
  await ta('Playlist of clips').fill(playlist); await e1.p.waitForTimeout(600);
  const previewSrc = await e1.fr.locator('video').first().evaluate((v) => v.getAttribute('src') || '').catch(() => '');
  check('persist: the editor preview already plays the choose-your-path first clip, not the page video (branching wins over the playlist)', /\/intro\.webm(#.*)?$/.test(previewSrc), previewSrc, 'editor');
  await e1.p.getByRole('button', { name: 'Save', exact: true }).first().click(); await e1.p.waitForTimeout(2200);
  const hero = () => store.puts.at(-1)?.config?.puck?.content?.find((x) => x.type === 'Hero')?.props || null;
  const h = hero();
  check('persist: the saved page holds the cues, branching graph and playlist exactly as typed', !!h && JSON.stringify(JSON.parse(h.viewerCues)) === J(cues) && JSON.stringify(JSON.parse(h.viewerBranching)) === branching && JSON.stringify(JSON.parse(h.viewerPlaylist)) === playlist, J(h && { c: String(h.viewerCues).slice(0, 60), b: String(h.viewerBranching).slice(0, 40) }), 'editor');
  check('persist: no page errors while editing and saving', e1.p.errs.length === 0, e1.p.errs.join('|'), 'editor');
  await e1.ctx.close();
  const e2 = await openEditor(b);
  await e2.fr.locator(`[data-puck-component]`).first().click(); await e2.p.waitForTimeout(900);
  const ta2 = (label) => field(e2.p, label).locator('textarea').first();
  await ta2('Interactive moments').scrollIntoViewIfNeeded();
  check('persist: reloading the editor shows the same cues, branching and playlist in their fields', JSON.stringify(JSON.parse(await ta2('Interactive moments').inputValue())) === J(cues) && JSON.stringify(JSON.parse(await ta2('Choose-your-path clips').inputValue())) === branching && JSON.stringify(JSON.parse(await ta2('Playlist of clips').inputValue())) === playlist, '', 'editor');
  check('persist: and the reloaded preview draws the chapter list for the saved chapter cue', (await e2.fr.locator('nav[aria-label="Chapters"] button').count()) === 1, '', 'editor');
  await e2.ctx.close();
  // publish what was saved and play it on the real public route
  await L.seed({ [EDIT]: { ...store.row, published: true } });
  const p = await mk(b, SIZES[0]); await openVideo(p, EDIT); await startPlay(p);
  check('persist: the published page plays the saved branching graph (first clip) and shows the saved chapter', /\/intro\.webm$/.test((await vs(p)).src) && (await p.locator('nav[aria-label="Chapters"] button').count()) === 1 && (await p.locator('nav[aria-label="Playlist"]').count()) === 0, (await vs(p)).src, p.tag);
  check('persist: the saved question appears on the published page at its time and pauses', await waitFor(async () => (await p.locator('.pk-question[aria-label="Editor question?"]').count()) === 1, 6000) && (await waitFor(async () => (await vs(p)).paused, 2000)), '', p.tag);
  await p.context().close();
}

// ------------------------------------------------------------------------------------------------ main
function save() {
  const failed = R.checks.filter((c) => !c.ok).length;
  const standIn = ['Supabase REST (stand-in server, in memory, not Postgres)', 'Clerk signed out (dummy keys)', 'owner API routes answered in the browser for the editor round trip (the save keeps the exact body the real editor sent)', 'three real tiny WebM clips served from https://cdn.test by Playwright (Range supported)', 'Chromium only; phone = 390 px viewport, not a real phone or Safari'];
  fs.writeFileSync(path.join(L.OUT, 'results-interactive-verify.json'), JSON.stringify({ generatedAt: new Date().toISOString(), scenario: 'Interactive video runtime verification', standIn, total: R.checks.length, failed,  checks: R.checks, notTestable: [] }, null, 2));
  console.log(`\n${R.checks.length - failed}/${R.checks.length} passed -> results-interactive-verify.json`);
  return failed;
}
(async () => {
  const rows = {}; Object.entries(PAGES).forEach(([id, puck]) => { rows[id] = L.pageRow(id, puck, { title: `Verify ${id}`, published: true, video_url: U('page'), duration: 8 }); });
  await L.seed(rows);
  const b = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  { const p = await mk(b, SIZES[0]); await L.openPublic(p, 'ivQuestion001').catch(() => {}); await p.context().close(); }
  const S = [['question', scenarioQuestion], ['branch', scenarioBranch], ['playlist', scenarioPlaylist], ['transcript', scenarioTranscript], ['cues', scenarioCues], ['replay', scenarioReplay]];
  // The dev server can be restarted under memory pressure while a scenario runs: a scenario that lost the server is discarded (its checks too) and run again once it is back.
  const lost = (e) => /ERR_CONNECTION|ECONNREFUSED|ECONNRESET|ERR_EMPTY_RESPONSE|Target (page, context or browser )?has been closed|net::ERR_FAILED/.test(String(e));
  const serverBack = async () => { for (let i = 0; i < 100; i++) { try { const r = await fetch(`${L.BASE}/p/ivQuestion001`); if (r.status === 200) return; } catch { /* still down */ } await wait(5000); } };
  const attempt = async (label, tag, fn) => {
    for (let n = 0; n < 3; n++) {
      const keep = R.checks.length;
      try { await fn(); return; } catch (e) { if (n < 2 && lost(e)) { console.log(`server lost during ${label} ${tag}; waiting for it and running the scenario again`); R.checks.length = keep; await serverBack(); continue; } check(`scenario ${label} ran to the end`, false, String(e.stack || e).slice(0, 500), tag); return; }
    }
  };
  for (const [name, fn] of S) {
    if (!run(name)) continue;
    for (const size of SIZES) await attempt(name, size[0], () => fn(b, size));
  }
  if (run('persist')) await attempt('persist', 'editor', () => scenarioPersist(b));
  await b.close();
  const failed = save();
  process.exit(failed ? 1 : 0);
})();
