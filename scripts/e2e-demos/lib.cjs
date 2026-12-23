// Shared helpers for the demo recordings. STAND-IN DATA, NOT PRODUCTION: every frame carries a label saying so.
const { chromium } = require('playwright'); const fs = require('fs'); const path = require('path'); const os = require('os');
const OUT_DIR = path.resolve(__dirname, '../../docs/marketing/demos');
const LABEL = 'STAND-IN DATA, NOT PRODUCTION';
// Adds a fixed bar (label + caption) to every document, including iframes. Caption text is set with setCaption().
const bannerInit = (label) => {
  const add = () => {
    if (window.top !== window || document.getElementById('__demo_bar') || !document.body) return;
    const d = document.createElement('div'); d.id = '__demo_bar';
    d.style.cssText = 'position:fixed;left:0;right:0;bottom:0;z-index:2147483647;background:rgba(10,10,10,.88);color:#fff;font:600 14px/1.3 system-ui,sans-serif;padding:7px 14px;display:flex;gap:12px;align-items:center;pointer-events:none';
    d.innerHTML = '<span style="background:#f5b301;color:#111;padding:2px 8px;border-radius:4px;font-weight:800;letter-spacing:.04em">' + label + '</span><span id="__demo_cap"></span>';
    document.body.appendChild(d);
  };
  document.addEventListener('DOMContentLoaded', add); window.addEventListener('load', add); setInterval(() => { add(); const e = document.getElementById('__demo_cap'); if (e && window.name && e.textContent !== window.name) e.textContent = window.name; }, 300);
};
async function open({ name, width = 1280, height = 720, args = [], baseURL, cookies = [], label = LABEL }) {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'demo-'));
  const browser = await chromium.launch({ args: ['--no-proxy-server', '--autoplay-policy=no-user-gesture-required', ...args] });
  const ctx = await browser.newContext({ viewport: { width, height }, recordVideo: { dir: tmp, size: { width, height } } });
  if (cookies.length) await ctx.addCookies(cookies);
  await ctx.addInitScript(bannerInit, label);
  const page = await ctx.newPage();
  const caption = async (t) => { await page.evaluate((x) => { window.name = x; const e = document.getElementById('__demo_cap'); if (e) e.textContent = x; }, t).catch(() => {}); };
  const finish = async (trimStart = 0) => {
    const v = page.video(); await ctx.close(); await browser.close();
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const dest = path.join(OUT_DIR, name + '.webm'); await v.saveAs(dest).catch(() => fs.copyFileSync(path.join(tmp, fs.readdirSync(tmp)[0]), dest));
    fs.rmSync(tmp, { recursive: true, force: true });
    if (trimStart > 0) { // drop the blank first seconds while the page loads (needs ffmpeg)
      const t = dest + '.trim.webm';
      require('child_process').execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-ss', String(trimStart), '-i', dest, '-c:v', 'libvpx', '-crf', '10', '-b:v', '1500k', '-an', t]);
      fs.renameSync(t, dest);
    }
    const kb = Math.round(fs.statSync(dest).size / 1024); console.log(`saved ${dest} (${kb} KB)`); return dest;
  };
  return { page, ctx, caption, finish };
}
const json = (route, obj, status = 200) => route.fulfill({ status, contentType: 'application/json', body: JSON.stringify(obj) });
module.exports = { open, json, OUT_DIR, LABEL, bannerInit };
