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
      if (process.env.DRY === '1') { console.log('DRY run: generation POST blocked', new URL(u).pathname, (rq.postData() || '').slice(0, 400)); return route.abort(); }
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
  // Agents / Workflows / Storyboard pages call app routes that need a signed-in entitlement the local rig does not have. Their
  // handlers only forward to MuAPI, so forward the same request to MuAPI ourselves (the sandbox proxy adds the account's key).
  // Reads pass; a POST that can spend credits needs EST_USD (one POST per authorization) and is blocked in DRY mode.
  let directSpent = false;
  const DIRECT = [[/^\/api\/agents(\/.*)?$/, 'https://api.muapi.ai/agents$1'], [/^\/api\/workflow(\/.*)?$/, 'https://api.muapi.ai/workflow$1'], [/^\/api\/storyboard(\/.*)?$/, 'https://api.muapi.ai/api/storyboard$1']];
  if (process.env.DIRECT_SHIM === '1') await page.route((u) => u.origin === new URL(ORIGIN).origin && DIRECT.some(([re]) => re.test(u.pathname)), async (route) => {
    const rq = route.request(); const u = new URL(rq.url());
    const [re, to] = DIRECT.find(([r]) => r.test(u.pathname));
    const url = u.pathname.replace(re, (m, g1) => to.replace('$1', g1 || '')) + u.search;
    const isRead = rq.method() === 'GET' || rq.method() === 'HEAD' || rq.method() === 'OPTIONS' || /estimate|cost|price/.test(u.pathname);
    if (!isRead) {
      if (process.env.DRY === '1') { console.log('DRY run: direct POST blocked', rq.method(), u.pathname); return route.abort(); }
      const manual = parseFloat(process.env.EST_USD || '');
      if (!(Number.isFinite(manual) && !directSpent && manual <= MAX_USD) && !(process.env.DIRECT_FREE === '1')) { state.failures.push('cost guard blocked ' + u.pathname); console.log('COST GUARD blocked direct', rq.method(), u.pathname); return route.abort(); }
      if (process.env.DIRECT_FREE !== '1') directSpent = true;
    }
    const headers = { ...rq.headers() }; for (const h of ['host', 'content-length', 'origin', 'referer', 'cookie']) delete headers[h];
    const res = await ctx.request.fetch(url, { method: rq.method(), headers, data: rq.postDataBuffer() || undefined, failOnStatusCode: false, timeout: 180000 });
    console.log('DIRECT', rq.method(), u.pathname, '->', res.status());
    const oh = { ...res.headers() }; delete oh['content-encoding']; delete oh['content-length']; delete oh['transfer-encoding'];
    return route.fulfill({ status: res.status(), headers: oh, body: await res.body() });
  });
  // Photo Studio's route needs a signed-in entitlement + Supabase, and it posts to /api/v1/gpt-image-2, which MuAPI answers 404 (the
  // endpoint is gpt-image-2-text-to-image). PHOTO_SHIM=1 answers the studio's own calls with the same contract ({data:{...}}) but runs the
  // real shot on MuAPI nano-banana-edit with the prompt the route builds. One POST per EST_USD authorization; DRY blocks it.
  if (process.env.PHOTO_SHIM === '1') {
    let photoSpent = false; const ok = (data, status = 200) => ({ status, contentType: 'application/json', body: JSON.stringify({ data }) });
    await page.route((u) => u.origin === new URL(ORIGIN).origin && u.pathname === '/api/photo-studio', async (route) => {
      const rq = route.request(); const u = new URL(rq.url());
      if (rq.method() === 'POST') {
        if (process.env.DRY === '1') { console.log('DRY run: photo-studio POST blocked'); return route.abort(); }
        const manual = parseFloat(process.env.EST_USD || '');
        if (!(Number.isFinite(manual) && manual <= MAX_USD && !photoSpent)) { console.log('COST GUARD blocked photo-studio POST'); state.failures.push('cost guard blocked photo-studio'); return route.abort(); }
        photoSpent = true;
        const b = JSON.parse(rq.postData() || '{}');
        const prompt = ['Professional product photography', b.category ? `of a ${b.category} product` : '', `in a ${b.style} style`, 'clean commercial studio lighting, high-resolution, e-commerce shot'].filter(Boolean).join(', ');
        const payload = { prompt, aspect_ratio: '1:1' }; if (b.product_url) payload.images_list = [b.product_url];
        const res = await ctx.request.post('https://api.muapi.ai/api/v1/nano-banana-edit', { data: payload, failOnStatusCode: false, timeout: 60000 });
        const j = await res.json().catch(() => ({})); console.log('PHOTO submit', res.status(), j.request_id || JSON.stringify(j).slice(0, 120), j.cost ? JSON.stringify(j.cost) : '');
        state.photoPrompt = prompt; state.photoReq = j.request_id;
        return j.request_id ? route.fulfill(ok({ requestId: j.request_id, status: 'pending' })) : route.fulfill({ status: 500, contentType: 'application/json', body: JSON.stringify({ error: { code: 'submit_failed', message: 'MuAPI submit failed' } }) });
      }
      const id = u.searchParams.get('requestId');
      if (id) {
        const res = await ctx.request.get(`https://api.muapi.ai/api/v1/predictions/${id}/result`, { failOnStatusCode: false, timeout: 60000 }); const j = await res.json().catch(() => ({}));
        const st = String(j.status || '').toLowerCase();
        if (['completed', 'succeeded', 'success'].includes(st)) return route.fulfill(ok({ status: 'completed', image_url: (j.outputs && j.outputs[0]) || j.url || '' }));
        if (['failed', 'error'].includes(st)) return route.fulfill({ status: 502, contentType: 'application/json', body: JSON.stringify({ error: { code: 'generation_failed', message: 'Generation failed' } }) });
        return route.fulfill(ok({ status: 'pending' }));
      }
      return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ data: [], pagination: { page: 1, pageSize: 20, total: 0, totalPages: 1 } }) });
    });
  }
  // Library uploads: the studio asks for an upload slot, PUTs the user's file to it, then sends the slot's public URL to MuAPI. Keep the
  // file for real: capture the PUT, upload it to MuAPI (same host the studios use), and swap the slot URL for the real one in the
  // generation request body.
  state.uploads = {}; let upN = 0;
  await page.route('**/api/assets/library/upload', async (route) => {
    let body = {}; try { body = JSON.parse(route.request().postData() || '{}'); } catch (e) {}
    const id = ++upN; const ext = (String(body.fileName || body.name || '').match(/\.(\w{2,4})$/) || [, ''])[1] || (/video/.test(body.contentType || body.type || '') ? 'mp4' : 'jpg');
    state.uploads[id] = { slot: `${ORIGIN}/__demo_media__/up/${id}.${ext}`, real: null, ext };
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ uploadUrl: `${ORIGIN}/__demo_media__/sink/${id}`, url: state.uploads[id].slot, storagePath: 'demo/upload-' + id }) });
  });
  await page.route(`${ORIGIN}/__demo_media__/sink/*`, async (route) => {
    const rq = route.request(); const id = Number(new URL(rq.url()).pathname.split('/').pop()); const u = state.uploads[id];
    if (u && rq.postDataBuffer()) {
      const res = await ctx.request.post('https://api.muapi.ai/api/v1/upload_file', { multipart: { file: { name: 'upload.' + u.ext, mimeType: u.ext === 'mp4' ? 'video/mp4' : 'image/' + (u.ext === 'png' ? 'png' : 'jpeg'), buffer: rq.postDataBuffer() } }, failOnStatusCode: false, timeout: 180000 });
      try { u.real = (await res.json()).url; console.log('UPLOAD', id, u.real ? 'ok' : 'no url'); } catch (e) { console.log('UPLOAD failed', id); }
    }
    return route.fulfill({ status: 200, body: '' });
  });
  await page.route(/\/api(\/api)?\/v1\/(?!upload|account|history|predictions|models)/, async (route) => {
    const rq = route.request();
    if (rq.method() !== 'POST') return route.fallback();
    let data = rq.postData(); if (!data) return route.fallback();
    let changed = false;
    for (const u of Object.values(state.uploads)) if (u.real && data.includes(u.slot)) { data = data.split(u.slot).join(u.real); changed = true; }
    return changed ? route.fallback({ postData: data }) : route.fallback();
  });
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
