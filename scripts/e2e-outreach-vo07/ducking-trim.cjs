// VO-07 review fix: ducking after trimming BOTH ends of a recording whose speech runs without a pause (findings 1 and 3), in a real Chromium
// session through the built studio, then the two exported MP4 files analysed with ffmpeg.
//   bash scripts/e2e-outreach-vo07/make-assets.sh <media dir>      (cont.mp4 = 12 s of continuous speech stand-in)
//   OV_BUILD=<studio build> PORT=3222 node scripts/e2e-outreach/serve.cjs &
//   NODE_PATH=<node_modules with playwright> OV_MEDIA=<media dir> OV_OUT=<dir> OV_FFMPEG_CORE=<dir> node scripts/e2e-outreach-vo07/ducking-trim.cjs
// Setup: cont.mp4 (no captions, so the silence scan finds the speech), keep 3 s to 9 s only, music (a synthetic MP3), voice volume 0 so only the
// music is measured. Export A = ducking on, export B = ducking off, same everything else. The music in A must sit about 9 dB under B for the whole
// kept part. Before the fix the speech 0 to 12 s "ended" outside the kept part and mapped to nothing, so A and B were the same.
// STAND-INS: host page, signed-in user, storage, FFmpeg core served from disk, the media hosts. Evidence level: browser (synthetic).
const fs = require('fs'); const path = require('path');
const L = require('../e2e-outreach/lib.cjs'); const W = require('../e2e-outreach-vo06/workflow-lib.cjs');
const MEDIA = process.env.OV_MEDIA || '/tmp/claude-0/vo07/media'; const OUT = process.env.OV_OUT || '/tmp/claude-0/vo07/out'; fs.mkdirSync(OUT, { recursive: true });
const CORE = process.env.OV_FFMPEG_CORE || '/tmp/claude-0/vo07/core';
const results = []; const facts = {};
const check = (n, ok, d = '') => { results.push({ n, ok: !!ok, d: ok ? '' : String(d).slice(0, 500) }); console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  [' + String(d).slice(0, 500) + ']')); };
const note = (k, v) => { facts[k] = v; console.log('FACT ' + k + ' = ' + (typeof v === 'string' ? v : JSON.stringify(v))); };
const db = (v) => 20 * Math.log10(Math.max(v, 1e-7));
const rms = (x, rate, a, z) => { const i = Math.round(a * rate); const j = Math.min(x.length, Math.round(z * rate)); let s = 0; for (let k = i; k < j; k++) s += x[k] * x[k]; return Math.sqrt(s / Math.max(1, j - i)); };
const SRC = { url: 'https://cdn.standin.test/cont.mp4', duration: 12, hasAudio: true, type: 'upload', width: 1280, height: 720 };

(async () => {
  const b = await L.chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  const edit = { trimStart: 3, trimEnd: 9, audio: { volume: 0, music: { src: 'https://audio.standin.test/prov.mp3', name: 'Stand-in music', duration: 8, volume: 0.5, loop: true, fadeIn: 0, fadeOut: 0 }, duck: { on: true, amount: 0.35 } } };
  const s = await L.openStudio(b, { draft: L.baseDraft({ video: SRC, sourceVideo: SRC, edit }) });
  const net = W.installNet(s.ctx, { coreDir: CORE });
  const cors = { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin', 'accept-ranges': 'bytes' };
  const serveFile = (route, file, type) => { const body = fs.readFileSync(file); const r = /bytes=(\d*)-(\d*)/.exec(route.request().headers().range || '');
    if (r) { const a = Number(r[1] || 0); const z = Math.min(body.length - 1, r[2] ? Number(r[2]) : body.length - 1); return route.fulfill({ status: 206, headers: { ...cors, 'content-type': type, 'content-range': `bytes ${a}-${z}/${body.length}` }, body: body.subarray(a, z + 1) }); }
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': type }, body }); };
  await s.ctx.route('https://cdn.standin.test/*', (route) => { const f = path.join(MEDIA, new URL(route.request().url()).pathname.slice(1)); return fs.existsSync(f) ? serveFile(route, f, 'video/mp4') : route.fulfill({ status: 404, body: '' }); });
  await s.ctx.route('https://audio.standin.test/*', (route) => serveFile(route, path.join(MEDIA, 'prov.mp3'), 'audio/mpeg'));
  const F = () => s.frame; const sel = (x) => F().locator(x);
  const tab = async (name) => { await sel(`[data-tools-tab="${name}"]`).click(); await s.page.waitForTimeout(600); };
  const click = (q) => F().evaluate((x) => document.querySelector(x).click(), q);
  check('studio opens with no page errors', s.state.errors.length === 0, s.state.errors.join('|'));
  await F().locator('button:has(span:text-is("Record"))').first().evaluate((el) => el.click()); await s.page.waitForTimeout(800);
  await sel('[data-editor-tool="trim"]').click({ timeout: 60000 }); await s.page.waitForTimeout(2500);
  await tab('audio');
  check('the project opens with the music, ducking on, and no captions', (await sel('[data-music-row]').count()) === 1 && (await sel('[data-music-duck]').evaluate((e) => e.checked).catch(() => false)));
  const doExport = async (name) => {
    await tab('export'); await sel('[data-export-format="mp4"]').click(); await sel('[data-export-resolution="720p"]').click(); await sel('[data-export-fps="30"]').click(); await s.page.waitForTimeout(400);
    await sel('[data-edit-apply]').click(); const t0 = Date.now(); let end = '';
    while (Date.now() - t0 < 90000) { end = await F().evaluate(() => { const m = /(Edits applied[^\n]*|Stopped[^\n]*|Could not[^\n]*|This browser cannot[^\n]*)/.exec(document.body.innerText); return m ? m[1] : ''; }).catch(() => ''); if (end) break; await s.page.waitForTimeout(500); }
    note(`${name}: apply message`, end);
    if (!end) { await s.page.screenshot({ path: path.join(OUT, `${name}-stuck.png`) }); note('page text', (await F().evaluate(() => document.body.innerText.slice(0, 1500)).catch(() => ''))); }
    if (!/Edits applied/.test(end)) { check(`${name}: export finished`, false, end); return null; }
    await tab('export'); await F().evaluate(() => { window.showSaveFilePicker = undefined; });
    const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 30000 }), sel('[data-edit-download]').click()]);
    const f = path.join(OUT, `${name}.mp4`); await dl.saveAs(f); return f;
  };
  const A = await doExport('A-trimmed-duck-on');
  const noticeA = await F().evaluate(() => document.body.innerText.includes('could not analyse the speech'));
  await tab('audio'); await click('[data-music-duck]'); await s.page.waitForTimeout(600);
  const B = await doExport('B-trimmed-duck-off');
  const pa = A && W.probe(A); const pb = B && W.probe(B); note('ffprobe A / B', { A: pa && { dur: pa.duration, a: pa.a && pa.a.codec, ok: pa.decodeOk }, B: pb && { dur: pb.duration, a: pb.a && pb.a.codec, ok: pb.decodeOk } });
  check('both exports are playable MP4s of the kept 6 s', pa && pb && pa.decodeOk && pb.decodeOk && Math.abs(pa.duration - 6) < 0.3 && Math.abs(pb.duration - 6) < 0.3, JSON.stringify({ pa, pb }));
  const R = 8000; const XA = W.pcm(A, R); const XB = W.pcm(B, R);
  const depth = {}; for (const [k, [a, z]] of Object.entries({ 'start 0.8-2.0': [0.8, 2], 'middle 2.5-3.5': [2.5, 3.5], 'end 4.0-5.4': [4, 5.4] })) depth[k] = Math.round((db(rms(XA, R, a, z)) - db(rms(XB, R, a, z))) * 100) / 100;
  note('music level with ducking on minus off, dB (expected about -9.1 dB for 35 %)', depth);
  check('continuous speech trimmed at both ends still ducks: about -9 dB all through the kept part', Object.values(depth).every((v) => v < -7 && v > -11.5), JSON.stringify(depth));
  check('no "could not analyse the speech" notice appeared (the scan worked)', !noticeA);
  check('no page errors during the run', s.state.errors.length === 0, s.state.errors.join('|'));
  fs.writeFileSync(path.join(OUT, 'ducking-trim-results.json'), JSON.stringify({ results, facts }, null, 1));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed`);
  await b.close(); net.close && net.close(); process.exit(results.every((r) => r.ok) ? 0 : 1);
})().catch((e) => { console.error('SPEC ERROR', e); fs.writeFileSync(path.join(OUT, 'ducking-trim-results.json'), JSON.stringify({ results, facts, error: String(e) }, null, 1)); process.exit(2); });
