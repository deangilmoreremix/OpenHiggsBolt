// src/lib/recorder/mouthScan.js (VO-09 gap C)
//
// The browser side of the greeting-vs-mouth check: reads ONLY the opening of the recording (the window the greeting would play over,
// about 10 frames a second, a few seconds) with the app's one shared Face Landmarker (eyeLandmarker.js, reference counted), and decodes
// the greeting audio on this device. Frames are read one at a time; nothing is kept but the blendshape scores. Nothing is uploaded.
import { acquireFaceLandmarker } from './eyeLandmarker.js';
import { faceFromReading, videoSeeker } from './gazeLive.js';
import { mouthFromFace, windowTimes, WINDOW_FPS, speechEnvelope } from '../outreach/mouthCheck.js';

const abortError = () => Object.assign(new Error('Stopped'), { name: 'AbortError' });

/** Give the page a turn between frames: scheduler.yield() where the browser has it (keeps priority), else a macrotask. */
export const yieldToMain = () => (typeof globalThis.scheduler?.yield === 'function' ? globalThis.scheduler.yield() : new Promise((r) => setTimeout(r, 0)));

/** Runs on the MAIN thread (the app's face model is shared with the live check): the page is given a turn after every frame, and `signal` stops it at the next frame; the model and the hidden video are released in `finally`. @returns {Promise<{ frames:{t:number, mouth:object|null}[], failed:number }>} */
export async function scanMouthWindow(url, { seconds, fps = WINDOW_FPS, onProgress, signal, acquire = acquireFaceLandmarker, seeker = videoSeeker } = {}) {
  const times = windowTimes(seconds, fps);
  if (!times.length) throw new Error('There is no opening to check.');
  const s = seeker(url);
  let handle = null;
  try {
    handle = await acquire();
    const frames = []; let failed = 0;
    for (let i = 0; i < times.length; i += 1) {
      if (signal?.aborted) throw abortError();
      let mouth = null;
      try {
        const el = await s.at(times[i]);
        if (!el) failed += 1; else mouth = mouthFromFace(faceFromReading(handle.detect(el, 1000 + i * 1000)));
      } catch (err) { if (err?.name === 'AbortError') throw err; failed += 1; }
      frames.push({ t: times[i], mouth });
      onProgress?.({ done: i + 1, total: times.length, message: `Checking the opening… ${i + 1} of ${times.length} frames` });
      await yieldToMain(); // one face read can block the main thread for tens of ms: never two in a row without letting the page paint and handle clicks
      if (signal?.aborted) throw abortError();
    }
    return { frames, failed };
  } finally { handle?.release(); s.close(); }
}

/** Decode a greeting's audio on this device → its loudness envelope and length. `decode` is injectable for tests. */
export async function greetingEnvelope(url, { fetchImpl = globalThis.fetch, decode, signal } = {}) {
  if (signal?.aborted) throw abortError();
  const res = await fetchImpl(url, signal ? { signal } : undefined);
  if (!res.ok) throw new Error(`Could not load the greeting (HTTP ${res.status}).`);
  const buf = await res.arrayBuffer();
  let audio;
  if (decode) audio = await decode(buf);
  else {
    const Ctx = globalThis.OfflineAudioContext || globalThis.webkitOfflineAudioContext;
    if (!Ctx) throw new Error('This browser cannot read the greeting audio.');
    audio = await new Ctx(1, 1, 24000).decodeAudioData(buf);
  }
  const ch = audio.getChannelData(0);
  const { env, hopSec } = speechEnvelope(ch, audio.sampleRate);
  return { env, hopSec, duration: audio.duration ?? ch.length / audio.sampleRate };
}
