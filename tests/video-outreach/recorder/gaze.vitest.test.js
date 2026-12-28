import { describe, it, expect } from 'vitest';
import { execFileSync } from 'node:child_process';
import { gazeOf, gazeVector, eyeContactSummary, MIN_FACES, MIN_FACE_SHARE } from '@vo/lib/recorder/gaze.js';
import { makeFace } from './gazeFixtures.js';

describe('gaze measure (a port of the remix-new-editor functions)', () => {
  it('a centred iris and a frontal head is looking', () => {
    const v = gazeVector(makeFace());
    expect(Math.abs(v.gaze)).toBeLessThan(1e-6);
    expect(Math.abs(v.down)).toBeLessThan(1e-6);
    expect(Math.abs(v.turn)).toBeLessThan(1e-6);
    expect(gazeOf(makeFace())).toEqual({ looking: true, gaze: 0, turn: 0 });
  });

  it('sideways gaze: positive toward the right of the picture, looking ends past 0.14', () => {
    expect(gazeVector(makeFace({ gx: 0.1 })).gaze).toBeCloseTo(0.1, 2);
    expect(gazeOf(makeFace({ gx: 0.13 })).looking).toBe(true);
    expect(gazeOf(makeFace({ gx: 0.16 })).looking).toBe(false);
    expect(gazeOf(makeFace({ gx: -0.16 })).looking).toBe(false);
  });

  it('downward gaze: positive = lower, looking ends past 0.22 of the opening', () => {
    // `down` is a share of the eyelid opening (0.34 of the eye width here), so 0.1 of the width is about 0.29 of the opening.
    expect(gazeVector(makeFace({ gy: 0.1 })).down).toBeGreaterThan(0.22);
    expect(gazeOf(makeFace({ gy: 0.1 })).looking).toBe(false);
    expect(gazeOf(makeFace({ gy: 0.04 })).looking).toBe(true);
  });

  it('head turn counts: looking ends past 0.12', () => {
    expect(gazeOf(makeFace({ turn: 0.1 })).looking).toBe(true);
    expect(gazeOf(makeFace({ turn: 0.15 })).looking).toBe(false);
    expect(gazeVector(makeFace({ turn: -0.2 })).turn).toBeCloseTo(-0.2, 2);
  });

  it('null without irises or with missing points, never a guess', () => {
    expect(gazeVector(null)).toBeNull();
    expect(gazeVector(makeFace().slice(0, 468))).toBeNull();
    expect(gazeOf(makeFace().slice(0, 468))).toBeNull();
    const broken = makeFace(); broken[159] = null;
    expect(gazeVector(broken)).toBeNull();
  });

  it('summary: unsure with too few faces, otherwise percent, state and away stretches', () => {
    expect(MIN_FACES).toBe(3); expect(MIN_FACE_SHARE).toBe(0.4);
    expect(eyeContactSummary([]).state).toBe('unsure');
    expect(eyeContactSummary([{ t: 0, face: makeFace() }, { t: 1, face: null }]).state).toBe('unsure');
    const frames = Array.from({ length: 10 }, (_, i) => ({ t: i, face: makeFace({ gx: i >= 6 && i <= 7 ? 0.3 : 0 }) }));
    const s = eyeContactSummary(frames);
    expect(s).toMatchObject({ state: 'good', seen: 10, total: 10, looking: 8, percent: 80 });
    expect(s.away).toEqual([{ start: 6, end: 7 }]);
    const low = eyeContactSummary(Array.from({ length: 10 }, (_, i) => ({ t: i, face: makeFace({ gx: i < 8 ? 0.3 : 0 }) })));
    expect(low.state).toBe('low');
    expect(low.notes.join(' ')).toMatch(/camera lens/);
  });

  it('is a faithful copy: identical function source to remix-new-editor when that checkout is present', () => {
    let rne = null;
    try { rne = execFileSync('git', ['-C', '/home/user/remix-new-editor', 'show', 'origin/develop:src/lib/outreach/faceFrame.js'], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }); } catch { /* not available: skip */ }
    if (!rne) return;
    const body = (src, name) => { const i = src.indexOf(`export function ${name}(`); const j = src.indexOf('\n}\n', i); return src.slice(i, j + 3).replace(/\s+/g, ' '); };
    const mine = execFileSync('cat', [new URL('../../../apps/video-outreach/src/lib/recorder/gaze.js', import.meta.url).pathname], { encoding: 'utf8' });
    for (const n of ['gazeOf', 'gazeVector', 'eyeContactSummary']) expect(body(mine, n)).toBe(body(rne, n));
  });
});
