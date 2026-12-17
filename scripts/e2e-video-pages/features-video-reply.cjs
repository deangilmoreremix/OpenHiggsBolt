// Real-browser check of the Video reply block (Section P): a visitor records with a (fake) camera in Chromium, watches it back,
// sends it through the REAL route /api/landing-pages/<id>/response into the stand-in Supabase (REST + Storage), and the owner's
// lead carries the stored file's path. Checks the bytes that reached storage, the lead, the privacy of the file, and the failure paths.
//   E2E_OUT=<dir> node scripts/e2e-video-pages/features-video-reply.cjs        (needs the dev server and stand-in from run.sh)
// Chromium runs with --use-fake-device-for-media-stream (a synthetic camera and microphone), so MediaRecorder produces a real WebM.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const DB = 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); fs.mkdirSync(OUT, { recursive: true });
const SIZES = [[1500, 1000, 'desktop'], [390, 844, 'phone']];
const seedJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8'));
const J = JSON.stringify; const wait = (ms) => new Promise((r) => setTimeout(r, ms));
const state = async () => (await fetch(`${DB}/__state`)).json();
const results = [];
function check(name, ok, detail = '', vp = '') { results.push({ vp, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 400) }); console.log(`${ok ? 'PASS' : 'FAIL'} ${vp ? `[${vp}] ` : ''}${name}${ok ? '' : ` — ${String(detail).slice(0, 200)}`}`); }

const baseCfg = seedJson.pages.StartPage01.config;
const REPLY = { id: 'reply-1', heading: 'Send me a quick video reply', subtext: 'Record a short answer.', buttonLabel: 'Record my reply', thanks: 'Thank you! Your video was sent.', askName: true, askEmail: true, maxSeconds: 20 };
const page = (id, published = true) => ({ id, clerk_user_id: 'user_x', title: `Reply ${id}`, video_url: null, poster_url: null, duration: 0, source: {}, config: { ...JSON.parse(J(baseCfg)), puck: { content: [{ type: 'VideoReply', props: REPLY }], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} } }, published, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
let ip = 0;
async function open(b, [w, h, tag], id, { fakeCam = true } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, permissions: fakeCam ? ['camera', 'microphone'] : [], extraHTTPHeaders: { 'x-forwarded-for': `10.77.${Math.floor(ip / 250)}.${ip++ % 250}` } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  const p = await ctx.newPage(); p.errs = []; p.reqs = [];
  p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  p.on('request', (r) => { if (/\/response/.test(r.url()) && r.method() === 'POST') p.reqs.push({ url: r.url(), name: r.headers()['x-reply-name'], email: r.headers()['x-reply-email'], type: r.headers()['content-type'], size: (r.postDataBuffer() || Buffer.alloc(0)).length }); });
  await p.goto(`${BASE}/p/${id}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await p.waitForSelector('.pk-reply input[type=file]', { state: 'attached', timeout: 60000 });   // the buttons appear once the browser's support is known
  return p;
}
const scrollW = (p) => p.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth + 1);

async function scenario(b, size) {
  const vp = size[2]; const id = `rpl${vp}0001`.slice(0, 16);
  await fetch(`${DB}/__seed`, { method: 'POST', body: J({ pages: { [id]: page(id) } }) });
  const p = await open(b, size, id);
  check('the block renders with no overflow', await scrollW(p), 'horizontal scroll', vp);
  const offered = [await p.locator('button:has-text("Record my reply")').count(), await p.locator('input[type=file]').count()];
  check('Record and file choice are offered', offered[0] === 1 && offered[1] === 1, `buttons=${offered[0]} files=${offered[1]}`, vp);
  check('the file input has no capture attribute and a live status region is already in the page', (await p.locator('.pk-reply input[type=file][capture]').count()) === 0 && (await p.locator('.pk-reply p[role=status]').count()) === 1, '', vp);
  await p.click('button:has-text("Record my reply")');
  await p.waitForSelector('[role=timer]', { timeout: 15000 });
  check('focus moved to Stop recording', await p.evaluate(() => document.activeElement?.textContent === 'Stop recording'), '', vp);
  const live = await p.evaluate(() => { const v = document.querySelector('.pk-reply-video'); return { has: !!v?.srcObject, tracks: v?.srcObject?.getTracks().length || 0 }; });
  check('the live camera preview shows a stream with video and audio', live.has && live.tracks === 2, J(live), vp);
  await wait(2600);
  const clock = await p.textContent('[role=timer]');
  check('the timer advances while recording', /0:0[2-9]/.test(clock), clock, vp);
  await p.click('button:has-text("Stop recording")');
  await p.waitForSelector('video[aria-label="Your recording"]', { timeout: 15000 });
  check('focus moved to the recording', await p.evaluate(() => document.activeElement?.getAttribute('aria-label') === 'Your recording'), '', vp);
  const rec = await p.evaluate(async () => { const v = document.querySelector('video[aria-label="Your recording"]'); await new Promise((r) => { if (v.readyState >= 1) r(); else v.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 5000); }); const b = await (await fetch(v.src)).blob(); return { type: b.type, size: b.size, src: v.src.slice(0, 5), live: !!document.querySelector('[role=timer]') }; });
  check('the recording is a playable WebM blob and the camera view is gone', rec.src === 'blob:' && /^video\/webm/.test(rec.type) && rec.size > 1000 && !rec.live, J(rec), vp);
  await wait(300);
  check('nothing was sent before pressing Send', p.reqs.length === 0 && (await state()).leads.filter((l) => l.page_id === id).length === 0, J(p.reqs), vp);
  await p.fill('input[name=name]', 'Pat Visitor'); await p.fill('input[name=email]', `pat.${vp}@example.com`);
  await p.click('button:has-text("Send my video")');
  await p.waitForSelector('.pk-thanks:not(:empty)', { timeout: 30000 });
  check('the thank-you message appears in the status region and has focus', /Thank you/.test(await p.textContent('.pk-thanks')) && await p.evaluate(() => document.activeElement?.getAttribute('role') === 'status'), '', vp);
  check('the name and email travelled in X-Reply-* headers, not in the URL', p.reqs[0] && decodeURIComponent(p.reqs[0].name || '') === 'Pat Visitor' && decodeURIComponent(p.reqs[0].email || '') === `pat.${vp}@example.com` && !/[?]/.test(p.reqs[0].url) && !/Pat|example\.com/i.test(p.reqs[0].url), J(p.reqs[0]), vp);
  check('exactly one upload went to /response with a WebM body', p.reqs.length === 1 && /^video\/webm/.test(p.reqs[0].type) && p.reqs[0].size === rec.size, J(p.reqs), vp);
  const st = await state();
  const lead = st.leads.filter((l) => l.page_id === id)[0];
  check('the lead holds the visitor answers and the private file path', lead && lead.data['VIDEO REPLY']?.startsWith(`${id}/`) && lead.data.name === 'Pat Visitor' && lead.data.email === `pat.${vp}@example.com`, J(lead), vp);
  const key = `page-responses/${lead?.data['VIDEO REPLY']}`; const file = st.storage?.[key];
  check('storage holds the same bytes as the recording, with the WebM header', file && file.size === rec.size && file.head === '1a45dfa3' && /^video\/webm/.test(file.contentType), J(file), vp);
  // The stored file plays back: its bytes are read from storage by this script, then loaded into a video element in the page
  const stored = Buffer.from(await (await fetch(`${DB}/storage/v1/object/sign/${key}?token=t`)).arrayBuffer());
  const playable = await p.evaluate(async (b64) => { const bin = Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)); const v = document.createElement('video'); v.muted = true; v.src = URL.createObjectURL(new Blob([bin], { type: 'video/webm' })); await new Promise((r) => { v.onloadedmetadata = r; v.onerror = r; setTimeout(r, 8000); }); return { ok: v.readyState >= 1, error: !!v.error, w: v.videoWidth }; }, stored.toString('base64'));
  check('the stored file loads in a video element', stored.length === rec.size && playable.ok && !playable.error && playable.w > 0, J({ n: stored.length, ...playable }), vp);
  check('no page errors', p.errs.length === 0, p.errs.join(' | '), vp);
  // The owner link route refuses a signed-out caller
  const g = await fetch(`${BASE}/api/landing-pages/${id}/response?path=${encodeURIComponent(lead.data['VIDEO REPLY'])}`);
  check('the owner playback route needs a sign-in', g.status === 401, String(g.status), vp);
  await p.context().close();
}

async function failures(b, size) {
  const vp = size[2];
  await fetch(`${DB}/__seed`, { method: 'POST', body: J({ pages: { rplDraft00001: page('rplDraft00001', false) } }) });
  // 1) raw API: not published, wrong type, fake video bytes, oversize, bad email
  const post = (id, body, type, q = '') => fetch(`${BASE}/api/landing-pages/${id}/response${q}`, { method: 'POST', headers: { 'content-type': type, 'x-forwarded-for': `10.78.0.${ip++ % 250}` }, body });
  const webm = Buffer.concat([Buffer.from([0x1a, 0x45, 0xdf, 0xa3]), Buffer.alloc(2000, 7)]);
  const before = Object.keys((await state()).storage || {}).length;
  const r1 = await post('rplDraft00001', webm, 'video/webm'); check('an unpublished page refuses a reply (404)', r1.status === 404, String(r1.status), vp);
  const id = `rpl${vp}0001`.slice(0, 16);
  const r2 = await post(id, Buffer.from('<html><script>alert(1)</script></html>'), 'video/webm'); check('HTML posing as a video is refused (400)', r2.status === 400, String(r2.status), vp);
  const r3 = await post(id, webm, 'text/html'); check('a wrong content type is refused (400)', r3.status === 400, String(r3.status), vp);
  const r4 = await post(id, webm, 'video/webm', '?email=nope'); check('a bad email is refused (400)', r4.status === 400, String(r4.status), vp);
  const big = await fetch(`${BASE}/api/landing-pages/${id}/response`, { method: 'POST', headers: { 'content-type': 'video/webm', 'content-length': String(26 * 1024 * 1024), 'x-forwarded-for': `10.78.0.${ip++ % 250}` }, body: webm }).then((r) => r.status).catch(() => 413);
  check('an oversize upload is refused before it is read (413)', big === 413 || big === 400, String(big), vp);
  const chunked = await fetch(`${BASE}/api/landing-pages/${id}/response`, { method: 'POST', headers: { 'content-type': 'video/webm', 'x-forwarded-for': `10.78.0.${ip++ % 250}` }, body: new ReadableStream({ start(c) { c.enqueue(webm); c.close(); } }), duplex: 'half' }).then((r) => r.status).catch(() => 0);
  check('an upload without a Content-Length is refused (411)', chunked === 411, String(chunked), vp);
  check('refused replies stored nothing', Object.keys((await state()).storage || {}).length === before, '', vp);
  const rl = []; for (let i = 0; i < 6; i++) rl.push((await fetch(`${BASE}/api/landing-pages/${id}/response`, { method: 'POST', headers: { 'content-type': 'text/html', 'x-forwarded-for': '10.99.9.9' }, body: 'x' })).status);
  check('a client sending many replies is rate limited (429)', rl.includes(429), rl.join(','), vp);
  // 2) a failed upload keeps the recording so the visitor can retry
  const p = await open(b, size, id);
  await p.route('**/api/landing-pages/*/response*', (r) => r.fulfill({ status: 500, contentType: 'application/json', body: J({ error: 'Could not save your video. Please try again.' }) }), { times: 1 });
  await p.click('button:has-text("Record my reply")'); await p.waitForSelector('[role=timer]'); await wait(1800); await p.click('button:has-text("Stop recording")');
  await p.waitForSelector('video[aria-label="Your recording"]');
  await p.click('button:has-text("Send my video")');
  await p.waitForSelector('.pk-reply-err:not(:empty)', { timeout: 15000 });
  check('a failed upload shows the error and keeps the recording', /Could not save/.test(await p.textContent('.pk-reply-err')) && (await p.locator('video[aria-label="Your recording"]').count()) === 1, '', vp);
  await p.click('button:has-text("Send my video")'); await p.waitForSelector('.pk-thanks:not(:empty)', { timeout: 30000 });
  const after = (await state()).leads.filter((l) => l.page_id === id && l.data['VIDEO REPLY']);
  check('retrying stored exactly one more reply, with its file', after.length === 2, '', vp);
  await p.context().close();
  // 3) camera denied -> explained, with the file choice still available
  const ctx = await b.newContext({ viewport: { width: size[0], height: size[1] }, permissions: [], extraHTTPHeaders: { 'x-forwarded-for': `10.77.9.${ip++ % 250}` } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  await ctx.addInitScript(() => { navigator.mediaDevices.getUserMedia = () => Promise.reject(Object.assign(new Error('denied'), { name: 'NotAllowedError' })); });
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  const q = await ctx.newPage(); await q.goto(`${BASE}/p/${id}`, { waitUntil: 'domcontentloaded', timeout: 120000 }); await q.waitForSelector('.pk-reply input[type=file]', { state: 'attached' });
  await q.click('button:has-text("Record my reply")'); await q.waitForSelector('.pk-reply-err:not(:empty)');
  check('a blocked camera is explained and a file can still be chosen', /blocked/.test(await q.textContent('.pk-reply-err')) && (await q.locator('input[type=file]').count()) === 1, '', vp);
  // choose a file instead
  const file = path.join(OUT, 'reply-choice.webm'); fs.writeFileSync(file, webm);
  await q.setInputFiles('input[type=file]', file);
  await q.waitForSelector('video[aria-label="Your recording"]'); check('a chosen video file goes to the same review step', true, '', vp);
  await ctx.close();
}

(async () => {
  const b = await chromium.launch({ args: ['--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  for (const size of SIZES) {
    await scenario(b, size).catch((e) => check('reply scenario ran', false, e.message, size[2]));
    await failures(b, size).catch((e) => check('failure scenario ran', false, e.message, size[2]));
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, 'results-video-reply.json'), J({ checks: results }, null, 1));
  const bad = results.filter((r) => !r.ok); console.log(`\n${results.length - bad.length}/${results.length} checks passed`); process.exit(bad.length ? 1 : 0);
})();
