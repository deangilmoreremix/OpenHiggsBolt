// Real-Chromium proof of VP-007 embedded business videos (YouTube, Vimeo, Wistia) inside the page's video player.
//   CLIP=<6 s webm> E2E_OUT=<dir> BASE=http://localhost:3611 SB=http://127.0.0.1:54711 node scripts/e2e-video-pages/features-task03a-embeds.cjs
//   (or: NEXT_BUNDLER_FLAG=--webpack NODE_OPTIONS=--max-old-space-size=4000 PORT=3611 FAKE_PORT=54711 SPECS=task03a-embeds bash scripts/e2e-video-pages/run.sh)
// Needs the dev server, the stand-in Supabase and app/harness-e2e-cue/ (copy of harness-cue-editor.tsx), exactly like features-cue-editor.cjs.
//
// HONEST LABELS (also written into the results file)
//  * THE PROVIDERS ARE STAND-INS. The sandbox network is allow-listed, so the spec answers every request to the three providers' hosts from
//    this file: www.youtube.com/iframe_api (a small YT.Player), www.youtube-nocookie.com/embed/<id> (the player page), player.vimeo.com/video/<id>
//    (a page that speaks the documented postMessage protocol), fast.wistia.net (E-v1.js and the iframe page). Provider playback is therefore
//    FIXTURE-VERIFIED, not live: it proves OUR adapters, facade, lazy loading, events, analytics, errors and CSP, not that YouTube, Vimeo or Wistia
//    accept the page. A single attempt to reach the real providers through the proxy is recorded as the first check ("live reachability").
//  * Supabase is the in-memory REST server; Clerk is signed out; owner routes (/api/landing-pages/<id>) are answered in the browser and keep the
//    exact body the real editor sent. The published page is rendered by the REAL /p/<id> route with the REAL middleware (content-security policy).
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const { execFileSync } = require('child_process');
process.env.SB = process.env.SB || process.env.FAKE || 'http://127.0.0.1:54399';   // run.sh passes the stand-in Supabase address as FAKE
const L = require('./scenarios-lib.cjs');
const R = L.recorder('task03a-embeds', 'VP-007 embedded videos', ['YouTube, Vimeo and Wistia are STAND-INS served by this spec (fixture-verified, not live)', 'Supabase REST (stand-in server, in memory)', 'Clerk signed out (dummy keys)', 'owner API routes answered in the browser']);
const { check } = R; const J = JSON.stringify; const wait = L.wait;
let CLIP = process.env.CLIP;
if (!CLIP || !fs.existsSync(CLIP)) { CLIP = path.join(require('node:os').tmpdir(), 'vp-embed-clip.webm'); try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'lavfi', '-i', 'testsrc=duration=6:size=320x180:rate=15', '-c:v', 'libvpx', '-b:v', '200k', CLIP]); } catch { console.error('Set CLIP to a 6 second playable .webm'); process.exit(2); } }

const YT = 'abcDEF12345'; const YT_REFUSED = 'refuse12345'; const VIMEO = '123456789'; const VIMEO_PRIVATE = '999999999'; const WISTIA = 'abc123xyz9'; const WISTIA_BLOCKED = 'blocked1234';
const SRC_PAGE = 'https://acme.example/about';
const PROVIDER_HOSTS = /(^|\.)(youtube\.com|youtube-nocookie\.com|ytimg\.com|vimeo\.com|wistia\.net|wistia\.com|wi\.st)$/;
const svg = (c) => `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><rect width="640" height="360" fill="${c}"/></svg>`;

// ------------------------------------------------------------------------------------------------ the stand-in providers
const CLOCK = (tag) => `
  var t=0,playing=false,D=8,id=location.pathname.split('/').pop();
  function send(o){ parent.postMessage(Object.assign({vpfx:'${tag}'},o),'*'); }
  setInterval(function(){ if(!playing) return; t=Math.min(D,t+0.1); if(t>=D){ playing=false; send({ev:'end',t:t,d:D}); } else send({ev:'tick',t:t,d:D}); },100);
  window.addEventListener('message',function(e){ var m=e.data||{}; if(m.vpfx!=='cmd') return; if(m.cmd==='play'){ playing=true; send({ev:'play',t:t,d:D}); } if(m.cmd==='pause'){ playing=false; send({ev:'pause',t:t,d:D}); } if(m.cmd==='seek'){ t=Math.max(0,Math.min(D,+m.t||0)); send({ev:'seeked',t:t,d:D}); } });`;
const PAGE_CSS = 'html,body{margin:0;height:100%;background:#0b1530;color:#fff;font:14px sans-serif;display:grid;place-items:center}';
const ytFrame = () => `<!doctype html><meta charset=utf-8><style>${PAGE_CSS}</style><body><div id=s>stand-in YouTube player</div><script>${CLOCK('yt')} send({ev:'ready'});</script>`;
const wistiaFrame = () => `<!doctype html><meta charset=utf-8><style>${PAGE_CSS}</style><body><div>stand-in Wistia player</div><script>${CLOCK('ws')} function rdy(){ if(id!=='${WISTIA_BLOCKED}') send({ev:'ready'}); } rdy(); window.addEventListener('message',function(e){ if(e.data&&e.data.cmd==='hello') rdy(); });</script>`;
// Vimeo: speaks the documented player.vimeo.com postMessage protocol (ping, addEventListener, play, pause, setCurrentTime; events ready, play, pause, timeupdate, ended, error)
const vimeoFrame = () => `<!doctype html><meta charset=utf-8><style>${PAGE_CSS}</style><body><div>stand-in Vimeo player</div><script>
  var t=0,playing=false,D=8,subs={},id=location.pathname.split('/').pop();
  function emit(event,data){ parent.postMessage(JSON.stringify(data?{event:event,data:data}:{event:event}),'*'); }
  window.addEventListener('message',function(e){ var m; try{ m=JSON.parse(e.data); }catch(x){ return; } if(!m||!m.method||id==='${VIMEO_PRIVATE}') return;
    if(m.method==='ping') parent.postMessage(JSON.stringify({method:'ping',value:true}),'*');
    if(m.method==='addEventListener') subs[m.value]=1;
    if(m.method==='play'){ playing=true; emit('play',{seconds:t,duration:D,percent:t/D}); }
    if(m.method==='pause'){ playing=false; emit('pause',{seconds:t,duration:D,percent:t/D}); }
    if(m.method==='setCurrentTime'){ t=Math.max(0,Math.min(D,+m.value||0)); emit('seeked',{seconds:t,duration:D,percent:t/D}); } });
  setInterval(function(){ if(!playing) return; t=Math.min(D,t+0.1); emit('timeupdate',{seconds:t,duration:D,percent:t/D}); if(t>=D){ playing=false; emit('ended',{seconds:D,duration:D,percent:1}); } },100);
  if(id!=='${VIMEO_PRIVATE}') setTimeout(function(){ emit('ready'); },40);
</script>`;
// The player APIs the page loads (what iframe_api and E-v1.js would be): same surface the adapters use, bridged to the frame by postMessage.
const ytApi = () => `(function(){
  window.YT={Player:function(el,opts){ var self=this,t=0,d=8; var f=document.createElement('iframe'); f.src=(opts.host||'https://www.youtube.com')+'/embed/'+opts.videoId+'?enablejsapi=1&origin='+encodeURIComponent(opts.playerVars.origin); el.replaceWith(f);
    function cmd(c,x){ f.contentWindow.postMessage({vpfx:'cmd',cmd:c,t:x},'*'); }
    this.playVideo=function(){cmd('play')}; this.pauseVideo=function(){cmd('pause')}; this.seekTo=function(s){cmd('seek',s)}; this.getCurrentTime=function(){return t}; this.getDuration=function(){return d}; this.destroy=function(){f.remove()};
    window.addEventListener('message',function(e){ var m=e.data; if(e.source!==f.contentWindow||!m||m.vpfx!=='yt') return; t=m.t||t; d=m.d||d;
      if(m.ev==='ready'){ if(opts.videoId==='${YT_REFUSED}'){ opts.events.onError({data:150}); return; } opts.events.onReady({target:self}); }
      else if(m.ev==='play') opts.events.onStateChange({data:1}); else if(m.ev==='pause') opts.events.onStateChange({data:2}); else if(m.ev==='end') opts.events.onStateChange({data:0}); });
  }};
  if(typeof window.onYouTubeIframeAPIReady==='function') window.onYouTubeIframeAPIReady();
})();`;
const wistiaApi = () => `(function(){
  var q=window._wq=window._wq||[];
  function make(item){ var f=document.querySelector('iframe.wistia_embed'); if(!f||!item||!item.onReady) return; var t=0,d=8,h={},ready=false;
    function cmd(c,x){ f.contentWindow.postMessage({vpfx:'cmd',cmd:c,t:x},'*'); }
    var hi=setInterval(function(){ if(ready){ clearInterval(hi); return; } cmd('hello'); },100); var v={ bind:function(n,fn){ (h[n]=h[n]||[]).push(fn); }, play:function(){cmd('play')}, pause:function(){cmd('pause')}, time:function(s){ if(s===undefined) return t; cmd('seek',s); }, duration:function(){return d}, remove:function(){} };
    window.addEventListener('message',function(e){ var m=e.data; if(e.source!==f.contentWindow||!m||m.vpfx!=='ws') return; t=m.t||t; d=m.d||d;
      if(m.ev==='ready'&&!ready){ ready=true; item.onReady(v); return; } var name={play:'play',pause:'pause',end:'end',tick:'timechange',seeked:'timechange'}[m.ev]; (h[name]||[]).forEach(function(fn){ fn(t); }); });
  }
  q.push=function(item){ Array.prototype.push.call(q,item); make(item); return q.length; }; q.slice().forEach(make);
})();`;

/** Answers every provider host from this file; records the requests so the spec can prove what was (not) loaded before a click. */
async function providers(ctx, { blockWistiaScript = false } = {}) {
  const log = [];
  ctx.on('request', (r) => { try { const u = new URL(r.url()); if (PROVIDER_HOSTS.test(u.hostname)) log.push({ t: Date.now(), url: r.url(), type: r.resourceType() }); } catch { /* data: etc. */ } });
  const html = (r, body) => r.fulfill({ status: 200, contentType: 'text/html', body });
  const js = (r, body) => r.fulfill({ status: 200, contentType: 'application/javascript', body });
  await ctx.route('https://www.youtube.com/iframe_api', (r) => js(r, ytApi()));
  await ctx.route('https://www.youtube-nocookie.com/embed/**', (r) => html(r, ytFrame()));
  await ctx.route('https://player.vimeo.com/video/**', (r) => html(r, vimeoFrame()));
  await ctx.route('https://fast.wistia.net/assets/external/E-v1.js', (r) => (blockWistiaScript ? r.abort() : js(r, wistiaApi())));
  await ctx.route('https://fast.wistia.net/embed/iframe/**', (r) => html(r, wistiaFrame()));
  await ctx.route('https://img.youtube.com/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#b91c1c') }));
  await ctx.route('https://img.disc.test/**', (r) => r.fulfill({ status: 200, contentType: 'image/svg+xml', body: svg('#0369a1') }));
  return log;
}
// The playable/blocked part of the log: anything that is not the thumbnail picture.
const loaded = (log) => log.filter((x) => !/img\.youtube\.com/.test(x.url));

// ------------------------------------------------------------------------------------------------ the pages
const HERO = (over = {}) => ({ variant: 'copy-video-form', eyebrow: '', headline: 'Embed demo', subhead: 'Watch.', bullets: [], buttons: [], chip: '', photo: '', slotImage: '', slotVideo: '', bakedPlay: 'no', showForm: 'no', viewerStart: 0, viewerEnd: 0, viewerCues: '', ...over });
const ROOT = { props: { design: 'clean', accent: '#2563eb', background: '#ffffff', text: '#0f172a', surface: '' } };
const puckOf = (over) => ({ content: [{ type: 'Hero', props: { id: 'hero-main', ...HERO(over) } }], root: ROOT, zones: {} });
let n = 0;
async function publish(slotVideo, over = {}, pageOver = {}) {
  const id = `Emb${L.RUN}${(n++).toString(36)}`.replace(/[^A-Za-z0-9]/g, '').slice(0, 14);
  await L.seed({ [id]: L.pageRow(id, puckOf({ slotVideo, ...over }), { video_url: 'https://cdn.test/clip.webm', duration: 6, ...pageOver }) });
  return id;
}
const embedUrl = async (url, meta) => { const m = await import(path.join(__dirname, '../../src/lib/landingPages/enhance/embedProviders.js')); return m.withEmbedMeta(url, meta); };
async function open(browser, { size = 'desktop', mobile = false, blockWistiaScript = false } = {}) {
  const ctx = await L.context(browser, { size, clip: CLIP, mobile });
  const log = await providers(ctx, { blockWistiaScript });
  const p = await L.newPage(ctx);
  return { ctx, p, log };
}
async function go(p, id) {
  const res = await p.goto(`${L.BASE}/p/${id}`, { waitUntil: 'domcontentloaded', timeout: 150000 });
  await p.waitForSelector('.pk-video', { timeout: 90000 });
  await p.waitForFunction(() => [...document.querySelectorAll('.pk-page *')].slice(0, 400).some((el) => Object.keys(el).some((k) => k.startsWith('__reactProps'))), null, { timeout: 90000 });
  await p.waitForTimeout(600);
  return res;
}
const state = () => L.state();
const stateOf = (p) => p.locator('.pk-embed').first().getAttribute('data-embed-state');
const poll = async (fn, ms = 15000) => L.waitFor(fn, ms);
const evKinds = async (id) => (await state()).events.filter((e) => e.p_page_id === id).map((e) => e.p_kind || e.kind);
const inter = async (id) => (await state()).interactions.filter((r) => r.page_id === id);

(async () => {
  const browser = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--disable-features=IsolateSandboxedIframes'] })   // Wistia sits in a sandboxed frame; in its own process Playwright could not answer for the stand-in;

  // ================================================================ 0. one attempt at the REAL providers through the proxy
  {
    const ctx = await browser.newContext(); const p = await ctx.newPage(); const real = {};
    for (const [name, url] of [['YouTube', 'https://www.youtube.com/iframe_api'], ['Vimeo', 'https://player.vimeo.com/video/76979871'], ['Wistia', 'https://fast.wistia.net/assets/external/E-v1.js']]) {
      try { const r = await p.request.get(url, { timeout: 12000 }); real[name] = r.status(); } catch (e) { real[name] = `blocked (${String(e.message).split('\n')[0].slice(0, 80)})`; }
    }
    check('live reachability (informational): the real provider hosts through this sandbox\'s proxy', true, J(real), '');
    R.checks.push({ scenario: 'VP-007 embedded videos', name: 'LIVE-VS-FIXTURE', tag: '', ok: true, detail: `real providers: ${J(real)}. ${Object.values(real).every((v) => v === 200) ? 'reachable, but this spec still runs on the stand-ins for repeatability' : 'NOT reachable: provider playback in this report is fixture-verified, not live'}` });
    await ctx.close();
  }

  // ================================================================ 1. YouTube: facade, lazy load, play, events, analytics (desktop)
  const ytUrl = await embedUrl(`https://youtu.be/${YT}`, { title: 'Our story', sourcePage: SRC_PAGE });
  const ytThumbUrl = await embedUrl(`https://www.youtube.com/watch?v=${YT}`, { title: 'Our story', sourcePage: SRC_PAGE, thumbnail: 'https://img.disc.test/found-thumb.svg' });
  {
    const id = await publish(ytUrl);
    const { ctx, p, log } = await open(browser);
    const res = await go(p, id);
    const csp = res.headers()['content-security-policy'] || '';
    const dir = (name) => (csp.split('; ').find((d) => d.startsWith(`${name} `)) || '');
    check('csp: the real page policy allows exactly the three providers as frames, the two player scripts, and nothing wildcard for them', /youtube-nocookie\.com/.test(dir('frame-src')) && /player\.vimeo\.com/.test(dir('frame-src')) && /fast\.wistia\.net/.test(dir('frame-src')) && /www\.youtube\.com/.test(dir('script-src')) && /fast\.wistia\.net/.test(dir('script-src')) && !/\*\.(youtube|vimeo|wistia)/.test(csp), csp.slice(0, 700));
    check('facade: the page shows a play button over a picture and no <video>, no <iframe>', (await p.locator('.pk-embed-facade').count()) === 1 && (await p.locator('.pk-video video').count()) === 0 && (await p.locator('iframe').count()) === 0 && (await p.locator('.pk-embed-facade img').getAttribute('src')) === `https://img.youtube.com/vi/${YT}/hqdefault.jpg`, await p.locator('.pk-video').innerHTML());
    await p.waitForTimeout(1500);
    check('lazy load: before any interaction no provider script, frame, cookie or request exists (only the thumbnail picture)', loaded(log).length === 0 && (await p.locator('script[data-vp-embed]').count()) === 0, J(loaded(log)));
    await p.evaluate(() => window.scrollTo(0, document.body.scrollHeight)); await p.waitForTimeout(800); await p.evaluate(() => window.scrollTo(0, 0));
    check('lazy load: scrolling the player into view alone does not load the provider either', loaded(log).length === 0, J(loaded(log)));
    const box = await p.locator('.pk-embed').boundingBox();
    check('layout: the player keeps a 16:9 box on desktop', Math.abs(box.width / box.height - 16 / 9) < 0.03, J(box));
    await p.locator('.pk-embed-facade').focus(); await p.keyboard.press('Enter');   // keyboard works too
    await p.waitForSelector('.pk-embed[data-embed-state="ready"]', { timeout: 20000 });
    const frameSrc = await p.locator('.pk-embed iframe').getAttribute('src');
    check('click: only now the YouTube API script and the privacy-host player frame are requested, from allow-listed origins', loaded(log).some((x) => x.url === 'https://www.youtube.com/iframe_api') && loaded(log).some((x) => /^https:\/\/www\.youtube-nocookie\.com\/embed\/abcDEF12345/.test(x.url)) && loaded(log).every((x) => /^https:\/\/(www\.youtube\.com\/iframe_api|www\.youtube-nocookie\.com\/embed\/abcDEF12345)/.test(x.url)), J(loaded(log)));
    check('click: the iframe address is the privacy host + the normalised id (nothing else)', /^https:\/\/www\.youtube-nocookie\.com\/embed\/abcDEF12345\?/.test(frameSrc) && (await p.locator('.pk-embed iframe').count()) === 1, frameSrc);
    // the page's video player now plays through the provider API: wait for the clock inside the frame to advance, seen through the page's own cue timing
    await p.waitForFunction(() => !!document.querySelector('.pk-embed[data-embed-state="ready"]'), null, { timeout: 5000 });
    await poll(async () => (await evKinds(id)).includes('play'), 15000);
    check('analytics: pressing play inside the provider\'s player records the same "play" event a video file does', (await evKinds(id)).includes('play'), J(await evKinds(id)));
    const marks = await poll(async () => { const k = await evKinds(id); return ['progress_25', 'progress_50', 'progress_75', 'complete'].every((x) => k.includes(x)) ? k : null; }, 25000);
    check('analytics: progress 25 / 50 / 75 and complete follow the provider\'s time and end events (once each)', !!marks, J(await evKinds(id)));
    const ks = await evKinds(id); const once = ['play', 'progress_25', 'progress_50', 'progress_75', 'complete'].every((k) => ks.filter((x) => x === k).length === 1);
    check('analytics: each of those is recorded exactly once', once, J(ks));
    const detail = await poll(async () => { const r = await inter(id); return r.some((x) => x.kind === 'watch') ? r : null; }, 20000);
    const watch = (detail || []).filter((x) => x.kind === 'watch');
    check('analytics: watch intervals are recorded with the provider (component "embed-youtube") like a file video\'s', watch.length >= 1 && watch.every((x) => (x.detail?.componentId || x.raw?.componentId) === 'embed-youtube') && watch.every((x) => Number(x.detail?.to) > Number(x.detail?.from)), J((detail || []).slice(0, 6)));
    const plays = (await inter(id)).filter((x) => x.kind === 'play');
    check('analytics: the detail "play" event carries the provider too', plays.length >= 1 && plays.every((x) => (x.detail?.componentId || x.raw?.componentId) === 'embed-youtube'), J(plays.slice(0, 2)));
    check('no page errors in the YouTube scenario', p.errs.length === 0, p.errs.join(' | '));
    await p.screenshot({ path: path.join(L.OUT, 'embed-youtube-desktop.png') }).catch(() => {});
    await ctx.close();
  }

  // ================================================================ 2. the discovered picture is used; a design/own picture rules
  {
    const id = await publish(ytThumbUrl);
    const { ctx, p } = await open(browser);
    await go(p, id);
    check('picture: the picture found with the video (its thumbnail) is the facade, not the provider\'s', (await p.locator('.pk-embed-facade img').getAttribute('src')) === 'https://img.disc.test/found-thumb.svg', await p.locator('.pk-video').innerHTML());
    check('attribution: the facade names the provider', /YouTube/.test(await p.locator('.pk-embed-badge').innerText()), '');
    await ctx.close();
    const own = await publish(ytThumbUrl, { slotImage: 'https://img.test/own.svg' });
    const b = await open(browser); await go(b.p, own);
    check('picture: the owner\'s own slot picture beats the discovered one', (await b.p.locator('.pk-embed-facade img').getAttribute('src')) === 'https://img.test/own.svg', '');
    await b.ctx.close();
  }

  // ================================================================ 3. Vimeo and Wistia: facade, lazy, play, events
  for (const [label, url, host, scriptRe, frameRe] of [
    ['Vimeo', await embedUrl(`https://vimeo.com/${VIMEO}/abcdef0123`, { title: 'Workshop tour', sourcePage: SRC_PAGE, thumbnail: 'https://img.disc.test/vimeo-thumb.svg' }), 'player.vimeo.com', null, /^https:\/\/player\.vimeo\.com\/video\/123456789\?h=abcdef0123/],
    ['Wistia', await embedUrl(`https://fast.wistia.net/embed/iframe/${WISTIA}`, { title: 'Customer story', sourcePage: SRC_PAGE }), 'fast.wistia.net', /^https:\/\/fast\.wistia\.net\/assets\/external\/E-v1\.js$/, /^https:\/\/fast\.wistia\.net\/embed\/iframe\/abc123xyz9/],
  ]) {
    const id = await publish(url, { viewerCues: J([{ id: 'c1', type: 'cta', start: 2, end: 6, label: 'Book now', action: { kind: 'link', value: 'https://example.com/book' } }]) });
    const { ctx, p, log } = await open(browser);
    await go(p, id); await p.waitForTimeout(1200);
    check(`${label}: facade first, nothing from ${label} requested before the click (thumbnail comes from the discovery, not the provider)`, loaded(log).length === 0 && (await p.locator('.pk-embed-facade').count()) === 1, J(loaded(log)));
    await p.locator('.pk-embed-facade').click();
    await p.waitForSelector('.pk-embed[data-embed-state="ready"]', { timeout: 20000 });
    check(`${label}: the player frame (and for Wistia the API script) come from the allow-listed host only`, loaded(log).every((x) => new URL(x.url).hostname === host) && loaded(log).some((x) => frameRe.test(x.url)) && (!scriptRe || loaded(log).some((x) => scriptRe.test(x.url))), J(loaded(log)));
    await poll(async () => (await evKinds(id)).includes('play'), 15000);
    check(`${label}: play from the provider's player is recorded as "play"`, (await evKinds(id)).includes('play'), J(await evKinds(id)));
    check(`${label}: a time-based button follows the provider's time (hidden at the start, shown from 2 s)`, await poll(async () => /Book now/.test(await p.locator('.pk-video').innerText()), 12000), await p.locator('.pk-video').innerText());
    const done = await poll(async () => { const k = await evKinds(id); return ['progress_50', 'complete'].every((x) => k.includes(x)) ? k : null; }, 25000);
    check(`${label}: progress and complete are recorded from the provider's events`, !!done, J(await evKinds(id)));
    const iv = await poll(async () => { const r = (await inter(id)).filter((x) => x.kind === 'watch'); return r.length ? r : null; }, 20000);
    check(`${label}: watch intervals carry the provider`, !!iv && iv.every((x) => (x.detail?.componentId || x.raw?.componentId) === `embed-${label.toLowerCase()}`), J(iv));
    check(`no page errors in the ${label} scenario`, p.errs.length === 0, p.errs.join(' | '));
    await ctx.close();
  }

  // ================================================================ 4. interactive features that rely on the time: chapters seek the provider
  {
    const cues = J([{ id: 'ch1', type: 'chapter', start: 0, label: 'Intro' }, { id: 'ch2', type: 'chapter', start: 5, label: 'Details' }]);
    const id = await publish(ytUrl, { viewerCues: cues });
    const { ctx, p } = await open(browser); await go(p, id);
    await p.locator('.pk-embed-facade').click(); await p.waitForSelector('.pk-embed[data-embed-state="ready"]', { timeout: 20000 });
    await p.waitForTimeout(1500);
    const chap = p.locator('.pk-chapters button').filter({ hasText: 'Details' }).first();
    check('cues: chapters are listed under the embed', (await chap.count()) >= 1, await p.locator('.pk-vbar').innerHTML().catch(() => ''));
    await chap.click(); await p.waitForTimeout(1200);
    const cur = await p.locator('.pk-chapters button[aria-current="true"]').first().innerText().catch(() => '');
    check('cues: choosing a chapter seeks the provider\'s player (the current chapter becomes "Details")', /Details/.test(cur), cur);
    await ctx.close();
    const note = await publish(ytUrl, { viewerExtras: 'yes' });
    const b = await open(browser); await go(b.p, note);
    check('speed / quality / captions: not silently dropped, the page says the provider\'s own controls are used', /YouTube.s own controls/.test(await b.p.locator('[data-embed-note]').innerText()) && (await b.p.locator('.pk-vbar select, .pk-vbar [aria-label*="speed" i]').count()) === 0, await b.p.locator('.pk-video').innerText());
    await b.ctx.close();
  }

  // ================================================================ 5. errors: a clear message, a link, the source, and no loop
  {
    const refused = await publish(await embedUrl(`https://www.youtube.com/watch?v=${YT_REFUSED}`, { title: 'Refused film', sourcePage: SRC_PAGE }));
    const { ctx, p, log } = await open(browser); await go(p, refused);
    await p.locator('.pk-embed-facade').click();
    await p.waitForSelector('[data-embed-error]', { timeout: 20000 });
    const err = p.locator('[data-embed-error]');
    check('error 150: "This video can\'t be played here." with an external link to the video and the source', /This video can't be played here\./.test(await err.innerText()) && (await err.locator(`a[href="https://www.youtube.com/watch?v=${YT_REFUSED}"][target="_blank"][rel="noopener noreferrer"]`).count()) === 1 && /Source: YouTube.*Refused film.*acme\.example/.test(await err.locator('[data-embed-source]').innerText()), await err.innerText());
    check('error: the player frame is gone and there is no retry button', (await p.locator('.pk-embed iframe').count()) === 0 && (await p.locator('.pk-embed-facade').count()) === 0, '');
    const n1 = log.length; await p.waitForTimeout(3500);
    check('error: it never loops (no further provider requests after the failure)', log.length === n1, `${n1} -> ${log.length}`);
    await ctx.close();

    const priv = await publish(await embedUrl(`https://player.vimeo.com/video/${VIMEO_PRIVATE}`, { title: 'Private film', sourcePage: SRC_PAGE }));
    const v = await open(browser); await go(v.p, priv);
    const t0 = Date.now(); await v.p.locator('.pk-embed-facade').click();
    check('privacy-restricted Vimeo: while waiting the facade says "Loading video…"', await poll(async () => /Loading video/.test(await v.p.locator('.pk-embed-facade').innerText().catch(() => '')), 3000), '');
    await v.p.waitForSelector('[data-embed-error]', { timeout: 20000 }); const took = Date.now() - t0;
    check('privacy-restricted Vimeo (never ready): falls back after about 8 seconds, not sooner', took >= 7500 && took < 12500, `${took} ms`);
    check('privacy-restricted Vimeo: the fallback links to Vimeo and names the source', (await v.p.locator(`[data-embed-error] a[href="https://vimeo.com/${VIMEO_PRIVATE}"]`).count()) === 1 && /Source: Vimeo/.test(await v.p.locator('[data-embed-source]').innerText()), await v.p.locator('[data-embed-error]').innerText());
    await v.ctx.close();

    const blocked = await publish(await embedUrl(`https://fast.wistia.net/embed/iframe/${WISTIA}`, { title: 'Blocked film', sourcePage: SRC_PAGE }));
    const w = await open(browser, { blockWistiaScript: true }); await go(w.p, blocked);
    await w.p.locator('.pk-embed-facade').click();
    await w.p.waitForSelector('[data-embed-error]', { timeout: 15000 });
    check('blocked network (provider script cannot be fetched): fails at once with the same message and link, not after a long wait', /can't be played here/.test(await w.p.locator('[data-embed-error]').innerText()) && (await w.p.locator('[data-embed-error] a[href^="https://fast.wistia.net/embed/iframe/"]').count()) === 1, '');
    await w.ctx.close();

    const dom = await publish(await embedUrl(`https://fast.wistia.net/embed/iframe/${WISTIA_BLOCKED}`, { title: 'Domain-locked film' }));
    const d = await open(browser); await go(d.p, dom); await d.p.locator('.pk-embed-facade').click();
    await d.p.waitForSelector('[data-embed-error]', { timeout: 20000 });
    check('domain-restricted Wistia (never ready): the same fallback', /can't be played here/.test(await d.p.locator('[data-embed-error]').innerText()), '');
    await d.ctx.close();
  }

  // ================================================================ 6. hostile values never become an iframe
  {
    const bad = ['https://youtube.com.evil.com/embed/abcDEF12345', 'https://evil.example/embed/abcDEF12345', 'javascript:alert(1)', 'data:text/html,<iframe src=//evil.example>', 'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv', 'http://www.youtube.com/watch?v=abcDEF12345'];
    for (const value of bad) {
      const id = await publish(value);
      const { ctx, p, log } = await open(browser); await ctx.route(/evil\.example|evil\.com/, (r) => r.fulfill({ status: 200, contentType: 'text/html', body: '<title>evil</title>' }));
      await go(p, id); const facade = await p.locator('.pk-embed').count();
      if (facade) await p.locator('.pk-embed-facade').click().catch(() => {});
      await p.waitForTimeout(700);
      check(`hostile slot value ${J(value).slice(0, 60)}: no iframe, no embed facade, nothing from a provider is requested`, (await p.locator('iframe').count()) === 0 && facade === 0 && loaded(log).length === 0, J({ facade, log: loaded(log) }));
      await ctx.close();
    }
  }

  // ================================================================ 7. phone width
  {
    const id = await publish(ytUrl);
    const { ctx, p } = await open(browser, { size: 'phone', mobile: true }); await go(p, id);
    const box = await p.locator('.pk-embed').boundingBox(); const ov = await L.overflow(p);
    check('phone (390 px): the player fits the screen at 16:9 and the page does not scroll sideways', box.width <= 390 && box.width > 300 && Math.abs(box.width / box.height - 16 / 9) < 0.04 && ov <= 1, J({ box, ov }));
    await p.locator('.pk-embed-facade').tap(); await p.waitForSelector('.pk-embed[data-embed-state="ready"]', { timeout: 20000 });
    const fb = await p.locator('.pk-embed iframe').boundingBox();
    check('phone: after a tap the provider frame fills the same box', fb && Math.abs(fb.width - box.width) < 2 && Math.abs(fb.height - box.height) < 2 && (await L.overflow(p)) <= 1, J({ fb, box }));
    await p.screenshot({ path: path.join(L.OUT, 'embed-youtube-phone.png') }).catch(() => {});
    await ctx.close();
  }

  // ================================================================ 8. native MP4/WebM is unchanged
  {
    const id = await publish('');   // the page's own video (a file) plays as before
    const { ctx, p, log } = await open(browser); await go(p, id);
    check('native: a page with a video file still renders a <video>, no embed facade, no provider request', (await p.locator('.pk-video video').count()) === 1 && (await p.locator('.pk-embed').count()) === 0 && loaded(log).length === 0, '');
    await p.evaluate(() => { const v = document.querySelector('.pk-video video'); v.muted = true; return v.play(); });
    await p.waitForFunction(() => document.querySelector('.pk-video video').currentTime > 1, null, { timeout: 20000 });
    check('native: it plays and advances', true, '');
    check('native: its play is recorded as before (no provider component id)', await poll(async () => (await evKinds(id)).includes('play'), 15000), J(await evKinds(id)));
    const wi = await poll(async () => { const r = (await inter(id)).filter((x) => x.kind === 'watch'); return r.length ? r : null; }, 20000);
    check('native: its watch events still carry no provider', !wi || wi.every((x) => !/^embed-/.test(x.detail?.componentId || x.raw?.componentId || '')), J(wi));
    await ctx.close();
    const slot = await publish('https://cdn.test/clip.webm');
    const b = await open(browser); await go(b.p, slot);
    check('native: a video file in the slot (not the page video) also renders a <video>', (await b.p.locator('.pk-video video').count()) === 1 && (await b.p.locator('.pk-embed').count()) === 0, '');
    await b.ctx.close();
  }

  // ================================================================ 9. the editor: choose, replace, remove, save, reload, reopen, publish
  {
    const m = await import(path.join(__dirname, '../../src/lib/landingPages/enhance/savedProfile.js'));
    const prov = (id) => ({ value: id, sourceUrl: SRC_PAGE, method: 'iframe', observedAt: '2026-12-01T09:00:00Z', confidence: 0.85, kind: 'observed' });
    const profile = m.sanitizeSavedProfile({ revision: 3, website: 'https://acme.example/', business: { name: { value: 'Acme' } }, videos: [
      { id: 'vid-yt', url: `https://www.youtube.com/embed/${YT}`, title: 'Our story', thumbnail: 'https://img.disc.test/found-thumb.svg', sourcePage: SRC_PAGE, rights: 'owned', approved: true, provenance: prov('a') },
      { id: 'vid-vm', url: `https://player.vimeo.com/video/${VIMEO}`, title: 'Workshop tour', sourcePage: SRC_PAGE, rights: 'licensed', approved: true, provenance: prov('b') },
      { id: 'vid-un', url: 'https://vimeo.com/987654321', title: 'Unapproved film', rights: 'owned', approved: false, provenance: prov('c') },
      { id: 'vid-nr', url: `https://fast.wistia.net/embed/iframe/${WISTIA}`, title: 'No rights film', rights: 'unreviewed', approved: true, provenance: prov('d') },
      { id: 'vid-ow', url: 'https://youtu.be/zzzzzzzzzzz', title: 'Someone else film', rights: 'rejected', approved: true, provenance: prov('e') },
    ] });
    const PAGE = `embEd${L.RUN}`.slice(0, 14);
    const base = L.pageRow(PAGE, puckOf({}), { title: 'Embed editor page', published: false, video_url: 'https://cdn.test/clip.webm', duration: 6 });
    base.config = { ...base.config, businessProfile: profile };
    const store = { row: base, puts: [] };
    const ownerRoutes = async (ctx) => ctx.route(/\/api\//, async (route) => {
      const req = route.request(); const pth = new URL(req.url()).pathname;
      if (pth === '/api/assets/library') return L.json(route, { assets: [] });
      if (pth.startsWith('/api/personalization/')) return L.json(route, { leads: [], projects: [] });
      const mm = pth.match(/^\/api\/landing-pages(?:\/([^/]+))?(?:\/(.+))?$/); if (!mm) return L.json(route, {});
      const [, pid, sub] = mm;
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
    const openEditor = async () => {
      const ctx = await L.context(browser, { size: 'desktop', clip: CLIP }); await ownerRoutes(ctx); const log = await providers(ctx);
      // the studio's own page policy is not what is under test here (the editor preview is a framed same-origin document): drop it for this harness page only
      await ctx.route('**/harness-e2e-cue**', async (r) => { const resp = await r.fetch(); const headers = { ...resp.headers() }; delete headers['content-security-policy']; await r.fulfill({ response: resp, headers }); });
      const p = await L.newPage(ctx); p.on('dialog', (d) => d.accept());
      for (let i = 0; ; i++) { try { await p.goto(`${L.BASE}/harness-e2e-cue?page=${PAGE}`, { waitUntil: 'domcontentloaded', timeout: 240000 }); break; } catch (err) { if (i >= 30) throw err; await wait(5000); } }
      await p.waitForSelector('text=Quality check', { timeout: 180000 }); await p.waitForSelector('iframe#preview-frame', { timeout: 60000 }); await p.waitForTimeout(3500);
      const fr = p.frameLocator('iframe#preview-frame');
      await fr.locator('[data-puck-component="hero-main"]').first().click(); await p.waitForTimeout(1500);
      return { ctx, p, fr, log };
    };
    const field = (p) => p.locator('input[placeholder*="video.mp4"]').first();
    const chooser = async (p) => { const btn = p.locator('button:has-text("Choose a video I made")').first(); await btn.scrollIntoViewIfNeeded().catch(() => {}); await btn.evaluate((el) => el.click()); await p.waitForSelector('[data-profile-videos]', { timeout: 15000 }); await p.waitForTimeout(500); };
    const saved = () => store.puts.at(-1)?.config?.puck?.content?.find((x) => x.props?.id === 'hero-main')?.props?.slotVideo;
    const save = async (p) => { const k = store.puts.length; await p.getByRole('button', { name: 'Save', exact: true }).first().click(); const t = Date.now(); while (store.puts.length === k && Date.now() - t < 15000) await wait(200); await p.waitForTimeout(500); };

    await L.seed({ [PAGE]: store.row });
    let e = await openEditor();
    await chooser(e.p);
    const rows = await e.p.locator('[data-profile-video]').evaluateAll((els) => els.map((x) => [x.getAttribute('data-profile-video'), x.getAttribute('data-playable'), x.innerText.replace(/\s+/g, ' ')]));
    check('editor: only approved videos with a rights decision are offered (2 of 5: not the unapproved, the no-rights or the "someone else\'s" video)', rows.length === 2 && rows.map((r) => r[0]).sort().join() === 'vid-vm,vid-yt', J(rows));
    check('editor: the approved embeds are selectable ("Use"), say which provider they are and show the source page; no "link only" wording', rows.every((r) => r[1] === 'true' && /Use/.test(r[2]) && /from acme\.example/.test(r[2]) && !/link only/i.test(r[2])) && /YouTube video/.test(rows.find((r) => r[0] === 'vid-yt')[2]) && /Vimeo video/.test(rows.find((r) => r[0] === 'vid-vm')[2]), J(rows));
    await e.p.screenshot({ path: path.join(L.OUT, 'embed-editor-chooser.png') }).catch(() => {});
    await e.p.locator('[data-profile-video="vid-yt"] [data-use-profile-video]').click(); await e.p.waitForTimeout(800);
    check('editor: "Use" fills the video field with the canonical address and shows "YouTube video: Our story" with its source and a Remove button', /^https:\/\/www\.youtube\.com\/watch\?v=abcDEF12345#vp=/.test(await field(e.p).inputValue()) && /YouTube video: Our story/.test(await e.p.locator('[data-embed-summary]').innerText()) && (await e.p.locator(`[data-embed-summary] a[href="${SRC_PAGE}"]`).count()) === 1 && (await e.p.locator('[data-remove-embed]').count()) === 1, await field(e.p).inputValue());
    check('editor: the preview shows the facade with the discovered picture, no provider request yet', (await e.fr.locator('.pk-embed-facade img').getAttribute('src')) === 'https://img.disc.test/found-thumb.svg' && loaded(e.log).length === 0, J(loaded(e.log)));
    check('editor: the "Interactive moments" field says this preview cannot play an embed and where the times come from', /YouTube video, which this preview cannot play/.test(await e.p.locator('[data-testid="cue-embed-note"]').first().innerText().catch(() => '')), '');
    // replace with Vimeo
    await chooser(e.p); await e.p.locator('[data-profile-video="vid-vm"] [data-use-profile-video]').click(); await e.p.waitForTimeout(800);
    check('editor: replacing it with the Vimeo video swaps the field and the preview', /^https:\/\/vimeo\.com\/123456789#vp=/.test(await field(e.p).inputValue()) && /Vimeo video: Workshop tour/.test(await e.p.locator('[data-embed-summary]').innerText()) && (await e.fr.locator('.pk-embed-facade .pk-embed-badge').innerText()) === 'Vimeo', await field(e.p).inputValue());
    // remove
    await e.p.locator('[data-remove-embed]').click(); await e.p.waitForTimeout(800);
    check('editor: Remove video empties the field and the preview goes back to the page\'s own video file', (await field(e.p).inputValue()) === '' && (await e.fr.locator('.pk-embed').count()) === 0 && (await e.fr.locator('.pk-video video').count()) >= 1, '');
    // choose the YouTube one again, play it in the editor preview (a stand-in provider), save
    await chooser(e.p); await e.p.locator('[data-profile-video="vid-yt"] [data-use-profile-video]').click(); await e.p.waitForTimeout(800);
    await e.fr.locator('.pk-embed-facade').click(); await e.fr.locator('.pk-embed[data-embed-state="ready"]').waitFor({ timeout: 20000 });
    check('editor preview: pressing play there loads the provider player too (stand-in)', (await e.fr.locator('.pk-embed iframe').count()) === 1 && loaded(e.log).some((x) => /youtube-nocookie\.com\/embed\/abcDEF12345/.test(x.url)), J(loaded(e.log)));
    check('editor preview: playing there records nothing (no analytics from the editor)', !(await evKinds(PAGE)).includes('play'), J(await evKinds(PAGE)));
    await save(e.p);
    const sv = saved();
    check('save: the page sent to the server holds the canonical YouTube address with title, source page and picture in its fragment, and nothing else changed shape', /^https:\/\/www\.youtube\.com\/watch\?v=abcDEF12345#vp=/.test(sv || '') && !/iframe|<|>/.test(sv || '') && Object.keys(store.puts.at(-1).config.puck.content[0].props).every((k) => k in HERO() || k === 'id'), String(sv));
    check('save: the business profile (approvals and rights) is saved with the page and the unapproved videos did not reach the page', JSON.stringify(store.puts.at(-1).config.businessProfile.videos.filter((v) => v.approved).map((v) => v.id)).includes('vid-yt') && !JSON.stringify(store.puts.at(-1).config.puck).includes('987654321') && !JSON.stringify(store.puts.at(-1).config.puck).includes('zzzzzzzzzzz'), '');
    check('editor: no page errors while choosing, replacing, removing and saving', e.p.errs.length === 0, e.p.errs.join(' | '));
    await e.ctx.close();

    // reload + reopen
    e = await openEditor();
    check('reopen: the saved embed is back in the field with its title and source, and the preview shows its facade', /^https:\/\/www\.youtube\.com\/watch\?v=abcDEF12345#vp=/.test(await field(e.p).inputValue()) && /YouTube video: Our story/.test(await e.p.locator('[data-embed-summary]').innerText()) && (await e.fr.locator('.pk-embed-facade').count()) === 1, '');
    await e.ctx.close();

    // publish: the saved config rendered by the REAL public route
    const pubRow = { ...store.row, published: true };
    await L.seed({ [PAGE]: pubRow });
    const { ctx, p, log } = await open(browser); await go(p, PAGE);
    check('public render of the saved page: the facade (discovered picture), the source named, nothing requested from the providers yet', (await p.locator('.pk-embed-facade img').getAttribute('src')) === 'https://img.disc.test/found-thumb.svg' && loaded(log).length === 0, J(loaded(log)));
    await p.locator('.pk-embed-facade').click(); await p.waitForSelector('.pk-embed[data-embed-state="ready"]', { timeout: 20000 });
    check('public render of the saved page: play loads the provider\'s player and records the play', await poll(async () => (await evKinds(PAGE)).includes('play'), 15000), J(await evKinds(PAGE)));
    await ctx.close();
    // a tampered saved config is refused by the save route's sanitiser: provider address that is not a video, other host
    const srv = await import(path.join(__dirname, '../../src/lib/landingPages/templates.js'));
    const tampered = srv.sanitizePuck({ content: [{ type: 'Hero', props: { id: 'h', slotVideo: 'https://www.youtube.com/channel/UCabcdefghijklmnopqrstuv' } }, { type: 'Hero', props: { id: 'h2', slotVideo: `https://youtu.be/${YT}?evil=1` } }], root: { props: {} }, zones: {} });
    check('server sanitiser: a provider address that is not a video is dropped and an embed is rewritten to its canonical form', tampered.content[0].props.slotVideo === '' && tampered.content[1].props.slotVideo === `https://www.youtube.com/watch?v=${YT}`, J(tampered.content.map((c) => c.props.slotVideo)));
  }

  // ================================================================ 10. an older page with a video file is untouched
  {
    const id = await publish('', {}, {});
    const { ctx, p } = await open(browser); await go(p, id);
    check('compat: an existing page (video file, no embed fields) renders exactly as before', (await p.locator('.pk-video video').count()) === 1 && (await p.locator('[data-video-kind="embed"]').count()) === 0, '');
    await ctx.close();
  }

  // ================================================================ 11. one honest try with the REAL Vimeo player (informational; the sandbox proxy may or may not let its assets through)
  {
    const id = await publish('https://vimeo.com/76979871');
    const ctx = await L.context(browser, { size: 'desktop', clip: CLIP }); const p = await L.newPage(ctx); const seen = [];
    p.on('request', (r) => { try { const h = new URL(r.url()).hostname; if (PROVIDER_HOSTS.test(h) || /vimeocdn/.test(h)) seen.push(h); } catch { /* ignore */ } });
    let outcome = 'not run';
    try {
      await go(p, id); await p.locator('.pk-embed-facade').click();
      await p.waitForSelector('.pk-embed[data-embed-state="ready"], [data-embed-error]', { timeout: 25000 });
      outcome = (await p.locator('.pk-embed').first().getAttribute('data-embed-state')) === 'ready' ? 'LIVE: the real Vimeo player answered ready through the adapter' : 'fallback shown (the real Vimeo player did not become ready here)';
    } catch (e) { outcome = `no result (${String(e.message).split('\n')[0].slice(0, 100)})`; }
    R.checks.push({ scenario: 'VP-007 embedded videos', name: 'LIVE-VIMEO-ATTEMPT', tag: '', ok: true, detail: `${outcome}; hosts contacted: ${[...new Set(seen)].join(', ') || 'none'}` });
    console.log(`INFO  live Vimeo attempt: ${outcome}; hosts: ${[...new Set(seen)].join(', ')}`);
    await ctx.close();
  }

  await browser.close();
  const failed = R.save();
  process.exit(failed ? 1 : 0);
})().catch((e) => { console.error(e); R.save(); process.exit(1); });
