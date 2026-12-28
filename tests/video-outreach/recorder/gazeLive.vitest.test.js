import { describe, it, expect, vi } from 'vitest';
import { acquireFaceLandmarker, faceLandmarkerUsers } from '@vo/lib/recorder/eyeLandmarker.js';
import { faceFromReading, startGazeLoop, scanFaces, scanTimes, hasFaceConsent, rememberFaceConsent } from '@vo/lib/recorder/gazeLive.js';

// SYNTHETIC: 478 flat points and made-up blendshapes. Nothing here is a real face.
const pts = () => Array.from({ length: 478 }, () => ({ x: 0.5, y: 0.5, z: 0 }));
const reading = { landmarks: pts(), blendshapes: { categories: [{ categoryName: 'eyeBlinkLeft', score: 0.9 }, { categoryName: 'eyeBlinkRight', score: 0.8 }] } };
const mem = () => { const m = new Map(); return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) }; };

describe('faceFromReading', () => {
  it('turns the landmarker output into the face shape gazeCoach reads, and never guesses without irises', () => {
    const f = faceFromReading(reading);
    expect(f.pts).toHaveLength(478); expect(f.blend).toEqual({ eyeBlinkLeft: 0.9, eyeBlinkRight: 0.8 });
    expect(faceFromReading({ landmarks: pts().slice(0, 468), blendshapes: null })).toBeNull();
    expect(faceFromReading({ landmarks: null, blendshapes: null })).toBeNull();
    expect(faceFromReading(null)).toBeNull();
    expect(faceFromReading({ landmarks: pts(), blendshapes: [{ categoryName: 'eyeBlinkLeft', score: 0.1 }] }).blend).toEqual({ eyeBlinkLeft: 0.1 });
  });
});

describe('startGazeLoop', () => {
  const rig = (over = {}) => {
    let now = 0; const timers = []; const handle = { detect: vi.fn(() => reading), latest: vi.fn(() => null), release: vi.fn() };
    const acquire = vi.fn(async () => handle);
    const seen = [];
    const video = { readyState: 4, videoWidth: 640 };
    const loop = startGazeLoop({ video: () => video, onReading: (f, t) => seen.push([f, t]), acquire, clock: () => now, schedule: (fn) => { timers.push(fn); return timers.length; }, cancel: () => {}, ...over });
    const step = async () => { const fn = timers.shift(); now += 125; await fn?.(); };
    return { loop, handle, acquire, seen, step, timers };
  };
  it('loads the engine only when it starts, reads the camera each tick, and lets go of the model when stopped', async () => {
    const r = rig();
    expect(r.acquire).not.toHaveBeenCalled(); // nothing is fetched until the first tick
    await r.step(); await r.step();
    expect(r.acquire).toHaveBeenCalledTimes(1); expect(r.handle.detect).toHaveBeenCalledTimes(2); expect(r.seen).toHaveLength(2);
    r.loop.stop();
    expect(r.handle.release).toHaveBeenCalledTimes(1);
    const before = r.handle.detect.mock.calls.length; await r.step(); expect(r.handle.detect.mock.calls.length).toBe(before);
  });
  it('reuses a reading the eye adjustment just made instead of running the model twice', async () => {
    const r = rig(); r.handle.latest.mockReturnValue(reading);
    await r.step();
    expect(r.handle.detect).not.toHaveBeenCalled(); expect(r.seen).toHaveLength(1);
    r.loop.stop();
  });
  it('waits for a camera picture, passes no face as null, and does not retry a model that fails', async () => {
    const v = { readyState: 0, videoWidth: 0 };
    const r = rig({ video: () => v });
    await r.step(); expect(r.seen).toHaveLength(0);
    v.readyState = 4; v.videoWidth = 640; r.handle.detect.mockReturnValueOnce({ landmarks: null, blendshapes: null });
    await r.step(); expect(r.seen[0][0]).toBeNull();
    const err = vi.fn(); const bad = rig({ onError: err }); bad.handle.detect.mockImplementation(() => { throw new Error('boom'); });
    await bad.step(); expect(err).toHaveBeenCalledTimes(1); expect(bad.timers).toHaveLength(0);
    r.loop.stop(); bad.loop.stop();
  });
  it('stopping before the model arrives releases it as soon as it does', async () => {
    let resolve; const handle = { detect: vi.fn(), release: vi.fn() };
    const timers = [];
    const loop = startGazeLoop({ video: () => ({ readyState: 4, videoWidth: 1 }), onReading() {}, acquire: () => new Promise((r) => { resolve = () => r(handle); }), schedule: (fn) => { timers.push(fn); return 1; }, cancel() {} });
    const p = timers.shift()();
    loop.stop(); resolve(); await p;
    expect(handle.release).toHaveBeenCalledTimes(1); expect(handle.detect).not.toHaveBeenCalled();
  });
});

describe('scanTimes / scanFaces', () => {
  it('reads 6 frames a second, at most 400, with the very start and end left out', () => {
    const t = scanTimes(30); expect(t.length).toBe(Math.floor((30 - 0.4) * 6) + 1); expect(t[0]).toBe(0.2); expect(t.at(-1)).toBe(29.8);
    expect(scanTimes(600)).toHaveLength(400); expect(scanTimes(0)).toEqual([]);
  });
  it('gives frames in the shape the report reads, releases the model and the video, and keeps going past an unreadable frame', async () => {
    const release = vi.fn(); const close = vi.fn(); let n = 0;
    const handle = { detect: vi.fn(() => reading), release };
    const seeker = () => ({ at: async (t) => { n += 1; if (n === 2) throw new Error('seek'); return { t }; }, duration: async () => 2, close });
    const prog = vi.fn();
    const res = await scanFaces('blob:x', { duration: 2, acquire: async () => handle, seeker, onProgress: prog });
    expect(res.frames.length).toBe(scanTimes(2).length); expect(res.failed).toBe(1);
    expect(res.frames[0].faces[0].pts).toHaveLength(478); expect(res.frames[1].faces).toEqual([]);
    expect(res.step).toBeCloseTo(1 / 6, 1); expect(prog).toHaveBeenCalled();
    expect(release).toHaveBeenCalledTimes(1); expect(close).toHaveBeenCalledTimes(1);
  });
  it('stops when asked and still cleans up', async () => {
    const release = vi.fn(); const close = vi.fn(); const ctl = new AbortController();
    const seeker = () => ({ at: async () => { ctl.abort(); return {}; }, close });
    await expect(scanFaces('blob:x', { duration: 5, signal: ctl.signal, acquire: async () => ({ detect: () => reading, release }), seeker })).rejects.toMatchObject({ name: 'AbortError' });
    expect(release).toHaveBeenCalledTimes(1); expect(close).toHaveBeenCalledTimes(1);
  });
});

describe('face model consent', () => {
  it('is remembered under the shared key, and is off until given', () => {
    const s = mem();
    expect(hasFaceConsent(s)).toBe(false); rememberFaceConsent(s); expect(hasFaceConsent(s)).toBe(true);
    expect(s.getItem('outreach-vision-consent:face')).toBe('1');
  });
});

describe('the shared landmarker (eyeLandmarker.js)', () => {
  it('lets a second user reuse the newest reading, and closes with the last user', async () => {
    const close = vi.fn(); const detectForVideo = vi.fn(() => ({ faceLandmarks: [pts()], faceBlendshapes: [{ categories: [] }] }));
    const create = async () => ({ detectForVideo, close });
    const a = await acquireFaceLandmarker({ create }); const b = await acquireFaceLandmarker({ create });
    expect(faceLandmarkerUsers()).toBe(2); expect(b.latest(150)).toBeNull(); // nothing read yet
    a.detect({}, 1000); expect(b.latest(150)?.landmarks).toHaveLength(478); expect(detectForVideo).toHaveBeenCalledTimes(1);
    expect(b.latest(-1)).toBeNull(); // too old
    a.release(); expect(close).not.toHaveBeenCalled(); b.release(); expect(close).toHaveBeenCalledTimes(1); expect(faceLandmarkerUsers()).toBe(0);
    expect(b.latest(150)).toBeNull(); // released handles read nothing
  });
});
