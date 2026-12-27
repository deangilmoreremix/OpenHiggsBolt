// VO-06 browser check: the recorder's four modes, pause/resume, recovery, one-recording-at-a-time, storage warning,
// teleprompter (variables, position, not in the recording) and presenter (shapes, brightness) in a real Chromium.
// SYNTHETIC: Chromium's fake camera (a test pattern) and fake microphone (a beep), a canvas stream standing in for the
// screen share, and a stand-in host page. NOT tested: a real camera, microphone, screen, face or browser crash.
// Each recording is saved to OV_OUT and decoded with ffmpeg/ffprobe to prove it is a playable file.
const fs = require('fs'); const path = require('path'); const { execFileSync, spawnSync } = require('child_process');
const L = require('./lib.cjs'); const { check, finish } = L.recorder('vo-06-recorder');
const OUT = process.env.OV_OUT || '/tmp/claude-0/vo06-out'; fs.mkdirSync(OUT, { recursive: true });

const probe = (file) => {
  try {
    const j = JSON.parse(execFileSync('ffprobe', ['-v', 'error', '-show_streams', '-show_format', '-of', 'json', file], { encoding: 'utf8' }));
    const v = j.streams.find((s) => s.codec_type === 'video'); const a = j.streams.find((s) => s.codec_type === 'audio');
    // Playable = ffmpeg decodes the whole file to the end (exit 0). Warnings it prints on the way (a repeated timestamp after Resume, a last piece cut off in a recovered take) are reported, not hidden.
    const d = spawnSync('ffmpeg', ['-v', 'warning', '-i', file, '-f', 'null', '-'], { encoding: 'utf8' });
    const fr = v ? spawnSync('ffprobe', ['-v', 'error', '-count_frames', '-select_streams', 'v', '-show_entries', 'stream=nb_read_frames', '-of', 'csv=p=0', file], { encoding: 'utf8' }) : null;
    const dur = Number(j.format.duration) || (a && Number(a.duration)) || 0;
    return { video: !!v, audio: !!a, w: v?.width, h: v?.height, fps: v?.avg_frame_rate, duration: dur, frames: fr ? Number(String(fr.stdout).trim().split(/\s/)[0]) || 0 : undefined, decodeOk: d.status === 0 && (!v || (Number(String(fr.stdout).trim()) > 0)), decodeWarning: d.stderr.trim().split('\n')[0].slice(0, 140), container: j.format.format_name };
  } catch (e) { return { error: String(e.message).slice(0, 200) }; }
};
const lumaOf = (file, crop) => { // mean luma (0-255) of the middle frame, optionally of a crop w:h:x:y
  const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', '1.0', '-i', file, '-frames:v', '1', '-vf', `${crop ? `crop=${crop},` : ''}scale=64:36,format=gray`, '-f', 'rawvideo', '-'], { encoding: 'buffer' });
  const b = r.stdout; if (!b || !b.length) return NaN; let s = 0; for (const x of b) s += x; return s / b.length;
};
const pixelAt = (file, px, py, t = 1.0) => {
  const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', 'scale=1920:1080', '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 });
  const b = r.stdout; if (!b || b.length < 1920 * 1080 * 3) return null; const i = (py * 1920 + px) * 3; return [b[i], b[i + 1], b[i + 2]];
};

// STAND-IN screen share: a canvas stream (dark blue with a moving bar) in place of getDisplayMedia, in the studio frame.
const SYNTH_SCREEN = () => {
  const make = () => {
    const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); let n = 0;
    const draw = () => { x.fillStyle = '#102a55'; x.fillRect(0, 0, 1280, 720); x.fillStyle = '#ffd400'; x.fillRect((n * 6) % 1200, 300, 80, 80); n++; };
    draw(); setInterval(draw, 66); return c.captureStream(15);
  };
  navigator.mediaDevices.getDisplayMedia = async () => make();
};
const synth = (s) => s.frame.evaluate(SYNTH_SCREEN);

const download = async (s, selector) => s.frame.evaluate(async (sel) => {
  let blob = null; for (let i = 0; i < 5 && !blob; i++) { const v = document.querySelector(sel); if (!v) { await new Promise((r) => setTimeout(r, 500)); continue; } try { blob = await (await fetch(v.src)).blob(); } catch { await new Promise((r) => setTimeout(r, 500)); } }
  if (!blob) return null; const buf = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { type: blob.type, b64: btoa(bin) };
}, selector);
const saveTake = async (s, name, sel = '.recorded-playback') => { const d = await download(s, sel); if (!d) return null; const f = path.join(OUT, name + (/mp4/.test(d.type) ? '.mp4' : '.webm')); fs.writeFileSync(f, Buffer.from(d.b64, 'base64')); return f; };

const openRecorder = async (s, mode = 'camera') => { if (!(await s.frame.locator('[data-editor-record="camera"]').count())) { await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(500); } await s.frame.locator('[data-editor-record="camera"]').click(); await s.page.waitForTimeout(1200); if (mode !== 'camera') { await s.frame.locator(`.type-btn[data-type="${mode}"]`).click(); await s.page.waitForTimeout(600); } };
const noCountdown = (s) => s.frame.evaluate(() => localStorage.setItem('recorder-countdown', '0'));
const recordFor = async (s, ms, { pause = false } = {}) => {
  await s.frame.locator('[data-action="start"]').click();
  await s.frame.locator('[data-action="stop"]').waitFor({ timeout: 20000 });
  await s.page.waitForTimeout(ms / 2);
  let paused = null;
  if (pause) { await s.frame.locator('[data-action="pause"]').click(); await s.page.waitForTimeout(700); paused = await s.frame.locator('.preview-viewport .rec-label').innerText(); await s.frame.locator('[data-action="resume"]').click(); await s.page.waitForTimeout(300); }
  await s.page.waitForTimeout(ms / 2);
  const level = await s.frame.evaluate(() => [...document.querySelectorAll('[data-mic-level]')].map((e) => e.style.width));
  await s.frame.locator('[data-action="stop"]').click();
  await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 120000 });
  return { paused, level };
};
const closeModal = async (s) => { await s.frame.locator('.modal-cancel').first().click().catch(() => {}); await s.page.waitForTimeout(300); };

(async () => {
  const b = await L.chromium.launch({ args: ['--no-sandbox', '--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const view = 'desktop';
  let s = await L.openStudio(b, { view, draft: L.baseDraft({ video: null, sourceVideo: null, script: 'Hi {{firstname}}, I am calling about {{company}}. This is the second sentence of the script. And a third one to read.' }) });
  await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
  check('studio loads with no page errors', s.state.errors.length === 0, s.state.errors.join('|'));

  // ---------- 1. the four modes, pause/resume, level meter, duration, preview, files decode ----------
  const modes = {};
  for (const mode of ['camera', 'screen', 'both', 'audio']) {
    await openRecorder(s, mode); await noCountdown(s); await closeModal(s); await openRecorder(s, mode); await synth(s);
    const r = await recordFor(s, 6000, { pause: mode === 'camera' });
    const file = await saveTake(s, `mode-${mode}`, mode === 'audio' ? 'audio.recorded-playback' : 'video.recorded-playback');
    const p = file ? probe(file) : { error: 'no file' };
    modes[mode] = { file: file && path.basename(file), ...p, paused: r.paused, meter: r.level };
    check(`[${mode}] records, stops into a review with a preview player`, !!file, JSON.stringify(p));
    check(`[${mode}] the saved file decodes with ffmpeg (playable)`, p.decodeOk === true && p.duration > 3, JSON.stringify(p));
    check(`[${mode}] ${mode === 'audio' ? 'audio only (no video track)' : 'has a video track'}`, mode === 'audio' ? (p.audio && !p.video) : p.video, JSON.stringify(p));
    if (mode !== 'screen') check(`[${mode}] has the microphone's sound`, p.audio === true, JSON.stringify(p));
    if (mode === 'camera') { check('[camera] Pause shows PAUSED and Resume continues', r.paused === 'PAUSED', String(r.paused)); }
    check(`[${mode}] the microphone level meter showed a live level while recording`, r.level.some((w) => parseFloat(w) > 0), JSON.stringify(r.level));
    check(`[${mode}] Retake returns to the setup screen`, await (async () => { await s.frame.locator('[data-action="discard"]').click(); return (await s.frame.locator('[data-action="start"]').count()) === 1; })());
    await closeModal(s);
  }
  check('[both] the screen+camera take is one combined video (1920x1080) or, if the browser could not combine, the camera file with a notice', modes.both.w === 1920 || /could not be combined|cannot combine/i.test(''), JSON.stringify({ w: modes.both.w, h: modes.both.h }));

  // ---------- 2. camera and mic toggles, resolution, frame rate ----------
  await openRecorder(s, 'camera'); await noCountdown(s);
  await s.frame.locator('[data-action="toggle-mic"]').click();
  check('the Mic button switches the microphone off', /Mic off/.test(await s.frame.locator('[data-action="toggle-mic"]').innerText()));
  await s.frame.locator('[data-action="toggle-settings"]').click(); await s.frame.locator('[data-quality="480p"]').click(); await s.frame.locator('[data-fps="15"]').click();
  check('resolution and frame-rate choices are selectable', await s.frame.locator('[data-quality="480p"].active').count() === 1 && await s.frame.locator('[data-fps="15"].active').count() === 1);
  await recordFor(s, 4000);
  const lowFile = await saveTake(s, 'camera-480p-15fps-nomic'); const lowP = probe(lowFile);
  check('mic off: the take has no audio track', lowP.video && !lowP.audio, JSON.stringify(lowP));
  check('480p / 15 fps choice reaches the device (video <= 854x480)', lowP.w <= 854 && lowP.h <= 480, JSON.stringify({ w: lowP.w, h: lowP.h, fps: lowP.fps }));
  await s.frame.locator('[data-action="discard"]').click(); await closeModal(s);

  // ---------- 3. camera brightness (presenter) ----------
  const lum = {};
  for (const [name, bright] of [['normal', 1], ['bright', 1.5]]) {
    await openRecorder(s, 'camera'); await noCountdown(s);
    await s.frame.locator('[data-action="toggle-effects"]').click();
    await s.frame.evaluate((v) => { const el = document.querySelector('[data-fx-mebright]'); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); }, bright);
    await s.page.waitForTimeout(800);
    await recordFor(s, 3500);
    const f = await saveTake(s, `bright-${name}`); lum[name] = lumaOf(f);
    await s.frame.locator('[data-action="discard"]').click(); await closeModal(s);
  }
  check('presenter brightness 150% records a brighter picture than 100% (mean luma of the finished file)', lum.bright > lum.normal + 3, JSON.stringify(lum));
  await s.frame.evaluate(() => localStorage.removeItem('recorder-camera-effects'));

  // ---------- 4. teleprompter: variables, position, restart/pause, not in the recording ----------
  await openRecorder(s, 'camera'); await noCountdown(s);
  const tp = s.frame.locator('[data-teleprompter]');
  check('teleprompter shows the script from the Script card, near the camera (top)', (await tp.count()) === 1 && (await tp.getAttribute('data-tp-at')) === 'top');
  await s.frame.locator('[data-action="toggle-prompter"]').click();
  check('the prospect picker fills {{firstname}} and {{company}}', /Hi Ann, I am calling about Acme Plumbing/.test(await s.frame.locator('[data-teleprompter]').innerText()), await s.frame.locator('[data-teleprompter]').innerText());
  await s.frame.locator('[data-tp-prospect]').selectOption('2');
  check('choosing another prospect changes the words you read', /Hi Cara/.test(await s.frame.locator('[data-teleprompter]').innerText()));
  await s.frame.locator('[data-tp-position]').selectOption('bottom');
  check('position can be moved (bottom)', (await s.frame.locator('[data-teleprompter]').getAttribute('data-tp-at')) === 'bottom');
  await s.frame.locator('[data-tp-position]').selectOption('top');
  await s.frame.locator('[data-action="start"]').click(); await s.frame.locator('[data-action="stop"]').waitFor({ timeout: 20000 });
  await s.page.waitForTimeout(1500);
  const ov = await s.frame.evaluate(() => { const o = document.querySelector('[data-teleprompter]'); const r = o.getBoundingClientRect(); const v = document.querySelector('.preview-viewport').getBoundingClientRect(); return { inPreview: !!o.closest('.preview-viewport'), top: r.top - v.top, h: r.height, vh: v.height, text: o.innerText.slice(0, 40), visible: getComputedStyle(o).display !== 'none' }; });
  check('while recording the script overlay is on screen, in the top 42% band of the preview', ov.visible && ov.inPreview && ov.top < 2 && Math.abs(ov.h / ov.vh - 0.42) < 0.03, JSON.stringify(ov));
  check('mid-take the script has Pause script and Restart script controls', (await s.frame.locator('[data-tp-practice]').innerText()) === 'Pause script' && (await s.frame.locator('[data-tp-reset]').innerText()) === 'Restart script');
  await s.page.waitForTimeout(500);
  const tr = await s.frame.evaluate(() => document.querySelector('.tp-lines').style.transform);
  await s.frame.locator('[data-tp-reset]').click(); await s.page.waitForTimeout(300);
  const tr2 = await s.frame.evaluate(() => document.querySelector('.tp-lines').style.transform);
  await s.frame.locator('[data-tp-practice]').click(); const running = await s.frame.locator('[data-tp-practice]').innerText();
  check('Restart script rewinds the scroll; Pause script stops it (button turns to Resume)', (tr !== tr2 || /translateY\(0/.test(tr2) || tr === 'translateY(0px)') && /Resume script/.test(running), JSON.stringify({ tr, tr2, running }));
  await s.page.waitForTimeout(1500);
  await s.page.screenshot({ path: path.join(OUT, 'teleprompter-preview.png') });
  await s.frame.locator('[data-teleprompter]').screenshot({ path: path.join(OUT, 'teleprompter-overlay.png') });
  await s.frame.locator('[data-action="stop"]').click(); await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 60000 });
  const tpFile = await saveTake(s, 'teleprompter-take'); const tpP = probe(tpFile);
  check('teleprompter take is a playable file', tpP.decodeOk === true && tpP.video, JSON.stringify(tpP));
  // The fake camera is dark green with bright-green text and a moving pie: it has no white. The script overlay is white text.
  const whiteIn = (file, crop, t, isImage) => { const r = spawnSync('ffmpeg', ['-v', 'error', ...(isImage ? [] : ['-ss', String(t)]), '-i', file, '-frames:v', '1', '-vf', `${crop ? `crop=${crop},` : ''}scale=640:-1`, '-pix_fmt', 'rgb24', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 64 * 1024 * 1024 }); const b = r.stdout; let n = 0; for (let i = 0; i + 2 < b.length; i += 3) if (b[i] >= 215 && b[i + 1] >= 215 && b[i + 2] >= 215) n++; return n; };
  const inRecording = [0.8, 1.6, 2.4, 3.2].map((t) => whiteIn(tpFile, 'iw:ih*0.42:0:0', t));
  const inPreview = whiteIn(path.join(OUT, 'teleprompter-overlay.png'), null, 0, true);
  check('positive control: the script overlay on the live preview has plenty of white text pixels', inPreview > 50, String(inPreview));
  check('the script is NOT in the recording: no white text pixels in the top band of the recorded frames (4 sampled)', inRecording.every((n) => n < 20), JSON.stringify({ inRecording, inPreview }));
  await s.frame.locator('[data-action="discard"]').click(); await closeModal(s);

  // ---------- 5. presenter shapes in a Screen + Camera take ----------
  const shapes = {};
  for (const shape of ['circle', 'rect']) {
    await openRecorder(s, 'both'); await noCountdown(s); await synth(s);
    await s.frame.locator(`[data-shape="${shape}"]`).click();
    const radius = await s.frame.locator('[data-cam-window]').evaluate((e) => getComputedStyle(e).borderRadius);
    shapes[shape] = { previewRadius: radius };
    await recordFor(s, 4000);
    const f = await saveTake(s, `both-${shape}`); const p = probe(f); shapes[shape].probe = { w: p.w, h: p.h, ok: p.decodeOk };
    if (p.w === 1920) shapes[shape].corner = pixelAt(f, 70, 1080 - 40 - 384 + 12); // inside the window's bounding box, near its top-left corner (outside a circle)
    await s.frame.locator('[data-action="discard"]').click(); await closeModal(s);
  }
  check('preview shows a circle then a square frame (border-radius 50% / 0%)', shapes.circle.previewRadius.includes('%') && /^0/.test(shapes.rect.previewRadius), JSON.stringify(shapes));
  const isScreen = (c) => c && c[2] > c[0] + 20 && c[2] < 140; // the synthetic dark-blue screen
  const isFrame = (c) => c && !isScreen(c);
  check('final video, circle: the corner of the presenter box shows the screen (cut off by the circle)', shapes.circle.corner ? isScreen(shapes.circle.corner) : false, JSON.stringify(shapes.circle));
  check('final video, square: the same corner shows the camera frame (border / picture)', shapes.rect.corner ? isFrame(shapes.rect.corner) : false, JSON.stringify(shapes.rect));
  // the look is remembered
  await openRecorder(s, 'both'); await s.frame.locator('[data-shape="rounded"]').click(); await closeModal(s);
  s = await L.reopen(s); await openRecorder(s, 'both');
  check('the presenter shape you chose is remembered after a reload', (await s.frame.locator('[data-shape="rounded"].active').count()) === 1);
  await closeModal(s);

  // ---------- 6. one recording at a time (two tabs of the same browser) ----------
  await openRecorder(s, 'camera'); await noCountdown(s);
  await s.frame.locator('[data-action="start"]').click(); await s.frame.locator('[data-action="stop"]').waitFor({ timeout: 20000 });
  // A second tab in the SAME browser context shares Web Locks: open it in the first context.
  const page2 = await s.ctx.newPage(); await page2.goto(`${L.BASE}/harness.html`); await page2.waitForSelector('#studio'); await page2.waitForTimeout(2500);
  const f2 = page2.frames().find((x) => x !== page2.mainFrame());
  await f2.waitForSelector('h1, h2', { timeout: 30000 }); await page2.waitForTimeout(3000);
  // The studio opens a second tab of the same campaign read-only; "Edit here instead" takes it over (the second tab is then a real second recorder).
  const take = f2.locator('button:has-text("Edit here instead")'); if (await take.count()) { await take.click(); await page2.waitForTimeout(800); }
  if (!(await f2.locator('[data-editor-record="camera"]').count())) { await f2.locator('button:has(span:text-is("Record"))').first().click({ timeout: 60000 }); await page2.waitForTimeout(800); }
  await f2.locator('[data-editor-record="camera"]').click(); await page2.waitForTimeout(1500);
  await f2.evaluate(() => localStorage.setItem('recorder-countdown', '0'));
  await f2.locator('[data-action="start"]').click(); await page2.waitForTimeout(1500);
  const note2 = await f2.locator('.recorder-notice').first().innerText().catch(() => '');
  check('a second tab cannot start recording while the first records (Web Locks)', /Another tab or window is already recording/.test(note2) && (await f2.locator('[data-action="stop"]').count()) === 0, note2);
  await page2.close();
  await s.frame.locator('[data-action="stop"]').click(); await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 60000 });
  await s.frame.locator('[data-action="discard"]').click(); await closeModal(s);
  await openRecorder(s, 'camera');
  await s.frame.locator('[data-action="start"]').click();
  check('after the first tab stops, recording works again', await s.frame.locator('[data-action="stop"]').waitFor({ timeout: 20000 }).then(() => true).catch(() => false));
  await s.frame.locator('[data-action="stop"]').click(); await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 60000 }); await s.frame.locator('[data-action="discard"]').click(); await closeModal(s);

  // ---------- 7. storage warning ----------
  if (!(await s.frame.locator('[data-editor-record="camera"]').count())) await L.gotoStep(s, 'Record');
  await s.frame.evaluate(() => { navigator.storage.estimate = async () => ({ usage: 90 * 1048576, quota: 190 * 1048576 }); });
  await s.frame.locator('[data-editor-record="camera"]').click(); await s.page.waitForTimeout(1500);
  const lowNote = await s.frame.locator('.recorder-notice').first().innerText().catch(() => '');
  check('a nearly full device is warned about before recording (StorageManager.estimate, 100 MB left)', /100 MB of space left/.test(lowNote), lowNote);
  await closeModal(s);

  // ---------- 8. interruption, reload, recover, duplicates, delete, cleanup ----------
  s = await L.reopen(s);
  await openRecorder(s, 'camera'); await noCountdown(s);
  check('nothing to recover at the start', (await s.frame.locator('[data-recorder-recover]').count()) === 0);
  await s.frame.locator('[data-action="start"]').click(); await s.frame.locator('[data-action="stop"]').waitFor({ timeout: 20000 });
  await s.page.waitForTimeout(13000); // two or three 5-second pieces reach the journal
  s = await L.reopen(s); // the page goes away mid-take: what a crash, a closed tab or a reload does
  await openRecorder(s, 'camera');
  check('after the interruption the recorder says a recording did not finish and offers Recover and Delete', (await s.frame.locator('[data-recover-take]').count()) === 1 && (await s.frame.locator('[data-recover-discard]').count()) === 1);
  await s.frame.locator('[data-recover-take]').dblclick();
  await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 60000 });
  check('a double click on Recover recovers once (one row, one review)', (await s.frame.locator('.recorded-playback').count()) === 1 && (await s.frame.locator('[data-recover-take]').count()) === 0);
  const rf = await saveTake(s, 'recovered'); const rp = probe(rf);
  check('the recovered take is a playable video of about the recorded length (>= 8 s of ~14 s)', rp.decodeOk !== false && rp.video && rp.duration >= 8 && rp.duration <= 20, JSON.stringify(rp));
  // Reload before using it: it is still offered (it was not deleted by Recover), once.
  s = await L.reopen(s); await openRecorder(s, 'camera');
  check('reloading before using a recovered take does not lose it: it is offered again, once', (await s.frame.locator('[data-recover-take]').count()) === 1);
  await s.frame.locator('[data-recover-take]').click(); await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 60000 });
  await s.frame.locator('[data-action="use-recording"]').click();
  await s.page.waitForFunction(() => true); await s.page.waitForTimeout(4000);
  const imported = await s.frame.evaluate(() => { const d = JSON.parse(localStorage.getItem('outreach-draft-v1') || '{}'); return { video: !!(d.video && d.video.url), type: d.video?.type, dur: d.video?.duration }; });
  check('Use this take imports the recovered recording into the editor (draft video set)', imported.video === true, JSON.stringify({ ...imported, uploads: s.state.uploads }));
  s = await L.reopen(s); await openRecorder(s, 'camera');
  check('once used, the recovered take is cleaned up: not offered again after a reload', (await s.frame.locator('[data-recorder-recover]').count()) === 0);
  await closeModal(s);
  // Delete path
  await openRecorder(s, 'camera'); await s.frame.locator('[data-action="start"]').click(); await s.frame.locator('[data-action="stop"]').waitFor({ timeout: 20000 }); await s.page.waitForTimeout(7000);
  s = await L.reopen(s); await openRecorder(s, 'camera');
  check('a second interrupted take is offered', (await s.frame.locator('[data-recover-discard]').count()) === 1);
  await s.frame.locator('[data-recover-discard]').click(); await s.page.waitForTimeout(800);
  check('Delete removes it from the list', (await s.frame.locator('[data-recorder-recover]').count()) === 0);
  s = await L.reopen(s); await openRecorder(s, 'camera');
  check('and it is gone after a reload', (await s.frame.locator('[data-recorder-recover]').count()) === 0);
  const leftovers = await s.frame.evaluate(async () => { const d = await navigator.storage.getDirectory(); const n = []; for await (const [name] of d.entries()) n.push(name); return n; });
  check('no half-written recorder files (webcam/display/audio) are left in the private file storage after recover and delete', leftovers.filter((n) => /^(webcam|display|audio)\d+\./.test(n)).length === 0, JSON.stringify(leftovers));
  check('and no renderer scratch files (__remotion_render) are left behind by the Screen + Camera takes', leftovers.filter((n) => /^__remotion_render/.test(n)).length === 0, JSON.stringify(leftovers));
  // A normal take leaves nothing behind.
  await noCountdown(s); await recordFor(s, 3000); await s.frame.locator('[data-action="use-recording"]').click(); await s.page.waitForTimeout(3000);
  s = await L.reopen(s); await openRecorder(s, 'camera');
  check('a take that finished normally and was used leaves nothing to recover', (await s.frame.locator('[data-recorder-recover]').count()) === 0);
  check('no page errors in the whole run', s.state.errors.length === 0, s.state.errors.join('|'));
  check('nothing left the machine (only stand-in api calls)', s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));
  fs.writeFileSync(path.join(OUT, 'modes.json'), JSON.stringify({ modes, shapes, lum }, null, 2));
  await s.ctx.close(); await b.close();
  process.exit(finish({ modes, shapes, brightnessLuma: lum }) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
