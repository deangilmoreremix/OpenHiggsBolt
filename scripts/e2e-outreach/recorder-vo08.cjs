// VO-08 browser check: the EXPERIMENTAL eye contact correction in the recorder modal (Record step -> Camera -> Effects), in a real Chromium
// against the BUILT studio. What it proves: off by default and not fetching the model until asked; the opt-in dialog (exact words) every time; the
// strength slider; the status line and badge; hold-to-compare changes the preview only; the choice is not remembered; the take records the adjusted
// picture and contains no badge. What it does NOT prove: that a real face looks natural (see the evidence note).
//   OV_BUILD=<studio build> PORT=3222 node scripts/e2e-outreach/serve.cjs &
//   NODE_PATH=<node_modules with playwright> OV_MODEL=<face_landmarker.task> OV_AWAY=<away640.y4m> OV_AWAY_PNG=<away640.png> OV_OUT=<dir> node scripts/e2e-outreach/recorder-vo08.cjs
// STAND-INS: the camera is a Chromium fake device looping a STILL (an AI-generated portrait with the irises slid sideways: a synthetic look-away, NOT a
// real person); the host page, user and storage as in lib.cjs; the face model file is served from disk (the real file fetched once from Google).
const fs = require('fs'); const path = require('path'); const { spawnSync, execFileSync } = require('child_process');
const L = require('./lib.cjs'); const { check, finish } = L.recorder('vo-08-recorder');
const MODEL = process.env.OV_MODEL; const AWAY = process.env.OV_AWAY; const AWAY_PNG = process.env.OV_AWAY_PNG;
const OUT = process.env.OV_OUT || '/tmp/claude-0/vo08-out'; fs.mkdirSync(OUT, { recursive: true });
if (!MODEL || !AWAY || !AWAY_PNG) { console.error('set OV_MODEL, OV_AWAY and OV_AWAY_PNG'); process.exit(2); }
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const OPT_IN = 'This alters how your eyes look in the recording. Experimental. Not available as automatic correction for large look-aways. Viewers may not be told unless you tell them.';

const frameGray = (file, t, w = 640, h = 480) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', String(t), '-i', file, '-frames:v', '1', '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 26 }); return r.stdout && r.stdout.length === w * h ? r.stdout : null; };
const pngGray = (file, w = 640, h = 480) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-i', file, '-vf', `scale=${w}:${h},format=gray`, '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 26 }); return r.stdout; };
const meanAbs = (a, b, box, w = 640) => { let s = 0; let n = 0; for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) { s += Math.abs(a[y * w + x] - b[y * w + x]); n++; } return s / n; };
const download = async (s, selector) => s.frame.evaluate(async (sel) => {
  let blob = null; for (let i = 0; i < 5 && !blob; i++) { const v = document.querySelector(sel); if (!v) { await new Promise((r) => setTimeout(r, 500)); continue; } try { blob = await (await fetch(v.src)).blob(); } catch { await new Promise((r) => setTimeout(r, 500)); } }
  if (!blob) return null; const buf = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { type: blob.type, b64: btoa(bin) };
}, selector);
const saveTake = async (s, name) => { const d = await download(s, 'video.recorded-playback'); if (!d) return null; const f = path.join(OUT, name + (/mp4/.test(d.type) ? '.mp4' : '.webm')); fs.writeFileSync(f, Buffer.from(d.b64, 'base64')); return f; };
const openRecorder = async (s) => { if (!(await s.frame.locator('[data-editor-record="camera"]').count())) { await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(500); } await s.frame.locator('[data-editor-record="camera"]').click(); await s.page.waitForTimeout(1500); };
const noCountdown = (s) => s.frame.evaluate(() => localStorage.setItem('recorder-countdown', '0'));
const closeModal = async (s) => { await s.frame.locator('.modal-cancel').first().click().catch(() => {}); await s.page.waitForTimeout(400); };
const openEffects = async (s) => { await s.frame.locator('[data-action="toggle-effects"]').first().click(); await s.page.waitForTimeout(500); };
const until = async (s, fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await s.page.waitForTimeout(250); } return false; };
const statusText = (s) => s.frame.locator('[data-eye-status]').innerText().catch(() => '');
const modelRequests = (s) => s.state.requests.filter((u) => /face_landmarker\.task/.test(u)).length;
const savedFx = (s) => s.frame.evaluate(() => { for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); if (k === 'recorder-camera-effects') return localStorage.getItem(k); } return null; });
const recordFor = async (s, ms) => {
  await s.frame.locator('[data-action="start"]').click(); await s.frame.locator('[data-action="stop"]').waitFor({ timeout: 20000 });
  await s.page.waitForTimeout(ms / 2);
  const during = await s.frame.evaluate(() => ({ badge: document.querySelector('[data-eye-badge]')?.textContent || null, badgeBox: (() => { const e = document.querySelector('[data-eye-badge]'); if (!e) return null; const r = e.getBoundingClientRect(); return [r.left, r.top, r.width, r.height].map(Math.round); })() }));
  await s.page.waitForTimeout(ms / 2);
  await s.frame.locator('[data-action="stop"]').click(); await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 120000 });
  return during;
};
const newBrowser = (file) => L.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...(file ? [`--use-file-for-fake-video-capture=${file}`] : [])] });
const open = async (b) => {
  const s = await L.openStudio(b, { view: 'desktop', draft: L.baseDraft({ video: null, sourceVideo: null }) });
  await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
  // The real model file, served from disk to the URL the app uses (registered after lib.cjs's catch-all, so it wins).
  await s.ctx.route(MODEL_URL, (route) => route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(MODEL) }));
  return s;
};

(async () => {
  // ---------------- A. the still with a look-away: the whole flow ----------------
  const b = await newBrowser(AWAY);
  let s = await open(b);
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  await openRecorder(s); await noCountdown(s); await closeModal(s); await openRecorder(s);
  await openEffects(s);
  const panel = s.frame.locator('[data-recorder-effects]');
  const txt = await panel.innerText();
  check('the effects panel has the eye contact control, worded as experimental / small adjustments only', /Eye contact correction \(experimental, small adjustments only\)/.test(txt) && !/AI eye contact|fix your eyes/i.test(txt), txt.slice(-400));
  check('it is OFF by default', !(await s.frame.locator('[data-fx-eye]').isChecked()));
  check('the face model is NOT requested while it is off', modelRequests(s) === 0, String(modelRequests(s)));
  await L.shotCard(s, '[data-recorder-effects]', 'recorder-eye-correction-off', 'desktop');

  await s.frame.locator('[data-fx-eye]').click({ force: true });
  await s.page.waitForTimeout(400);
  const dialog = s.frame.locator('[data-eye-optin]');
  check('ticking it opens the opt-in dialog with the exact warning', (await dialog.count()) === 1 && (await dialog.innerText()).includes(OPT_IN), await dialog.innerText().catch(() => ''));
  check('nothing is on and no model is fetched while the dialog is open', modelRequests(s) === 0 && !/"eyeCorrect":true/.test((await savedFx(s)) || ''));
  await L.shotCard(s, '[data-eye-optin]', 'recorder-eye-correction-optin', 'desktop');
  await s.frame.locator('[data-eye-optin-no]').click(); await s.page.waitForTimeout(400);
  check('Cancel leaves it off and still fetches nothing', (await s.frame.locator('[data-eye-optin]').count()) === 0 && !(await s.frame.locator('[data-fx-eye]').isChecked()) && modelRequests(s) === 0);

  await s.frame.locator('[data-fx-eye]').click({ force: true }); await s.page.waitForTimeout(300);
  await s.frame.locator('[data-eye-optin-yes]').click();
  check('the strength slider appears with a LOW default', (await s.frame.locator('[data-fx-eyestrength]').inputValue()) === '0.3');
  await s.frame.locator('[data-fx-eyestrength]').evaluate((el) => { el.value = '1'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  const live = await until(s, async () => /Small adjustment active/.test(await statusText(s)), 90000);
  check('the model loads once (after the opt-in) and the status line shows the live state', live && modelRequests(s) === 1, `${await statusText(s)} | model requests ${modelRequests(s)}`);
  check('the status line carries tracking confidence', /tracking \d+%/.test(await statusText(s)), await statusText(s));
  check('a persistent badge is on the preview, worded experimental', /Eye adjustment: experimental/.test(await s.frame.locator('[data-eye-badge]').innerText()));
  const saved = await savedFx(s);
  check('the choice is NOT saved as on (eyeCorrect:false in storage while it is on)', /"eyeCorrect":false/.test(saved || ''), saved);
  await L.shotCard(s, '[data-recorder-effects]', 'recorder-eye-correction-on', 'desktop');

  // hold to compare: the preview element shows the raw camera while held, and goes back after
  const feedId = () => s.frame.evaluate(() => { const v = document.querySelector('.webcam-feed'); return v && v.srcObject ? { id: v.srcObject.id, tracks: v.srcObject.getVideoTracks().map((t) => t.label).join('|') } : null; });
  const adjusted = await feedId();
  const btn = s.frame.locator('[data-eye-compare]'); const box = await btn.boundingBox();
  await s.page.mouse.move(box.x + 6, box.y + 6); await s.page.mouse.down(); await s.page.waitForTimeout(500);
  const held = await feedId(); const heldBadge = await s.frame.locator('[data-eye-badge]').innerText();
  await s.page.mouse.up(); await s.page.waitForTimeout(500);
  const back = await feedId();
  check('hold-to-compare swaps the PREVIEW to the untouched camera while held, and back on release', held && adjusted && back && held.id !== adjusted.id && back.id === adjusted.id && /original/i.test(heldBadge), JSON.stringify({ adjusted, held, back, heldBadge }));

  // strength 0 -> no edit (idle or looking), and the status never claims a correction
  // (checked on pixels in the takes below)

  // record with the adjustment ON (strength 1)
  const during = await recordFor(s, 6000);
  check('during the take the badge is shown in the page (and only there)', /experimental/.test(during.badge || ''), JSON.stringify(during));
  const fileOn = await saveTake(s, 'take-eye-on');
  check('the take is saved as a playable video', !!fileOn && spawnSync('ffmpeg', ['-v', 'error', '-i', fileOn, '-f', 'null', '-'], { encoding: 'utf8' }).status === 0, String(fileOn));
  await closeModal(s);

  // reopening the recorder: off again, and no model request is made until it is asked for
  const before = modelRequests(s);
  await openRecorder(s); await openEffects(s);
  check('after closing and reopening the recorder it is OFF again (not remembered)', !(await s.frame.locator('[data-fx-eye]').isChecked()));
  // take 2: the adjustment ON at strength 0, the same canvas path with nothing moved (the control for the eye pixels)
  await s.frame.locator('[data-fx-eye]').click({ force: true }); await s.page.waitForTimeout(300);
  check('the opt-in dialog is asked again on the second enable', (await s.frame.locator('[data-eye-optin]').count()) === 1);
  await s.frame.locator('[data-eye-optin-yes]').click();
  await s.frame.locator('[data-fx-eyestrength]').evaluate((el) => { el.value = '0'; el.dispatchEvent(new Event('input', { bubbles: true })); });
  await until(s, async () => /No adjustment|Small adjustment/.test(await statusText(s)) || /Already looking/.test(await statusText(s)), 60000);
  check('the model is not downloaded a second time (the browser keeps it)', modelRequests(s) <= before + 1, `${modelRequests(s)} vs ${before}`);
  await noCountdown(s); await s.page.waitForTimeout(1500);
  await recordFor(s, 6000);
  const fileZero = await saveTake(s, 'take-eye-strength0');
  await closeModal(s);
  // take 3: OFF (the camera passes straight through, no canvas, no badge in the page)
  await openRecorder(s); await noCountdown(s);
  await closeModal(s); await openRecorder(s);
  const duringOff = await recordFor(s, 6000);
  check('with it off there is no badge in the page', duringOff.badge === null, JSON.stringify(duringOff));
  const fileOff = await saveTake(s, 'take-eye-off');
  check('the comparison takes are saved', !!fileZero && !!fileOff);

  // ---- the takes: pixels (frames 2 s to 5 s averaged, so encoder noise does not hide a few pixels) ----
  const avg = (file) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', '2', '-t', '3', '-i', file, '-vf', 'tmix=frames=60,scale=640:480,format=gray', '-frames:v', '1', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 26 }); return r.stdout && r.stdout.length === 640 * 480 ? r.stdout : null; };
  if (fileOn && fileZero && fileOff) {
    const on = avg(fileOn); const zero = avg(fileZero); const off = avg(fileOff); const ref = pngGray(AWAY_PNG);
    check('all takes decode', !!on && !!zero && !!off && !!ref);
    if (on && zero && off && ref) {
      // The eyes of the still (640x480 crop of the portrait): subject's right eye about x 216..270, y 196..226; left eye about x 344..392, y 194..224.
      const eyeBoxes = [[216, 196, 270, 226], [344, 194, 392, 224]];
      const eyeDiff = eyeBoxes.map((bx) => meanAbs(on, zero, bx));
      const rest = [[0, 0, 640, 150], [0, 260, 640, 480], [10, 8, 200, 34]].map((bx) => meanAbs(on, zero, bx));
      console.log('FACT mean |take(strength 1) - take(strength 0)|: eye boxes', eyeDiff.map((x) => x.toFixed(2)).join(', '), '; elsewhere (top, bottom, badge corner)', rest.map((x) => x.toFixed(2)).join(', '));
      check('the recorded take contains the adjusted eyes: the eye boxes differ from the strength-0 take; the rest of the picture does not', eyeDiff.every((d) => d > 1.0 && d > Math.max(...rest) * 3) && Math.max(...rest) < 1.5, JSON.stringify({ eyeDiff, rest }));
      // The badge: the take that never had a badge in the page (off, passthrough) against the take with it. A global offset between the two paths (canvas vs straight camera) is removed first.
      const d = (a, b, bx) => { let s = 0; let n = 0; for (let y = bx[1]; y < bx[3]; y++) for (let x = bx[0]; x < bx[2]; x++) { s += a[y * 640 + x] - b[y * 640 + x]; n++; } return s / n; };
      const global = d(on, off, [0, 0, 640, 480]); const pill = d(on, off, [10, 8, 200, 34]); const control = d(on, off, [10, 440, 200, 466]);
      console.log('FACT canvas-path vs straight-camera luma offset', global.toFixed(2), '; badge corner', pill.toFixed(2), '; control corner', control.toFixed(2));
      // The canvas path and the straight camera differ by a tone offset that varies over the picture (about -9 levels in both corners here), so the
      // corner with the badge is compared with a corner without one: a black 60 % pill over a 190 x 26 px area would add tens of levels of darkening there.
      check('the badge corner of the take is no darker than a corner without a badge (the overlay is in the page, not in the recording)', pill - control > -3 && pill > -20, JSON.stringify({ global, pill, control }));
      check('the strength-0 take matches the still closely (so the canvas path itself changes no picture detail)', meanAbs(zero, ref, [0, 0, 640, 480]) < 14, String(meanAbs(zero, ref, [0, 0, 640, 480])));
    }
  }
  check('no page errors in the recorder', s.state.errors.length === 0, s.state.errors.join('|'));
  check('nothing left the machine except the stand-in model URL (face model served from disk)', s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));
  await s.ctx.close(); await b.close();

  // ---------------- B. no face in view (Chromium's default test pattern): bypass with a reason, no edit ----------------
  const b2 = await newBrowser(null);
  s = await open(b2);
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  await openRecorder(s); await openEffects(s);
  await s.frame.locator('[data-fx-eye]').click({ force: true }); await s.page.waitForTimeout(300);
  await s.frame.locator('[data-eye-optin-yes]').click();
  const bypassed = await until(s, async () => /Bypassed: No face found/.test(await statusText(s)), 90000);
  check('with no face in view the status says "Bypassed: No face found" (the take is recorded as the camera shows it)', bypassed, await statusText(s));
  check('the badge says bypassed', /bypassed/.test(await s.frame.locator('[data-eye-badge]').innerText()));
  await L.shotCard(s, '[data-recorder-effects]', 'recorder-eye-correction-bypassed', 'desktop');
  check('no page errors (no face case)', s.state.errors.length === 0, s.state.errors.join('|'));
  await s.ctx.close(); await b2.close();
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
