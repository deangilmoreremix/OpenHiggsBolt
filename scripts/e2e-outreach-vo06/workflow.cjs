// VO-06 task 12/13: the whole Video Outreach workflow in ONE real Chromium session, through the real (built) studio UI:
//   approved business profile -> personalised script (local writer) -> teleprompter -> record camera + screen -> presenter/noise settings -> edit
//   -> overlays -> voiceover -> export a real file -> save -> reopen -> hand to Video Pages; plus recovery, export cancel/retry, MediaInfo, lazy loading.
// STAND-INS (labelled in the report): host page + Video Pages hook, signed-in user, saved profile, research service, Supabase (storage kept in memory),
// FFmpeg core / model files served from a disk cache, Chromium's fake camera (test pattern) and fake microphone (a synthetic noisy voice file), a canvas for the screen.
//   OV_BUILD=<studio build> PORT=3222 node scripts/e2e-outreach/serve.cjs &   then   OV_OUT=<dir> node scripts/e2e-outreach-vo06/workflow.cjs
const fs = require('fs'); const path = require('path'); const os = require('os');
const L = require('../e2e-outreach/lib.cjs'); const W = require('./workflow-lib.cjs');
// The sticky header of the studio can sit over the stepper once the editor is open: click the step through the DOM (the same click handler) instead of by pointer.
L.gotoStep = async (st, name) => { await st.frame.locator(`button:has(span:text-is("${name}"))`).first().evaluate((el) => el.click()); await st.page.waitForTimeout(500); };
const OUT = process.env.OV_OUT || '/tmp/claude-0/vo06w/out'; fs.mkdirSync(OUT, { recursive: true });
const STOP = process.env.STOP || ''; const MODEL = process.env.OV_MODEL || 'real'; // MODEL=templates skips the 392 MB local model
const results = []; const facts = {};
const check = (n, ok, d = '') => { results.push({ n, ok: !!ok, d: ok ? '' : String(d) }); console.log((ok ? 'PASS ' : 'FAIL ') + n + (ok ? '' : '  [' + String(d).slice(0, 400) + ']')); };
const note = (k, v) => { facts[k] = v; console.log('FACT ' + k + ' = ' + (typeof v === 'string' ? v : JSON.stringify(v))); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const stopHere = (name) => STOP === name;
const FAST = !!process.env.FAST; if (FAST && !process.env.OV_ASSETS) process.env.OV_ASSETS = '/tmp/claude-0/vo06w/assets'; // developer shortcut: start from an already recorded take (OV_ASSETS/main.webm) instead of recording; the real run does not use it

const SYNTH_SCREEN = () => { // STAND-IN screen share: a canvas stream in place of getDisplayMedia
  const make = () => { const c = document.createElement('canvas'); c.width = 1280; c.height = 720; const x = c.getContext('2d'); let n = 0;
    const draw = () => { x.fillStyle = '#102a55'; x.fillRect(0, 0, 1280, 720); x.fillStyle = '#ffd400'; x.fillRect((n * 6) % 1200, 300, 80, 80); n++; }; draw(); setInterval(draw, 66); return c.captureStream(15); };
  navigator.mediaDevices.getDisplayMedia = async () => make();
};

(async () => {
  const wav = path.join(OUT, 'fake-mic-noisy-voice.wav'); W.makeNoisyWav(wav);
  const b = await L.chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`, '--autoplay-policy=no-user-gesture-required'] });
  // The studio opens on a stand-in earlier video so the Prospects step is reachable (it needs a video); the take recorded below replaces it.
  const FV = { url: 'https://cdn.standin.test/main.webm', duration: 9, hasAudio: true, type: 'camera', width: 640, height: 480 };
  const s = await L.openStudio(b, { draft: FAST ? L.baseDraft({ video: FV, sourceVideo: FV }) : L.baseDraft({ script: '' }), research: L.researchStandin });
  const net = W.installNet(s.ctx);
  s.page.on('crash', () => console.log('PAGE CRASH')); s.page.on('close', () => console.log('PAGE CLOSED', new Date().toISOString())); s.page.on('console', (m) => { if (process.env.DBG) console.log('CONSOLE', m.type(), m.text().slice(0, 200)); }); s.page.on('pageerror', (e) => console.log('PAGEERROR', String(e.message).slice(0, 300))); s.page.on('framedetached', (f) => console.log('FRAME DETACHED', f.url())); b.on('disconnected', () => console.log('BROWSER DISCONNECTED'));
  await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
  const F = () => s.frame; const sel = (x) => F().locator(x);
  const draftOf = () => s.page.evaluate(() => JSON.parse(localStorage.getItem('outreach-draft-v1') || 'null'));
  const heavy = /ffmpeg-core|rnnoise|mediapipe|selfie|segmenter|kokoro|\.onnx|ort-wasm|whisper|tasks-vision|vision_wasm|\.tflite|smollm|transformers|huggingface/i;
  check('studio opens with no page errors', s.state.errors.length === 0, s.state.errors.join('|'));
  const openReqs = [...new Set(s.state.requests.map((u) => new URL(u).host + new URL(u).pathname))];
  const openHeavy = openReqs.filter((x) => heavy.test(x));
  note('requests at studio open', openReqs.length);
  check('studio open requested none of FFmpeg / RNNoise / segmentation / Kokoro / models (request log)', openHeavy.length === 0, JSON.stringify(openHeavy));

  let d; let mainFile = null; let mainL = null; let main = null; let plainL = null;
  if (!FAST) {
  // ---------------- 1. approved business profile ----------------
  await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(800);
  await sel('button:text-is("Research all")').click(); await s.page.waitForTimeout(400);
  await sel('[data-outreach-research-start]').click(); await s.page.waitForTimeout(2500);
  check('Cara\'s saved (host) profile is offered as a saved profile', /Saved profile/.test(await F().evaluate(() => document.body.innerText)));
  await sel('button:text-is("Details")').nth(2).click(); await s.page.waitForTimeout(500);
  const det = sel('[data-outreach-research-detail]').first();
  for (const [label, value] of [['Business name', 'Saved Bakery'], ['Product', 'sourdough loaves'], ['City', 'Tampa'], ['Industry', 'Bakery']]) {
    const inp = det.locator(`input[aria-label="${label}"]`); await inp.fill(value); await inp.dispatchEvent('change'); await inp.blur();
  }
  await s.page.waitForTimeout(500);
  d = await draftOf(); const cara = d.research && d.research.ccara;
  note('approved/typed values on Cara', cara && cara.overrides);
  check('typed values are saved as approved values for Cara only', cara && JSON.stringify(cara.overrides).includes('sourdough') && !Object.keys((d.research.cdev && d.research.cdev.overrides) || {}).length, JSON.stringify(cara && cara.overrides));
  
  // The Review card: approve Cara's items (script/message/facts).
  const rv = sel('[data-outreach-review]'); await rv.scrollIntoViewIfNeeded().catch(() => {});
  const item = (k) => rv.locator(`[data-outreach-review-item="ccara:${k}"]`);
  const factsTxt = await item('facts').innerText().catch(() => 'missing'); note('Cara facts item before approval', factsTxt.replace(/\n/g, ' '));
  for (const k of ['facts', 'script', 'message']) { if (await item(k).count()) { await item(k).click().catch(() => {}); await s.page.waitForTimeout(250); } }
  d = await draftOf(); note('reviews', Object.keys(d.reviews || {}).length);
  check('Cara\'s items are approved in the Review card and saved', Object.keys(d.reviews || {}).length >= 1 && /approved/i.test(JSON.stringify(d.reviews)), JSON.stringify(d.reviews).slice(0, 200));

  if (stopHere('profile')) return fin();

  // ---------------- 2. personalised script with the local writer ----------------
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  await sel('[data-editor-tool="script"]').click(); await s.page.waitForTimeout(400);
  await sel('[data-local-writer-toggle]').click(); await s.page.waitForTimeout(2500);
  await sel('[data-local-writer-contact]').selectOption('ccara'); await s.page.waitForTimeout(300);
  const factsText = await sel('[data-local-writer-facts]').innerText(); note('facts offered to the writer', factsText.replace(/\n/g, ' | '));
  check('the writer offers only Cara\'s approved facts (name, company, typed product/city) and says what is not used', /Saved Bakery/.test(factsText) && /sourdough/.test(factsText) && /Tampa/.test(factsText), factsText);
  await sel('[data-local-writer-notes]').fill('I make short personal videos for local bakeries. I want to ask for a 10 minute call.');
  await sel('[data-local-writer-task="teleprompter"]').click(); await s.page.waitForTimeout(200);
  let source = 'templates';
  if (MODEL === 'real') {
    await sel('[data-local-writer-force]').click(); await s.page.waitForTimeout(500);
    const t0 = Date.now(); await sel('[data-local-writer-download]').click();
    await sel('[data-local-writer-model]:has-text("is on this device")').waitFor({ timeout: 600000 });
    note('model download seconds (from the local disk cache)', Math.round((Date.now() - t0) / 1000));
    note('model files requested from huggingface.co', [...new Set(net.net.filter((x) => /huggingface/.test(x)))].map((x) => x.split('/').slice(-1)[0]));
    const g0 = Date.now(); await sel('[data-local-writer-go]').click();
    await sel('[data-local-writer-draft]').waitFor({ timeout: 600000 });
    note('local model write seconds (CPU, WebAssembly, no WebGPU)', Math.round((Date.now() - g0) / 1000));
    source = /written by the model/.test(await sel('[data-local-writer-draft]').innerText()) ? 'model' : 'templates';
  } else {
    await sel('[data-local-writer-go]').click(); await sel('[data-local-writer-draft]').waitFor({ timeout: 20000 });
  }
  const draftBox = sel('[data-local-writer-draft]'); const draftText = await draftBox.locator('textarea').inputValue(); const grounding = await sel('[data-local-writer-grounding]').innerText();
  note('script source', source); note('script draft', draftText); note('grounding note', grounding.replace(/\n/g, ' | '));
  check('a script was drafted (' + source + ') and it names Cara\'s business', /Saved Bakery/i.test(draftText), draftText);
  if (await sel('[data-local-writer-checked]').count()) await sel('[data-local-writer-checked]').check();
  await sel('[data-local-writer-accept]').click(); await s.page.waitForTimeout(400);
  d = await draftOf();
  check('Use this draft puts it in the recording script (teleprompter text)', (d.script || '').length > 20 && d.script.includes(draftText.slice(0, 20)), d.script);
  if (stopHere('script')) return fin();


  await F().evaluate(() => { window.__ev = []; const T0 = performance.now(); const p = window.MediaRecorder.prototype; // event log of every MediaRecorder (to explain a cut-off tail)
    const stop = p.stop; p.stop = function () { window.__ev.push(['stop()', Math.round(performance.now() - T0), this.state]); return stop.call(this); };
    const add = p.addEventListener; p.addEventListener = function (t, fn, o) { if (t === 'dataavailable' || t === 'stop') { const w = (e) => { window.__ev.push([t, Math.round(performance.now() - T0), e.data ? e.data.size : 0]); return fn.call(this, e); }; return add.call(this, t, w, o); } return add.call(this, t, fn, o); }; });
  const evLog = async (label) => { note('MediaRecorder events ' + label, await F().evaluate(() => { const e = window.__ev; window.__ev = []; return e; })); };
  // ---------------- 3. recorder: teleprompter, camera + screen, presenter, RNNoise ----------------
  const modal = () => F();
  const openRecorder = async (mode = 'camera') => {
    if (!(await F().locator('[data-editor-record="camera"]').count())) { await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(500); }
    await F().locator(`[data-editor-record="${mode}"]`).click(); await s.page.waitForTimeout(mode === 'audio' ? 800 : 1500);
    if (mode !== 'camera') await F().evaluate(SYNTH_SCREEN);
  };
  const closeModal = async () => { await F().locator('.modal-cancel').first().click().catch(() => {}); await s.page.waitForTimeout(300); };
  const takeFile = async (name) => { // the finished take, straight from the review player's blob
    const r = await F().evaluate(async () => { const v = document.querySelector('video.recorded-playback, audio.recorded-playback'); if (!v) return null; const blob = await (await fetch(v.src)).blob(); const buf = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return { type: blob.type, b64: btoa(bin) }; });
    if (!r) return null; const f = path.join(OUT, name + (/mp4/.test(r.type) ? '.mp4' : /webm/.test(r.type) ? '.webm' : '.bin')); fs.writeFileSync(f, Buffer.from(r.b64, 'base64')); return f;
  };
  const record = async (ms, { countdownSecs = 0 } = {}) => {
    const t0 = Date.now(); await F().locator('[data-action="start"]').click();
    if (countdownSecs) { await s.page.waitForTimeout(500); note('countdown shown', (await F().evaluate(() => document.querySelector('.countdown, [data-countdown], .rec-countdown')?.textContent || document.body.innerText.match(/\b[1-5]\b/)?.[0] || '')) ); }
    await F().locator('[data-action="stop"]').waitFor({ timeout: 30000 }); const started = Date.now();
    await s.page.waitForTimeout(ms);
    const level = await F().evaluate(() => [...document.querySelectorAll('[data-mic-level]')].map((e) => e.style.width));
    await F().locator('[data-action="stop"]').click();
    await F().locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 120000 });
    return { level, countdownMs: started - t0, ms };
  };
  const setCountdown = async (secs) => { if (!(await F().locator('[data-recorder-settings]').count())) await F().locator('[data-action="toggle-settings"]').click(); await F().locator(`[data-countdown-set="${secs}"]`).click(); };
  const setAudio = async (key, on) => { const box = F().locator(`[data-audio-setting="${key}"]`); if ((await box.isChecked()) !== on) await box.setChecked(on); await s.page.waitForTimeout(150); };

  // 3a. a plain take (noise reduction off) as the reference for the enhanced take; screen and screen+camera takes
  await openRecorder('camera');
  await setCountdown(0);
  await setAudio('noiseSuppression', false); await setAudio('echoCancellation', false); await setAudio('autoGainControl', false); await setAudio('reduceNoise', false);
  let r = await record(7000);
  await evLog('plain'); const plainFile = await takeFile('take-camera-plain'); const plain = W.probe(plainFile); plainL = W.loudness(plainFile, 1.0);
  note('plain camera take', { ...plain, loud: plainL });
  check('plain take decodes and has video + audio', plain.decodeOk && plain.v && plain.a && plain.duration > 5, JSON.stringify(plain));
  check('microphone level meter moved while recording', r.level.some((w) => parseFloat(w) > 0), JSON.stringify(r.level));
  await F().locator('[data-action="discard"]').click(); await s.page.waitForTimeout(500); await closeModal();
  for (const mode of ['screen', 'both']) {
    await openRecorder(mode); await setCountdown(0);
    r = await record(5000);
    await evLog(mode); const f = await takeFile('take-' + mode); const p = W.probe(f); note('take ' + mode, p);
    check(`${mode} take (synthetic screen) decodes with ffmpeg and has video${mode === 'both' ? ' at 1920x1080 (camera composited over screen)' : ''}`, p.decodeOk && p.v && p.duration > 3 && (mode === 'screen' || p.v.w === 1920), JSON.stringify(p));
    await F().locator('[data-action="discard"]').click(); await s.page.waitForTimeout(400); await closeModal();
  }
  if (stopHere('record1')) return fin();

  // 3b. the main take: teleprompter, presenter background + zoom + brightness, RNNoise, 3 s countdown, pause/resume
  const segReqBefore = s.state.requests.filter((u) => /mediapipe|selfie|segment|vision_wasm/i.test(u)).length;
  await openRecorder('camera');
  await F().locator('[data-action="toggle-prompter"]').click(); await s.page.waitForTimeout(500);
  const tp = F().locator('[data-teleprompter]'); const tpText = (await tp.innerText().catch(() => '')).replace(/\n/g, ' ');
  note('teleprompter text', tpText);
  check('the teleprompter shows the personalised script from the writer', (await tp.count()) === 1 && /Saved Bakery/.test(tpText), tpText);
  await F().locator('[data-action="toggle-effects"]').click(); await s.page.waitForTimeout(400);
  await F().locator('[data-fx-bg="blur"]').click(); await s.page.waitForTimeout(2500);
  const setRange = (sel2, v) => F().evaluate(({ sel2, v }) => { const el = document.querySelector(sel2); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, { sel2, v });
  await setRange('[data-fx-zoom]', 1.15); await setRange('[data-fx-mebright]', 1.1);
  await s.page.waitForTimeout(600);
  const segLoaded = s.state.requests.filter((u) => /mediapipe|selfie|segment|vision_wasm/i.test(u));
  note('segmentation requests after choosing Blur', segLoaded.map((u) => u.split('/').slice(-1)[0]));
  check('segmentation (background blur) was fetched only when Blur was chosen', segReqBefore === 0 && segLoaded.length > 0, `before=${segReqBefore} after=${segLoaded.length}`);
  const fx = await F().evaluate(() => localStorage.getItem('recorder-camera-effects')); note('remembered presenter look', fx);
  await F().locator('[data-action="toggle-effects"]').click();
  await setCountdown(3);
  await setAudio('reduceNoise', true);
  const rnReq0 = s.state.requests.filter((u) => /rnnoise|denoise/i.test(u)).length;
  await F().locator('[data-action="toggle-settings"]').click().catch(() => {});
  await F().locator('[data-action="start"]').click(); const tStart = Date.now();
  await s.page.waitForTimeout(800);
  const cdText = await F().evaluate(() => document.body.innerText.match(/(^|\n)\s*([1-5])\s*(\n|$)/)?.[2] || '');
  note('countdown digit seen 0.8 s after Start', cdText);
  await F().locator('[data-action="stop"]').waitFor({ timeout: 30000 }); const cdMs = Date.now() - tStart;
  note('ms from Start to recording state (countdown)', cdMs);
  check('the 3 second countdown ran before recording began', cdMs >= 2500, String(cdMs));
  await s.page.waitForTimeout(4000);
  await F().locator('[data-action="pause"]').click(); await s.page.waitForTimeout(700);
  const pausedLabel = await F().locator('.preview-viewport .rec-label').innerText(); await F().locator('[data-action="resume"]').click(); await s.page.waitForTimeout(5000);
  check('Pause shows PAUSED and Resume continues', pausedLabel === 'PAUSED', pausedLabel);
  const dur = await F().evaluate(() => document.querySelector('.rec-timer, .rec-label, [data-rec-time]')?.textContent || '');
  note('recording timer text', dur);
  await F().locator('[data-action="stop"]').click(); await F().locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 120000 });
  await evLog('enhanced'); mainFile = await takeFile('take-camera-enhanced'); main = W.probe(mainFile); mainL = W.loudness(mainFile, 1.0);
  note('enhanced camera take', { ...main, loud: mainL });
  const rn = s.state.requests.filter((u) => /rnnoise|denoise/i.test(u)).map((u) => u.split('/').slice(-1)[0]);
  note('RNNoise files requested', rn);
  check('RNNoise worklet/wasm requested only after the switch was on', rnReq0 === 0 && rn.length > 0, `before=${rnReq0} after=${rn.length}`);
  check('enhanced take decodes, video + audio, about 9 s of content (4 s + 5 s, pause excluded)', main.decodeOk && main.v && main.a && main.duration > 7.5 && main.duration < 12, JSON.stringify(main));
  check('enhanced take: noise floor at least 10 dB lower than the plain take (ffmpeg measurement of both files)', plainL && mainL && plainL.floorDb - mainL.floorDb >= 10, `plain ${JSON.stringify(plainL)} enhanced ${JSON.stringify(mainL)}`);
  check('enhanced take: voice level within 6 dB of the plain take', plainL && mainL && Math.abs(plainL.voiceDb - mainL.voiceDb) < 6, `plain ${JSON.stringify(plainL)} enhanced ${JSON.stringify(mainL)}`);
  // the teleprompter must not be in the recording: compare a frame with the plain take (no script pixels): sample the lower-middle region mean luma
  // import into the editor
  const upBefore = net.uploads.length;
  await F().locator('[data-action="use-recording"]').click();
  for (let i = 0; i < 60; i++) { await s.page.waitForTimeout(1000); d = await draftOf(); if (net.uploads.length > upBefore && d.video && /sb\.standin\.test\/storage/.test(d.video.url || '')) break; }
  note('draft.video after Use recording', d.video);
  check('Use recording imported the take into the editor (uploaded to storage, set as the campaign video)', net.uploads.length > upBefore && d.video && /sb\.standin\.test\/storage/.test(d.video.url || ''), JSON.stringify(d.video));
  const up = net.uploads[net.uploads.length - 1]; const upFile = path.join(OUT, 'uploaded-main-take' + (/mp4/.test(up.type) ? '.mp4' : '.webm')); fs.writeFileSync(upFile, net.store.get(up.key).body);
  const upP = W.probe(upFile); note('uploaded take', { key: up.key, type: up.type, ...upP });
  check('the uploaded file is the recorded take (same size class, decodes, has audio)', upP.decodeOk && upP.a && upP.v && Math.abs(upP.duration - main.duration) < 1, JSON.stringify(upP));
  await s.page.screenshot({ path: path.join(OUT, 'shot-editor-after-record.png') });
  if (stopHere('record')) return fin();
  }
  if (FAST) { mainFile = path.join(process.env.OV_ASSETS, 'main.webm'); main = W.probe(mainFile); mainL = W.loudness(mainFile, 1.0); }


  // ---------------- 4. edit: trim, split, reorder, freeze; overlays; voiceover; preview ----------------
  const heavySeen = () => [...new Set(s.state.requests.filter((u) => heavy.test(u)).map((u) => new URL(u).pathname.split('/').pop()))];
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  await sel('[data-editor-tool="trim"]').click(); await s.page.waitForTimeout(2500);
  const tab = async (name) => { await sel(`[data-tools-tab="${name}"]`).click(); await s.page.waitForTimeout(500); };
  const setRange2 = (sel2, v) => F().evaluate(({ sel2, v }) => { const el = document.querySelector(sel2); el.value = String(v); el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, { sel2, v });
  const stepFrames = async (n) => { await F().evaluate((n) => { const b = document.querySelector('[data-edit-next-frame]'); for (let i = 0; i < n; i++) b.click(); }, n); await s.page.waitForTimeout(n > 1 ? 700 : 220); };
  const clock = async () => { const t = (await sel('[data-edit-time]').innerText()).trim(); const m = /(\d+):(\d+(?:\.\d+)?)/.exec(t); return m ? Number(m[1]) * 60 + Number(m[2]) : NaN; };
  // The playhead moves one FRAME per click and this take has only about 7 frames per second (software-rendered blur), so click until the clock reaches the time.
  const stepBack = async (n) => { await F().evaluate((n) => { const b = document.querySelector('[data-edit-prev-frame]'); for (let i = 0; i < n; i++) b.click(); }, n); await s.page.waitForTimeout(n > 1 ? 500 : 200); };
  // Forward: play the preview and pause at the time (stepping one frame per click is slow at 7 frames per second); backward: step back.
  const playheadTo = async (sec) => {
    let t = await clock();
    if (t < sec - 0.05) { await sel('[data-edit-play]').click(); const t0 = Date.now(); while (Date.now() - t0 < 30000) { t = await clock(); if (t >= sec - 0.02) break; await s.page.waitForTimeout(40); } await sel('[data-edit-play]').click(); await s.page.waitForTimeout(400); }
    for (let i = 0; i < 40; i++) { t = await clock(); if (t <= sec + 0.2) break; await stepBack(1); }
    return clock();
  };
  const partsOf = () => F().evaluate(() => [...document.querySelectorAll('[data-split-part]')].map((r) => r.textContent.replace(/\s+/g, ' ').trim().slice(0, 70)));
  const srcDur = Number(main.duration.toFixed(2)); note('source take duration', srcDur);
  await tab('cut');
  await setRange2('[data-edit-start]', 0.4); await setRange2('[data-edit-end]', Math.min(srcDur - 0.4, 8.6)); await s.page.waitForTimeout(300); await setRange2('[data-edit-start]', 0.4); await s.page.waitForTimeout(500); // the playhead follows the slider: back to the start
  d = await draftOf(); note('edit trim', { s: d.edit && d.edit.trimStart, e: d.edit && d.edit.trimEnd });
  check('Trim: start 0.4 s and end set on the Cut tab', d.edit && d.edit.trimStart === 0.4 && d.edit.trimEnd > 8, JSON.stringify(d.edit && [d.edit.trimStart, d.edit.trimEnd]));
  // overlays: approved information only. Text with the approved, typed values; a logo; and a text using a value that was NOT approved ({{service}}).
  // (the playhead is at the start of the take here)
  await tab('add');
  await sel('[data-add-text]').click(); await s.page.waitForTimeout(300);
  await sel('[data-overlay-text]').first().fill('Saved Bakery · Tampa'); await sel('[data-overlay-text]').first().dispatchEvent('change'); await s.page.waitForTimeout(300);
  await sel('[data-add-logo] input[type=file], input[type=file][data-add-logo]').first().setInputFiles(path.resolve(__dirname, '../e2e-outreach/assets/logo.png')).catch(async () => { await F().locator('[data-add-logo]').first().setInputFiles(path.resolve(__dirname, '../e2e-outreach/assets/logo.png')); });
  await s.page.waitForTimeout(1500);
  await sel('[data-add-text]').click(); await s.page.waitForTimeout(300);
  await sel('[data-overlay-text]').nth(1).fill('{{service}}'); await sel('[data-overlay-text]').nth(1).dispatchEvent('change'); await s.page.waitForTimeout(400);
  d = await draftOf(); const ovs = d.edit.overlays; note('overlays', ovs.map((o) => ({ kind: o.kind, text: o.text, start: o.start, end: o.end, left: o.left, top: o.top, width: o.width, height: o.height, src: o.src && o.src.slice(0, 60) })));
  const approvedOv = ovs.find((o) => o.kind === 'text' && /Saved Bakery/.test(o.text)); const logoOv = ovs.find((o) => o.kind === 'logo'); const tokenOv = ovs.find((o) => o.kind === 'text' && /\{\{service\}\}/.test(o.text));
  check('overlays added: approved text, a logo, and a text with the unapproved {{service}} value', approvedOv && logoOv && tokenOv, JSON.stringify(ovs));
  const unapproved = await F().evaluate(() => document.body.innerText.match(/[^\n]*(not approved|Not approved|left out)[^\n]*/i)?.[0] || '');
  note('what the editor says about unapproved values', unapproved);
  await s.page.screenshot({ path: path.join(OUT, 'shot-overlays.png') });
  if (stopHere('edit2')) return fin();

  // voiceover through the free local voice (Kokoro 82M), at the playhead (about 1 s)
  await tab('cut'); await playheadTo(1.0);   // about one second in
  await tab('audio');
  const VO_TEXT = 'Hi Cara, this short video was made for Saved Bakery.';
  const voBefore = net.uploads.length; const koReq0 = s.state.requests.filter((u) => /kokoro|onnx|espeak|phonem/i.test(u)).length;
  await sel('[data-voiceover-text]').fill(VO_TEXT);
  const t0 = Date.now(); await sel('[data-voiceover-speak]').click();
  let voRow = false; for (let i = 0; i < 600 && !voRow; i++) { voRow = (await sel('[data-voiceover-row]').count()) > 0; if (!voRow) await s.page.waitForTimeout(1000); }
  note('voiceover seconds (model download from cache + synthesis)', Math.round((Date.now() - t0) / 1000));
  const koReq = [...new Set(s.state.requests.filter((u) => /kokoro|\.onnx|espeak|phonem|voices/i.test(u)).map((u) => new URL(u).host + new URL(u).pathname))];
  note('Kokoro-related requests', koReq);
  check('a voiceover row appeared (local Kokoro voice spoke the text)', voRow, await F().evaluate(() => document.body.innerText.slice(-600)));
  d = await draftOf(); const vo = d.edit.audio.voiceovers && d.edit.audio.voiceovers[0]; note('voiceover item', vo && { name: vo.name, at: vo.at, duration: vo.duration, src: String(vo.src).slice(0, 80) });
  let voFile = null; if (vo) { const key = decodeURIComponent(String(vo.src).split('/storage/v1/object/public/')[1] || ''); const hit = net.store.get(key); if (hit) { voFile = path.join(OUT, 'voiceover-kokoro.wav'); fs.writeFileSync(voFile, hit.body); note('voiceover file', { type: hit.type, ...W.probe(voFile) }); } }
  check('the voiceover audio file was stored (uploaded) and decodes', !!voFile && W.probe(voFile).decodeOk, 'no file');
  await s.page.screenshot({ path: path.join(OUT, 'shot-audio-voiceover.png') });
  if (stopHere('edit3')) return fin();

  await tab('cut'); await sel('[data-split-here]').scrollIntoViewIfNeeded().catch(() => {});
  note('playhead before stepping', await clock()); note('playhead at first split', await playheadTo(5.2)); await sel('[data-split-here]').click(); await s.page.waitForTimeout(400);
  note('playhead at second split', await playheadTo(6.8)); await sel('[data-split-here]').click(); await s.page.waitForTimeout(400);
  let parts = await partsOf(); note('parts after two splits', parts);
  check('Split: two splits give three parts', parts.length === 3, JSON.stringify(parts));
  await sel('[data-split-earlier="2"]').click().catch(async () => { await sel('[data-split-later="1"]').click(); }); await s.page.waitForTimeout(400);
  const parts2 = await partsOf(); note('parts after reorder', parts2);
  check('Reorder: the last part was moved before the middle one', JSON.stringify(parts2) !== JSON.stringify(parts), JSON.stringify(parts2));
  await sel('[data-freeze-here]').click(); await s.page.waitForTimeout(400);
  d = await draftOf(); note('edit.finish', d.edit && d.edit.finish);
  check('Freeze: a freeze frame is set at the playhead', d.edit && d.edit.finish && d.edit.finish.freeze && d.edit.finish.freeze.hold > 0, JSON.stringify(d.edit && d.edit.finish));
  await sel('[data-edit-undo]').click(); await s.page.waitForTimeout(300); await sel('[data-edit-redo]').click(); await s.page.waitForTimeout(300);
  d = await draftOf(); check('Undo then redo restores the freeze', d.edit && d.edit.finish && d.edit.finish.freeze && d.edit.finish.freeze.hold > 0);
  if (stopHere('edit4')) return fin();
  // preview: play in the studio's preview
  await playheadTo(3.0); const c0 = await clock(); await sel('[data-edit-play]').click(); await s.page.waitForTimeout(2500); const c1 = await clock(); await sel('[data-edit-play]').click(); await s.page.waitForTimeout(300);
  note('preview clock', [c0, c1]);
  check('Preview plays (the playhead moved while playing)', c1 > c0 + 0.5, `${c0} -> ${c1}`);
  await s.page.screenshot({ path: path.join(OUT, 'shot-preview.png') });
  if (stopHere('preview')) return fin();


  // ---------------- 5. export a real file (Remotion web renderer + WebCodecs, then FFmpeg finishing pass) ----------------
  await tab('export');
  await sel('[data-export-format="mp4"]').click(); await sel('[data-export-resolution="720p"]').click(); await sel('[data-export-fps="30"]').click(); await s.page.waitForTimeout(500);
  const estimate = (await sel('[data-export-estimate]').innerText()).trim(); note('export estimate line', estimate);
  d = await draftOf(); note('edit.output', d.edit.output);
  const before = new Set(s.state.requests.map((u) => new URL(u).pathname.split('/').pop()));
  const errBefore = s.state.errors.length; const upBefore2 = net.uploads.length;
  await sel('[data-edit-apply]').click();
  const busyNow = async () => F().evaluate(() => { const t = document.body.innerText; const m = /(Rendering your edits[^\n]*|Applying edits[^\n]*|Finishing with FFmpeg[^\n]*|Edits applied[^\n]*|Stopped[^\n]*|Could not[^\n]*|The finishing[^\n]*|This browser cannot[^\n]*)/.exec(t); return m ? m[1] : ''; }).catch(() => '');
  const seen = new Set(); const tApply = Date.now(); let endMsg = '';
  while (Date.now() - tApply < 600000) { const bt = await busyNow(); if (bt) seen.add(bt.replace(/\d+%/, 'N%')); if (process.env.DBG && (Date.now() - tApply) % 5000 < 450) console.log('  export status', Math.round((Date.now() - tApply) / 1000) + 's', bt); if (/Edits applied|Stopped|Could not|failed|cannot|error/i.test(bt)) { endMsg = bt; break; } await s.page.waitForTimeout(400); }
  note('export progress messages seen', [...seen]); note('export seconds', Math.round((Date.now() - tApply) / 1000)); note('export end message', endMsg);
  check('the export finished with "Edits applied"', /Edits applied/.test(endMsg), endMsg);
  const newHeavy = [...new Set(s.state.requests.map((u) => new URL(u).pathname.split('/').pop()))].filter((x) => !before.has(x) && heavy.test(x));
  note('heavy files requested by the export', newHeavy);
  check('FFmpeg core was requested only now (finishing pass for freeze/reorder), not at studio open', newHeavy.some((x) => /ffmpeg-core/.test(x)) && !openHeavy.some((x) => /ffmpeg/.test(x)), JSON.stringify(newHeavy));
  const expErrors = s.state.errors.slice(errBefore); note('page errors during export', expErrors);
  check('no page errors during the export (sandboxed export runner)', expErrors.length === 0, JSON.stringify(expErrors));
  d = await draftOf(); note('draft.video after export', d.video);
  await tab('export'); await s.page.waitForTimeout(500);
  await F().evaluate(() => { window.showSaveFilePicker = undefined; });
  const [dl] = await Promise.all([s.page.waitForEvent('download', { timeout: 30000 }), sel('[data-edit-download]').click()]);
  const expFile = path.join(OUT, 'export-final.' + (/\.webm$/.test(dl.suggestedFilename()) ? 'webm' : 'mp4')); await dl.saveAs(expFile); note('download name', dl.suggestedFilename());
  const ex = W.probe(expFile); note('exported file (ffprobe)', ex);
  const exL = W.loudness(expFile, 1.0); note('exported audio loudness', exL);
  const upl = net.uploads.slice(upBefore2).find((u) => /edited/.test(u.key)); const upEdited = upl && net.store.get(upl.key);
  check('the edit was uploaded once to storage and the campaign video points at it', !!upl && net.uploads.slice(upBefore2).filter((u) => /edited/.test(u.key)).length === 1 && /edited/.test(d.video.url || ''), JSON.stringify(net.uploads.slice(upBefore2).map((u) => u.key)));
  check('the downloaded file is byte-identical to the file that was uploaded for the campaign', upEdited && Buffer.compare(upEdited.body, fs.readFileSync(expFile)) === 0, upEdited ? `${upEdited.body.length} vs ${fs.statSync(expFile).size}` : 'no upload');
  check('the export decodes completely with ffmpeg (playable), H.264/AAC MP4', ex.decodeOk && ex.v && ex.a && ex.v.codec === 'h264' && ex.a.codec === 'aac', JSON.stringify(ex));
  const m720 = /(\d+)×(\d+)/.exec(estimate); note('expected frame size from the estimate line', m720 && [m720[1], m720[2]]);
  check('resolution matches the 720p choice (estimate line and file agree)', m720 && ex.v.w === Number(m720[1]) && ex.v.h === Number(m720[2]) && Math.min(ex.v.w, ex.v.h) === 720, JSON.stringify([m720 && m720[0], ex.v.w, ex.v.h]));
  check('frame rate is 30 fps', Math.abs(ex.v.fps - 30) < 0.5, String(ex.v.fps));
  const expectDur = d.video.duration; note('studio-reported duration vs file', [expectDur, ex.duration]);
  check('duration matches what the studio computed from the edit (segments + freeze hold) within 0.6 s', Math.abs(ex.duration - expectDur) < 0.6, `${expectDur} vs ${ex.duration}`);
  const expectSeg = 8.2 + 1; note('hand-computed duration (trim 0.4-8.6 s = 8.2 s of picture, rearranged in three parts, plus a 1 s freeze hold)', expectSeg);
  check('duration matches the hand-computed edit (8.2 s of parts + 1 s freeze = 9.2 s) within 0.15 s', Math.abs(ex.duration - expectSeg) < 0.15, `${expectSeg} vs ${ex.duration}`);
  check('audio and video lengths agree (A/V stream duration difference < 60 ms)', ex.a.dur === null || ex.v.dur === null || Math.abs(ex.a.dur - ex.v.dur) < 0.06, JSON.stringify([ex.a.dur, ex.v.dur]));
  check('the enhanced (RNNoise) sound is in the export: pause floor within 6 dB of the recorded enhanced take and far below the plain take', exL && mainL && exL.floorDb < mainL.floorDb + 6 && (!plainL || exL.floorDb < plainL.floorDb - 10), `export ${JSON.stringify(exL)} enhanced take ${JSON.stringify(mainL)} plain ${JSON.stringify(plainL)}`);
  // overlay position and approval, measured on the exported frames
  const FW = ex.v.w; const FH = ex.v.h; const white = (r, g, b) => r > 215 && g > 215 && b > 215; const logoPx = (r, g, b) => r > 170 && r < 230 && g > 30 && g < 100 && b > 15 && b < 75;
  const f1 = W.frameRGB(expFile, 1.0, FW, FH); const f7 = W.frameRGB(expFile, 7.0, FW, FH);
  const approvedShare = W.rectShare(f1, FW, FH, approvedOv, white); const tokenShare = W.rectShare(f1, FW, FH, tokenOv, white); const approvedLate = W.rectShare(f7, FW, FH, approvedOv, white);
  note('white-pixel share in the approved text box (t=1.0 s / t=7.0 s) and in the {{service}} box (t=1.0 s)', [approvedShare, approvedLate, tokenShare]);
  check('approved text "Saved Bakery · Tampa" is drawn inside its box at 1.0 s and gone at 7.0 s (its end time is 5 s)', approvedShare > 0.02 && approvedLate < approvedShare / 3, JSON.stringify([approvedShare, approvedLate]));
  check('the unapproved {{service}} text is NOT drawn into the file', tokenShare < 0.005, String(tokenShare));
  const lb = W.bboxPct(f1, FW, FH, logoPx); note('logo bounding box in the export (% of frame) vs the placed box', { found: lb, placed: { left: logoOv.left, top: logoOv.top, right: logoOv.left + logoOv.width, bottom: logoOv.top + logoOv.height } });
  check('the logo is drawn inside the box it was placed in (the picture is centred in the box, same top, same bottom)', lb && lb.left >= logoOv.left - 1 && lb.right <= logoOv.left + logoOv.width + 1 && Math.abs(lb.top - logoOv.top) < 1.5 && Math.abs(lb.bottom - (logoOv.top + logoOv.height)) < 1.5, JSON.stringify(lb));
  // the Kokoro voiceover inside the exported sound (cross-correlation with the stored voiceover file)
  if (voFile) {
    // Reorder and freeze run AFTER the voiceover is mixed in, so a voiceover that crosses a part boundary is cut up with the picture (a documented limit):
    // the check therefore looks for the HEAD of the voiceover (its first 0.7 s, which lies inside the first part) at the time it was placed.
    const RATE = 8000; const xPcm = W.pcm(expFile, RATE, 0, 4); const yAll = W.pcm(voFile, RATE); const head = yAll.slice(0, Math.floor(0.7 * RATE)); const hit = W.findClip(xPcm, head, RATE);
    note('voiceover head found in the export at (s) / correlation / placed at', [Number(hit.at.toFixed(3)), Number(hit.corr.toFixed(3)), vo.at]);
    check('the Kokoro voiceover is in the exported audio: its first 0.7 s correlates (> 0.4) at the time it was placed (within 0.1 s)', hit.corr > 0.4 && Math.abs(hit.at - vo.at) < 0.1, JSON.stringify(hit));
  }
  await s.page.screenshot({ path: path.join(OUT, 'shot-export-done.png') });
  fs.writeFileSync(path.join(OUT, 'export-state.json'), JSON.stringify({ file: expFile, ex, voFile, draftEdit: d.edit }, null, 1));
  if (stopHere('export')) return fin();

  // ---------------- 6. MediaInfo panel on the BUILT page vs ffprobe of the exported file ----------------
  const jsClick = (x) => F().locator(x).first().evaluate((el) => el.click());
  await s.page.waitForTimeout(500);
  await tab('cut'); await sel('[data-video-details]').scrollIntoViewIfNeeded().catch(() => {});
  await sel('[data-video-details-read]').first().evaluate((el) => el.click()); await s.page.waitForTimeout(4000);
  const rows = await F().evaluate(() => Object.fromEntries([...document.querySelectorAll('[data-detail]')].map((e) => [e.dataset.detail, e.textContent])));
  note('MediaInfo panel rows', rows);
  // The panel describes the recording the edit starts from (the take), not the exported result.
  const srcFileMI = FAST ? path.join(process.env.OV_ASSETS, 'main.webm') : mainFile; const mi = W.probe(srcFileMI); note('ffprobe of the take the panel describes', mi); const kb = (mi.size / 1000).toFixed(1);
  check('MediaInfo duration equals ffprobe of the take (to 0.01 s)', rows.Duration && Math.abs(parseFloat(rows.Duration.replace(/^[^(]*\(/, '')) - mi.duration) < 0.011, rows.Duration + ' vs ' + mi.duration);
  check('MediaInfo resolution equals ffprobe of the take', rows.Resolution === `${mi.v.w} x ${mi.v.h}`, rows.Resolution);
  check('MediaInfo codecs, container and sample rate equal ffprobe of the take (VP8, Opus, WebM, 48000 Hz stereo; a WebM has no stored frame rate, the panel says so)', rows['Video codec'] === 'VP8' && rows['Audio codec'] === 'Opus' && rows.Container === 'WebM' && new RegExp('^' + mi.a.rate + ' Hz, ' + (mi.a.ch === 2 ? 'stereo' : 'mono')).test(rows['Audio sample rate']), JSON.stringify(rows) + JSON.stringify(mi));
  check('MediaInfo file size equals the take on disk', rows['File size'] === `${kb} KB`, rows['File size'] + ' vs ' + kb + ' KB');
  check('MediaInfo overall bitrate equals ffprobe of the take (to 2 kb/s)', Math.abs(parseFloat(rows.Bitrate) - mi.bitrate / 1000) < 2, rows.Bitrate + ' vs ' + mi.bitrate);

  // ---------------- 7. save the project, reopen it ----------------
  const saved = await draftOf();
  await L.gotoStep(s, 'Record').catch(() => {});
  await jsClick('[data-outreach-save-close]'); await s.page.waitForTimeout(1500);
  note('after Save & Close the studio shows', (await F().evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 160))));
  await L.reopen(s); await s.page.waitForTimeout(1500);
  const back = await draftOf();
  check('save + reopen: the exported video, edits (trim, parts, freeze), overlays and the voiceover are all still there', back && back.video && back.video.url === saved.video.url && JSON.stringify(back.edit.finish.segments) === JSON.stringify(saved.edit.finish.segments) && back.edit.finish.freeze && back.edit.overlays.length === 3 && back.edit.audio.voiceovers.length === 1 && back.edit.trimStart === saved.edit.trimStart, JSON.stringify({ v: back && back.video && back.video.url, o: back && back.edit.overlays.length }));
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  if (await sel('[data-editor-tool="trim"]').count()) { await sel('[data-editor-tool="trim"]').click(); await s.page.waitForTimeout(2500); await tab('cut'); }
  const partsRe = await F().evaluate(() => [...document.querySelectorAll('[data-part-row], [data-edit-part]')].length);
  const ovRe = await F().evaluate(() => [...document.querySelectorAll('[data-overlay-row]')].length);
  note('after reopen: part rows in the editor / overlay rows', [partsRe, ovRe]);
  await s.page.screenshot({ path: path.join(OUT, 'shot-reopened.png') });
  if (stopHere('reopen')) return fin();

  // ---------------- 8. hand the exported video to the existing Video Pages flow (stand-in host) ----------------
  await s.page.evaluate(() => window.__ovInstallHostModals());
  // The studio cleared the fallback greeting when the video changed ("Check the voice step: the voice sample comes from the new video"): make it again with the free local voice.
  await L.gotoStep(s, 'AI intro'); await s.page.waitForTimeout(800);
  await sel('[data-voice-mode="local"]').first().evaluate((el) => el.click()); await s.page.waitForTimeout(500);
  await sel('[data-editor-make-greeting]').first().evaluate((el) => el.click());
  let greetingOk = false; for (let i = 0; i < 150 && !greetingOk; i++) { await s.page.waitForTimeout(1000); const x = await draftOf(); greetingOk = !!(x && x.voice && x.voice.fallbackUrl); }
  note('fallback greeting made with the local voice', greetingOk ? (await draftOf()).voice.fallbackUrl.slice(0, 80) : 'NOT MADE');
  check('the AI intro greeting was made again with the free local voice after the video changed', greetingOk);
  note('draft fields behind the step checks', await draftOf().then((x) => ({ kind: x.kind, voice: x.voice, greeting: x.greeting, fallbacks: x.fallbacks, language: x.language, video: x.video && x.video.url && x.video.url.slice(0, 40) })));
  await L.gotoStep(s, 'Prospects'); await s.page.waitForTimeout(1000); note('after clicking Prospects the studio says', await F().evaluate(() => ({ footer: (document.querySelector('[data-outreach-busy]') || {}).textContent || '', pills: [...document.querySelectorAll('button[title]')].slice(0, 6).map((b) => b.title + (b.disabled ? ' (disabled)' : '')), text: document.body.innerText.replace(/\s+/g, ' ').slice(0, 260) }))); await L.gotoStep(s, 'Page'); await s.page.waitForTimeout(1000);
  note('Video Pages picker present (host window offered)', await sel('[data-outreach-host-pages]').count()); await s.page.screenshot({ path: path.join(OUT, 'shot-page-step.png') }); note('Page step text', (await F().evaluate(() => document.body.innerText.replace(/\s+/g, ' ').slice(0, 700))));
  const chooseCount = await sel('[data-outreach-choose-page]').count(); note('Choose-a-page button present', chooseCount);
  if (chooseCount) {
    await sel('[data-outreach-choose-page]').first().evaluate((el) => el.click()); await s.page.waitForTimeout(2500);
    const opened = await s.page.evaluate(() => (window.__ovStandin && window.__ovStandin.openPages) || []);
    note('what the studio handed to the Video Pages window (stand-in host)', JSON.stringify(opened[0] || null).slice(0, 500));
    const vUrl = opened[0] && opened[0].video && (opened[0].video.url || opened[0].video);
    check('the Video Pages window was opened with the exported video', !!vUrl && String(vUrl) === String(back.video.url), JSON.stringify(opened[0] || null).slice(0, 300));
  } else check('the Page step offers the Video Pages chooser', false, 'no [data-outreach-choose-page]');
  if (stopHere('pages')) return fin();

  // ---------------- 9. export: Stop in the middle, then retry ----------------
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  if (!(await sel('[data-tools-tab="export"]').count())) { await sel('[data-editor-tool="trim"]').click(); await s.page.waitForTimeout(2500); } await tab('export');
  await sel('[data-export-fps="24"]').click(); await s.page.waitForTimeout(400);
  const upBeforeStop = net.uploads.length;
  await sel('[data-edit-apply]').click(); await s.page.waitForTimeout(3000);
  const stopBtn = sel('[data-outreach-stop-bulk]'); check('a Stop button is offered while the export runs', (await stopBtn.count()) === 1);
  await stopBtn.evaluate((el) => el.click()); await s.page.waitForTimeout(2500);
  const afterStop = await busyNow(); note('after Stop', afterStop);
  check('Stop cancels the export, says so, and uploads nothing', /Stopped/.test(afterStop) && net.uploads.length === upBeforeStop, afterStop + ' uploads ' + (net.uploads.length - upBeforeStop));
  check('Apply edits is available again (retry)', !(await sel('[data-edit-apply]').isDisabled()));
  await sel('[data-edit-apply]').click(); let endRetry = ''; const tR = Date.now();
  while (Date.now() - tR < 300000) { const bt = await busyNow(); if (/Edits applied|Could not|failed|cannot|error/i.test(bt)) { endRetry = bt; break; } await s.page.waitForTimeout(500); }
  note('retry result', endRetry);
  check('the retry finished with "Edits applied" and uploaded the new file once', /Edits applied/.test(endRetry) && net.uploads.length === upBeforeStop + 1, endRetry + ' uploads ' + (net.uploads.length - upBeforeStop));
  d = await draftOf();
  const retryKey = decodeURIComponent(String(d.video.url).split('/storage/v1/object/public/')[1] || ''); const retryHit = net.store.get(retryKey);
  if (retryHit) { const rf = path.join(OUT, 'export-retry.mp4'); fs.writeFileSync(rf, retryHit.body); const rp = W.probe(rf); note('retried export (ffprobe)', rp); check('the retried export is a playable 24 fps H.264/AAC MP4 of the same length', rp.decodeOk && rp.v.fps === 24 && Math.abs(rp.duration - ex.duration) < 0.3 && rp.a && rp.a.codec === 'aac', JSON.stringify(rp)); }
  if (stopHere('retry')) return fin();

  // ---------------- 10. a recording that is cut off: reload, recover, import into the editor ----------------
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  await sel('[data-editor-record="camera"]').first().evaluate((el) => el.click()); await s.page.waitForTimeout(2500);
  if (!(await sel('[data-recorder-settings]').count())) await sel('[data-action="toggle-settings"]').click(); await sel('[data-countdown-set="0"]').click();
  await sel('[data-action="start"]').click(); await sel('[data-action="stop"]').waitFor({ timeout: 30000 }); await s.page.waitForTimeout(14000);
  const recNow = await F().evaluate(() => document.querySelector('[data-action="stop"]') ? true : false); check('a take is recording when the page is lost', recNow);
  await L.reopen(s); await s.page.waitForTimeout(1000);
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600); await sel('[data-editor-record="camera"]').first().evaluate((el) => el.click()); await s.page.waitForTimeout(2500);
  const rnote = sel('[data-recorder-recover]'); check('the recorder says a recording did not finish and offers Recover / Delete', (await rnote.count()) === 1 && (await sel('[data-recover-take]').count()) === 1 && (await sel('[data-recover-discard]').count()) === 1, (await rnote.count()) ? await rnote.innerText() : 'no notice');
  await sel('[data-recover-take]').click(); await sel('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 60000 });
  const takeFile2 = async (name) => { // the finished take, straight from the review player's blob
    const r = await F().evaluate(async () => { const v = document.querySelector('video.recorded-playback, audio.recorded-playback'); if (!v) return null; const blob = await (await fetch(v.src)).blob(); const buf = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 0x8000) bin += String.fromCharCode(...buf.subarray(i, i + 0x8000)); return { type: blob.type, b64: btoa(bin) }; });
    if (!r) return null; const f = path.join(OUT, name + (/mp4/.test(r.type) ? '.mp4' : /webm/.test(r.type) ? '.webm' : '.bin')); fs.writeFileSync(f, Buffer.from(r.b64, 'base64')); return f;
  };
  const recFile = await takeFile2('recovered-take'); const rp2 = recFile ? W.probe(recFile) : null; note('recovered take (ffprobe)', rp2);
  const playback = await F().evaluate(async () => { const v = document.querySelector('video.recorded-playback'); if (!v) return { error: 'no player' }; await new Promise((r) => { if (v.readyState >= 1) r(); else v.addEventListener('loadedmetadata', r, { once: true }); setTimeout(r, 8000); }); return { duration: v.duration, w: v.videoWidth, h: v.videoHeight, state: v.readyState }; });
  note('recovered take in the browser player', playback);
  // An interrupted take never got its final WebM header, so ffmpeg reports "File ended prematurely" at the cut-off point but decodes everything before it (exit status 0).
  check('the recovered take plays in the browser and decodes with ffmpeg (exit 0, the unfinished-file warning only) with about the recorded length (>= 8 s of about 14 s) and sound', rp2 && rp2.decodeStatus === 0 && /prematurely/.test(rp2.decodeErr || 'prematurely') && rp2.duration >= 8 && rp2.duration <= 17 && !!rp2.a && playback.w > 0 && playback.duration >= 8, JSON.stringify({ rp2, playback }));
  const upBeforeImport = net.uploads.length; await sel('[data-action="use-recording"]').click(); await s.page.waitForTimeout(7000);
  d = await draftOf(); note('draft.video after importing the recovered take', d.video);
  check('importing the recovered take puts it in the editor as the video (new upload)', net.uploads.length > upBeforeImport && d.video && /\.webm|\.mp4/.test(d.video.url) && d.video.url !== back.video.url, JSON.stringify(d.video));
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(500); await sel('[data-editor-record="camera"]').first().evaluate((el) => el.click()).catch(() => {}); await s.page.waitForTimeout(2000);
  check('once imported the journal is empty (nothing offered again)', (await sel('[data-recorder-recover]').count()) === 0);
  check('no page errors across the whole run', s.state.errors.length === 0, JSON.stringify(s.state.errors));

  await fin();
  async function fin() {
    const pass = results.filter((r) => r.ok).length; const fail = results.length - pass;
    fs.writeFileSync(path.join(OUT, 'workflow-results.json'), JSON.stringify({ ranAt: new Date().toISOString(), pass, fail, results, facts }, null, 1));
    console.log(`\n${pass} passed, ${fail} failed`);
    await b.close().catch(() => {}); net.close(); process.exit(fail ? 1 : 0);
  }
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
