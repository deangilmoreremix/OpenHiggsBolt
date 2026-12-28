/**
 * Free multilingual text-to-speech on the user's device: Supertonic 3 (31 languages) via onnxruntime-web, in its own worker.
 *
 * Files are fetched from the PINNED revision, checked against their known size and SHA-256, and kept in Cache Storage, so a changed or
 * truncated file is refused instead of run. Nothing is sent anywhere except the one-time download from huggingface.co.
 *
 * in:  { id, task: 'speak', input: { text, voice, language, speed } } | { id, task: 'preload' }
 * out: { id, type: 'progress', progress } | { id, type: 'done', result: { wav: Blob, duration } } | { id, type: 'error', message }
 */
import * as ort from 'onnxruntime-web';
import { createSupertonic, SUPERTONIC_BASE, SUPERTONIC_FILES, SUPERTONIC_LANGS, SUPERTONIC_VOICES, SUPERTONIC_SHA256 } from './supertonicCore.js';
import { encodeWav } from '../runtime/wav';

// the app's own onnxruntime-web files; absolute URLs from the page origin (a relative path cannot be resolved from a blob-started worker)
const ortMjs = new URL('../../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', import.meta.url);
const ortWasm = new URL('../../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', import.meta.url);
const absolute = (u) => new URL(u.href ?? String(u), self.location.origin).href;
ort.env.wasm.wasmPaths = { mjs: absolute(ortMjs), wasm: absolute(ortWasm) };
ort.env.wasm.numThreads = globalThis.crossOriginIsolated ? Math.min(4, globalThis.navigator?.hardwareConcurrency || 1) : 1;

const CACHE = 'supertonic3-' + SUPERTONIC_BASE.split('/').pop().slice(0, 12);
let ready = null;
const voices = new Map();

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

/** Fetch one file with progress, verify size (+ SHA-256 when known), cache it. Returns an ArrayBuffer. */
async function fetchPinned(path, bytes, sha, onBytes) {
  const cache = await caches.open(CACHE);
  const url = `${SUPERTONIC_BASE}/${path}`;
  const hit = await cache.match(url);
  if (hit) { const b = await hit.arrayBuffer(); onBytes(b.byteLength); return b; }
  const res = await fetch(url);
  if (!res.ok || !res.body) throw new Error(`Download failed for ${path} (HTTP ${res.status}).`);
  // The size is pinned, so write straight into one buffer of that size (collecting parts would hold the 256 MB file twice).
  // A file of unknown size (the small JSON files) is collected in parts.
  const reader = res.body.getReader();
  let out; let got = 0;
  if (bytes) {
    out = new Uint8Array(bytes);
    for (;;) { const { done, value } = await reader.read(); if (done) break; if (got + value.length > bytes) { got += value.length; await reader.cancel().catch(() => {}); break; } out.set(value, got); got += value.length; onBytes(value.length); }
  } else {
    const parts = [];
    for (;;) { const { done, value } = await reader.read(); if (done) break; parts.push(value); got += value.length; onBytes(value.length); }
    out = new Uint8Array(got); let o = 0; for (const p of parts) { out.set(p, o); o += p.length; }
  }
  if (bytes && got !== bytes) throw new Error(`${path} has the wrong size (${got} bytes, expected ${bytes}). Try the download again.`);
  if (sha) { const h = hex(await globalThis.crypto.subtle.digest('SHA-256', out)); if (h !== sha) throw new Error(`${path} failed its integrity check. It was not used.`); }
  await cache.put(url, new Response(out, { headers: { 'content-type': 'application/octet-stream' } }));
  return out.buffer;
}

function load(id) {
  if (ready) return ready;
  ready = (async () => {
    const total = SUPERTONIC_FILES.reduce((a, f) => a + f.bytes, 0);
    let loaded = 0;
    const tick = (n) => { loaded += n; self.postMessage({ id, type: 'progress', stage: 'download', model: 'supertonic', progress: Math.min(1, loaded / total) }); };
    const sessions = {};
    for (const f of SUPERTONIC_FILES) {
      const buf = await fetchPinned(f.path, f.bytes, SUPERTONIC_SHA256[f.key], tick);
      sessions[f.key] = await ort.InferenceSession.create(new Uint8Array(buf), { executionProviders: ['wasm'], graphOptimizationLevel: 'all' });
    }
    const json = async (p) => JSON.parse(new TextDecoder().decode(await fetchPinned(p, 0, null, () => {})));
    const [cfg, indexer] = await Promise.all([json('onnx/tts.json'), json('onnx/unicode_indexer.json')]);
    return createSupertonic(ort, sessions, cfg, indexer);
  })();
  ready.catch(() => { ready = null; });
  return ready;
}

async function voiceStyle(name) {
  if (!voices.has(name)) voices.set(name, JSON.parse(new TextDecoder().decode(await fetchPinned(`voice_styles/${name}.json`, 0, null, () => {}))));
  return voices.get(name);
}

self.onmessage = async ({ data }) => {
  const { id, task, input = {} } = data || {};
  if (!id) return;
  try {
    const tts = await load(id);
    if (task === 'preload') { self.postMessage({ id, type: 'done', result: { key: 'supertonic' } }); return; }
    if (task !== 'speak') throw new Error(`Unknown task: ${task}`);
    const text = String(input.text || '').trim();
    if (!text) throw new Error('Nothing to say');
    // the registry has already refused a voice or language that is not offered; this is only a guard, it never swaps one for another
    if (!SUPERTONIC_LANGS.includes(input.language)) throw new Error(`Supertonic does not offer the language "${input.language}".`);
    if (!SUPERTONIC_VOICES.includes(input.voice)) throw new Error(`"${input.voice}" is not a Supertonic voice.`);
    const { samples, sampleRate } = await tts.synthesize(text, { voice: await voiceStyle(input.voice), lang: input.language, speed: Number(input.speed) || 1 });
    self.postMessage({ id, type: 'done', result: { wav: encodeWav(samples, sampleRate), duration: samples.length / sampleRate } });
  } catch (err) {
    self.postMessage({ id, type: 'error', message: String(err?.message || err) });
  }
};
