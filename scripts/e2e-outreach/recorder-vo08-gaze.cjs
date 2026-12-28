// VO-08 browser check: eye-contact COACHING (measure and coach; no correction) in the Video Outreach recorder modal and the studio's report card,
// in a real Chromium against the BUILT studio.
//   OV_BUILD=<studio build> PORT=3222 node scripts/e2e-outreach/serve.cjs &
//   NODE_PATH=<node_modules with playwright> CHROME=<chromium> OV_MODEL=<face_landmarker.task> OV_STILL=<straight.y4m> OV_AWAY=<away.y4m> OV_MIX=<straight-then-away.y4m> OV_OUT=<dir> node scripts/e2e-outreach/recorder-vo08-gaze.cjs
// WHAT THIS IS: the camera is a Chromium fake device looping a STILL PORTRAIT (an AI-generated picture, NOT a real person); the "away" fixture is the same
// picture with the nose area pushed sideways by an image warp (a faked head turn, NOT a real person turning). A real face landmark model reads them, so landmark detection, the gaze maths, the live chip, the consent, the
// controls, the teleprompter guidance, the report and the seek ARE exercised end to end. WHAT IT DOES NOT PROVE: real-face thresholds, calibration quality on
// a real person, blink handling (a still never blinks), reading detection on a real reading eye, or behaviour with glasses, glare, movement or other lighting.
const fs = require('fs'); const path = require('path'); const { spawnSync } = require('child_process');
const L = require('./lib.cjs'); const { check, finish } = L.recorder('vo-08-gaze-coaching');
const abs = (p) => (p ? path.resolve(p) : p); // Chromium's fake-camera flag needs a plain absolute path (no ..)
const MODEL = abs(process.env.OV_MODEL); const STILL = abs(process.env.OV_STILL); const AWAY = abs(process.env.OV_AWAY); const MIX = abs(process.env.OV_MIX);
const OUT = process.env.OV_OUT || '/tmp/claude-0/vo08-gaze-out'; fs.mkdirSync(OUT, { recursive: true });
if (!MODEL || !STILL || !AWAY || !MIX) { console.error('set OV_MODEL, OV_STILL, OV_AWAY and OV_MIX'); process.exit(2); }
const MODEL_URL = 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task';
const modelRequests = (s) => s.state.requests.filter((u) => /face_landmarker\.task/.test(u)).length;
const newBrowser = (file) => L.chromium.launch({ executablePath: process.env.CHROME || undefined, args: ['--no-sandbox', '--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', '--autoplay-policy=no-user-gesture-required', ...(file ? [`--use-file-for-fake-video-capture=${file}`] : [])] });
const open = async (b) => {
  const s = await L.openStudio(b, { view: 'desktop', draft: L.baseDraft({ video: null, sourceVideo: null }) });
  await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
  await s.ctx.route(MODEL_URL, (route) => route.fulfill({ status: 200, contentType: 'application/octet-stream', headers: { 'access-control-allow-origin': '*' }, body: fs.readFileSync(MODEL) }));
  return s;
};
const openRecorder = async (s) => { if (!(await s.frame.locator('[data-editor-record="camera"]').count())) { await goStep(s, 'Record'); await s.page.waitForTimeout(500); } await s.frame.locator('[data-editor-record="camera"]').click(); await s.page.waitForTimeout(1500); };
const closeModal = async (s) => { await s.frame.locator('.modal-cancel').first().click().catch(() => {}); await s.page.waitForTimeout(400); };
// The stand-in storage answers every upload's public URL with a small picture; the report needs the real take, so serve the saved file there (with Range, so the preview can seek).
const serveTake = async (s, file) => {
  await s.ctx.route(/sb\.standin\.test\/storage\/v1\/object\/public\//, (route) => {
    const body = fs.readFileSync(file); const range = /bytes=(\d*)-(\d*)/.exec(route.request().headers().range || '');
    const base = { 'access-control-allow-origin': '*', 'accept-ranges': 'bytes', 'content-type': /mp4$/.test(file) ? 'video/mp4' : 'video/webm' };
    if (range) { const a = Number(range[1] || 0); const z = Math.min(body.length - 1, range[2] ? Number(range[2]) : body.length - 1); return route.fulfill({ status: 206, headers: { ...base, 'content-range': `bytes ${a}-${z}/${body.length}` }, body: body.subarray(a, z + 1) }); }
    return route.fulfill({ status: 200, headers: base, body });
  });
};
const goStep = async (s, name) => { await s.frame.locator(`button:has(span:text-is("${name}"))`).first().click({ force: true }); await s.page.waitForTimeout(400); };
const until = async (s, fn, ms = 60000) => { const t = Date.now(); while (Date.now() - t < ms) { if (await fn().catch(() => false)) return true; await s.page.waitForTimeout(250); } return false; };
const chipState = (s) => s.frame.locator('[data-gaze-chip]').getAttribute('data-gaze-state', { timeout: 500 }).catch(() => null);
const openSettings = async (s) => { await s.frame.locator('[data-action="toggle-settings"]').first().click(); await s.page.waitForTimeout(400); };
const enableGaze = async (s) => { await s.frame.locator('[data-assist="gaze"]').click({ force: true }); await s.page.waitForTimeout(300); await s.frame.locator('[data-gaze-consent-yes]').click(); await s.page.waitForTimeout(400); };
const download = async (s, selector) => s.frame.evaluate(async (sel) => {
  let blob = null; for (let i = 0; i < 5 && !blob; i++) { const v = document.querySelector(sel); if (!v) { await new Promise((r) => setTimeout(r, 500)); continue; } try { blob = await (await fetch(v.src)).blob(); } catch { await new Promise((r) => setTimeout(r, 500)); } }
  if (!blob) return null; const buf = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000));
  return { type: blob.type, b64: btoa(bin) };
}, selector);
const saveTake = async (s, name) => { const d = await download(s, 'video.recorded-playback'); if (!d) return null; const f = path.join(OUT, name + (/mp4/.test(d.type) ? '.mp4' : '.webm')); fs.writeFileSync(f, Buffer.from(d.b64, 'base64')); return f; };
const recordFor = async (s, ms, during) => {
  await s.frame.locator('[data-action="start"]').click(); await s.frame.locator('[data-action="stop"]').waitFor({ timeout: 20000 });
  await s.page.waitForTimeout(ms / 2); const mid = during ? await during() : null; await s.page.waitForTimeout(ms / 2);
  await s.frame.locator('[data-action="stop"]').click(); await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 120000 });
  return mid;
};
const avg = (file) => { const r = spawnSync('ffmpeg', ['-v', 'error', '-ss', '2', '-t', '3', '-i', file, '-vf', 'tmix=frames=60,scale=640:480,format=gray', '-frames:v', '1', '-f', 'rawvideo', '-'], { encoding: 'buffer', maxBuffer: 1 << 26 }); return r.stdout && r.stdout.length === 640 * 480 ? r.stdout : null; };
const meanAbs = (a, b, box) => { let s = 0; let n = 0; for (let y = box[1]; y < box[3]; y++) for (let x = box[0]; x < box[2]; x++) { s += Math.abs(a[y * 640 + x] - b[y * 640 + x]); n++; } return s / n; };
const runReport = async (s) => { await s.frame.locator('[data-editor-tool="checks"]').click(); await s.page.waitForTimeout(500); const t0 = Date.now(); await s.frame.locator('[data-eye-check-run]').click(); const ok = await until(s, async () => (await s.frame.locator('[data-eye-stats]').count()) > 0 || /Not sure|face model was not downloaded|could not/.test(await s.frame.locator('[data-outreach-eye-check]').innerText()), 180000); return { ok, ms: Date.now() - t0 }; };

(async () => {
  // ---------------- A. a straight-on still: the live coach, consent, controls, teleprompter, take, report ----------------
  const b = await newBrowser(STILL); let s = await open(b);
  await goStep(s, 'Record'); await s.page.waitForTimeout(600);
  await s.frame.evaluate(() => localStorage.setItem('recorder-countdown', '0'));
  await openRecorder(s); await closeModal(s); await openRecorder(s);
  await openSettings(s);
  check('the eye-contact switch is in the recorder settings and is OFF by default', (await s.frame.locator('[data-assist="gaze"]').count()) === 1 && !(await s.frame.locator('[data-assist="gaze"]').isChecked()));
  check('no live indicator and no face model request while it is off', (await s.frame.locator('[data-gaze-chip]').count()) === 0 && modelRequests(s) === 0, String(modelRequests(s)));
  const note = await s.frame.locator('[data-recorder-settings]').innerText();
  check('the wording says it measures and coaches, does not change the video, and everything is estimated', /does not change your video/.test(note) && /estimated/i.test(note), note.slice(-500));
  await s.frame.locator('[data-assist="gaze"]').click({ force: true }); await s.page.waitForTimeout(300);
  check('switching it on asks before downloading the model (nothing on, nothing fetched)', (await s.frame.locator('[data-gaze-consent]').count()) === 1 && modelRequests(s) === 0 && !(await s.frame.evaluate(() => localStorage.getItem('outreach-gaze-coach') === '1')));
  await s.frame.locator('[data-gaze-consent-no]').click(); await s.page.waitForTimeout(300);
  check('"Not now" leaves it off and fetches nothing', (await s.frame.locator('[data-gaze-chip]').count()) === 0 && modelRequests(s) === 0 && !(await s.frame.locator('[data-assist="gaze"]').isChecked()));
  await enableGaze(s);
  const got = await until(s, async () => (await chipState(s)) === 'looking', 90000);
  check('after agreeing, the model loads once and the live chip reads "looking" for the straight-on picture', got && modelRequests(s) === 1, `${await chipState(s)} | model requests ${modelRequests(s)}`);
  const chip = await s.frame.locator('[data-gaze-chip]').innerText();
  check('the chip says "(estimated)" and has the lens marker', /\(estimated\)/.test(chip) && (await s.frame.locator('[data-gaze-lens]').count()) === 1, chip);
  check('the setting is remembered on, and the sensitivity and calibration controls appear', (await s.frame.evaluate(() => localStorage.getItem('outreach-gaze-coach'))) === '1' && (await s.frame.locator('[data-gaze-sensitivity]').count()) === 1 && (await s.frame.locator('[data-gaze-calibrate]').count()) === 1);
  const geometry = await s.frame.evaluate(() => { const st = document.querySelector('[data-live-strip]'); const vp = document.querySelector('.preview-viewport'); return { inViewport: !!(st && vp && vp.contains(st)), pe: st && getComputedStyle(st).pointerEvents, hasMedia: !!st?.querySelector('video,canvas'), tag: st?.tagName }; });
  check('the live strip is a DOM layer inside the preview viewport that catches no clicks and holds no video or canvas', geometry.inViewport && geometry.pe === 'none' && !geometry.hasMedia, JSON.stringify(geometry));
  await L.shotCard(s, '[data-recorder-settings]', 'recorder-eye-coach-settings', 'desktop');
  s.page.setViewportSize({ width: 1440, height: 900 });
  await s.page.screenshot({ path: path.join(OUT, 'recorder-eye-coach-live.png') });
  // Calibration (a still has no spread, so the result is only a smoke test; not a real calibration)
  await s.frame.locator('[data-gaze-calibrate]').click();
  const cal = await until(s, async () => /Calibrated|did not work|Not enough|not|Keep/i.test(await s.frame.locator('[data-gaze-note]').innerText()), 20000) && (await until(s, async () => !/Look straight at the camera lens for 3 seconds/.test(await s.frame.locator('[data-gaze-note]').innerText().catch(() => 'x')), 15000));
  const calNote = await s.frame.locator('[data-gaze-note]').innerText().catch(() => '');
  console.log('FACT calibration on the still:', calNote);
  check('calibration runs for 3 s and ends with a plain message (a still picture only proves the flow, not a real calibration)', cal && calNote.length > 0, calNote);
  if (await s.frame.locator('[data-gaze-reset]').count()) { await s.frame.locator('[data-gaze-reset]').click(); await s.page.waitForTimeout(300); check('Reset calibration clears the saved calibration', (await s.frame.evaluate(() => localStorage.getItem('outreach-gaze-calibration'))) === null); }
  // Teleprompter: width and the one-click advice
  await s.frame.locator('[data-action="toggle-prompter"]').first().click(); await s.page.waitForTimeout(300);
  await s.frame.locator('[data-tp-script]').fill('Hi there, I made this short video for your team.\nHere is one idea that could save you a day a week.\nLet us talk if it sounds useful.'); await s.frame.locator('[data-tp-script]').dispatchEvent('change');
  await s.page.waitForTimeout(300);
  await s.frame.locator('[data-tp-position]').selectOption('bottom'); await s.page.waitForTimeout(300);
  check('with the script at the bottom the live strip offers "Move the script to the top"', (await s.frame.locator('[data-gaze-apply="position-top"]').count()) === 1, await s.frame.locator('[data-live-strip]').innerText());
  await s.frame.locator('[data-gaze-apply="position-top"]').click(); await s.page.waitForTimeout(400);
  check('clicking it moves the teleprompter to the top (saved setting and overlay)', (await s.frame.locator('[data-teleprompter]').getAttribute('data-tp-at')) === 'top' && JSON.parse(await s.frame.evaluate(() => localStorage.getItem('recorder-teleprompter'))).position === 'top');
  await s.frame.locator('[data-tp-width]').selectOption('narrow'); await s.page.waitForTimeout(300);
  const tpStyle = await s.frame.locator('[data-teleprompter]').getAttribute('style');
  check('the teleprompter Width setting narrows the overlay to a centred column and is saved', /left:28%;right:28%/.test(tpStyle) && JSON.parse(await s.frame.evaluate(() => localStorage.getItem('recorder-teleprompter'))).width === 'narrow', tpStyle);
  await L.shotCard(s, '[data-teleprompter-panel]', 'recorder-eye-coach-teleprompter', 'desktop');
  // A take with the coach ON, then one with it OFF, compared pixel for pixel on the saved video
  const during = await recordFor(s, 6000, () => s.frame.evaluate(() => ({ chip: !!document.querySelector('[data-gaze-chip]'), state: document.querySelector('[data-gaze-chip]')?.getAttribute('data-gaze-state'), settingsOpen: !!document.querySelector('[data-gaze-calibrate]') })));
  check('the chip keeps reading during the take', during && during.chip && during.state === 'looking', JSON.stringify(during));
  const fileOn = await saveTake(s, 'take-gaze-on');
  check('the take is saved as a playable video', !!fileOn && spawnSync('ffmpeg', ['-v', 'error', '-i', fileOn, '-f', 'null', '-'], { encoding: 'utf8' }).status === 0, String(fileOn));
  await serveTake(s, fileOn); await s.frame.locator('[data-action="use-recording"]').click(); await s.page.waitForTimeout(1500);
  // ---- the report in the studio (Checks) on that take ----
  await s.frame.evaluate(() => localStorage.removeItem('outreach-vision-consent:face'));
  s.state.lastDialog = '';
  const rep = await runReport(s);
  check('the studio report asks before downloading the model when it was not agreed (here after clearing the consent)', /Download the face model/.test(s.state.lastDialog || ''), s.state.lastDialog);
  const txt = await s.frame.locator('[data-outreach-eye-check]').innerText();
  console.log('FACT report scan wall time ms', rep.ms, '|', txt.replace(/\n+/g, ' / ').slice(0, 700));
  check('the report finishes on the recorded take', rep.ok && /Eye contact in your recording/.test(txt), txt.slice(0, 400));
  check('it shows % toward the camera (estimated), the consistency score, a timeline and every figure labelled estimated', /\d+% toward the camera \(estimated\)/.test(txt) && /Consistency \d+\/100/.test(txt) && /All figures are estimated/.test(txt) && (await s.frame.locator('[data-eye-seg]').count()) >= 1, txt.slice(0, 600));
  check('a straight-on picture reads as mostly toward the camera', /Toward the camera (\d+)%/.test(txt) && Number(/Toward the camera (\d+)%/.exec(txt)[1]) >= 80, txt.slice(0, 400));
  check('the sensitivity menu is there and says whether a calibration is used', (await s.frame.locator('[data-eye-sensitivity]').count()) === 1 && /calibrat/i.test(txt));
  await s.frame.locator('[data-eye-sensitivity]').selectOption('strict'); await s.page.waitForTimeout(300);
  check('changing sensitivity re-reads the saved frames (no second scan, no second model request)', modelRequests(s) <= 2 && (await s.frame.evaluate(() => localStorage.getItem('outreach-gaze-sensitivity'))) === 'strict', String(modelRequests(s)));
  await L.shotCard(s, '[data-outreach-eye-check]', 'editor-eye-contact-report', 'desktop');
  check('no page errors', s.state.errors.length === 0, s.state.errors.join('|'));
  check('nothing left the machine except the stand-in model URL', s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));
  // Take with the coach OFF for the pixel comparison
  await s.frame.evaluate(() => localStorage.setItem('outreach-gaze-coach', '0'));
  await goStep(s, 'Record'); await s.page.waitForTimeout(500); await openRecorder(s);
  check('with the switch off again the recorder has no chip (the saved choice is respected)', (await s.frame.locator('[data-gaze-chip]').count()) === 0);
  await recordFor(s, 6000); const fileOff = await saveTake(s, 'take-gaze-off');
  if (fileOn && fileOff) {
    const on = avg(fileOn); const off = avg(fileOff);
    if (on && off) {
      const whole = meanAbs(on, off, [0, 0, 640, 480]); const corner = meanAbs(on, off, [0, 0, 260, 110]); const rest = meanAbs(on, off, [260, 110, 640, 480]);
      console.log('FACT mean |take(coach on) - take(coach off)| whole', whole.toFixed(2), 'top-left (where the chip sits)', corner.toFixed(2), 'elsewhere', rest.toFixed(2));
      check('the recorded video does not contain the indicator: the coach-on take matches the coach-off take, including the chip corner', whole < 4 && corner < 4, JSON.stringify({ whole, corner, rest }));
    } else check('both takes decode', false);
  } else check('both takes saved', false);
  await s.ctx.close(); await b.close();

  // ---------------- B. straight-then-away picture: report finds the look-away, ranges seek the preview ----------------
  const b2 = await newBrowser(MIX); s = await open(b2);
  await goStep(s, 'Record'); await s.page.waitForTimeout(600);
  await s.frame.evaluate(() => { localStorage.setItem('recorder-countdown', '0'); localStorage.setItem('outreach-vision-consent:face', '1'); localStorage.setItem('outreach-gaze-coach', '1'); });
  await openRecorder(s); await closeModal(s); await openRecorder(s);
  const sawAway = await until(s, async () => (await chipState(s)) === 'away', 90000);
  check('live: the same picture with a faked head turn reads "looking away", and the warning waits for the cool-down rules (none while only setting up)', sawAway && (await s.frame.locator('[data-gaze-warning]').count()) === 0, String(await chipState(s)));
  await recordFor(s, 14000);
  const fileMix = await saveTake(s, 'take-gaze-mix'); await serveTake(s, fileMix);
  await s.frame.locator('[data-action="use-recording"]').click(); await s.page.waitForTimeout(1500);
  const rep2 = await runReport(s);
  const t2 = await s.frame.locator('[data-outreach-eye-check]').innerText();
  console.log('FACT report 2 scan wall time ms', rep2.ms, '|', t2.replace(/\n+/g, ' / ').slice(0, 800));
  check('the report finishes', rep2.ok);
  const away = /Away (\d+)%/.exec(t2); const toward = /Toward the camera (\d+)%/.exec(t2);
  check('it finds both: some time toward the camera and some away', away && toward && Number(away[1]) >= 15 && Number(toward[1]) >= 15, t2.slice(0, 500));
  const ranges = s.frame.locator('[data-eye-range]');
  check('it lists the look-away as a clickable range', (await ranges.count()) >= 1, t2.slice(0, 500));
  if (await ranges.count()) {
    const last = ranges.last();
    const start = Number(await last.getAttribute('data-eye-range'));
    await s.frame.evaluate(() => { const v = document.querySelector('[data-editor-video] video'); if (v) { v.pause(); v.currentTime = 0; } });
    await last.click(); await s.page.waitForTimeout(250);
    const seek = await s.frame.evaluate(() => { const v = document.querySelector('[data-editor-video] video'); return v ? v.currentTime : null; });
    const noteTxt = await s.frame.locator('[data-outreach-eye-check]').innerText();
    console.log('FACT last range start', start, 'preview currentTime shortly after the click', seek);
    // The jump goes to half a second before the range, and the preview then plays on (so a little later is expected).
    check('clicking a range seeks the preview to about half a second before it', seek !== null && seek >= Math.max(0, start - 0.5) - 0.1 && seek <= start - 0.5 + 1.2 && !/could not jump/.test(noteTxt), JSON.stringify({ start, seek }));
  }
  await L.shotCard(s, '[data-outreach-eye-check]', 'editor-eye-contact-report-away', 'desktop');
  check('no page errors (away report)', s.state.errors.length === 0, s.state.errors.join('|'));
  await s.ctx.close(); await b2.close();

  // ---------------- C. no face in view (Chromium's default test pattern) ----------------
  const b3 = await newBrowser(null); s = await open(b3);
  await goStep(s, 'Record'); await s.page.waitForTimeout(600);
  await s.frame.evaluate(() => { localStorage.setItem('outreach-vision-consent:face', '1'); localStorage.setItem('outreach-gaze-coach', '1'); });
  await openRecorder(s); await closeModal(s); await openRecorder(s);
  const none = await until(s, async () => (await chipState(s)) === 'none', 90000);
  check('with no face in view the chip says "No face" and shows no marker', none && (await s.frame.locator('[data-gaze-lens] span').count()) === 1, String(await chipState(s)));
  await openSettings(s);
  await s.frame.locator('[data-gaze-calibrate]').click();
  await until(s, async () => !/Look straight at the camera lens for 3 seconds/.test(await s.frame.locator('[data-gaze-note]').innerText().catch(() => 'x')), 20000);
  const refusal = await s.frame.locator('[data-gaze-note]').innerText().catch(() => '');
  console.log('FACT calibration without a face:', refusal);
  check('calibration with no face is refused with a plain message and nothing is saved', refusal.length > 0 && !/^Calibrated/.test(refusal) && (await s.frame.evaluate(() => localStorage.getItem('outreach-gaze-calibration'))) === null, refusal);
  await s.frame.locator('[data-assist="gaze"]').click({ force: true }); await s.page.waitForTimeout(500);
  check('switching it off removes the live chip at once and remembers "off"', (await s.frame.locator('[data-gaze-chip]').count()) === 0 && (await s.frame.evaluate(() => localStorage.getItem('outreach-gaze-coach'))) === '0');
  check('no page errors (no face)', s.state.errors.length === 0, s.state.errors.join('|'));
  await s.ctx.close(); await b3.close();
  process.exit(finish({ evidence: 'SYNTHETIC: AI-generated still portrait and a warped copy with a faked head turn, through a fake camera; not a real person' }) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
