// src/lib/recorder/eyeLandmarker.js
//
// The recorder's face tracking for the experimental eye adjustment: the SAME engine the app already uses
// (MediaPipe Face Landmarker from @mediapipe/tasks-vision, model `face_landmarker.task`, Apache-2.0 per its model card;
// URL kept in FaceTrackingEngine.ts) in VIDEO mode. One shared instance for the preview and the take; it is created only when the
// feature is switched on, and closed when the last user lets go. Runs on the device (CPU/WebAssembly); nothing is uploaded.

import { wasmLoaderPath, wasmBinaryPath } from './mediapipeAssets.js';

let shared = null; // { promise, users, lastTs }

async function create() {
  // Loaded on demand so the model and the engine are never fetched unless the feature is on.
  const [{ FACE_MODEL }, { blockMediaPipeTelemetry }, vision] = await Promise.all([
    import('../../features/personalization/shared/personalization/localAI/face/FaceTrackingEngine.ts'),
    import('../../features/personalization/shared/personalization/localAI/mediapipeTelemetry.ts'),
    import('@mediapipe/tasks-vision'),
  ]);
  blockMediaPipeTelemetry();
  const fileset = { wasmLoaderPath, wasmBinaryPath };
  // CPU on purpose: the background segmenter already uses the GPU, and a second GPU delegate fights it for the context.
  return vision.FaceLandmarker.createFromOptions(fileset, {
    baseOptions: { modelAssetPath: FACE_MODEL.url, delegate: 'CPU' },
    runningMode: 'VIDEO',
    numFaces: 1,
    outputFaceBlendshapes: true,
  });
}

/**
 * Take part in the shared Face Landmarker. `deps.create` is injectable for tests.
 * @returns {Promise<{ detect(video:CanvasImageSource, nowMs:number):{landmarks:any[]|null, blendshapes:any}|null, stats:{count:number,totalMs:number,lastMs:number}, release():void }>}
 */
export async function acquireFaceLandmarker(deps = {}) {
  if (!shared) {
    const make = deps.create || create;
    const entry = { users: 0, lastTs: -1, landmarker: null, promise: null, last: null, lastAt: -Infinity };
    entry.promise = make().then((lm) => { entry.landmarker = lm; return lm; }).catch((err) => { if (shared === entry) shared = null; throw err; });
    shared = entry;
  }
  const entry = shared;
  entry.users += 1;
  let landmarker;
  try { landmarker = await entry.promise; } catch (err) { entry.users -= 1; throw err; }
  const stats = { count: 0, totalMs: 0, lastMs: 0 };
  let released = false;
  return {
    stats,
    detect(video, nowMs) {
      if (released) return null;
      const ts = Math.max(entry.lastTs + 1, Math.round(nowMs)); // timestamps must grow across every user of the instance
      entry.lastTs = ts;
      const t0 = performance.now();
      let result;
      try { result = landmarker.detectForVideo(video, ts); } catch { return null; }
      stats.lastMs = performance.now() - t0; stats.totalMs += stats.lastMs; stats.count += 1;
      const face = result?.faceLandmarks?.[0];
      const out = face ? { landmarks: face.map((p) => ({ x: p.x, y: p.y, z: p.z })), blendshapes: result.faceBlendshapes?.[0] || null } : { landmarks: null, blendshapes: null };
      entry.last = out; entry.lastAt = performance.now();
      return out;
    },
    /**
     * The newest reading any user of this instance made within `maxAgeMs`, or null. Lets a second consumer of the SAME camera
     * (the eye-contact coach next to the eye adjustment) reuse a reading instead of running the model again.
     */
    latest(maxAgeMs = 150) {
      if (released || !entry.last || performance.now() - entry.lastAt > maxAgeMs) return null;
      return entry.last;
    },
    release() {
      if (released) return;
      released = true;
      entry.users -= 1;
      if (entry.users <= 0 && shared === entry) {
        shared = null;
        try { landmarker.close?.(); } catch { /* already closed */ }
      }
    },
  };
}

/** For tests: how many users the shared instance has (0 when none exists). */
export const faceLandmarkerUsers = () => shared?.users || 0;
