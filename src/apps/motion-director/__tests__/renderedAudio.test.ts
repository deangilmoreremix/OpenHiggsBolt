import { describe, expect, it } from 'vitest';
import { audioReport, audioStats, beatCheck, beatLine } from '../lib/renderedAudio';

const tone = (amp: number, n: number) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin(i / 10));

describe('rendered audio', () => {
  it('measures the peak and says when it clips', () => {
    const quiet = audioStats([tone(0.25, 48000 * 2)], 48000);
    expect(quiet.peakDb).toBeCloseTo(-12, 0);
    expect(quiet.clipped).toBe(0);
    expect(quiet.perSecondDb).toHaveLength(2);
    expect(audioReport(quiet)[0]).toMatch(/does not clip/);
    const hot = audioStats([tone(1, 48000)], 48000);
    expect(hot.clipped).toBeGreaterThan(0);
    expect(audioReport(hot)[0]).toMatch(/clips/);
  });

  it('flags a mostly silent file', () => {
    const s = audioStats([new Float32Array(48000 * 5)], 48000);
    expect(audioReport(s).join(' ')).toMatch(/nearly silent/);
  });
});

describe('beat back-test on the rendered file (final-review A9)', () => {
  const SR = 22050;
  /** A kick on every beat at 120 BPM from 0.5 s, the whole file `late` seconds late (encoder priming). */
  const kicks = (seconds: number, late: number) => {
    const x = new Float32Array(SR * seconds);
    for (let t = 0.5 + late; t < seconds; t += 0.5) {
      const i0 = Math.round(t * SR);
      for (let i = 0; i < 0.18 * SR && i0 + i < x.length; i++) {
        const a = i / SR;
        x[i0 + i] += 0.9 * Math.sin(2 * Math.PI * (50 + 70 * Math.exp(-a * 40)) * a) * Math.exp(-a * 22);
      }
    }
    return x;
  };
  const LATE_F = 1.4;

  it('counts the cuts on the beat the file carries, after taking the priming delay off', () => {
    const audio = kicks(12, LATE_F / 30);
    const onBeat = [2, 4.5, 7, 9.5];
    const check = beatCheck(audio, SR, onBeat, 30, LATE_F)!;
    expect(check.bpm).toBe(120);
    expect(check).toMatchObject({ cuts: 4, within: 4 });
    expect(check.worstFrames).toBeLessThanOrEqual(2);
    expect(beatLine(check)).toMatch(/^✓ In the rendered file, 4 of 4 cuts/);
  });

  it('reports a cut that misses the beat', () => {
    const audio = kicks(12, LATE_F / 30);
    const check = beatCheck(audio, SR, [2, 4.75], 30, LATE_F)!;
    expect(check.within).toBe(1);
    expect(check.worstFrames).toBeGreaterThan(5);
    expect(beatLine(check)).toMatch(/^\? In the rendered file, 1 of 2 cuts/);
  });

  it('says nothing without a beat or without cuts', () => {
    expect(beatCheck(new Float32Array(SR * 6), SR, [2], 30, LATE_F)).toBeNull();
    expect(beatCheck(kicks(8, 0), SR, [], 30, LATE_F)).toBeNull();
  });
});
