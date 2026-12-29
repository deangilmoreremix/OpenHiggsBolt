import { describe, it, expect } from 'vitest';
import { generate, generatedFile, generatedLicense, rngFrom, SFX_PRESETS, MUSIC_PRESETS, SAMPLE_RATE } from '@vo/lib/outreach/audio/soundGen.js';

const stats = (s) => { let peak = 0; let sum = 0; for (const v of s) { peak = Math.max(peak, Math.abs(v)); sum += v * v; } return { peak, rms: Math.sqrt(sum / s.length) }; };
const steps = (s) => { let sum = 0; let max = 0; for (let i = 1; i < s.length; i += 1) { const d = Math.abs(s[i] - s[i - 1]); sum += d; max = Math.max(max, d); } return { mean: sum / (s.length - 1), max, join: Math.abs(s[0] - s[s.length - 1]) }; };
const hash = (s) => { let h = 2166136261; for (let i = 0; i < s.length; i += 7) h = Math.imul(h ^ Math.round(s[i] * 32767), 16777619); return h >>> 0; };

describe('generated sound effects and music (unit)', () => {
  it('makes every preset audible, within range, and the length it says', () => {
    for (const [kind, list] of [['sfx', SFX_PRESETS], ['music', MUSIC_PRESETS]]) {
      for (const p of list) {
        const g = generate(kind, p.id);
        const { peak, rms } = stats(g.samples);
        expect(g.sampleRate, p.id).toBe(SAMPLE_RATE);
        expect(peak, p.id).toBeGreaterThan(0.5); expect(peak, p.id).toBeLessThanOrEqual(0.9);
        expect(rms, p.id).toBeGreaterThan(0.03);
        expect(g.duration * SAMPLE_RATE).toBeCloseTo(g.samples.length, 0);
        if (kind === 'music') expect(g.duration).toBeCloseTo(p.seconds, 2);
        expect(g.samples.every(Number.isFinite), p.id).toBe(true);
      }
    }
  });
  it('is deterministic: the same seed gives identical samples, another seed differs', () => {
    expect(hash(generate('sfx', 'notification', { seed: 7 }).samples)).toBe(hash(generate('sfx', 'notification', { seed: 7 }).samples));
    expect(hash(generate('music', 'bed', { seed: 7 }).samples)).toBe(hash(generate('music', 'bed', { seed: 7 }).samples));
    expect(hash(generate('sfx', 'digital', { seed: 1 }).samples)).not.toBe(hash(generate('sfx', 'digital', { seed: 2 }).samples));
    expect(rngFrom(5)()).toBe(rngFrom(5)());
  });
  it('still makes the sounds it made when they were recorded (pinned length and sample values, so a wrong-but-audible change is caught)', () => {
    // Recorded from the generator at the time of the review fix; to 3 decimals so a different maths library cannot trip it.
    const pins = [
      ['sfx', 'notification', 7, 39690, 0.9, [[0, 0], [100, -0.0056], [1000, -0.175], [3000, -0.3301], [5000, -0.202]]],
      ['sfx', 'pop', 1, 7938, 0.18, [[0, 0], [100, 0.0249], [1000, -0.184], [3000, 0.0466], [5000, 0.0161]]],
      ['music', 'bed', 7, 423360, 9.6, [[0, -0.0026], [100, 0.3352], [1000, -0.4527], [3000, -0.2869], [5000, -0.001]]],
    ];
    for (const [kind, id, seed, length, duration, points] of pins) {
      const g = generate(kind, id, { seed });
      expect(g.samples.length, id).toBe(length); expect(g.duration, id).toBe(duration);
      for (const [i, v] of points) expect(g.samples[i], `${id}[${i}]`).toBeCloseTo(v, 3);
    }
  });
  it('does not click at the ends of one-shot sounds', () => {
    for (const p of [...SFX_PRESETS.map((x) => ['sfx', x]), ...MUSIC_PRESETS.filter((x) => !x.loop).map((x) => ['music', x])]) {
      const s = generate(p[0], p[1].id).samples;
      expect(Math.abs(s[0])).toBeLessThan(0.01); expect(Math.abs(s[s.length - 1])).toBeLessThan(0.01);
    }
  });
  it('makes loops that join without a click: the step from the last sample to the first is an ordinary step', () => {
    for (const p of MUSIC_PRESETS.filter((x) => x.loop)) {
      const s = generate('music', p.id).samples;
      const m = steps(s);
      expect(m.join, p.id).toBeLessThanOrEqual(m.mean * 4); // no bigger than the usual jump from one sample to the next
      expect(m.join, p.id).toBeLessThan(m.max * 0.5);
      // played past its end the loop carries on as it began: the seam window is as loud as the loop is (a sanity check, not the click check)
      const seam = stats(Float32Array.from([...s.slice(-2205), ...s.slice(0, 2205)])).rms;
      expect(seam, p.id).toBeGreaterThan(stats(s).rms * 0.3);
    }
  });
  it('the click measure can tell: a loop cut part way through a wave fails it', () => {
    const wave = Float32Array.from({ length: 44100 }, (_, i) => Math.sin((2 * Math.PI * 440.25 * i) / 44100) * 0.5); // 440.25 cycles: the ends do not meet
    const m = steps(wave);
    expect(m.join).toBeGreaterThan(m.mean * 4);
    const clean = Float32Array.from({ length: 44100 }, (_, i) => Math.sin((2 * Math.PI * 441 * i) / 44100) * 0.5); // whole cycles: it joins
    expect(steps(clean).join).toBeLessThanOrEqual(steps(clean).mean * 4);
  });
  it('rejects an unknown preset', () => {
    expect(() => generate('sfx', 'nope')).toThrow(/Unknown sfx preset/);
    expect(() => generate('video', 'pop')).toThrow();
  });
  it('wraps a sound as a WAV file the editor can upload, and says it is original', async () => {
    const out = await generatedFile('sfx', 'pop', { seed: 3 });
    expect(out.file.name).toBe('sfx-pop-3.wav'); expect(out.file.type).toBe('audio/wav');
    const head = new Uint8Array(await out.file.arrayBuffer()).slice(0, 12);
    expect(String.fromCharCode(...head.slice(0, 4))).toBe('RIFF'); expect(String.fromCharCode(...head.slice(8, 12))).toBe('WAVE');
    // The size comes from the header that was written, not from the (millisecond-rounded) duration: data length, rate, bits and channels.
    const view = new DataView(await out.file.arrayBuffer());
    const dataBytes = view.getUint32(40, true);
    expect(view.getUint16(22, true)).toBe(1); expect(view.getUint32(24, true)).toBe(SAMPLE_RATE); expect(view.getUint16(34, true)).toBe(16);
    expect(dataBytes).toBe(out.file.size - 44);
    expect(Math.abs(dataBytes / 2 / SAMPLE_RATE - out.duration)).toBeLessThanOrEqual(0.0005 + 1e-9); // within the millisecond rounding of the duration
    expect(generatedLicense(out)).toMatchObject({ kind: 'generated', attributionRequired: false, attribution: '' });
  });
});
