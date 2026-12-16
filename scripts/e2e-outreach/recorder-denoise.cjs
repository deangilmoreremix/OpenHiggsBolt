// Video Outreach browser check 5: "Reduce background noise" (RNNoise) in the recorder's Settings panel.
// A real Chromium with a FAKE microphone that plays a synthetic noisy voice (a voice-like buzz in bursts, plus white noise, written to a
// WAV here and fed with --use-file-for-fake-audio-capture). Browser noise suppression / echo cancellation / auto gain are switched OFF in the
// panel first, so the only difference between takes is the RNNoise stage. Each take is recorded for real; the finished recording is decoded in
// the page and its loudness measured. NOT tested: a real microphone, real speech, real room noise, a take uploaded.
const os = require('os'); const fs = require('fs'); const path = require('path');
const L = require('./lib.cjs'); const { check, finish } = L.recorder('recorder-denoise');

// --- the synthetic microphone: 6 s loop, voice bursts 0.3 s on / 0.2 s off at about -20 dBFS RMS, white noise at 0.03 RMS (-30 dBFS) throughout.
function makeWav(file, rate = 48000, seconds = 6) {
  const n = rate * seconds; const pcm = Buffer.alloc(n * 2); let seed = 1; let ph = 0;
  const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32; };
  const sig = new Float32Array(n); const noise = new Float32Array(n); let sg = 0; let sc = 0; let ns = 0;
  for (let i = 0; i < n; i++) {
    const t = i / rate; const on = t % 0.5 < 0.3 ? 1 : 0;
    const env = on * Math.min(1, (t % 0.5) / 0.03) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 3 * t));
    const f0 = 140 * (1 + 0.03 * Math.sin(2 * Math.PI * 5 * t)); ph += (2 * Math.PI * f0) / rate;
    let v = 0; for (let h = 1; h <= 20; h++) { const fh = h * f0; v += ((1 / (1 + ((fh - 700) / 300) ** 2)) + 0.6 / (1 + ((fh - 1800) / 400) ** 2) + 0.2 / (1 + ((fh - 3000) / 500) ** 2)) * Math.sin(h * ph) / Math.sqrt(h); }
    sig[i] = env * v; if (on) { sg += sig[i] ** 2; sc++; }
    noise[i] = (rnd() + rnd() + rnd() + rnd() - 2) * 1.7; ns += noise[i] ** 2;
  }
  const a = 0.1 / Math.sqrt(sg / sc); const b = 0.03 / Math.sqrt(ns / n);
  for (let i = 0; i < n; i++) pcm.writeInt16LE(Math.max(-32767, Math.min(32767, Math.round((sig[i] * a + noise[i] * b) * 32768))), i * 2);
  const h = Buffer.alloc(44); h.write('RIFF', 0); h.writeUInt32LE(36 + pcm.length, 4); h.write('WAVEfmt ', 8); h.writeUInt32LE(16, 16); h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22);
  h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34); h.write('data', 36); h.writeUInt32LE(pcm.length, 40);
  fs.writeFileSync(file, Buffer.concat([h, pcm]));
}

// Page-side instrumentation (every frame): remember microphone tracks and audio contexts, and which contexts loaded the RNNoise worklet.
const INSTRUMENT = () => {
  window.__tracks = []; window.__ctxs = [];
  const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c) => { const s = await gum(c); s.getAudioTracks().forEach((t) => window.__tracks.push(t)); return s; };
  const Native = window.AudioContext;
  const add = AudioWorklet.prototype.addModule;
  AudioWorklet.prototype.addModule = function (url, o) { for (const c of window.__ctxs) if (c.audioWorklet === this) c.__worklet = String(url); return add.call(this, url, o); };
  window.AudioContext = class extends Native { constructor(o) { super(o); window.__ctxs.push(this); } };
};

// Loudness of a finished take: decode the recording and measure 50 ms windows. noiseFloor = 10th percentile (the quiet gaps between bursts), voice = 90th.
const MEASURE = async () => {
  const v = document.querySelector('.recorded-playback'); if (!v) return { error: 'no playback element' };
  const buf = await (await fetch(v.src)).arrayBuffer();
  const ac = new AudioContext(); let audio;
  try { audio = await ac.decodeAudioData(buf); } catch (e) { await ac.close(); return { error: 'no decodable audio: ' + e.message }; }
  await ac.close();
  const x = audio.getChannelData(0); const w = Math.round(audio.sampleRate * 0.05); const r = [];
  for (let i = Math.round(audio.sampleRate * 0.8); i + w <= x.length; i += w) { let s = 0; for (let k = 0; k < w; k++) s += x[i + k] ** 2; r.push(Math.sqrt(s / w)); }
  r.sort((p, q) => p - q); const db = (a) => 20 * Math.log10(Math.max(a, 1e-7));
  return { seconds: audio.duration, rate: audio.sampleRate, channels: audio.numberOfChannels, noiseFloorDb: db(r[Math.floor(r.length * 0.1)]), voiceDb: db(r[Math.floor(r.length * 0.9)]), peak: x.reduce((m, v) => Math.max(m, Math.abs(v)), 0) };
};

async function openRecorder(b, { view = 'desktop', init = [] } = {}) {
  const s = await L.openStudio(b, { view, draft: L.baseDraft({ video: null, sourceVideo: null }) });
  await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
  await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
  await s.frame.locator('[data-editor-record="camera"]').click();
  await s.frame.locator('video.webcam-feed').first().waitFor({ timeout: 15000 });
  await s.page.waitForTimeout(1500);
  return s;
}
async function openSettings(s) { const f = s.frame; if (!(await f.locator('[data-recorder-settings]').count())) await f.locator('[data-action="toggle-settings"]').click(); await f.locator('[data-recorder-settings]').waitFor(); }
async function setSwitch(s, key, on) { const box = s.frame.locator(`[data-audio-setting="${key}"]`); if ((await box.isChecked()) !== on) await box.setChecked(on); await s.page.waitForTimeout(200); }
async function take(s, ms = 5500) {
  const f = s.frame;
  const countdown = f.locator('[data-countdown-set="0"]'); if (await countdown.count()) await countdown.click();
  if (await f.locator('[data-recorder-settings]').count()) await f.locator('[data-action="toggle-settings"]').click();
  await f.locator('[data-action="start"]').click(); await s.page.waitForTimeout(ms);
  await f.locator('[data-action="stop"]').click();
  await f.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 30000 });
  await s.page.waitForTimeout(500);
  return f.evaluate(MEASURE);
}
const retake = async (s) => { await s.frame.locator('[data-action="discard"]').click(); await s.frame.locator('[data-action="start"]').waitFor({ timeout: 15000 }); await s.page.waitForTimeout(800); };
const fmt = (m) => (m.error ? m.error : `noise floor ${m.noiseFloorDb.toFixed(1)} dBFS, voice ${m.voiceDb.toFixed(1)} dBFS, ${m.seconds.toFixed(1)} s`);

(async () => {
  const wav = path.join(os.tmpdir(), `ov-noisy-voice-${process.pid}.wav`); makeWav(wav);
  const args = ['--no-proxy-server', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`];
  const b = await L.chromium.launch({ args });
  try {
    // ---- 1. the toggle, a take without it, a take with it, a take without it again
    const s = await openRecorder(b);
    await s.ctx.addInitScript(INSTRUMENT); await s.frame.evaluate(INSTRUMENT); // the iframe is already open: instrument it now (new contexts from here on)
    const requests = []; s.page.on('request', (r) => { if (/rnnoise|denoise/i.test(r.url())) requests.push(r.url().split('/').pop()); });
    await openSettings(s);
    const box = s.frame.locator('[data-audio-setting="reduceNoise"]');
    const label = s.frame.locator('label.rec-switch:has([data-audio-setting="reduceNoise"])');
    check('the Settings panel has a "Reduce background noise" switch with its help text', (await box.count()) === 1 && /Reduce background noise/.test(await label.innerText()) && /RNNoise/.test(await label.innerText()), await label.innerText().catch(() => 'missing'));
    check('it starts off', (await box.isChecked()) === false);
    check('it is enabled in this browser (AudioWorklet and WebAssembly present)', await box.isEnabled());
    await L.shotCard(s, '[data-recorder-settings]', 'recorder-reduce-noise-off', 'desktop');
    await setSwitch(s, 'noiseSuppression', false); await setSwitch(s, 'echoCancellation', false); await setSwitch(s, 'autoGainControl', false);
    check('nothing from RNNoise was requested while it is off (loaded lazily)', requests.length === 0, requests.join(','));

    const off1 = await take(s);
    check('take 1, switch off: the recording has audio', !off1.error && off1.seconds > 3 && off1.voiceDb > -40, fmt(off1));
    check('take 1, switch off: still nothing from RNNoise requested', requests.length === 0, requests.join(','));
    await retake(s); await openSettings(s);
    await setSwitch(s, 'reduceNoise', true);
    const saved = await s.frame.evaluate(() => localStorage.getItem('recorder-audio-settings'));
    check('turning it on is saved with the other recorder audio settings', /"reduceNoise":\s*true/.test(saved || ''), saved);
    await L.shotCard(s, '[data-recorder-settings]', 'recorder-reduce-noise-on', 'desktop');

    const on = await take(s);
    check('take 2, switch on: the RNNoise worklet was fetched only now', requests.length > 0 && requests.every((r) => /\.js$/.test(r)), requests.join(','));
    check('take 2, switch on: the recording has audio, with the voice still clearly there (within 6 dB of the plain take)', !on.error && on.seconds > 3 && !off1.error && Math.abs(on.voiceDb - off1.voiceDb) < 6, `${fmt(on)} vs ${fmt(off1)}`);
    check('take 2, switch on: the noise floor of the recording is at least 10 dB lower than the plain take (measured, see run log)', !on.error && !off1.error && off1.noiseFloorDb - on.noiseFloorDb >= 10, `plain ${fmt(off1)} | reduced ${fmt(on)}`);
    console.log(`MEASURED  noise floor plain ${off1.noiseFloorDb.toFixed(1)} dBFS -> reduced ${on.noiseFloorDb.toFixed(1)} dBFS (${(off1.noiseFloorDb - on.noiseFloorDb).toFixed(1)} dB lower); voice ${off1.voiceDb.toFixed(1)} -> ${on.voiceDb.toFixed(1)} dBFS`);
    const during = await s.frame.evaluate(() => ({ worklet: window.__ctxs.filter((c) => c.__worklet && /rnnoise|denoise/i.test(c.__worklet)).length, closed: window.__ctxs.filter((c) => c.__worklet && /rnnoise|denoise/i.test(c.__worklet) && c.state === 'closed').length }));
    check('after the take the RNNoise audio context is closed', during.worklet === 1 && during.closed === 1, JSON.stringify(during));
    check('no notice about a fallback on a take that worked', (await s.frame.locator('.recorder-notice').count()) === 0, await s.frame.locator('.recorder-notice').allInnerTexts().catch(() => ''));

    await retake(s); await openSettings(s);
    await setSwitch(s, 'reduceNoise', false);
    const savedOff = await s.frame.evaluate(() => localStorage.getItem('recorder-audio-settings'));
    check('turning it off again is saved', /"reduceNoise":\s*false/.test(savedOff || ''), savedOff);
    const before = requests.length;
    const off2 = await take(s);
    check('take 3, switch off again: back to the plain path (no new RNNoise context, no RNNoise request) and the noise floor returns', !off2.error && requests.length === before && off2.noiseFloorDb - on.noiseFloorDb >= 8, `${fmt(off2)} | reduced ${fmt(on)}`);
    check('take 3: the recording still has audio', !off2.error && off2.voiceDb > -40, fmt(off2));
    const ctxs = await s.frame.evaluate(() => window.__ctxs.filter((c) => c.__worklet).length);
    check('take 3 opened no further worklet contexts', ctxs === 1, String(ctxs));
    // release: closing the recorder must end every microphone track
    await s.frame.locator('.modal-cancel').first().click().catch(() => {}); await s.page.waitForTimeout(1500);
    const live = await s.frame.evaluate(() => window.__tracks.filter((t) => t.readyState === 'live').length);
    check('closing the recorder ends every microphone track the page opened', live === 0, `${live} still live`);
    check('no page errors', s.state.errors.length === 0, s.state.errors.join('|'));
    check('nothing left the machine', s.state.blocked.every((x) => /^api /.test(x)), JSON.stringify(s.state.blocked));
    await s.ctx.close();

    // ---- 2. the worklet cannot be loaded: visible message, plain take with audio
    const f = await L.openStudio(b, { view: 'desktop', draft: L.baseDraft({ video: null, sourceVideo: null }) });
    await f.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
    await f.ctx.route(/rnnoise|denoise/i, (r) => r.abort());
    await L.gotoStep(f, 'Record'); await f.page.waitForTimeout(600);
    await f.frame.locator('[data-editor-record="camera"]').click(); await f.frame.locator('video.webcam-feed').first().waitFor({ timeout: 15000 }); await f.page.waitForTimeout(1500);
    await openSettings(f); await setSwitch(f, 'reduceNoise', true);
    const bad = await take(f, 3500);
    const notice = (await f.frame.locator('.recorder-notice').allInnerTexts()).join(' ');
    check('worklet blocked: a visible message says Reduce background noise is not available and the take used the normal sound', /Reduce background noise/.test(notice) && /normal sound/.test(notice), notice || 'no notice');
    check('worklet blocked: the take is still recorded, with audio', !bad.error && bad.seconds > 2 && bad.voiceDb > -40, fmt(bad));
    await f.ctx.close();

    // ---- 3. no WebAssembly: the switch is disabled and says why
    const w = await L.openStudio(b, { view: 'desktop', draft: L.baseDraft({ video: null, sourceVideo: null }) });
    await w.ctx.addInitScript(() => { try { delete window.WebAssembly; } catch { window.WebAssembly = undefined; } });
    await w.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
    await w.page.reload(); await w.page.waitForSelector('#studio'); await w.page.waitForTimeout(1500); w.frame = w.page.frames().find((x) => x !== w.page.mainFrame());
    await w.frame.waitForSelector('button', { timeout: 30000 });
    await L.gotoStep(w, 'Record'); await w.page.waitForTimeout(600);
    await w.frame.locator('[data-editor-record="camera"]').click(); await w.frame.locator('video.webcam-feed').first().waitFor({ timeout: 15000 });
    await openSettings(w);
    const wl = w.frame.locator('label.rec-switch:has([data-audio-setting="reduceNoise"])');
    check('no WebAssembly: the switch is disabled with a visible reason', (await w.frame.locator('[data-audio-setting="reduceNoise"]').isDisabled()) && /no WebAssembly/.test(await wl.innerText()), await wl.innerText().catch(() => 'missing'));
    await w.ctx.close();

    // ---- 4. phone layout
    const p = await openRecorder(b, { view: 'phone' }); await openSettings(p);
    check('[phone] the switch is visible and inside the screen', await p.frame.evaluate(() => { const e = document.querySelector('[data-audio-setting="reduceNoise"]').closest('label'); const r = e.getBoundingClientRect(); return r.width > 0 && r.right <= window.innerWidth + 1 && r.left >= -1; }));
    await p.ctx.close();
  } finally { await b.close(); fs.rmSync(wav, { force: true }); }
  process.exit(finish() ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });
