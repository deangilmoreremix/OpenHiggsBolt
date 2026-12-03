const { chromium } = require('playwright');
const fs = require('fs');
exports.start = async (name, record = true) => {
  const b = await chromium.launch({ args: ['--enable-unsafe-webgpu', '--use-angle=swiftshader', '--enable-features=Vulkan'] });
  const ctx = await b.newContext({ viewport: { width: 1440, height: 810 }, ...(record ? { recordVideo: { dir: `vid_${name}`, size: { width: 1440, height: 810 } } } : {}) });
  await ctx.addInitScript(() => {
    const mk = () => {
      if (document.getElementById('__cur')) return;
      const d = document.createElement('div'); d.id = '__cur';
      d.style.cssText = 'position:fixed;z-index:2147483647;width:26px;height:26px;border-radius:50%;background:rgba(34,211,238,.35);border:3px solid #22d3ee;pointer-events:none;left:-50px;top:-50px;transform:translate(-50%,-50%);box-shadow:0 0 14px #22d3ee;transition:transform .08s';
      document.documentElement.appendChild(d);
      addEventListener('mousemove', e => { d.style.left = e.clientX + 'px'; d.style.top = e.clientY + 'px'; }, true);
      addEventListener('mousedown', () => d.style.transform = 'translate(-50%,-50%) scale(.6)', true);
      addEventListener('mouseup', () => d.style.transform = 'translate(-50%,-50%) scale(1)', true);
    };
    document.addEventListener('DOMContentLoaded', mk); if (document.readyState !== 'loading') mk();
  });
  const cp = require('child_process'), crypto = require('crypto');
  fs.mkdirSync('webm_cache', { recursive: true });
  await ctx.route(/\.mp4(\?.*)?$/, async (route) => {
    try {
      const url = route.request().url(); const h = crypto.createHash('md5').update(url.split('?')[0]).digest('hex');
      const out = `webm_cache/${h}.webm`;
      if (!fs.existsSync(out)) {
        const resp = await route.fetch(); const body = await resp.body(); const inp = `webm_cache/${h}.mp4`; fs.writeFileSync(inp, body);
        cp.execFileSync('ffmpeg', ['-y', '-v', 'error', '-i', inp, '-c:v', 'libvpx-vp9', '-b:v', '1500k', '-deadline', 'realtime', '-cpu-used', '8', '-c:a', 'libopus', out]);
      }
      await route.fulfill({ status: 200, contentType: 'video/webm', body: fs.readFileSync(out), headers: { 'access-control-allow-origin': '*' } });
    } catch (e) { await route.continue(); }
  });
  const page = await ctx.newPage();
  let n = 0;
  const api = {
    b, ctx, page,
    shot: async (l) => page.screenshot({ path: `s_${name}_${String(++n).padStart(2, '0')}_${l}.png` }),
    wait: (ms) => page.waitForTimeout(ms),
    move: async (loc) => { await loc.scrollIntoViewIfNeeded(); const bb = await loc.boundingBox(); if (!bb) return; await page.mouse.move(bb.x + bb.width / 2, bb.y + bb.height / 2, { steps: 28 }); await page.waitForTimeout(350); },
    click: async (loc) => { await api.move(loc); await loc.click(); await page.waitForTimeout(500); },
    type: async (loc, text) => { await api.click(loc); await loc.fill(''); await loc.pressSequentially(text, { delay: 55 }); await page.waitForTimeout(400); },
    text: async () => page.evaluate(() => document.body.innerText),
    close: async () => { await page.close(); const v = await page.video(); await ctx.close(); await b.close(); return v ? await v.path() : null; },
  };
  return api;
};
