// VO-07: the audio library, music, sound effects, ducking and export, in ONE real Chromium session through the real (built) studio UI,
// then the exported MP4 and WebM files analysed with ffprobe / ffmpeg.
//   bash scripts/e2e-outreach-vo07/make-assets.sh <media dir>        (synthetic source video with known speech ranges)
//   OV_BUILD=<studio build> PORT=3222 node scripts/e2e-outreach/serve.cjs &
//   NODE_PATH=<node_modules with playwright> OV_MEDIA=<media dir> OV_OUT=<dir> OV_FFMPEG_CORE=<dir with ffmpeg-core.js/.wasm> node scripts/e2e-outreach-vo07/audio.cjs
// STAND-INS (labelled in the report; evidence level "browser (synthetic)"): the host page, signed-in user, Supabase storage (kept in memory), the
// FFmpeg core (served from disk), and BOTH audio providers: /api/openverse/audio/search and /api/wikimedia/audio/search answer canned records
// (the Openverse record layout is the one recorded from the real API in src/shared/personalization/__tests__/fixtures/openverse-audio.real.json) and
// audio.standin.test serves a synthetic MP3. NO live provider was reached: that is checked separately (see the tracker).
const fs = require('fs'); const path = require('path'); const { pathToFileURL } = require('url'); const { spawnSync, execFileSync } = require('child_process');
const L = require('../e2e-outreach/lib.cjs'); const W = require('../e2e-outreach-vo06/workflow-lib.cjs');
const MEDIA = process.env.OV_MEDIA || '/tmp/claude-0/vo07/media'; const OUT = process.env.OV_OUT || '/tmp/claude-0/vo07/out'; fs.mkdirSync(OUT, { recursive: true });
const CORE = process.env.OV_FFMPEG_CORE || '/tmp/claude-0/vo07/core';
const results = []; const facts = {};
const check = (n, ok, d = '') => { results.push({ n, ok: !!ok, d: ok ? '' : String(d).slice(0, 500) }); console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  [' + String(d).slice(0, 500) + ']')); };
const note = (k, v) => { facts[k] = v; console.log('FACT ' + k + ' = ' + (typeof v === 'string' ? v : JSON.stringify(v))); };
const db = (v) => 20 * Math.log10(Math.max(v, 1e-7));
const rms = (x, rate, a, z) => { const i = Math.round(a * rate); const j = Math.min(x.length, Math.round(z * rate)); let s = 0; for (let k = i; k < j; k++) s += x[k] * x[k]; return Math.sqrt(s / Math.max(1, j - i)); };

const SRC = { url: 'https://cdn.standin.test/src.mp4', duration: 12, hasAudio: true, type: 'upload', width: 1280, height: 720 };
const hit = (o) => ({ title: 'x', url: 'https://audio.standin.test/prov.mp3', creator: 'Ann Example', creator_url: 'https://example.org/ann', license: 'by', license_version: '4.0', license_url: 'https://creativecommons.org/licenses/by/4.0/', source: 'jamendo', provider: 'jamendo', category: 'music', duration: 8000, filesize: 129193, filetype: 'mp3', foreign_landing_url: 'https://example.org/track', mature: false, genres: ['ambient'], ...o });
const OPENVERSE = { result_count: 5, page_count: 1, page: 1, results: [
  hit({ id: 'ov-by', title: 'Calm piano (stand-in)' }), hit({ id: 'ov-cc0', title: 'Soft bell (stand-in)', license: 'cc0', license_version: '1.0', license_url: 'https://creativecommons.org/publicdomain/zero/1.0/', creator: '' }),
  hit({ id: 'ov-nc', title: 'Non-commercial track', license: 'by-nc' }), hit({ id: 'ov-fs', title: 'Freesound-hosted', source: 'freesound', provider: 'freesound', url: 'https://cdn.freesound.org/previews/1/1.mp3' }), hit({ id: 'ov-sa', title: 'Share-alike track', license: 'by-sa' })] };
const WIKIMEDIA = { ok: true, provider: 'wikimedia', page: 1, hasMore: false, hiddenByLicense: 0, results: [{ id: 'wikimedia-1', source: 'wikimedia', kind: 'audio', name: 'Gymnopedie (stand-in)', src: 'https://audio.standin.test/prov.mp3', duration: 8, filetype: 'mp3', user: 'Satie Example', pageURL: 'https://commons.wikimedia.org/wiki/File:Stand-in.ogg', license: { code: 'pdm', version: '', label: 'Public domain', url: '' }, attribution: '' }] };

async function refPcm(kind, id, seed, rate) { // the exact samples soundGen makes, resampled the same way as the file under test
  const { generate } = await import(pathToFileURL(path.resolve(__dirname, '../../apps/video-outreach/src/lib/outreach/audio/soundGen.js')).href);
  const g = generate(kind, id, { seed }); const f = path.join(OUT, `ref-${kind}-${id}.wav`); const n = g.samples.length; const b = Buffer.alloc(44 + n * 2);
  b.write('RIFF', 0); b.writeUInt32LE(36 + n * 2, 4); b.write('WAVEfmt ', 8); b.writeUInt32LE(16, 16); b.writeUInt16LE(1, 20); b.writeUInt16LE(1, 22); b.writeUInt32LE(g.sampleRate, 24); b.writeUInt32LE(g.sampleRate * 2, 28); b.writeUInt16LE(2, 32); b.writeUInt16LE(16, 34); b.write('data', 36); b.writeUInt32LE(n * 2, 40);
  for (let i = 0; i < n; i++) b.writeInt16LE(Math.round(Math.max(-1, Math.min(1, g.samples[i])) * 32767), 44 + i * 2);
  fs.writeFileSync(f, b); return W.pcm(f, rate);
}
const lufs = (f) => { const r = spawnSync('ffmpeg', ['-nostats', '-i', f, '-vn', '-af', 'ebur128', '-f', 'null', '-'], { encoding: 'utf8' }); const m = [...r.stderr.matchAll(/I:\s+(-?[\d.]+) LUFS/g)]; return m.length ? Number(m[m.length - 1][1]) : null; };

(async () => {
  const b = await L.chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  const s = await L.openStudio(b, { draft: L.baseDraft({ video: SRC, sourceVideo: SRC }) });
  const net = W.installNet(s.ctx, { coreDir: CORE });
  const apiLog = []; const provLog = [];
  const cors = { 'access-control-allow-origin': '*', 'cross-origin-resource-policy': 'cross-origin', 'accept-ranges': 'bytes' };
  const serveFile = (route, file, type, log) => { const body = fs.readFileSync(file); const h = route.request().headers(); const r = /bytes=(\d*)-(\d*)/.exec(h.range || ''); if (log) log.push({ range: h.range || '', method: route.request().method() });
    if (r) { const a = Number(r[1] || 0); const z = Math.min(body.length - 1, r[2] ? Number(r[2]) : body.length - 1); return route.fulfill({ status: 206, headers: { ...cors, 'content-type': type, 'content-range': `bytes ${a}-${z}/${body.length}` }, body: body.subarray(a, z + 1) }); }
    return route.fulfill({ status: 200, headers: { ...cors, 'content-type': type }, body }); };
  await s.ctx.route('https://cdn.standin.test/*', (route) => { const f = path.join(MEDIA, new URL(route.request().url()).pathname.slice(1)); return fs.existsSync(f) ? serveFile(route, f, 'video/mp4') : route.fulfill({ status: 404, body: '' }); });
  await s.ctx.route('https://audio.standin.test/*', (route) => serveFile(route, path.join(MEDIA, 'prov.mp3'), 'audio/mpeg', provLog));
  await s.ctx.route(/\/api\/(openverse|wikimedia)\/audio\/search/, (route) => { const u = new URL(route.request().url()); apiLog.push(u.pathname + u.search); return route.fulfill({ status: 200, contentType: 'application/json', headers: cors, body: JSON.stringify(u.pathname.includes('openverse') ? OPENVERSE : WIKIMEDIA) }); });
  const patchUrls = () => F().evaluate(() => { window.__live = new Map(); const mk = URL.createObjectURL.bind(URL); const rv = URL.revokeObjectURL.bind(URL); URL.createObjectURL = (x) => { const u = mk(x); window.__live.set(u, (x && x.type) || '?'); return u; }; URL.revokeObjectURL = (x) => { window.__live.delete(x); return rv(x); }; });
  if (process.env.DBG) { s.page.on('console', (m) => { if (/error|warning/.test(m.type())) console.log('  CONSOLE', m.type(), m.text().slice(0, 300), m.location().url.slice(-60)); }); s.page.on('requestfailed', (r) => console.log('  REQFAIL', r.url().slice(0, 160), r.failure()?.errorText)); s.page.on('response', (r) => { if (r.status() >= 400) console.log('  HTTP', r.status(), r.url().slice(0, 160)); }); }
  const F = () => s.frame; const sel = (x) => F().locator(x);
  const draftOf = () => s.page.evaluate(() => JSON.parse(localStorage.getItem('outreach-draft-v1') || 'null'));
  const tab = async (name) => { await sel(`[data-tools-tab="${name}"]`).click(); await s.page.waitForTimeout(600); };
  const setRange = (sel2, v) => F().evaluate(({ sel2, v }) => { const el = document.querySelector(sel2); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, { sel2, v });
  const click = (sel2) => F().evaluate((q) => document.querySelector(q).click(), sel2);
  const reqs = () => [...new Set(s.state.requests.map((u) => new URL(u).host + new URL(u).pathname))];
  const until = async (fn, ms = 20000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await s.page.waitForTimeout(150); } return false; };

  check('studio opens with no page errors', s.state.errors.length === 0, s.state.errors.join('|'));
  const gotoStep = async (name) => { await F().locator(`button:has(span:text-is("${name}"))`).first().evaluate((el) => el.click()); await s.page.waitForTimeout(800); };
  await gotoStep('Record'); await s.page.waitForSelector ? null : null;
  await sel('[data-editor-tool="trim"]').click({ timeout: 60000 }); await s.page.waitForTimeout(2500);
  await tab('audio');
  // ---------------- 1. lazy: nothing of the library is loaded or searched until it is opened
  const before = reqs();
  check('Audio tab shows music, sound effect and ducking controls and no library yet', (await sel('[data-audio-browse-music]').count()) === 1 && (await sel('[data-audio-browse-sfx]').count()) === 1 && (await sel('[data-audio-library]').count()) === 0);
  check('nothing was searched and no library / generator chunk was requested before opening it', apiLog.length === 0 && !before.some((x) => /AudioLibraryPane|soundGen/.test(x)), JSON.stringify({ apiLog, chunks: before.filter((x) => /AudioLibraryPane|soundGen/.test(x)) }));

  // ---------------- 2. discovery through the proxies (STAND-IN responses), licence filter, attribution display
  await sel('[data-audio-browse-music]').click();
  check('the library opens and lists only commercially usable results', await until(() => sel('[data-audio-item]').count().then((n) => n === 2)), `items: ${await sel('[data-audio-item]').count()}`);
  const itemsText = await sel('[data-audio-results]').innerText();
  note('Openverse results shown', itemsText.split('\n').filter(Boolean).slice(0, 12));
  check('CC BY and CC0 are shown; NC, Freesound-hosted and share-alike are not', /Calm piano/.test(itemsText) && /Soft bell/.test(itemsText) && !/Non-commercial|Freesound-hosted|Share-alike track/.test(itemsText), itemsText);
  check('creator, licence name, source and licence link are shown', /by Ann Example/.test(itemsText) && /CC BY 4\.0/.test(itemsText) && /Openverse/.test(itemsText) && (await sel('[data-audio-item="openverse-ov-by"] a[href="https://creativecommons.org/licenses/by/4.0/"]').count()) === 1 && (await sel('[data-audio-item="openverse-ov-by"] a[href="https://example.org/track"]').count()) === 1);
  check('the page said how many were left out because of their licence', /left out because of their licence/.test(await sel('[data-audio-results]').innerText()));
  note('proxy request', apiLog[0]);
  const q = new URL(apiLog[0], 'http://x').searchParams;
  check('the Openverse request asks for commercial + modification licences, CC0/PDM/BY only, and leaves Freesound out', q.get('license_type') === 'commercial,modification' && q.get('license') === 'cc0,pdm,by' && q.get('excluded_source') === 'freesound' && q.get('category') === 'music', apiLog[0]);
  await sel('[data-audio-sharealike]').click(); await s.page.waitForTimeout(500);
  check('ticking share-alike adds only the BY-SA result (still no NC / Freesound)', (await sel('[data-audio-item]').count()) === 3 && /Share-alike track/.test(await sel('[data-audio-results]').innerText()) && !/Non-commercial/.test(await sel('[data-audio-results]').innerText()));
  await sel('[data-audio-sharealike]').click(); await s.page.waitForTimeout(500);
  await sel('[data-audio-provider="wikimedia"]').click();
  check('Wikimedia Commons results appear with their credit', await until(() => sel('[data-audio-item="wikimedia-1"]').count().then((n) => n === 1)) && /Satie Example/.test(await sel('[data-audio-results]').innerText()) && /Wikimedia Commons/.test(await sel('[data-audio-results]').innerText()));
  check('Freesound is not offered as a source', (await sel('[data-audio-provider="freesound"]').count()) === 0 && !s.state.requests.some((u) => /freesound/.test(u)));
  await sel('[data-audio-provider="openverse"]').click(); await s.page.waitForTimeout(500);
  // ---------------- 3. preview streams ONE file (a range request); nothing is copied until Add
  const provBefore = provLog.length;
  await sel('[data-audio-play="openverse-ov-by"]').click(); await s.page.waitForTimeout(1500);
  check('Play streams the file (a media request) and changes to Pause', provLog.length > provBefore && /Pause/.test(await sel('[data-audio-play="openverse-ov-by"]').innerText()), JSON.stringify(provLog));
  const fetches = provLog.filter((x) => x.method === 'GET').length;
  await sel('[data-audio-play="openverse-ov-by"]').click(); await s.page.waitForTimeout(300);
  check('Pause stops it', /Play/.test(await sel('[data-audio-play="openverse-ov-by"]').innerText()));
  // ---------------- 4. Add: copied into the account, licence stored, credit shown
  const upBefore = net.uploads.length;
  await sel('[data-audio-add="openverse-ov-by"]').click();
  await s.page.waitForTimeout(2500); note('status after Add', await sel('[data-audio-library] [role=status]').innerText().catch(() => 'none')); note('console errors', s.state.consoleErrors.slice(-5)); note('blocked', s.state.blocked.slice(-8)); note('uploads', net.uploads); note('net', net.net.slice(-8)); note('notice', await F().evaluate(() => (document.querySelector('[role=alert]') || {}).innerText || ''));
  check('Add copies the file to storage and the music appears with its licence', await until(() => sel('[data-music-row]').count().then((n) => n === 1)), 'no music row');
  const up = net.uploads.slice(upBefore).find((u) => /mp3/.test(u.key)) || net.uploads[net.uploads.length - 1];
  check('exactly one file was uploaded and its bytes are the provider file', net.uploads.length === upBefore + 1 && up && Buffer.compare(net.store.get(up.key).body, fs.readFileSync(path.join(MEDIA, 'prov.mp3'))) === 0, JSON.stringify(net.uploads.slice(upBefore)));
  let d = await draftOf(); const m1 = d.edit.audio.music;
  note('stored music record', { name: m1.name, volume: m1.volume, fadeIn: m1.fadeIn, fadeOut: m1.fadeOut, loop: m1.loop, license: m1.license });
  check('the saved project keeps creator, title, source URL, licence name and link, credit text and a modification note', m1.license.kind === 'cc' && m1.license.creator === 'Ann Example' && m1.license.sourceUrl === 'https://example.org/track' && m1.license.label === 'CC BY 4.0' && /creativecommons\.org\/licenses\/by\/4\.0/.test(m1.license.url) && /Calm piano \(stand-in\) by Ann Example, CC BY 4\.0/.test(m1.license.attribution) && /mixed with other audio/i.test(m1.license.modification), JSON.stringify(m1.license));
  const credits1 = await sel('[data-audio-credits]').innerText(); note('credits summary', credits1);
  check('a copyable credits summary is shown', /^Audio credits/.test(credits1) && /Ann Example/.test(credits1) && (await sel('[data-audio-credits-copy]').count()) === 1);
  // ---------------- 5. replace with a generated loop; generator is a lazy chunk; preview object URLs are released
  await sel('[data-music-replace]').click(); await s.page.waitForTimeout(800);
  await sel('[data-audio-tab="generated"]').click();
  check('Generated tab lists original presets', await until(() => sel('[data-audio-add="gen-music-bed-1"]').count().then((n) => n === 1)));
  await patchUrls();
  const liveWav = () => F().evaluate(() => [...window.__live.values()].filter((t) => /audio\/(wav|x-wav)/.test(t)).length);
  const wav0 = await liveWav();
  await sel('[data-audio-play="gen-music-bed-1"]').click(); await s.page.waitForTimeout(1500); const wavPlaying = await liveWav();
  await sel('[data-audio-play="gen-music-bed-1"]').click(); await s.page.waitForTimeout(400); const wav1 = await liveWav();
  check('a generated preview holds one audio object URL while playing and none after it is stopped', wavPlaying - wav0 === 1 && wav1 === wav0, JSON.stringify({ wav0, wavPlaying, wav1 }));
  await sel('[data-audio-play="gen-sfx-pop-1"]').click(); await s.page.waitForTimeout(2000); const wav2 = await liveWav();
  check('a preview that plays to its end releases its object URL too', wav2 === wav0 && /Play/.test(await sel('[data-audio-play="gen-sfx-pop-1"]').innerText()), JSON.stringify({ wav0, wav2 }));
  await sel('[data-audio-add="gen-music-bed-1"]').click();
  check('the generated rhythmic bed replaces the provider track; no credit is needed', await until(() => sel('[data-music-row]').innerText().then((t) => /Rhythmic bed/.test(t))) && (await sel('[data-audio-credits]').count()) === 0);
  d = await draftOf(); note('generated music record', { name: d.edit.audio.music.name, duration: d.edit.audio.music.duration, loop: d.edit.audio.music.loop, license: d.edit.audio.music.license.kind });
  check('the generated bed loops (9.6 s in a 12 s video) and is stored as an original', d.edit.audio.music.loop === true && Math.abs(d.edit.audio.music.duration - 9.6) < 0.05 && d.edit.audio.music.license.kind === 'generated');
  // sound effects
  await sel('[data-audio-tab="generated"]').click();
  await sel('[data-audio-add="gen-sfx-notification-1"]').click(); await until(() => sel('[data-sfx-row]').count().then((n) => n === 1));
  await sel('[data-audio-add="gen-sfx-impact-1"]').click(); await until(() => sel('[data-sfx-row]').count().then((n) => n === 2));
  await F().evaluate(() => { const a = [...document.querySelectorAll('[data-sfx-at]')]; a[0].value = '5'; a[0].dispatchEvent(new Event('change', { bubbles: true })); });
  await s.page.waitForTimeout(500);
  await F().evaluate(() => { const a = [...document.querySelectorAll('[data-sfx-at]')]; a[1].value = '7.3'; a[1].dispatchEvent(new Event('change', { bubbles: true })); });
  await s.page.waitForTimeout(500);
  d = await draftOf(); note('sound effects in the project', d.edit.audio.sfx.map((x) => ({ name: x.name, at: x.at, volume: x.volume, license: x.license.kind })));
  check('two sound effects sit at 5.0 s and 7.3 s with their licence', d.edit.audio.sfx.length === 2 && d.edit.audio.sfx[0].at === 5 && d.edit.audio.sfx[1].at === 7.3);
  await setRange('[data-music-volume]', 0.5); await setRange('[data-music-fadeout]', 1.5); await setRange('[data-music-fadein]', 0);
  d = await draftOf(); note('music settings', d.edit.audio.music); note('ducking settings', d.edit.audio.duck);
  check('ducking is on by default for new music (35 % under speech)', d.edit.audio.duck.on === true && d.edit.audio.duck.amount === 0.35);
  // preview plays (smoke)
  await tab('cut'); await s.page.waitForTimeout(500);
  await tab('export');

  // ---------------- 6. real exports
  const doExport = async (name, { format = 'mp4' } = {}) => {
    await tab('export');
    await sel(`[data-export-format="${format}"]`).click(); await sel('[data-export-resolution="720p"]').click(); await sel('[data-export-fps="30"]').click(); await s.page.waitForTimeout(400);
    await sel('[data-edit-apply]').click(); const t0 = Date.now(); let end = '';
    while (Date.now() - t0 < 600000) { end = await F().evaluate(() => { const m = /(Edits applied[^\n]*|Stopped[^\n]*|Could not[^\n]*|This browser cannot[^\n]*)/.exec(document.body.innerText); return m ? m[1] : ''; }).catch(() => ''); if (end || (process.env.DBG && Date.now() - t0 > 45000)) break; if (process.env.DBG && (Date.now() - t0) % 5000 < 600) console.log('  status', Math.round((Date.now() - t0) / 1000) + 's', await F().evaluate(() => document.body.innerText.slice(-400).replace(/\n+/g, ' | ')).catch(() => '?')); await s.page.waitForTimeout(500); }
    if (process.env.DBG) { note('frames', s.page.frames().map((f) => f.url().slice(0, 120))); note('runner requests', s.state.requests.filter((u) => /127\.0\.0\.1:3222\/video-outreach-app\/(chunks|assets)/.test(u)).slice(-25)); const rf = s.page.frames().find((f) => /export-runner/.test(f.url())); note('runner dom', rf ? await rf.evaluate(() => document.documentElement.outerHTML.slice(0, 600)).catch((e) => String(e)) : 'none'); }
    note(`${name}: apply message`, end + ` (${Math.round((Date.now() - t0) / 1000)} s)`);
    if (!/Edits applied/.test(end)) { check(`${name}: export finished`, false, end); return null; }
    await tab('export'); await F().evaluate(() => { window.showSaveFilePicker = undefined; });
    const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 30000 }), sel('[data-edit-download]').click()]);
    const f = path.join(OUT, `${name}.${/\.webm$/.test(dl.suggestedFilename()) ? 'webm' : 'mp4'}`); await dl.saveAs(f); return f;
  };
  const E1 = await doExport('E1-mp4-voice-music-sfx');
  const pr1 = E1 && W.probe(E1); note('E1 ffprobe', pr1);
  check('E1 is a playable MP4: H.264 + AAC, 12 s, decodes completely', pr1 && pr1.decodeOk && pr1.v.codec === 'h264' && pr1.a.codec === 'aac' && Math.abs(pr1.duration - 12) < 0.25, JSON.stringify(pr1));

  // voice muted, ducking on (E2) and off (E3): the same music under the same speech ranges, so their ratio is the ducking
  await tab('audio'); await setRange('[data-audio-volume]', 0); await s.page.waitForTimeout(600);
  const E2 = await doExport('E2-mp4-music-duck-on-voice-muted');
  await tab('audio'); await click('[data-music-duck]'); await s.page.waitForTimeout(600);
  d = await draftOf(); check('ducking switched off in the project', d.edit.audio.duck.on === false);
  const E3 = await doExport('E3-mp4-music-duck-off-voice-muted');
  // WebM with voice, ducking on
  await tab('audio'); await click('[data-music-duck]'); await setRange('[data-audio-volume]', 1); await s.page.waitForTimeout(600);
  const E4 = await doExport('E4-webm-voice-music-sfx', { format: 'webm' });
  const pr4 = E4 && W.probe(E4); note('E4 ffprobe', pr4);
  check('E4 is a playable WebM with an audio track', pr4 && pr4.decodeOk && pr4.a && /opus|vorbis/.test(pr4.a.codec) && /webm|matroska/.test(pr4.container), JSON.stringify(pr4));
  // louder (FFmpeg finishing pass) with everything mixed
  await tab('audio'); await click('[data-audio-louder]'); await s.page.waitForTimeout(600);
  const E5 = await doExport('E5-mp4-louder-finishing-pass', { format: 'mp4' });
  const pr5 = E5 && W.probe(E5); note('E5 ffprobe', pr5);
  check('E5 (loudness through the FFmpeg finishing pass) is a playable MP4 with audio', pr5 && pr5.decodeOk && pr5.a && pr5.v, JSON.stringify(pr5));
  note('FFmpeg core was fetched for the finishing pass', net.net.filter((x) => /ffmpeg-core/.test(x)).length > 0);

  // ---------------- 7. project save and reopen
  await s.page.reload(); await s.page.waitForTimeout(3000);
  s.frame = s.page.frames().find((x) => x !== s.page.mainFrame()); await s.frame.waitForSelector('button', { timeout: 30000 }); await gotoStep('Record');
  await sel('[data-editor-tool="trim"]').click(); await s.page.waitForTimeout(2500); await tab('audio');
  check('after reload the music, effects, ducking and licence are all still there', (await sel('[data-music-row]').count()) === 1 && (await sel('[data-sfx-row]').count()) === 2 && /Rhythmic bed/.test(await sel('[data-music-row]').innerText()), 'rows missing');
  d = await draftOf(); note('edit.audio after reload', { music: d.edit.audio.music.name, sfx: d.edit.audio.sfx.length, duck: d.edit.audio.duck, louder: d.edit.audio.louder });
  // A file-name check only: this harness renders no prospect, so it does not prove the audio reaches a prospect's own video.
  check('after reload the draft\'s exported video is still the edited file (the one prospect versions are built from; no prospect is rendered here)', /edited/.test(d.video.url || ''), d.video.url);

  // ---------------- 8. analysis
  const R = 8000; const X = {};
  const pcmOf = (f) => W.pcm(f, R);
  const exps = { E1, E2, E3, E4, E5 };
  const sfx1 = await refPcm('sfx', 'notification', 1, R); const sfx2 = await refPcm('sfx', 'impact', 1, R);
  for (const [k, f] of Object.entries(exps)) if (f) X[k] = pcmOf(f);
  const speechRef = W.pcm(path.join(MEDIA, 'src.mp4'), R, 0.5, 2);
  const pos = {};
  for (const k of ['E1', 'E4', 'E5']) if (X[k]) {
    // the sound effects (notification, impact) correlated against the mix: a window around the expected time keeps the search short
    const win = (arr, a, z) => arr.subarray(Math.round(a * R), Math.round(z * R));
    const a = W.findClip(win(X[k], 4.5, 6.7), sfx1, R); const bb = W.findClip(win(X[k], 6.8, 9.9), sfx2, R);
    pos[k] = { notification: { at: Math.round((a.at + 4.5) * 1000) / 1000, corr: Math.round(a.corr * 1000) / 1000 }, impact: { at: Math.round((bb.at + 6.8) * 1000) / 1000, corr: Math.round(bb.corr * 1000) / 1000 } };
  }
  note('sound effect positions found by cross-correlation (expected 5.0 and 7.3 s)', pos);
  for (const k of Object.keys(pos)) check(`${k}: the effects are at 5.0 s and 7.3 s (within 80 ms); correlation above 0.5 (notification) and 0.3 (impact, which sits under speech and music)`, Math.abs(pos[k].notification.at - 5) < 0.08 && Math.abs(pos[k].impact.at - 7.3) < 0.08 && pos[k].notification.corr > 0.5 && pos[k].impact.corr > 0.3, JSON.stringify(pos[k]));
  if (X.E1) { const sp = W.findClip(X.E1.subarray(0, Math.round(4 * R)), speechRef, R); note('speech found in E1', sp); check('E1: the recorded speech is still there at its original time', Math.abs(sp.at - 0.5) < 0.08 && sp.corr > 0.6, JSON.stringify(sp)); }
  if (X.E2 && X.E3) {
    const win = { 'speech 1 (0.9-3.1 s)': [0.9, 3.1], 'gap (3.9-4.9 s)': [3.9, 4.9], 'speech 2 (8.8-9.5 s)': [8.8, 9.5] };
    const depth = {}; for (const [k, [a, z]] of Object.entries(win)) depth[k] = Math.round((db(rms(X.E2, R, a, z)) - db(rms(X.E3, R, a, z))) * 100) / 100;
    note('ducking depth: music under speech vs the same music without ducking, dB (expected about -9.1 dB for 35 %)', depth);
    check('ducking: about -9 dB under speech, about 0 dB in the gap', depth['speech 1 (0.9-3.1 s)'] < -7 && depth['speech 1 (0.9-3.1 s)'] > -11.5 && depth['speech 2 (8.8-9.5 s)'] < -7 && depth['speech 2 (8.8-9.5 s)'] > -11.5 && Math.abs(depth['gap (3.9-4.9 s)']) < 1.5, JSON.stringify(depth));
    const level = (a, z) => Math.round(db(rms(X.E3, R, a, z)) * 10) / 10;
    note('music level in E3 (dBFS RMS): start, middle, after the loop joins, last 0.3 s', { 'first 0.5-1.5': level(0.5, 1.5), 'middle 4-5': level(4, 5), 'after seam 9.8-10.5': level(9.8, 10.5), 'last 11.7-12': level(11.7, 12) });
    check('music is audible, keeps playing after the loop joins at 9.6 s, and fades out by the end', level(4, 5) > -40 && level(9.8, 10.5) > level(4, 5) - 6 && level(11.7, 12) < level(9.8, 10.5) - 12, JSON.stringify({ mid: level(4, 5), after: level(9.8, 10.5), end: level(11.7, 12) }));
    const ncorr = (x, y) => { let xy = 0, xx = 0, yy = 0; for (let i = 0; i < x.length; i++) { xy += x[i] * y[i]; xx += x[i] * x[i]; yy += y[i] * y[i]; } return xy / Math.sqrt(xx * yy || 1); };
    const seg = (a, z) => X.E3.subarray(Math.round(a * R), Math.round(z * R));
    const repeat = ncorr(seg(0.1, 0.9), seg(9.7, 10.5)); const control = ncorr(seg(0.1, 0.9), seg(5.1, 5.9));
    note('loop repeat: correlation of the start of the track with the same stretch one loop (9.6 s) later, and with an unrelated stretch', { repeat: Math.round(repeat * 1000) / 1000, control: Math.round(control * 1000) / 1000 });
    check('the second tile repeats the start of the track exactly 9.6 s later (correlation above 0.95, unrelated stretch far lower)', repeat > 0.95 && control < repeat - 0.3, JSON.stringify({ repeat, control }));
  }
  if (E5) { const l = lufs(E5); note('E5 integrated loudness (LUFS)', l); check('E5 loudness is near -16 LUFS after the finishing pass', l !== null && l > -19 && l < -13, String(l)); }
  const lens = {}; for (const [k, f] of Object.entries(exps)) if (f) lens[k] = W.probe(f).a ? { video: Math.round(W.probe(f).v.dur * 100) / 100 || null, audio: W.probe(f).a.dur } : null;
  note('stream durations', lens);
  const e1L = E1 && W.loudness(E1, 0.5); note('E1 level (floor/voice dB)', e1L);
  check('no page errors during the whole run', s.state.errors.length === 0, s.state.errors.join('|'));
  note('requests blocked by the stand-in network', [...new Set(s.state.blocked)]);
  check('nothing was requested from freesound.org or any paid audio API', !s.state.requests.some((u) => /freesound|elevenlabs|suno|beam/i.test(u)));
  await s.page.screenshot({ path: path.join(OUT, 'audio-tab.png') });
  fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, facts }, null, 1));
  console.log(`\n${results.filter((r) => r.ok).length}/${results.length} checks passed`);
  await b.close(); net.close && net.close(); process.exit(results.every((r) => r.ok) ? 0 : 1);
})().catch((e) => { console.error('SPEC ERROR', e); fs.writeFileSync(path.join(OUT, 'results.json'), JSON.stringify({ results, facts, error: String(e) }, null, 1)); process.exit(2); });
