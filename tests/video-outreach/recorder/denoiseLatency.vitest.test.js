// @vitest-environment node
// The live noise-removal worklet (rnnoiseDenoise.worklet.js, the real @jitsi/rnnoise-wasm build) run block by block with the speech-like fixture:
// how late the cleaned sound is, and that the strength blend lines the original up with it.
import { describe, it, expect, beforeAll } from 'vitest';
import { noisyClip } from '../outreach/rnnoiseFixture.js';

const reg = {}; const lastMsgs = [];
globalThis.AudioWorkletProcessor = class { constructor() { this.port = { postMessage: (m) => lastMsgs.push(m), onmessage: null, close() {} }; } };
globalThis.registerProcessor = (n, c) => { reg[n] = c; };
globalThis.sampleRate = 48000;

let mod; let speech;
beforeAll(async () => { mod = await import('@vo/lib/recorder/rnnoiseDenoise.worklet.js'); speech = noisyClip({ seconds: 4, seed: 7, noiseRms: 0 }).speech; });

const lagOf = (x, y, max) => { let best = -1e30; let bl = 0; for (let l = 0; l <= max; l += 1) { let s = 0; for (let i = 0; i + l < y.length; i += 2) s += x[i] * y[i + l]; if (s > best) { best = s; bl = l; } } return bl; };
const rms = (x) => { let s = 0; for (let i = 0; i < x.length; i += 1) s += x[i] * x[i]; return Math.sqrt(s / x.length); };
function run(amount) {
  const p = new reg['rnnoise-denoise']({ processorOptions: { amount } });
  const y = new Float32Array(speech.length); const o = new Float32Array(128);
  for (let i = 0; i + 128 <= speech.length; i += 128) { p.process([[speech.subarray(i, i + 128)]], [[o]]); y.set(o, i); }
  return { y, p };
}

describe('live noise-removal stage delay', () => {
  it('reports the whole delay of the stage, and it is what is measured (about 30 ms at 48 kHz)', () => {
    const { y, p } = run(1);
    const measured = lagOf(speech, y, 3000);
    expect(p.latencySamples).toBe(mod.stageLatency(480, 48000)); expect(p.latencySamples).toBe(1439);
    expect(Math.abs(measured - p.latencySamples)).toBeLessThanOrEqual(2);
    expect(lastMsgs.find((m) => m.type === 'ready').latencySamples).toBe(1439);
  });
  it('the original is delayed by the same amount (strength 0 is a pure delay)', () => {
    const { y, p } = run(0);
    expect(lagOf(speech, y, 3000)).toBe(p.latencySamples);
    for (let i = 4000; i < 4010; i += 1) expect(y[i + 0]).toBeCloseTo(speech[i - p.latencySamples], 6);
  });
  it('a half-strength blend keeps the speech level (no 20 ms comb: it used to lose about 3 dB)', () => {
    const wet = run(1).y; const half = run(0.5).y;
    const dB = (a, b) => 20 * Math.log10(rms(a.subarray(48000, 150000)) / rms(b.subarray(48000, 150000)));
    // aligned blend: its level lies between the dry and the wet level (never below the quieter of the two by more than a hair)
    const dry = run(0).y;
    const lo = Math.min(rms(dry.subarray(48000, 150000)), rms(wet.subarray(48000, 150000)));
    expect(rms(half.subarray(48000, 150000))).toBeGreaterThan(lo * 0.97);
    expect(Math.abs(dB(half, dry))).toBeLessThan(3);
  });
  it('scales the extra delay for a context that does not run at 48 kHz', () => {
    expect(mod.stageLatency(488, 44100)).toBe(488 + Math.round(959 * 44100 / 48000));
  });
});
