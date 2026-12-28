// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

vi.mock('../../../apps/video-outreach/src/lib/recorder/mediapipeAssets.js', () => ({ wasmLoaderPath: '/loader.js', wasmBinaryPath: '/engine.wasm' }));
import { effectsSettings, effectsActive, saveEffects, loadEffects, applyCameraEffects } from '@vo/lib/recorder/effects.js';
import { acquireFaceLandmarker, faceLandmarkerUsers } from '@vo/lib/recorder/eyeLandmarker.js';
import { FakeStream, FakeTrack } from './fakes.js';
import { makeFace, W, H } from './gazeFixtures.js';

// A page with a camera "video" and canvases that record what is done to them (jsdom has no canvas).
function makeDoc() {
  const canvases = [];
  const doc = {
    canvases,
    createElement(tag) {
      if (tag === 'video') {
        return { videoWidth: W, videoHeight: H, readyState: 4, muted: false, play: async () => {}, addEventListener() {}, removeAttribute() {}, pause() {}, srcObject: null };
      }
      const cv = { width: 0, height: 0, puts: 0, draws: 0 };
      cv.getContext = () => ({
        canvas: cv, save() {}, restore() {}, setTransform() {}, beginPath() {}, rect() {}, clip() {}, fillRect() {}, clearRect() {},
        drawImage() { cv.draws += 1; },
        getImageData: (x, y, w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4).fill(100) }),
        createImageData: (w, h) => ({ width: w, height: h, data: new Uint8ClampedArray(w * h * 4) }),
        putImageData() { cv.puts += 1; },
      });
      cv.captureStream = () => new FakeStream([new FakeTrack('video')]);
      canvases.push(cv);
      return cv;
    },
  };
  return doc;
}
const camera = () => new FakeStream([new FakeTrack('video'), new FakeTrack('audio')]);
const fakeLandmarker = (faceOpts) => {
  const log = { detects: 0, released: 0 };
  return { log, handle: { stats: { lastMs: 12, count: 0, totalMs: 0 }, detect: () => { log.detects += 1; return { landmarks: makeFace(faceOpts), blendshapes: null }; }, release: () => { log.released += 1; } } };
};

beforeEach(() => { vi.useFakeTimers(); globalThis.MediaStream = FakeStream; });
afterEach(() => { vi.useRealTimers(); });

describe('eye adjustment settings', () => {
  it('is off by default, counts as an active effect when on, and is never remembered as on', () => {
    expect(effectsSettings().eyeCorrect).toBe(false);
    expect(effectsSettings({ eyeCorrect: 'yes' }).eyeCorrect).toBe(false); // only a real `true` turns it on
    expect(effectsActive(effectsSettings({ eyeCorrect: true }))).toBe(true);
    expect(effectsSettings({ eyeStrength: 9 }).eyeStrength).toBe(1);
    expect(effectsSettings().eyeStrength).toBeLessThanOrEqual(0.3); // a low default
    const store = new Map();
    const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
    saveEffects(effectsSettings({ eyeCorrect: true, eyeStrength: 0.5 }), storage);
    expect(JSON.parse(store.get('recorder-camera-effects')).eyeCorrect).toBe(false);
    expect(loadEffects(storage)).toMatchObject({ eyeCorrect: false, eyeStrength: 0.5 });
  });
});

describe('pipeline', () => {
  it('does not touch the model or the engine when the adjustment is off', async () => {
    const acquire = vi.fn();
    const fx = await applyCameraEffects(camera(), effectsSettings({ touchUp: 0.3 }), { document: makeDoc(), acquireLandmarker: acquire });
    await vi.advanceTimersByTimeAsync(500);
    expect(acquire).not.toHaveBeenCalled();
    expect(fx.eyeStatus()).toBeNull();
    fx.stop();
  });

  it('acquires the landmarker once, looks about 12 times a second (not every frame), edits the eyes and reports status', async () => {
    const { handle, log } = fakeLandmarker({ gx: 0.1 });
    const acquire = vi.fn(async () => handle);
    const statuses = [];
    const doc = makeDoc();
    const fx = await applyCameraEffects(camera(), effectsSettings({ eyeCorrect: true, eyeStrength: 1 }), { document: doc, acquireLandmarker: acquire, onEyeStatus: (s) => statuses.push(s) });
    await vi.advanceTimersByTimeAsync(2000);
    expect(acquire).toHaveBeenCalledTimes(1);
    // 2 s at about 80 ms: roughly 25 looks, far below the 60 draws a 30 fps loop makes.
    expect(log.detects).toBeGreaterThan(15);
    expect(log.detects).toBeLessThan(35);
    expect(doc.canvases.some((c) => c.puts > 0)).toBe(true); // the eye patches were written
    expect(statuses.at(-1)).toMatchObject({ state: 'correcting' });
    expect(statuses.at(-1).text).toMatch(/Small adjustment/);
    expect(fx.eyeStatus().state).toBe('correcting');
    expect(fx.eyeStats().frames).toBeGreaterThan(30);
    fx.stop();
  });

  it('reports a bypass reason and does not edit when the head is turned', async () => {
    const { handle } = fakeLandmarker({ gx: 0.1, turn: 0.3 });
    const doc = makeDoc();
    const fx = await applyCameraEffects(camera(), effectsSettings({ eyeCorrect: true, eyeStrength: 1 }), { document: doc, acquireLandmarker: async () => handle });
    await vi.advanceTimersByTimeAsync(2000);
    expect(fx.eyeStatus()).toMatchObject({ state: 'bypassed', reason: 'head_turn' });
    expect(fx.eyeStatus().text).toMatch(/Bypassed: Head turned too far/);
    const putsAtEnd = doc.canvases.reduce((n, c) => n + c.puts, 0);
    await vi.advanceTimersByTimeAsync(500);
    expect(doc.canvases.reduce((n, c) => n + c.puts, 0)).toBe(putsAtEnd); // no more edits once faded out
    fx.stop();
  });

  it('switching it off releases the landmarker and clears the status; stop releases everything', async () => {
    const a = fakeLandmarker({ gx: 0.1 });
    const doc = makeDoc();
    const statuses = [];
    const fx = await applyCameraEffects(camera(), effectsSettings({ eyeCorrect: true, touchUp: 0.2 }), { document: doc, acquireLandmarker: async () => a.handle, onEyeStatus: (s) => statuses.push(s) });
    await vi.advanceTimersByTimeAsync(600);
    await fx.update(effectsSettings({ eyeCorrect: false, touchUp: 0.2 }));
    expect(a.log.released).toBe(1);
    expect(statuses.at(-1)).toBeNull();
    const detects = a.log.detects;
    await vi.advanceTimersByTimeAsync(600);
    expect(a.log.detects).toBe(detects); // no more inference while off
    // Back on, then stop: released again, scratch canvases freed.
    await fx.update(effectsSettings({ eyeCorrect: true, touchUp: 0.2 }));
    await vi.advanceTimersByTimeAsync(600);
    fx.stop();
    expect(a.log.released).toBe(2);
    expect(doc.canvases.filter((c) => c.width === 0).length).toBeGreaterThan(0);
    const after = a.log.detects;
    await vi.advanceTimersByTimeAsync(600);
    expect(a.log.detects).toBe(after);
  });

  it('if the model cannot load the take is still recorded, as the camera shows it, and says why', async () => {
    const statuses = [];
    const fx = await applyCameraEffects(camera(), effectsSettings({ eyeCorrect: true }), { document: makeDoc(), acquireLandmarker: async () => { throw new Error('offline'); }, onEyeStatus: (s) => statuses.push(s) });
    await vi.advanceTimersByTimeAsync(300);
    expect(fx.stream.getVideoTracks()).toHaveLength(1);
    expect(statuses[0]).toMatchObject({ state: 'bypassed', reason: 'unavailable' });
    expect(statuses[0].text).toMatch(/recorded as it is/);
    fx.stop();
  });
});

describe('shared landmarker', () => {
  it('one instance serves the preview and the take; it is closed when the last user lets go', async () => {
    const close = vi.fn();
    const create = vi.fn(async () => ({ detectForVideo: () => ({ faceLandmarks: [makeFace()], faceBlendshapes: [] }), close }));
    const a = await acquireFaceLandmarker({ create });
    const b = await acquireFaceLandmarker({ create });
    expect(create).toHaveBeenCalledTimes(1);
    expect(faceLandmarkerUsers()).toBe(2);
    expect(a.detect({}, 100).landmarks).toHaveLength(478);
    a.release(); a.release(); // releasing twice is harmless
    expect(close).not.toHaveBeenCalled();
    b.release();
    expect(close).toHaveBeenCalledTimes(1);
    expect(faceLandmarkerUsers()).toBe(0);
    expect(b.detect({}, 200)).toBeNull(); // nothing after release
  });
  it('timestamps always grow across users, and a failed load can be retried', async () => {
    const seen = [];
    const create = async () => ({ detectForVideo: (_v, ts) => { seen.push(ts); return { faceLandmarks: [] }; }, close() {} });
    const a = await acquireFaceLandmarker({ create }); const b = await acquireFaceLandmarker({ create });
    a.detect({}, 500); b.detect({}, 500); a.detect({}, 400);
    expect(seen[1]).toBeGreaterThan(seen[0]); expect(seen[2]).toBeGreaterThan(seen[1]);
    expect(a.detect({}, 900)).toEqual({ landmarks: null, blendshapes: null });
    a.release(); b.release();
    await expect(acquireFaceLandmarker({ create: async () => { throw new Error('x'); } })).rejects.toThrow('x');
    expect(faceLandmarkerUsers()).toBe(0);
    const again = await acquireFaceLandmarker({ create }); again.release();
  });
});
