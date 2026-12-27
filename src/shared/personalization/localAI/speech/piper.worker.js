/**
 * Free text-to-speech on the user's device with Piper voices (MIT) through a vendored copy of @diffusionstudio/vits-web, in its own worker.
 * 124 voices in 34 languages; each voice is a one-time download (about 15-110 MB) kept in the browser's private file system.
 * The espeak phonemiser wasm comes from jsdelivr (pinned by the package); onnxruntime-web is the app's own copy.
 *
 * in:  { id, task: 'speak', input: { text, voice, speed } } | { id, task: 'stored' } | { id, task: 'remove', input: { voice } }
 * out: { id, type: 'progress', progress } | { id, type: 'done', result } | { id, type: 'error', message }
 */
import * as tts from './vendor/piper/vits-web.js';

// the app's own onnxruntime-web files (the vendored runtime would otherwise fetch another version from a CDN)
const ortMjs = new URL('../../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', import.meta.url);
const ortWasm = new URL('../../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', import.meta.url);
// the bundler may hand back a path without a host, and a Worker started from a blob cannot resolve a relative path against its own address: use the page's origin
const absolute = (u) => new URL(u.href ?? String(u), self.location.origin).href;
globalThis.__ortPaths = { mjs: absolute(ortMjs), wasm: absolute(ortWasm) };

self.addEventListener('message', async ({ data }) => {
  const { id, task, input } = data || {};
  try {
    if (task === 'stored') { self.postMessage({ id, type: 'done', result: await tts.stored() }); return; }
    if (task === 'remove') { await tts.remove(input.voice); self.postMessage({ id, type: 'done', result: true }); return; }
    if (task !== 'speak') throw new Error(`Unknown task: ${task}`);
    const wav = await tts.predict({ text: String(input.text || ''), voiceId: input.voice, speed: Number(input.speed) || 1 }, (p) => {
      if (p?.total) self.postMessage({ id, type: 'progress', stage: 'download', model: input.voice, progress: Math.min(1, p.loaded / p.total) });
    });
    self.postMessage({ id, type: 'done', result: { wav } });
  } catch (err) {
    self.postMessage({ id, type: 'error', message: err?.message || 'Piper failed' });
  }
});
