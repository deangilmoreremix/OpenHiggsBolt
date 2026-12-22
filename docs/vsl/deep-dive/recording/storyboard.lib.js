// Storyboard how-to recorder helpers: real local app (demo bypass), mocked OpenAI so no credits are spent, visible cursor, timed marks.
const { chromium } = require('playwright');
const fs = require('fs'), path = require('path');
const ORIGIN = process.env.DEMO_BASE_URL || 'http://127.0.0.1:3111';
if (!['localhost', '127.0.0.1'].includes(new URL(ORIGIN).hostname)) throw new Error('refusing non-local DEMO_BASE_URL: this recorder sets an auth-bypass cookie');
// Mocked "generated" frames: four 1024x576 JPEGs named alarm/phone/coffee/trail (.png). Set SB_IMG_DIR to their folder.
const IMG = process.env.SB_IMG_DIR || path.join(__dirname, 'img');
// Where recordings, marks and screenshots go (assemble.py reads them as DD_WORK).
const OUT = process.env.DD_WORK || __dirname;
const png = (k) => fs.readFileSync(path.join(IMG, k + '.png')).toString('base64');
const PLAN = { frames: [
  { scene: 1, shot: 'Close-Up', camera: 'Static', duration: 5, visual: 'A glowing digital alarm clock on a wooden nightstand reading 6:00 AM, soft golden sunrise through the curtains', narration: 'Six a.m. Right on time.', notes: 'Hook: the alarm clock' },
  { scene: 2, shot: 'Overhead', camera: 'Tilt Down', duration: 5, visual: 'A phone lying on a rumpled bed, its screen lit up, warm morning light across the sheets', narration: 'The house is waking up.', notes: 'The room wakes' },
  { scene: 3, shot: 'Medium Shot', camera: 'Dolly In', duration: 5, visual: 'A coffee machine on a bright kitchen counter starting to brew, steam rising, a hand reaching for a mug', narration: 'Coffee starts itself.', notes: 'The routine' },
  { scene: 4, shot: 'Wide Shot', camera: 'Tracking', duration: 5, visual: 'A hiker with a backpack walking a sunlit forest trail, mist between the trees', narration: 'Then you are out the door. Wake up your way.', notes: 'Payoff and call to action' },
] };
const pickImage = (body) => {
  const t = body.toLowerCase();
  if (/alarm|clock/.test(t)) return 'alarm'; if (/phone|bed/.test(t)) return 'phone'; if (/coffee|mug|brew/.test(t)) return 'coffee'; return 'trail';
};
exports.ORIGIN = ORIGIN; exports.PLAN = PLAN;
exports.start = async (name, opts = {}) => {
  const W = 1440, H = 810; const record = opts.record !== false;
  const b = await chromium.launch();
  const vdir = path.join(OUT, 'vid_' + name);
  // A new run starts clean: an older take's marks or footage must never pair with this run's output.
  for (const f of [`marks_${name}.json`, `marks_${name}.FAILED.json`]) fs.rmSync(path.join(OUT, f), { force: true });
  fs.rmSync(vdir, { recursive: true, force: true });
  const ctx = await b.newContext({ viewport: { width: W, height: H }, ...(record ? { recordVideo: { dir: vdir, size: { width: W, height: H } } } : {}) });
  await ctx.addCookies([{ name: '__e2e_auth_bypass', value: '1', url: ORIGIN }]);
  await ctx.addInitScript(({ LOCAL_ORIGIN, KEYS }) => {
    if (location.origin !== LOCAL_ORIGIN) return;
    try { if (KEYS) localStorage.setItem('openai_key', btoa('muapi_2024_sk-demo-not-a-real-key')); } catch (e) {}
    // Recorder only: Clerk is unreachable in this sandbox; a loaded, signed-out stand-in lets the studio fall through to the host's access answer.
    if (window !== window.top && !window.Clerk) window.Clerk = { loaded: true, user: null };
    const top = window.top;
    const mk = () => {
      if (window !== top) {   // inside the studio iframe: drive the parent's cursor so it is drawn once, over everything
        addEventListener('mousemove', (e) => { try { const r = window.frameElement.getBoundingClientRect(); const d = top.document.getElementById('__cur'); if (d) { d.style.left = (r.left + e.clientX) + 'px'; d.style.top = (r.top + e.clientY) + 'px'; } } catch (x) {} }, true);
        addEventListener('mousedown', () => { try { top.document.getElementById('__cur').style.transform = 'translate(-50%,-50%) scale(.6)'; } catch (x) {} }, true);
        addEventListener('mouseup', () => { try { top.document.getElementById('__cur').style.transform = 'translate(-50%,-50%) scale(1)'; } catch (x) {} }, true);
        return;
      }
      if (document.getElementById('__cur')) return;
      const s = document.createElement('style'); s.textContent = 'nextjs-portal{display:none!important}'; document.documentElement.appendChild(s);
      const d = document.createElement('div'); d.id = '__cur';
      d.style.cssText = 'position:fixed;z-index:2147483647;width:26px;height:26px;border-radius:50%;background:rgba(34,211,238,.35);border:3px solid #22d3ee;pointer-events:none;left:-50px;top:-50px;transform:translate(-50%,-50%);transition:transform .08s';
      document.documentElement.appendChild(d);
      addEventListener('mousemove', (e) => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true);
      addEventListener('mousedown', () => d.style.transform = 'translate(-50%,-50%) scale(.6)', true);
      addEventListener('mouseup', () => d.style.transform = 'translate(-50%,-50%) scale(1)', true);
    };
    document.addEventListener('DOMContentLoaded', mk); if (document.readyState !== 'loading') mk();
  }, { LOCAL_ORIGIN: new URL(ORIGIN).origin, KEYS: opts.keys !== false });
  const page = await ctx.newPage();
  const state = { openai: [], failures: [], images: 0 };
  const json = (route, data, ms = 0) => setTimeout(() => route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: JSON.stringify(data) }).catch(() => {}), ms);
  const cors = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': 'GET,POST,OPTIONS' };
  await page.route('https://api.openai.com/**', async (route) => {
    const rq = route.request(); const u = new URL(rq.url()); state.openai.push(rq.method() + ' ' + u.pathname);
    if (rq.method() === 'OPTIONS') return route.fulfill({ status: 204, headers: cors });
    if (u.pathname.endsWith('/chat/completions')) return json(route, { choices: [{ message: { content: JSON.stringify(PLAN) } }] }, opts.planMs ?? 2600);
    if (u.pathname.endsWith('/responses')) {
      const k = pickImage(rq.postData() || ''); state.images++;
      return json(route, { id: 'resp_demo_' + state.images, output: [{ type: 'image_generation_call', id: 'ig_demo_' + state.images, status: 'completed', result: png(k), revised_prompt: '' }], usage: {} }, (opts.imageMs ?? 3200) + Math.floor(Math.random() * 900));
    }
    return route.fulfill({ status: 404, headers: cors, body: '{}' });
  });
  await page.route('https://placeholder.supabase.co/**', (route) => route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: '[]' }));
  await page.route('https://example.clerk.accounts.dev/**', (route) => route.abort());
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.abort());
  page.on('dialog', (d) => { console.log('DIALOG', d.message().slice(0, 100)); d.accept().catch(() => {}); });
  page.on('pageerror', (e) => { if (!/Clerk/.test(e.message)) console.log('PAGEERR', e.message.slice(0, 140)); });
  const T0 = Date.now(); const marks = [];
  const api = {
    page, ctx, state, marks,
    // By src, not title: the shell's tooltip layer removes an element's title attribute on hover.
    frame: () => page.frameLocator('iframe[src*="/video-outreach-app/storyboard.html"]'),
    mark: (l) => { marks.push([+((Date.now() - T0) / 1000).toFixed(1), l]); console.log('MARK', marks[marks.length - 1].join(' ')); },
    shot: (l) => page.screenshot({ path: path.join(OUT, `s_${name}_${l}.png`) }),
    wait: (ms) => page.waitForTimeout(ms),
    move: async (loc, steps = 18) => { await loc.scrollIntoViewIfNeeded(); const bb = await loc.boundingBox(); if (!bb) return; await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps }); },
    click: async (loc, pause = 700) => { await api.move(loc); await loc.click({ timeout: 8000 }); await page.waitForTimeout(pause); },
    hover: async (loc, pause = 900) => { await api.move(loc); await page.waitForTimeout(pause); },
    type: async (loc, text, pause = 500) => { await api.click(loc, 200); await loc.fill(''); await loc.pressSequentially(text, { delay: 38 }); await page.waitForTimeout(pause); },
    goto: async (p) => { await page.goto(ORIGIN + p, { waitUntil: 'domcontentloaded', timeout: 240000 }); await page.waitForTimeout(1500); },
    // Recorder only: Clerk is unreachable here. A loaded, signed-out stand-in inside the studio iframe lets it use the host's access answer.
    unlock: async () => { await api.frame().locator('body').evaluate(() => { window.Clerk = { loaded: true, user: null }; }); },
    step: async (nm, fn) => { try { api.mark(nm); await fn(); } catch (e) { state.failures.push(nm); console.log('FAIL', nm, '::', e.message.split('\n').slice(0, 6).join(' ').slice(0, 500)); await api.shot('FAIL_' + nm.replace(/\W+/g, '_')).catch(() => {}); } },
    done: async () => {
      // A run with a failed step must not feed assemble.py: its marks go to a .FAILED file the assembler never reads.
      fs.writeFileSync(path.join(OUT, state.failures.length ? `marks_${name}.FAILED.json` : `marks_${name}.json`), JSON.stringify(marks, null, 1));
      console.log('OPENAI calls', JSON.stringify(state.openai)); await page.close(); const v = await page.video(); await ctx.close(); await b.close(); const p = v ? await v.path() : null; console.log('VIDEO', p);
      if (state.failures.length) { console.log('FAILURES', JSON.stringify(state.failures)); process.exitCode = 1; }
      return p;
    },
  };
  return api;
};
