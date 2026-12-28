// src/lib/recorder/gazeLive.js
//
// The browser side of eye-contact coaching (VO-08): reads the camera a few times a second and a recording a few frames a second
// with the app's ONE face engine (eyeLandmarker.js: MediaPipe Face Landmarker in VIDEO mode, shared and reference counted), and hands
// gazeCoach.js the face as `{ pts, blend }`. No second model, no server, nothing stored or sent. The model is fetched only when
// something here is started (the first `acquire`), which the callers do only after the person switched the feature on and agreed.
import { acquireFaceLandmarker } from './eyeLandmarker.js';

const round = (v, n = 100) => Math.round(v * n) / n;

/** Face Landmarker output → the face shape gazeCoach.js reads. null when no face was found. */
export function faceFromReading(reading) {
  const pts = reading?.landmarks;
  if (!Array.isArray(pts) || pts.length < 478) return null; // no iris points: never a guess
  const blend = {};
  const b = reading.blendshapes;
  for (const c of (Array.isArray(b) ? b : b?.categories) || []) { if (c?.categoryName) blend[c.categoryName] = c.score; }
  return { pts, blend };
}

/**
 * Read the camera preview about 8 times a second. Never awaits inside the recorder; stops itself when asked.
 * If the eye adjustment is on and read the same camera a moment ago, that reading is reused (one model run, not two).
 * @param {object} o
 * @param {HTMLVideoElement|(()=>HTMLVideoElement|null)} o.video
 * @param {(face:{pts:any[],blend:object}|null, now:number)=>void} o.onReading
 * @param {(err:Error)=>void} [o.onError]
 * @param {number} [o.everyMs]
 * @param {()=>Promise<any>} [o.acquire]  injectable for tests
 */
export function startGazeLoop({ video, onReading, onError, everyMs = 125, acquire = acquireFaceLandmarker, clock = () => performance.now(), schedule = (fn, ms) => setTimeout(fn, ms), cancel = (id) => clearTimeout(id) }) {
  let stopped = false; let timer = null; let handle = null; let busy = false;
  const next = () => { if (!stopped) timer = schedule(tick, everyMs); };
  async function tick() {
    timer = null;
    if (stopped) return;
    try {
      if (!handle) handle = await acquire();
      if (stopped) { handle?.release(); handle = null; return; }
      const el = typeof video === 'function' ? video() : video; // the preview element is replaced when the recorder redraws
      if (!busy && el && el.readyState >= 2 && el.videoWidth > 0) {
        busy = true;
        const now = clock();
        const r = handle.latest?.(everyMs) || handle.detect(el, now);
        busy = false;
        if (!stopped) onReading(faceFromReading(r), now);
      }
    } catch (err) {
      busy = false;
      if (!stopped) onError?.(err);
      return; // a model that fails to run is not retried every 125 ms
    }
    next();
  }
  next();
  return {
    stop() { stopped = true; if (timer != null) cancel(timer); timer = null; handle?.release(); handle = null; },
  };
}

/** Times (seconds) to read: even steps over the recording, the very start and end left out (often a hand on the button). Same as the other apps. */
export function scanTimes(duration, { fps = 6, maxFrames = 400 } = {}) {
  const d = Number(duration);
  if (!(d > 0)) return [];
  const from = Math.min(0.2, d * 0.05); const to = Math.max(from, d - Math.min(0.2, d * 0.05));
  const span = to - from;
  const n = Math.max(1, Math.min(maxFrames, Math.floor(span * fps) + 1));
  return Array.from({ length: n }, (_, i) => round(n === 1 ? from + span / 2 : from + (span * i) / (n - 1)));
}

const abortError = () => Object.assign(new Error('Stopped'), { name: 'AbortError' });

/** A hidden video that can be asked for the picture at a time. The element is released by `close()`. */
export function videoSeeker(url, { doc = globalThis.document } = {}) {
  const video = doc.createElement('video');
  video.muted = true; video.preload = 'auto'; video.playsInline = true; video.crossOrigin = 'anonymous';
  video.src = url;
  const ready = new Promise((resolve, reject) => {
    video.addEventListener('loadeddata', () => resolve(), { once: true });
    video.addEventListener('error', () => reject(new Error('This recording could not be read for the eye-contact check.')), { once: true });
  });
  ready.catch(() => {}); // a failure is reported to whoever asks for a picture; it is not also an unhandled rejection
  const seek = (t) => new Promise((resolve, reject) => {
    const done = () => { video.removeEventListener('seeked', done); video.removeEventListener('error', fail); resolve(); };
    const fail = () => { video.removeEventListener('seeked', done); video.removeEventListener('error', fail); reject(new Error('seek')); };
    video.addEventListener('seeked', done); video.addEventListener('error', fail);
    video.currentTime = Math.min(Math.max(0, t), Math.max(0, (video.duration || t) - 0.05));
  });
  return {
    async at(t) { await ready; await seek(t); return video.videoWidth ? video : null; },
    async duration() { await ready; return video.duration; },
    close() { try { video.removeAttribute('src'); video.load?.(); } catch { /* gone */ } },
  };
}

/**
 * Read a recording a few frames a second. Returns the frames in the shape `samplesFromFrames` takes: `{ t, faces:[{pts,blend}] }`.
 * Frames are read one at a time and released; nothing is kept but the landmarks.
 * @param {string} url
 * @param {object} [o]
 * @returns {Promise<{ frames:{t:number,faces:any[]}[], step:number, failed:number }>}
 */
export async function scanFaces(url, { duration, fps = 6, maxFrames = 400, onProgress, signal, acquire = acquireFaceLandmarker, seeker = videoSeeker } = {}) {
  const s = seeker(url);
  let handle = null;
  try {
    const dur = Number(duration) > 0 ? Number(duration) : await s.duration();
    const times = scanTimes(dur, { fps, maxFrames });
    if (!times.length) throw new Error('This recording has no length to check.');
    handle = await acquire();
    const frames = []; let failed = 0;
    for (let i = 0; i < times.length; i += 1) {
      if (signal?.aborted) throw abortError();
      let face = null;
      try {
        const el = await s.at(times[i]);
        if (!el) failed += 1;
        else face = faceFromReading(handle.detect(el, 1000 + i * 1000));
      } catch (err) { if (err?.name === 'AbortError') throw err; failed += 1; } // one unreadable frame is one frame, not the whole check
      frames.push({ t: times[i], faces: face ? [face] : [] });
      onProgress?.({ done: i + 1, total: times.length, message: `Checking your video… ${i + 1} of ${times.length} frames` });
      if (i % 6 === 5) await new Promise((r) => setTimeout(r, 0)); // let the page breathe
    }
    const step = times.length > 1 ? round((times[times.length - 1] - times[0]) / (times.length - 1)) : 0;
    return { frames, step, failed };
  } finally { handle?.release(); s.close(); }
}

// ---- Consent to download the face model (the same key and wording as the other apps) ----
const CONSENT_KEY = 'outreach-vision-consent:face';
export const hasFaceConsent = (storage = globalThis.localStorage) => { try { return storage?.getItem(CONSENT_KEY) === '1'; } catch { return false; } };
export const rememberFaceConsent = (storage = globalThis.localStorage) => { try { storage?.setItem(CONSENT_KEY, '1'); } catch { /* private window: asked again next time */ } };
