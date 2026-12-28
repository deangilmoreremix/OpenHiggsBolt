import { chromium } from '/tmp/claude-0/ohb-vo06-b/node_modules/playwright-core/index.mjs';
import fs from 'node:fs';
import { readWav, db } from './dsp.mjs';
const R = 48000; const B = 'http://localhost:3236';
const asset = (p) => fs.readdirSync('/tmp/claude-0/ovbuild-vo06b/assets').find((f) => f.startsWith(p));
const speech = readWav(fs.readFileSync('files/speech.wav')); const mix = readWav(fs.readFileSync('files/noisy.wav'));
const browser = await chromium.launch({ executablePath: '/opt/pw-browsers/chromium', args: ['--no-sandbox'] });
const page = await (await browser.newContext()).newPage(); await page.goto(`${B}/files/blank.html`);
async function run(x, amount) {
  const b64 = Buffer.from(new Uint8Array(x.buffer, x.byteOffset, x.byteLength)).toString('base64');
  return Float32Array.from(await page.evaluate(async ({ b64, url, amount }) => {
    const bin = atob(b64); const u = new Uint8Array(bin.length); for (let i = 0; i < bin.length; i++) u[i] = bin.charCodeAt(i); const x = new Float32Array(u.buffer);
    const ctx = new OfflineAudioContext(1, x.length, 48000); await ctx.audioWorklet.addModule(url);
    const buf = ctx.createBuffer(1, x.length, 48000); buf.copyToChannel(x, 0); const src = ctx.createBufferSource(); src.buffer = buf;
    const node = new AudioWorkletNode(ctx, 'rnnoise-denoise', { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit', processorOptions: { amount } });
    src.connect(node); node.connect(ctx.destination); src.start(); return Array.from((await ctx.startRendering()).getChannelData(0));
  }, { b64, url: `${B}/video-outreach-app/assets/${asset('rnnoiseDenoise.worklet')}`, amount }));
}
const env = (a) => { const o = new Float32Array(a.length); let e = 0; const k = Math.exp(-1 / 96); for (let i = 0; i < a.length; i++) { e = Math.abs(a[i]) * (1 - k) + e * k; o[i] = e; } return o; };
const lagOf = (x, y, maxLag) => { const ex = env(x), ey = env(y); let best = -1e30, bl = 0; for (let l = 0; l <= maxLag; l++) { let s = 0; for (let i = 0; i + l < ey.length; i += 3) s += ex[i] * ey[i + l]; if (s > best) { best = s; bl = l; } } return bl; };
for (const [name, x] of [['speech only', speech], ['noisy speech', mix]]) {
  const w = await run(x, 1); const d = await run(x, 0);
  console.log(name, 'wet lag (samples, envelope xcorr):', lagOf(x, w, 3000), 'dry-path lag:', lagOf(x, d, 3000));
}
await browser.close();
