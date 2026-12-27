import { chromium } from '/tmp/claude-0/ohb-vo06-b/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import { rms, db, bestLag, readWav, siSdr } from './dsp.mjs';
const speechRef = readWav(fs.readFileSync('files/speech.wav'));
const R = 48000; const B = 'http://localhost:3236';
const mix = readWav(fs.readFileSync('files/noisy.wav')); const spans = JSON.parse(fs.readFileSync('files/spans.json'));
const asset = (p) => fs.readdirSync('/tmp/claude-0/ovbuild-vo06b/assets').find((f) => f.startsWith(p));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext()).newPage();
await page.goto(`${B}/files/blank.html`);
const b64 = Buffer.from(new Uint8Array(new Float32Array(mix).buffer)).toString('base64');
async function render(worklet, name, opts) {
  return page.evaluate(async ({ b64, url, name, opts }) => {
    const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const x = new Float32Array(u.buffer);
    const ctx = new OfflineAudioContext(1, x.length, 48000);
    await ctx.audioWorklet.addModule(url);
    const buf = ctx.createBuffer(1, x.length, 48000); buf.copyToChannel(x, 0);
    const src = ctx.createBufferSource(); src.buffer = buf;
    const msgs = []; const node = new AudioWorkletNode(ctx, name, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit', processorOptions: opts });
    node.port.onmessage = (e) => msgs.push(e.data);
    src.connect(node); node.connect(ctx.destination); src.start();
    const t0 = performance.now(); const out = await ctx.startRendering(); const ms = performance.now() - t0;
    const d = out.getChannelData(0); const i16 = new Int16Array(d.length); for (let i = 0; i < d.length; i++) i16[i] = Math.max(-32768, Math.min(32767, Math.round(d[i] * 32768)));
    const f32 = new Float32Array(d); return { b64: btoa(String.fromCharCode(...new Uint8Array(f32.buffer).subarray(0, 0))), data: Array.from(f32), ms, msgs };
  }, { b64, url: `${B}/video-outreach-app/assets/${worklet}`, name, opts });
}
const res = {};
for (const amount of [1, 0.5, 0]) {
  const r = await render(asset('rnnoiseDenoise.worklet'), 'rnnoise-denoise', { amount });
  const y = Float32Array.from(r.data);
  const ready = r.msgs.find((m) => m.type === 'ready');
  const lag = bestLag(mix, y, 2000, 1);
  const sp = spans.speech; const pa = spans.pause;
  const over = (a, S) => { let s = 0, c = 0; for (const [p, q] of S) for (let i = p; i < q; i++) { s += a[i] * a[i]; c++; } return Math.sqrt(s / c); };
  const shifted = new Float32Array(mix.length); for (let i = 0; i < mix.length; i++) shifted[i] = y[i + lag] ?? 0;
  res[`amount ${amount}`] = { workletReportedLatencySamples: ready?.latencySamples, measuredLagSamples: lag, measuredLagMs: +(lag / R * 1000).toFixed(2), renderMs: Math.round(r.ms), audioSeconds: mix.length / R,
    pauseDb: { in: +db(over(mix, pa)).toFixed(1), out: +db(over(shifted, pa)).toFixed(1) }, siSdrVsCleanSpeech_dB: { in: +siSdr(mix, speechRef, sp).toFixed(1), out: +siSdr(shifted, speechRef, sp).toFixed(1) }, speechDb: { in: +db(over(mix, sp)).toFixed(2), out: +db(over(shifted, sp)).toFixed(2) } };
  if (amount === 1) { fs.writeFileSync('files/wet1.json', JSON.stringify(Array.from(y.subarray(0, 0)))); }
}
// leveler / limiter on a loud clipped input
const loud = new Float32Array(mix.length); for (let i = 0; i < loud.length; i++) loud[i] = Math.max(-1.6, Math.min(1.6, mix[i] * 6)) ;
const lb64 = Buffer.from(new Uint8Array(loud.buffer)).toString('base64');
const lv = await page.evaluate(async ({ b64, url }) => {
  const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const x = new Float32Array(u.buffer);
  const ctx = new OfflineAudioContext(1, x.length, 48000); await ctx.audioWorklet.addModule(url);
  const buf = ctx.createBuffer(1, x.length, 48000); buf.copyToChannel(x, 0); const src = ctx.createBufferSource(); src.buffer = buf;
  const node = new AudioWorkletNode(ctx, 'voice-leveler', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1] }); src.connect(node); node.connect(ctx.destination); src.start();
  const t0 = performance.now(); const out = await ctx.startRendering(); const d = out.getChannelData(0); let pk = 0; for (const v of d) pk = Math.max(pk, Math.abs(v)); return { peakOut: pk, ms: performance.now() - t0 };
}, { b64: lb64, url: `${B}/video-outreach-app/assets/${asset('voiceLeveler.worklet')}` });
res.voiceLevelerOnClippedInput = { inputPeak: 1.6, outputPeak: +lv.peakOut.toFixed(3), renderMs: Math.round(lv.ms) };
console.log(JSON.stringify(res, null, 1));
fs.writeFileSync('offline-results.json', JSON.stringify(res, null, 1));
await browser.close();
