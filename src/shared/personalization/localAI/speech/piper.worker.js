/**
 * Free text-to-speech on the user's device with Piper voices (MIT) through a vendored copy of @diffusionstudio/vits-web, in its own worker.
 * 124 voices in 34 languages; each voice is a one-time download (about 15-110 MB) kept in the browser's private file system.
 * The espeak phonemiser runtime (piper_phonemize.wasm/.data, @diffusionstudio/piper-wasm 1.0.0, the version vits-web pins) is the app's own copy under
 * vendor/piper/runtime; onnxruntime-web is the app's own copy too. No runtime file is requested from a CDN unless the app's own copy cannot be fetched.
 *
 * in:  { id, task: 'speak', input: { text, voice, speed } } | { id, task: 'stored' } | { id, task: 'remove', input: { voice } }
 * out: { id, type: 'progress', progress } | { id, type: 'done', result } | { id, type: 'error', message }
 */
import * as tts from './vendor/piper/vits-web.js';
import { withStallTimeout } from './stallWatchdog.js';

// a synthesis or voice download that shows no progress for this long fails with a message instead of hanging; progress resets the clock
const STALL_MS = 180_000;

// the app's own onnxruntime-web files (the vendored runtime would otherwise fetch another version from a CDN)
const ortMjs = new URL('../../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', import.meta.url);
const ortWasm = new URL('../../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', import.meta.url);
// the bundler may hand back a path without a host, and a Worker started from a blob cannot resolve a relative path against its own address: use the page's origin
const absolute = (u) => new URL(u.href ?? String(u), self.location.origin).href;
globalThis.__ortPaths = { mjs: absolute(ortMjs), wasm: absolute(ortWasm) };
// the phonemiser's own files (same origin as the app: no CORS, no third-party challenge page; the browser cache and OPFS keep them)
const phonemizeWasm = new URL('./vendor/piper/runtime/piper_phonemize.wasm', import.meta.url);
const phonemizeData = new URL('./vendor/piper/runtime/piper_phonemize.data', import.meta.url);
globalThis.__piperRuntime = { wasm: absolute(phonemizeWasm), data: absolute(phonemizeData) };

self.addEventListener('message', async ({ data }) => {
  const { id, task, input } = data || {};
  try {
    if (task === 'stored') { self.postMessage({ id, type: 'done', result: await tts.stored() }); return; }
    if (task === 'remove') { await tts.remove(input.voice); self.postMessage({ id, type: 'done', result: true }); return; }
    if (task !== 'speak') throw new Error(`Unknown task: ${task}`);
    const wav = await withStallTimeout((touch) => tts.predict({ text: String(input.text || ''), voiceId: input.voice, speed: Number(input.speed) || 1 }, (p) => {
      touch();
      if (p?.total) self.postMessage({ id, type: 'progress', stage: 'download', model: input.voice, progress: Math.min(1, p.loaded / p.total) });
    }), { ms: STALL_MS, message: 'Piper stopped responding (no progress for 3 minutes). Check your connection and try again; a downloaded voice is kept.' });
    self.postMessage({ id, type: 'done', result: { wav } });
  } catch (err) {
    self.postMessage({ id, type: 'error', message: err?.message || 'Piper failed' });
  }
});
