// The AudioWorklet processor for "Reduce background noise" (RNNoise, https://gitlab.xiph.org/xiph/rnnoise, BSD-3-Clause, compiled to
// WebAssembly by @jitsi/rnnoise-wasm, Apache-2.0; see THIRD_PARTY_NOTICES.md). Loaded through Vite (?worker&url, see denoiseStream.js) so the
// wasm, which the sync build carries inline as base64, is bundled into this file and only fetched when the setting is turned on.
// Framing and rate conversion live in rnnoiseFraming.js.
import createRNNWasmModuleSync from '@jitsi/rnnoise-wasm/dist/rnnoise-sync.js';
import { DenoiseEngine, RNNOISE_FRAME } from './rnnoiseFraming.js';

export const DENOISE_PROCESSOR = 'rnnoise-denoise';
export const clampAmount = (v, fallback = 1) => { const n = Number(v); return Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback; };
const PCM_SCALE = 32768; // RNNoise works on 16-bit-range floats

// The jitsi build answers 959 samples (two frames less one) after the sound went in, on top of the engine's own one-frame queue. Measured in
// tests/video-outreach/recorder/denoiseLatency.vitest.test.js (the xiph build used after recording answers 479). The strength blend delays the
// ORIGINAL sound by the stage's whole delay; before this was counted it was delayed by the queue alone (10 ms of 30), so any strength
// below 100% mixed the voice with a copy of itself 20 ms apart: a hollow, phasey sound and about 3 dB less speech.
export const WASM_LAG_SAMPLES_48K = 959;
/** The whole delay of the stage in samples of a context running at `sampleRate`, given the engine's own queue delay. */
export const stageLatency = (engineLatencySamples, sampleRate = 48000) => engineLatencySamples + Math.round((WASM_LAG_SAMPLES_48K * sampleRate) / 48000);

/** A FrameDenoiser (rnnoiseFraming.js) over one RNNoise state in wasm memory. */
export function createRnnoiseDenoiser(createModule = createRNNWasmModuleSync) {
  const mod = createModule();
  const bytes = RNNOISE_FRAME * 4;
  const inPtr = mod._malloc(bytes); const outPtr = mod._malloc(bytes);
  const state = mod._rnnoise_create(0);
  if (!inPtr || !outPtr || !state) throw new Error('RNNoise could not allocate its working memory');
  const out = new Float32Array(RNNOISE_FRAME);
  return {
    processFrame(frame) {
      const heap = mod.HEAPF32; // re-read each time: wasm memory can be replaced if it grows
      const i = inPtr >> 2; const o = outPtr >> 2;
      for (let k = 0; k < RNNOISE_FRAME; k += 1) heap[i + k] = frame[k] * PCM_SCALE;
      mod._rnnoise_process_frame(state, outPtr, inPtr);
      for (let k = 0; k < RNNOISE_FRAME; k += 1) out[k] = heap[o + k] / PCM_SCALE;
      return out;
    },
    dispose() { mod._rnnoise_destroy(state); mod._free(inPtr); mod._free(outPtr); },
  };
}

// AudioWorkletGlobalScope globals (absent when this file is imported by a test)
const Base = globalThis.AudioWorkletProcessor;
const register = globalThis.registerProcessor;

if (Base && register) {
  class RnnoiseDenoiseProcessor extends Base {
    constructor(options) {
      super();
      this.amount = clampAmount(options?.processorOptions?.amount, 1); // 0..1: how much cleaned sound is used (the rest is the original, delayed to line up)
      this.dryRing = null; this.dryAt = 0;
      this.disposed = false; // set by the page when the take ends
      this.alive = true;     // false after a failure: the sound is then passed through untouched, never silenced
      try {
        this.denoiser = createRnnoiseDenoiser();
        this.engine = new DenoiseEngine({ sampleRate: globalThis.sampleRate || 48000, denoiser: this.denoiser });
        this.latencySamples = stageLatency(this.engine.latencySamples, globalThis.sampleRate || 48000);
        this.dryRing = new Float32Array(Math.max(1, this.latencySamples));
        this.port.postMessage({ type: 'ready', sampleRate: globalThis.sampleRate, latencySamples: this.latencySamples });
      } catch (err) {
        this.alive = false;
        this.port.postMessage({ type: 'error', message: String(err?.message || err) });
      }
      this.port.onmessage = (e) => {
        if (e.data?.type === 'dispose') { this.disposed = true; this.alive = false; try { this.denoiser?.dispose(); } catch { /* already gone */ } this.denoiser = null; }
        if (e.data?.type === 'amount') this.amount = clampAmount(e.data.amount, this.amount);
        if (e.data?.type === 'stats') this.port.postMessage({ type: 'stats', underruns: this.engine?.underruns, frames: this.engine?.framesProcessed });
      };
    }
    process(inputs, outputs) {
      const i = inputs[0]?.[0]; const o = outputs[0]?.[0];
      if (this.disposed) return false;
      if (!o) return true;
      if (!this.alive || !this.engine) { if (i) o.set(i); return true; } // never silence the take: pass the sound through
      if (!i) { o.fill(0); return true; }
      try {
        this.engine.process(i, o);
        const ring = this.dryRing; const a = this.amount;
        for (let k = 0; k < o.length; k += 1) { // blend with the original, delayed by the stage's own latency so the two line up
          const dry = ring[this.dryAt]; ring[this.dryAt] = i[k]; this.dryAt = (this.dryAt + 1) % ring.length;
          if (a < 1) o[k] = dry * (1 - a) + o[k] * a;
        }
      } catch (err) {
        this.alive = false; o.set(i);
        this.port.postMessage({ type: 'error', message: String(err?.message || err) });
      }
      return true;
    }
  }
  register(DENOISE_PROCESSOR, RnnoiseDenoiseProcessor);
}
