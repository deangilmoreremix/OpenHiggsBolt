// Real-browser check of HLS playback (Section K): a published page whose video is an https .m3u8 playlist plays through hls.js in
// Chromium (which has no native HLS), starts, advances, seeks, and a broken playlist shows a message instead of a dead player.
//   HLS_DIR=<dir with index.m3u8, init.mp4, seg*.m4s> E2E_OUT=<dir> node scripts/e2e-video-pages/features-hls.cjs
// The playlist and segments are served by Playwright under a supabase.co address, the one host family the page policy allows for fetches.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path');
const BASE = process.env.BASE || 'http://localhost:3111'; const DB = 'http://127.0.0.1:54399';
const OUT = process.env.E2E_OUT || require('node:os').tmpdir(); const DIR = process.env.HLS_DIR; fs.mkdirSync(OUT, { recursive: true });
if (!DIR || !fs.existsSync(path.join(DIR, 'index.m3u8'))) { console.error('Set HLS_DIR to a folder with index.m3u8'); process.exit(2); }
const seedJson = JSON.parse(fs.readFileSync(path.join(__dirname, 'seed.json'), 'utf8')); const J = JSON.stringify;
const results = [];
function check(name, ok, detail = '', vp = '') { results.push({ vp, name, ok: !!ok, detail: ok ? '' : String(detail).slice(0, 400) }); console.log(`${ok ? 'PASS' : 'FAIL'} ${vp ? `[${vp}] ` : ''}${name}${ok ? '' : ` — ${String(detail).slice(0, 200)}`}`); }
const HOST = 'https://hlstest.supabase.co/storage/v1/object/public/v';
const baseCfg = seedJson.pages.StartPage01.config;
const HERO = { variant: 'copy-video-form', eyebrow: '', headline: 'HLS demo', subhead: 'Watch.', bullets: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', buttons: [], showForm: 'no' };
const page = (id, url) => ({ id, clerk_user_id: 'user_x', title: `HLS ${id}`, video_url: url, poster_url: null, duration: 8, source: {}, config: { ...JSON.parse(J(baseCfg)), puck: { content: [{ type: 'Hero', props: { id: 'hero-h1', ...HERO } }], root: { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } }, zones: {} } }, published: true, view_count: 0, created_at: new Date().toISOString(), updated_at: new Date().toISOString() });
const MIME = { '.m3u8': 'application/vnd.apple.mpegurl', '.mp4': 'video/mp4', '.m4s': 'video/iso.segment' };
let ip = 0;
async function open(b, [w, h], id, { broken = false, forceHls = false } = {}) {
  const ctx = await b.newContext({ viewport: { width: w, height: h }, extraHTTPHeaders: { 'x-forwarded-for': `10.66.0.${ip++ % 250}` } });
  await ctx.addCookies([{ name: '__client_uat', value: '0', url: BASE }, { name: '__clerk_db_jwt', value: 'dev', url: BASE }]);
  if (forceHls) await ctx.addInitScript(() => { const c = HTMLMediaElement.prototype.canPlayType; HTMLMediaElement.prototype.canPlayType = function (t) { return /mpegurl/i.test(t) ? '' : c.call(this, t); }; });   // as in a browser without native HLS
  await ctx.route(/clerk\.accounts\.dev|clerk\.go\.smartvid/, (r) => r.abort());
  await ctx.route(`${HOST}/**`, (r) => {
    const name = new URL(r.request().url()).pathname.split('/').pop();
    if (broken) return r.fulfill({ status: 404, body: 'nope' });
    const f = path.join(DIR, name); if (!fs.existsSync(f)) return r.fulfill({ status: 404, body: 'nope' });
    return r.fulfill({ status: 200, contentType: MIME[path.extname(name)] || 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(f) });
  });
  const p = await ctx.newPage(); p.errs = []; p.fetches = [];
  p.on('pageerror', (e) => { if (!/Clerk|clerk/.test(String(e))) p.errs.push(String(e).slice(0, 200)); });
  p.on('request', (r) => { if (r.url().startsWith(HOST)) p.fetches.push(r.url().split('/').pop()); });
  await p.goto(`${BASE}/p/${id}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  return p;
}
const vid = (p) => p.evaluate(() => { const v = document.querySelector('.pk-video video'); return v ? { t: v.currentTime, d: v.duration, w: v.videoWidth, blob: (v.currentSrc || '').startsWith('blob:'), srcAttr: v.getAttribute('src'), paused: v.paused, err: v.error && v.error.code } : null; });

async function good(b, size, forceHls) {
  const vp = `${size[2]}${forceHls ? '+hls.js' : '+native'}`; const id = `hls${size[2]}${forceHls ? 'j' : 'n'}01`.slice(0, 14);
  await fetch(`${DB}/__seed`, { method: 'POST', body: J({ pages: { [id]: page(id, `${HOST}/index.m3u8`) } }) });
  const p = await open(b, size, id, { forceHls });
  await p.waitForSelector('.pk-video video', { timeout: 60000 });
  await p.waitForFunction(() => { const v = document.querySelector('.pk-video video'); return v && v.duration > 0; }, null, { timeout: 30000 });
  const meta = await vid(p);
  check(forceHls ? 'the playlist loads through hls.js (a media source, not the playlist address)' : 'a browser with native HLS plays the playlist directly', Math.abs(meta.d - 8) < 1 && (forceHls ? meta.blob && /^blob:/.test(meta.srcAttr || '') : /^https:/.test(meta.srcAttr || '')), J(meta), vp);
  await p.evaluate(() => { const v = document.querySelector('.pk-video video'); v.muted = true; return v.play(); });
  await p.waitForFunction(() => document.querySelector('.pk-video video').currentTime > 1.5, null, { timeout: 20000 });
  check('the playlist and its segments were fetched', p.fetches.includes('index.m3u8') && p.fetches.some((f) => /\.m4s$|init\.mp4/.test(f)), J(p.fetches), vp);
  const play = await vid(p);
  check('it plays and decodes frames', play.t > 1.5 && play.w === 320 && !play.paused, J(play), vp);
  await p.evaluate(() => { document.querySelector('.pk-video video').currentTime = 6; });
  await p.waitForFunction(() => { const v = document.querySelector('.pk-video video'); return v.currentTime >= 6 && !v.seeking; }, null, { timeout: 20000 });
  check('seeking into a later segment works', (await vid(p)).t >= 6, '', vp);
  let ev = false; for (let i = 0; i < 20 && !ev; i++) { ev = (await (await fetch(`${DB}/__state`)).json()).events.some((e) => e.p_page_id === id && /play/.test(J(e))); if (!ev) await new Promise((r) => setTimeout(r, 400)); }
  check('the first play was recorded as a page event', ev, '', vp);
  check('no page errors', p.errs.length === 0, p.errs.join(' | '), vp);
  await p.context().close();
}
async function bad(b, size, forceHls) {
  const vp = `${size[2]}${forceHls ? '+hls.js' : '+native'}`; const id = `hlsbad${size[2][0]}${forceHls ? 'j' : 'n'}01`.slice(0, 14);
  await fetch(`${DB}/__seed`, { method: 'POST', body: J({ pages: { [id]: page(id, `${HOST}/index.m3u8`) } }) });
  const p = await open(b, size, id, { broken: true, forceHls });
  await p.waitForSelector('.pk-video .pk-status[role=alert]', { timeout: 60000 });
  check('a playlist that cannot be loaded shows a message, not a silent player', /could not be/.test(await p.textContent('.pk-video .pk-status[role=alert]')), '', vp);
  await p.context().close();
}
(async () => {
  const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required'] });
  for (const size of [[1500, 1000, 'desktop'], [390, 844, 'phone']]) {
    for (const f of [false, true]) {
      await good(b, size, f).catch((e) => check('hls scenario ran', false, e.message, size[2]));
      await bad(b, size, f).catch((e) => check('hls failure scenario ran', false, e.message, size[2]));
    }
  }
  await b.close();
  fs.writeFileSync(path.join(OUT, 'results-hls.json'), J({ checks: results }, null, 1));
  const n = results.filter((r) => !r.ok); console.log(`\n${results.length - n.length}/${results.length} checks passed`); process.exit(n.length ? 1 : 0);
})();
