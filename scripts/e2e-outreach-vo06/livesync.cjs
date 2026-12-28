// VO-06: live A/V alignment of a recording made through the studio's REAL recorder (RecorderModal.startRecording), with the audio chain
// (input gain, RNNoise noise removal, voice leveler) off or on. The microphone and the camera are a SYNTHETIC fixture (a stand-in
// getUserMedia): a canvas picture that flashes white and a 1 kHz tone that bursts at the SAME instant, every 1.37 s (so the events fall on
// different phases of the frame grid). The take is recorded for real by MediaRecorder and measured afterwards with ffprobe/ffmpeg:
// for each event, (time the tone starts in the file) minus (time the white frame appears in the file). A positive number = sound late.
// The fixture itself has a small constant bias (a canvas frame is captured up to one frame after it is drawn); the "chain off" take measures it,
// and the table reports every configuration both raw and minus that baseline.
//   OV_BUILD=<studio build dir> PORT=3222 node scripts/e2e-outreach/serve.cjs &      (the stand-in host page and the studio)
//   NODE_PATH=<node_modules with playwright> OV_OUT=<dir> node scripts/e2e-outreach-vo06/livesync.cjs [config,...]
const fs = require('fs'); const path = require('path'); const cp = require('child_process');
const L = require('../e2e-outreach/lib.cjs');
const OUT = process.env.OV_OUT || '/tmp/claude-0/vo06-livesync'; fs.mkdirSync(OUT, { recursive: true });
const CONFIGS = {
  off: { },
  gain: { micGain: 2 },
  noise: { reduceNoise: true },
  leveler: { voiceLeveler: true },
  all: { micGain: 2, reduceNoise: true, voiceLeveler: true },
};
const only = process.argv[2] ? process.argv[2].split(',') : Object.keys(CONFIGS);

// ---- page side: the synthetic camera + microphone
const FIXTURE = () => {
  const W = 640; const H = 360; const PERIOD = 1370; const FLASH = 160;
  const canvas = Object.assign(document.createElement('canvas'), { width: W, height: H }); const g = canvas.getContext('2d');
  const ac = new AudioContext({ sampleRate: 48000 }); const osc = ac.createOscillator(); osc.frequency.value = 1000; const env = ac.createGain(); env.gain.value = 0;
  const dest = ac.createMediaStreamDestination(); osc.connect(env); env.connect(dest); osc.start();
  // a faint background hum so the noise stage and leveler have something to chew on (the burst is far above it)
  const hum = ac.createOscillator(); hum.frequency.value = 220; const hg = ac.createGain(); hg.gain.value = 0.01; hum.connect(hg); hg.connect(dest); hum.start();
  const camStream = canvas.captureStream(60);
  const t0 = performance.now() + 800; let scheduled = -1; let tick = 0;
  window.__events = [];
  const loop = () => {
    const now = performance.now(); const k = Math.floor((now - t0) / PERIOD); const into = now - t0 - k * PERIOD;
    const on = now >= t0 && into < FLASH;
    g.fillStyle = on ? '#fff' : '#000'; g.fillRect(0, 0, W, H); g.fillStyle = on ? '#000' : '#222'; g.fillRect((tick++ * 7) % W, 0, 8, 8); // the moving square keeps frames coming
    // schedule the tone burst of the NEXT event on the audio clock, 40 ms ahead
    const eventAt = t0 + (Math.floor((now + 40 - t0) / PERIOD)) * PERIOD;
    const ek = Math.round((eventAt - t0) / PERIOD);
    if (ek > scheduled && eventAt > now && eventAt - now <= 40 && ek >= 0) {
      scheduled = ek; const at = ac.currentTime + (eventAt - now) / 1000;
      env.gain.setValueAtTime(0, at - 0.001); env.gain.linearRampToValueAtTime(0.6, at); env.gain.setValueAtTime(0.6, at + FLASH / 1000); env.gain.linearRampToValueAtTime(0, at + FLASH / 1000 + 0.002);
      window.__events.push(eventAt);
    }
  };
  setInterval(loop, 4);
  const camTrack = camStream.getVideoTracks()[0]; const micTrack = dest.stream.getAudioTracks()[0];
  const gum = navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);
  navigator.mediaDevices.getUserMedia = async (c = {}) => {
    ac.resume?.();
    const t = [];
    if (c.video) t.push(camTrack.clone());
    if (c.audio) t.push(micTrack.clone());
    if (!t.length) return gum(c);
    return new MediaStream(t);
  };
};

// ---- analysis
const sh = (c) => cp.execSync(c, { maxBuffer: 1 << 29, encoding: 'buffer', stdio: ['ignore', 'pipe', 'ignore'] });
function onsets(sig, hi, minGap) { const out = []; let armed = true; let last = -1e9; for (let i = 0; i < sig.length; i++) { const v = sig[i]; if (armed && v > hi && i - last > minGap) { out.push(i); last = i; armed = false; } if (v < hi * 0.3) armed = true; } return out; }
function analyze(file) {
  const j = JSON.parse(sh(`ffprobe -v error -show_streams -show_format -of json "${file}"`).toString());
  const v = j.streams.find((s) => s.codec_type === 'video'); const a = j.streams.find((s) => s.codec_type === 'audio');
  const vStart = Number(v.start_time || 0); const aStart = Number(a.start_time || 0);
  // video: pts of every frame, luma of every frame
  const pts = sh(`ffprobe -v error -select_streams v -show_entries frame=pts_time -of csv=p=0 "${file}"`).toString().trim().split('\n').map(Number).filter((x) => Number.isFinite(x));
  const Wd = 32; const Hd = 18; const raw = sh(`ffmpeg -v error -i "${file}" -an -fps_mode passthrough -vf scale=${Wd}:${Hd},format=gray -f rawvideo -`);
  const nF = Math.floor(raw.length / (Wd * Hd)); const luma = new Float32Array(nF);
  for (let i = 0; i < nF; i++) { let s = 0; for (let k = 0; k < Wd * Hd; k++) s += raw[i * Wd * Hd + k]; luma[i] = s / (Wd * Hd); }
  const vOn = onsets(luma, 140, 20).map((i) => pts[i]);
  // audio: 16 kHz mono, 2 ms envelope
  const buf = sh(`ffmpeg -v error -i "${file}" -vn -ac 1 -ar 16000 -f f32le -`); const x = new Float32Array(buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.length));
  const win = 32; const envl = new Float32Array(Math.floor(x.length / win)); for (let i = 0; i < envl.length; i++) { let m = 0; for (let k = 0; k < win; k++) m = Math.max(m, Math.abs(x[i * win + k])); envl[i] = m; }
  const aOn = onsets(envl, 0.25, 300).map((i) => aStart + (i * win) / 16000);
  const n = Math.min(vOn.length, aOn.length);
  // pair each audio onset with the nearest video onset (events are 1.37 s apart; the offset is far smaller)
  const deltas = []; for (const t of aOn) { let best = null; for (const u of vOn) if (best === null || Math.abs(u - t) < Math.abs(best - t)) best = u; if (best !== null && Math.abs(best - t) < 0.5) deltas.push((t - best) * 1000); }
  deltas.sort((p, q) => p - q);
  const mean = deltas.reduce((s, d) => s + d, 0) / (deltas.length || 1);
  return { events: { video: vOn.length, audio: aOn.length, paired: deltas.length, n }, vStart, aStart, deltasMs: deltas.map((d) => Math.round(d * 10) / 10), meanMs: Math.round(mean * 10) / 10, medianMs: deltas.length ? Math.round(deltas[Math.floor(deltas.length / 2)] * 10) / 10 : null, duration: Number(j.format.duration), vCodec: v.codec_name, aCodec: a.codec_name, fps: v.r_frame_rate };
}

(async () => {
  const b = await L.chromium.launch({ executablePath: '/opt/pw-browsers/chromium-1243/chrome-linux64/chrome', args: ['--no-sandbox', '--no-proxy-server', '--autoplay-policy=no-user-gesture-required'] });
  const rows = [];
  for (const name of only) {
    const settings = JSON.stringify({ noiseSuppression: false, echoCancellation: false, autoGainControl: false, ...CONFIGS[name] });
    const s = await L.openStudio(b, { draft: L.baseDraft({ video: null, sourceVideo: null }) });
    await s.ctx.grantPermissions(['camera', 'microphone'], { origin: L.BASE });
    await s.frame.evaluate((st) => { localStorage.setItem('recorder-audio-settings', st); }, settings);
    await s.page.reload(); await s.page.waitForSelector('#studio'); await s.page.waitForTimeout(1500);
    s.frame = s.page.frames().find((x) => x !== s.page.mainFrame()); await s.frame.waitForSelector('button', { timeout: 30000 });
    await s.frame.evaluate(FIXTURE);
    await L.gotoStep(s, 'Record'); await s.page.waitForTimeout(600);
    await s.frame.locator('[data-editor-record="camera"]').click();
    await s.frame.locator('video.webcam-feed').first().waitFor({ timeout: 15000 }); await s.page.waitForTimeout(1500);
    const countdown = s.frame.locator('[data-countdown-set="0"]'); if (await countdown.count()) await countdown.click();
    await s.frame.locator('[data-action="start"]').click(); await s.page.waitForTimeout(Number(process.env.OV_TAKE_MS) || 16000);
    await s.frame.locator('[data-action="stop"]').click();
    await s.frame.locator('[data-action="use-recording"]:not([disabled])').waitFor({ timeout: 60000 }); await s.page.waitForTimeout(500);
    const d = await s.frame.evaluate(async () => { const v = document.querySelector('.recorded-playback'); if (!v) return null; const blob = await (await fetch(v.src)).blob(); const buf = new Uint8Array(await blob.arrayBuffer()); let bin = ''; for (let i = 0; i < buf.length; i += 32768) bin += String.fromCharCode(...buf.subarray(i, i + 32768)); return { type: blob.type, b64: btoa(bin) }; });
    if (!d) { console.log(JSON.stringify({ config: name, error: 'no recording' })); await s.ctx.close(); continue; }
    const file = path.join(OUT, `livesync-${name}.${/mp4/.test(d.type) ? 'mp4' : 'webm'}`); fs.writeFileSync(file, Buffer.from(d.b64, 'base64'));
    const notice = (await s.frame.locator('.recorder-notice').allInnerTexts().catch(() => [])).join(' ');
    const r = { config: name, settings: CONFIGS[name], file, notice, ...analyze(file) };
    rows.push(r); console.log(JSON.stringify({ ...r, deltasMs: undefined }), 'deltas', r.deltasMs.join(','));
    await s.ctx.close();
  }
  const base = rows.find((r) => r.config === 'off');
  const table = rows.map((r) => ({ config: r.config, audioLateMsRaw: r.meanMs, audioLateMsVsBaseline: base ? Math.round((r.meanMs - base.meanMs) * 10) / 10 : null, paired: r.events.paired, notice: r.notice }));
  console.log(JSON.stringify(table, null, 1));
  fs.writeFileSync(path.join(OUT, `livesync-results-${process.env.OV_LABEL || 'run'}.json`), JSON.stringify({ ranAt: new Date().toISOString(), fixture: 'SYNTHETIC canvas flash + 1 kHz tone burst, stand-in getUserMedia; real RecorderModal + MediaRecorder; Chromium 1243 headless', rows, table }, null, 1));
  await b.close(); process.exit(0);
})().catch((e) => { console.error(e.stack || e); process.exit(2); });
