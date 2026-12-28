// Studio-level checks in real Chromium. STAND-INS: host page (studio-harness.html), signed-in user, Supabase (https://sb.standin.test answers canned data), media.
const { chromium } = require('/tmp/claude-0/ohb-vo06-c/node_modules/playwright-core'); const fs = require('fs');
const BASE = 'http://127.0.0.1:3611'; const CDN = 'https://cdn.standin.test'; const MEDIA = '/tmp/claude-0/vo06c/media/';
const VIDEO = { url: `${CDN}/src_clap.mp4`, duration: 6, hasAudio: true, type: 'upload', width: 1280, height: 720 };
const PROSPECT = { id: 'cann', firstName: 'Ann', lastName: 'Baker', email: 'ann@acme-plumbing.example', company: 'Acme Plumbing', jobTitle: 'Owner', website: 'https://acme-plumbing.example/', address: '', backgroundImage: '', linkedin: '' };
const baseDraft = (extra = {}) => ({ version: 1, video: VIDEO, sourceVideo: VIDEO, voice: { mode: 'stock', stockVoice: 'Wise_Woman', fallbackUrl: `${CDN}/voice.wav`, fallbackDuration: 2 }, greeting: 'Hi {{firstname}}!', header: 'Hi {{firstname}}', message: 'Hello', fallbacks: { firstname: 'there', company: 'your company' }, cta: { enabled: false }, contacts: [PROSPECT], name: 'VO06 stand-in', ...extra });
async function open(browser, { draft = baseDraft(), fresh = true, ctx: given = null } = {}) {
  const ctx = given || await browser.newContext({ viewport: { width: 1440, height: 900 }, acceptDownloads: true });
  const page = await ctx.newPage(); const state = { requests: [], blocked: [], errors: [], uploads: 0 };
  page.on('pageerror', (e) => state.errors.push(String(e.message || e)));
  if (!given) {
    await ctx.addInitScript(({ draft, done }) => { try { if (!sessionStorage.getItem('seeded')) { sessionStorage.setItem('seeded', '1'); if (draft) localStorage.setItem('outreach-draft-v1', JSON.stringify(draft)); localStorage.setItem('smartvideo-outreach-onboarding-v1:user_standin', JSON.stringify(done)); } } catch (e) { /* */ } }, { draft: fresh ? draft : null, done: { step: 6, completedAt: '2026-12-01T10:00:00.000Z', firstVideo: 'later' } });
    await ctx.route(/^https?:\/\/(?!127\.0\.0\.1)/, async (route) => {
      const url = new URL(route.request().url()); state.requests.push(url.host + url.pathname);
      if (url.hostname === 'cdn.standin.test') { const f = MEDIA + url.pathname.slice(1); const type = f.endsWith('.png') ? 'image/png' : f.endsWith('.wav') ? 'audio/wav' : f.endsWith('.webm') ? 'video/webm' : 'video/mp4'; if (!fs.existsSync(f)) return route.fulfill({ status: 404, body: '' }); return route.fulfill({ status: 200, path: f, headers: { 'access-control-allow-origin': '*', 'content-type': type } }); }
      if (url.hostname === 'unpkg.com') { const f = url.pathname.split('/').pop(); return route.fulfill({ path: '/tmp/claude-0/-home-user-remix-new-editor/911e57da-78f2-5483-bae8-d3c20b2ee752/scratchpad/core/' + f, headers: { 'access-control-allow-origin': '*', 'content-type': f.endsWith('.wasm') ? 'application/wasm' : 'text/javascript' } }); }
      if (url.hostname === 'sb.standin.test') {
        if (/\/storage\/v1\/object\/public\//.test(url.pathname)) return route.fulfill({ status: 200, path: MEDIA + 'src_clap.mp4', headers: { 'access-control-allow-origin': '*', 'content-type': 'video/mp4' } });
        if (/\/storage\/v1\/object\//.test(url.pathname)) { state.uploads++; return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '{"Key":"standin"}' }); }
        return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'access-control-allow-origin': '*' }, body: '[]' });
      }
      state.blocked.push(url.host + url.pathname); return route.abort();
    });
    await ctx.route(/\/api\//, (route) => { state.blocked.push('api ' + new URL(route.request().url()).pathname); route.fulfill({ status: 404, contentType: 'application/json', body: '{}' }); });
  }
  // every request the page, its iframes and workers make, including same-origin ones
  page.on('request', (r) => { const u = new URL(r.url()); if (u.hostname === '127.0.0.1') state.requests.push('local ' + u.pathname); });
  await page.goto(`${BASE}/harness.html`);
  await page.waitForSelector('#studio'); await page.waitForTimeout(2500);
  const frame = () => page.frames().find((x) => x !== page.mainFrame());
  return { ctx, page, state, frame };
}
module.exports = { chromium, BASE, CDN, VIDEO, PROSPECT, baseDraft, open, launch: () => chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server'] }) };
