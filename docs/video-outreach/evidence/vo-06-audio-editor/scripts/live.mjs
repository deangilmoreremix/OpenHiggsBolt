import { chromium } from '/tmp/claude-0/ohb-vo06-b/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import { rms, db, bestLag, lsd, siSdr, readWav, fromB64 } from './dsp.mjs';
const B = 'http://localhost:3236'; const R = 48000;
const spans = JSON.parse(fs.readFileSync('files/spans.json'));
const mix = readWav(fs.readFileSync('files/noisy.wav')); const speech = readWav(fs.readFileSync('files/speech.wav'));
const chunkOf = (name) => fs.readdirSync('/tmp/claude-0/ovbuild-vo06b/chunks').find((f) => f.startsWith(name + '-'));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream', `--use-file-for-fake-audio-capture=${process.cwd()}/files/noisy.wav`, '--autoplay-policy=no-user-gesture-required'] });
const ctx = await browser.newContext(); const page = await ctx.newPage();
page.on('pageerror', (e) => console.log('PAGEERR', e.message)); page.on('console', (m) => { if (['error', 'warning'].includes(m.type())) console.log('CONSOLE', m.type(), m.text().slice(0, 200)); });
await page.goto(`${B}/files/blank.html`);
const runs = []; const pk = (a) => { let m = 0; for (let i = 0; i < a.length; i++) m = Math.max(m, Math.abs(a[i])); return m; };
for (const cfg of [{ reduceNoise: true, reduceNoiseAmount: 1, voiceLeveler: false, micGain: 1 }, { reduceNoise: true, reduceNoiseAmount: 0.5, voiceLeveler: false, micGain: 1 }, { reduceNoise: true, reduceNoiseAmount: 1, voiceLeveler: true, micGain: 2 }, { reduceNoise: true, reduceNoiseAmount: 0, voiceLeveler: false, micGain: 1 }, { reduceNoise: false, voiceLeveler: false, micGain: 1 }]) {
  const r = await page.evaluate(async ({ cfg, chunk, secs }) => {
    const { buildMicChain } = await import(`/video-outreach-app/chunks/${chunk}`);
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const spare = stream.getAudioTracks()[0].clone();
    const t0 = performance.now();
    const chain = await buildMicChain(new MediaStream([spare]), cfg);
    const setup = performance.now() - t0;
    const AC = new AudioContext({ sampleRate: 48000 }); await AC.resume();
    const rs = AC.createMediaStreamSource(new MediaStream([stream.getAudioTracks()[0]])); const es = AC.createMediaStreamSource(chain.stream);
    const merger = AC.createChannelMerger(2); rs.connect(merger, 0, 0); es.connect(merger, 0, 1);
    const sp = AC.createScriptProcessor(4096, 2, 1); const L = []; const Rr = []; sp.onaudioprocess = (e) => { L.push(new Float32Array(e.inputBuffer.getChannelData(0))); Rr.push(new Float32Array(e.inputBuffer.getChannelData(1))); };
    merger.connect(sp); sp.connect(AC.destination);
    await new Promise((r) => setTimeout(r, secs * 1000));
    const flat = (parts) => { const n = parts.reduce((a, p) => a + p.length, 0); const o = new Float32Array(n); let k = 0; for (const p of parts) { o.set(p, k); k += p.length; } return o; };
    const enc = (f) => { const i16 = new Int16Array(f.length); for (let i = 0; i < f.length; i++) i16[i] = Math.max(-32768, Math.min(32767, Math.round(f[i] * 32768))); let s = ''; const u = new Uint8Array(i16.buffer); for (let i = 0; i < u.length; i += 8192) s += String.fromCharCode(...u.subarray(i, i + 8192)); return btoa(s); };
    const raw = flat(L); const enh = flat(Rr);
    sp.disconnect(); AC.close();
    const out = { raw: enc(raw), enh: enc(enh), applied: chain.applied, skipped: chain.skipped, setupMs: setup };
    chain.stop(); spare.stop(); stream.getTracks().forEach((t) => t.stop());
    return out;
  }, { cfg, chunk: chunkOf('micChain'), secs: 14 });
  const raw = fromB64(r.raw); const enh = fromB64(r.enh);
  // align the raw recording to the looped source: find the loop offset with the clean speech as the reference
  const L = speech.length; const loop = new Float32Array(L * 3); for (let i = 0; i < loop.length; i++) loop[i] = speech[i % L];
  const seg = raw.subarray(2 * R, 10 * R); // skip start-up
  const lag = bestLag(seg, loop, 8 * R, 8); // loop[i+lag] ~ seg[i]  (position in loop for seg start)
  const base = ((lag % L) + L) % L; // sample of the loop at seg[0]
  // reference aligned to enh/raw timeline from sample 2*R
  const ref = new Float32Array(seg.length); for (let i = 0; i < seg.length; i++) ref[i] = speech[(base + i) % L];
  const fine = bestLag(ref, seg, 4000, 2); // seg[i+fine] ~ ref[i]
  const lagEnh = bestLag(seg, enh.subarray(2 * R, 10 * R + 4000), 4800, 2); // enhanced vs raw: enh[i+lag] ~ raw[i]
  const shift = (a, d) => { const o = new Float32Array(seg.length); for (let i = 0; i < o.length; i++) { const j = 2 * R + i + d; o[i] = j >= 0 && j < a.length ? a[j] : 0; } return o; };
  const rawA = shift(raw, 0); const enhA = shift(enh, lagEnh);
  // mapping spans (loop positions) into the aligned timeline
  const toT = (a) => { const out = []; for (let k = -1; k < 2; k++) for (const [s, e] of a) { const st = s - base + k * L + fine * 0; const en = e - base + k * L; if (st >= 4800 && en <= seg.length - 4800 && en > st) out.push([st + 0, en]); } return out; };
  // `fine` shifts raw vs ref; apply to spans
  const sp = toT(spans.speech).map(([a, b]) => [a - Math.round(fine), b - Math.round(fine)]).filter(([a, b]) => a > 0 && b < seg.length);
  const pa = toT(spans.pause).map(([a, b]) => [a - Math.round(fine), b - Math.round(fine)]).filter(([a, b]) => a > 0 && b < seg.length);
  const cat = (x, sps) => { let s = 0; let c = 0; for (const [a, b] of sps) { for (let i = a; i < b; i++) { s += x[i] * x[i]; c++; } } return Math.sqrt(s / Math.max(1, c)); };
  const refA = ref; // already aligned to seg timeline (ref[i] corresponds to seg[i+fine])
  const refS = new Float32Array(seg.length); for (let i = 0; i < seg.length; i++) { const j = i + Math.round(fine); refS[i] = j >= 0 && j < ref.length ? ref[j] : 0; }
  // refS[i] ~ raw speech at seg[i]? (ref[i] ~ seg[i+fine] => seg[k] ~ ref[k-fine]); recompute properly
  const refK = new Float32Array(seg.length); for (let k = 0; k < seg.length; k++) { const j = k - Math.round(fine); refK[k] = j >= 0 && j < ref.length ? ref[j] : 0; }
  const res = { cfg, applied: r.applied, skipped: r.skipped, setupMs: Math.round(r.setupMs), lagEnhVsRawMs: +(lagEnh / R * 1000).toFixed(2), speechSpans: sp.length, pauseSpans: pa.length,
    pauseRms_dBFS: { raw: +db(cat(rawA, pa)).toFixed(1), enhanced: +db(cat(enhA, pa)).toFixed(1) }, speechRms_dBFS: { raw: +db(cat(rawA, sp)).toFixed(1), enhanced: +db(cat(enhA, sp)).toFixed(1) },
    peak: { raw: +pk(rawA).toFixed(3), enhanced: +pk(enhA).toFixed(3) },
    siSdrVsCleanSpeech_dB: { raw: +siSdr(rawA, refK, sp).toFixed(1), enhanced: +siSdr(enhA, refK, sp).toFixed(1) } };
  res.noiseFloorReduction_dB = +(res.pauseRms_dBFS.raw - res.pauseRms_dBFS.enhanced).toFixed(1); res.speechLevelChange_dB = +(res.speechRms_dBFS.enhanced - res.speechRms_dBFS.raw).toFixed(1);
  console.log(JSON.stringify(res)); runs.push(res);
}
fs.writeFileSync('live-results.json', JSON.stringify(runs, null, 1));
await browser.close();
