// Deep-dive recorder v2: local dev server, REAL MuAPI through the sandbox proxy (spends credits), visible cursor, timed marks.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path'), cp = require('child_process'), crypto = require('crypto');
const REPO = process.env.REPO_ROOT || path.resolve(__dirname, '../../../..');
const ORIGIN = process.env.DEMO_BASE_URL || 'http://localhost:3111';
if (!['localhost', '127.0.0.1'].includes(new URL(ORIGIN).hostname)) throw new Error('refusing non-local DEMO_BASE_URL: this recorder sets an auth-bypass cookie and spends real credits');
const MAX_USD = parseFloat(process.env.MAX_USD || '0.5'); // per-generation cost ceiling; set EST_USD when the studio shows no estimate
const CACHE = path.join(__dirname, 'webm_cache'); fs.mkdirSync(CACHE, { recursive: true });
const abs = (p) => path.join(REPO, p);

const MEDIA = {
  image: [
    'public/media/promptfeed/previews/2783_premium-photorealistic-fashion-commercial-and-behind-the-sce.jpg',
    'public/academy/07-ai-product-photography/templates/examples/perfume-bottle-studio.jpg',
    'public/academy/05-ai-avatars-and-influencers/templates/examples/emma-master.jpg',
    'public/academy/08-ai-fashion-and-virtual-tryon/templates/examples/fashion-lookbook-model.jpg',
  ],
  video: [
    'public/media/promptfeed/videos/1521_luxury-diamond-ring-commercial-storyboard.mp4',
    'public/media/recast-example/source-performance.mp4',
  ],
  audio: [
    'public/motion-studio/bgmlib/tonight-hiphop.mp3', 'public/motion-studio/bgmlib/cat-walk.mp3',
    'public/motion-studio/bgmlib/g-eazy-nba-type.mp3', 'public/motion-studio/bgmlib/house-vibez.mp3',
  ],
};
const CT = { '.jpg': 'image/jpeg', '.png': 'image/png', '.mp4': 'video/mp4', '.webm': 'video/webm', '.mp3': 'audio/mpeg' };
const toWebm = (file) => {
  const out = path.join(CACHE, crypto.createHash('md5').update(file).digest('hex') + '.webm');
  if (!fs.existsSync(out)) cp.execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', file, '-c:v', 'libvpx-vp9', '-b:v', '1200k', '-deadline', 'realtime', '-cpu-used', '8', '-an', out]);
  return out;
};

exports.MEDIA = MEDIA; exports.abs = abs; exports.ORIGIN = ORIGIN;

exports.start = async (name, opts = {}) => {
  const record = opts.record !== false;
  const b = await chromium.launch();
  const vdir = path.join(__dirname, 'vid_' + name);
  const ctx = await b.newContext({ viewport: { width: 1440, height: 810 }, ...(record ? { recordVideo: { dir: vdir, size: { width: 1440, height: 810 } } } : {}) });
  await ctx.addCookies([{ name: '__e2e_auth_bypass', value: '1', url: ORIGIN }]);
  // Key the browser sends as x-api-key. In the cloud sandbox any dummy value is replaced by the egress proxy for api.muapi.ai;
  // elsewhere set MUAPI_KEY in the environment (never commit or print it).
  const BROWSER_KEY = process.env.MUAPI_KEY || 'demo-dummy';
  await ctx.addInitScript(({ KEY, LOCAL_ORIGIN }) => {
    // Runs in every frame: only the local app origin may receive the key (a third-party frame must not).
    if (location.origin !== LOCAL_ORIGIN) return;
    try { localStorage.setItem('muapi_key', KEY); localStorage.setItem('openai_key', 'demo-dummy-openai'); } catch (e) {}
    const mk = () => {
      if (document.getElementById('__cur')) return;
      const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none!important}'; document.documentElement.appendChild(s);
      const d = document.createElement('div'); d.id = '__cur';
      d.style.cssText = 'position:fixed;z-index:2147483647;width:26px;height:26px;border-radius:50%;background:rgba(34,211,238,.35);border:3px solid #22d3ee;pointer-events:none;left:-50px;top:-50px;transform:translate(-50%,-50%);box-shadow:0 0 14px #22d3ee';
      document.documentElement.appendChild(d);
      addEventListener('mousemove', e => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true);
      addEventListener('mousedown', () => d.style.transform = 'translate(-50%,-50%) scale(.6)', true);
      addEventListener('mouseup', () => d.style.transform = 'translate(-50%,-50%) scale(1)', true);
    };
    document.addEventListener('DOMContentLoaded', mk); if (document.readyState !== 'loading') mk();
  }, { KEY: BROWSER_KEY, LOCAL_ORIGIN: new URL(ORIGIN).origin });
  const page = await ctx.newPage();
  const state = { kind: 'image', n: 0, apiErrors: [], external: [], requests: [], failures: [], lastEst: null };
  const pick = (k, i) => abs(MEDIA[k][i % MEDIA[k].length]);
  const mediaUrl = (k, i) => `${ORIGIN}/__demo_media__/${k}/${i}.${k === 'image' ? 'jpg' : k === 'video' ? 'mp4' : 'mp3'}`;

  await page.route(`${ORIGIN}/__demo_media__/**`, async (route) => {
    const m = new URL(route.request().url()).pathname.match(/__demo_media__\/(image|video|audio|sink)(?:\/(\d+))?/);
    if (!m || m[1] === 'sink') return route.fulfill({ status: 200, body: '' });
    const k = m[1]; const file = pick(k, Number(m[2] || 0));
    if (k === 'video') { const w = toWebm(file); return route.fulfill({ status: 200, contentType: 'video/webm', body: fs.readFileSync(w) }); }
    return route.fulfill({ status: 200, contentType: CT[path.extname(file)], body: fs.readFileSync(file) });
  });
  // real MuAPI: generation routes are NOT mocked (v2). The studio calls the legacy /api/api/v1 path, which has no local
  // test bypass; send it to /api/v1, the same proxy with the bypass, so the real backend still answers.
  await page.route('**/api/api/v1/**', (route) => route.continue({ url: route.request().url().replace('/api/api/v1/', '/api/v1/') }));
  // cost guard: a generation POST is allowed only for the model whose estimate was just read, at or under MAX_USD,
  // and each authorization is spent by one POST. EST_USD (manual) also covers exactly one POST.
  const modelOf = (u) => { const p = new URL(u).pathname; const m = p.match(/models\/([^/]+)\/estimate[-_]cost/) || p.match(/\/v1\/([^/]+)$/); return m ? m[1] : null; };
  page.on('response', async (x) => { if (/estimate[-_]cost/.test(x.url())) { try { const j = await x.json(); state.lastEst = { model: modelOf(x.url()), usd: Number(j.cost ?? j.estimated_cost), t: Date.now() }; } catch (e) {} } });
  let manualSpent = false;
  // Thumbnail Studio calls https://api.muapi.ai directly from the browser; send it through the local authenticated proxy too
  // route.continue() can't change protocol (https -> http), so fetch the local proxy ourselves and fulfill the page's request.
  const CORS = { 'access-control-allow-origin': ORIGIN, 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS', 'access-control-allow-credentials': 'true' };
  await page.route('https://api.muapi.ai/api/v1/**', async (route) => {
    const rq = route.request();
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: CORS });
    const headers = { ...rq.headers() }; for (const h of ['host', 'content-length', 'origin', 'referer']) delete headers[h];
    const res = await ctx.request.fetch(rq.url().replace('https://api.muapi.ai/api/v1/', ORIGIN + '/api/v1/'), { method: rq.method(), headers, data: rq.postDataBuffer() || undefined, failOnStatusCode: false, timeout: 120000 });
    return route.fulfill({ status: res.status(), headers: { ...res.headers(), ...CORS }, body: await res.body() });
  });
  await page.route(/\/api(\/api)?\/v1\//, async (route) => {
    const rq = route.request(); const u = rq.url();
    if (rq.method() === 'POST' && !/estimate[-_]cost|upload|library|auth|account|history|predictions/.test(u)) {
      if (process.env.DRY === '1') { console.log('DRY run: generation POST blocked', new URL(u).pathname); return route.abort(); }
      const manual = parseFloat(process.env.EST_USD || '');
      const model = modelOf(u); const e = state.lastEst;
      let est = null;
      if (e && e.model && model && e.model === model && Date.now() - e.t < 120000) est = e.usd;
      else if (Number.isFinite(manual) && !manualSpent) { est = manual; manualSpent = true; }
      if (est == null || !(est <= MAX_USD)) { state.failures.push('cost guard blocked ' + new URL(u).pathname); console.log('COST GUARD blocked', new URL(u).pathname, 'model', model, 'estimate', est, 'ceiling', MAX_USD); return route.abort(); }
      state.lastEst = null;
    }
    return route.fallback();
  });
  await page.route('**/api/assets/library/upload', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ uploadUrl: `${ORIGIN}/__demo_media__/sink`, url: mediaUrl('image', 0), storagePath: 'demo/sample' }) }));
  await page.route(/\/api\/assets\/library(\?.*)?$/, (route) => {
    const m = route.request().method();
    const lib = state.library || [];
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(m === 'GET' ? { assets: lib } : { asset: { id: '00000000-0000-4000-8000-000000000000' } }) });
  });
  await page.route('**/api/help/chat', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: '{}' }));
  await page.route((u) => u.origin === new URL(ORIGIN).origin && u.pathname === '/api/auth/muapi-key', (route) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ key: BROWSER_KEY, openaiKey: 'demo-dummy-openai' }) }));
  page.on('response', (r) => { const u = r.url(); if (u.startsWith(ORIGIN) && /\/api\//.test(u) && r.status() >= 400) state.apiErrors.push(`${r.status()} ${new URL(u).pathname}`); });
  page.on('request', (r) => { if (/fal\.run|replicate\.com|api\.openai\.com|elevenlabs\.io/.test(r.url())) state.external.push(r.url()); });
  page.on('dialog', (d) => { console.log('DIALOG', d.message().slice(0, 100)); d.accept().catch(() => {}); });
  page.on('pageerror', (e) => console.log('PAGEERR', e.message.slice(0, 120)));

  const T0 = Date.now(); const marks = []; const track = []; let n = 0;
  const tnow = () => +((Date.now() - T0) / 1000).toFixed(2);
  const api = {
    page, ctx, state, marks,
    mark: (l) => { marks.push([+((Date.now() - T0) / 1000).toFixed(1), l]); console.log('MARK', marks[marks.length - 1].join(' ')); },
    shot: (l) => page.screenshot({ path: path.join(__dirname, `s_${name}_${String(++n).padStart(2, '0')}_${l}.png`) }),
    wait: (ms) => page.waitForTimeout(ms),
    move: async (loc) => { await loc.scrollIntoViewIfNeeded(); const bb = await loc.boundingBox(); if (!bb) return; const t0 = tnow(); await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 26 }); track.push({ k: 'move', t0, t: tnow(), x: Math.round(bb.x), y: Math.round(bb.y), w: Math.round(bb.width), h: Math.round(bb.height) }); await page.waitForTimeout(300); },
    click: async (loc, pause = 700) => { await api.move(loc); if (track.length) { const m = track[track.length - 1]; track.push({ ...m, k: 'click', t: tnow() }); } try { await loc.click({ timeout: 6000 }); } catch (e) { await loc.click({ force: true, timeout: 6000 }); } await page.waitForTimeout(pause); },
    hover: async (loc, pause = 900) => { await api.move(loc); if (track.length) { const m = track[track.length - 1]; track.push({ ...m, k: 'hover', t: tnow() }); } await page.waitForTimeout(pause); },
    type: async (loc, text, pause = 500) => { await api.click(loc, 200); await loc.fill(''); await loc.pressSequentially(text, { delay: 45 }); await page.waitForTimeout(pause); },
    upload: async (loc, files, pause = 1500) => { await loc.setInputFiles(files); await page.waitForTimeout(pause); },
    goto: async (p) => { await page.goto(ORIGIN + p, { waitUntil: 'domcontentloaded', timeout: 240000 }); await page.waitForTimeout(1800); },
    text: () => page.evaluate(() => document.body.innerText),
    step: async (nm, fn) => { try { api.mark(nm); await fn(); } catch (e) { state.failures.push(nm); console.log('FAIL', nm, '::', e.message.split('\n').slice(0,14).join(' ').slice(0, 1200)); await api.shot('FAIL_' + nm.replace(/\W+/g, '_')); } },
    // call markToasts() right before clicking Generate; waitDone then needs a NEW "generation complete" toast
    // earlier toasts last ~12s; wait for them to clear so an expiring old toast can't cancel out the new one
    markToasts: async () => { await page.waitForFunction(() => !/generation complete/i.test(document.body.innerText), null, { timeout: 20000 }); state.toasts = await page.getByText(/generation complete/i).count(); },
    waitDone: async (ms = 170000) => { const base = state.toasts || 0; await page.waitForFunction((n) => (document.body.innerText.match(/generation complete/gi) || []).length > n, base, { timeout: ms }); await page.waitForTimeout(1500); },
    done: async () => {
      fs.writeFileSync(path.join(__dirname, `marks_${name}.json`), JSON.stringify(marks, null, 1)); fs.writeFileSync(path.join(__dirname, `track_${name}.json`), JSON.stringify(track));
      console.log('STATS apiErrors', JSON.stringify([...new Set(state.apiErrors)]), 'external', state.external.length);
      await page.close(); const v = await page.video(); await ctx.close(); await b.close(); const p = v ? await v.path() : null; console.log('VIDEO', p); if (state.failures.length) { console.log('FAILURES', JSON.stringify(state.failures)); process.exitCode = 1; } return p;
    },
  };
  return api;
};
