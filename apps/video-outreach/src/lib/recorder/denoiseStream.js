// src/lib/recorder/denoiseStream.js
//
// "Reduce background noise": run a recording's microphone sound through RNNoise (an AudioWorklet, rnnoiseDenoise.worklet.js) before it is
// recorded. The module and its wasm are loaded only when this is called, i.e. only when the setting is on. It always has a way out: when the
// browser lacks AudioWorklet or WebAssembly, the module will not load, or RNNoise fails to start, the ORIGINAL stream is returned untouched
// together with a reason the recorder shows to the user, so the take is recorded on the plain microphone path. Sound is processed on this
// device and nothing is uploaded. This is machine-learning denoising; the voice leveler (voiceLeveler.js) is a separate gate/level/limit stage.
import workletUrl from './rnnoiseDenoise.worklet.js?worker&url';
import { denoiseSupport } from './audio.js';
import { RNNOISE_RATE } from './rnnoiseFraming.js';

const NAME = 'rnnoise-denoise';
const READY_MS = 4000;

/**
 * @param {MediaStream} stream
 * @returns {Promise<{ stream: MediaStream, denoised: boolean, reason?: string, sampleRate?: number, stats?: () => Promise<object>, stop: () => void }>}
 */
export async function denoiseStream(stream, {
  AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext,
  NodeCtor = globalThis.AudioWorkletNode,
  Stream = globalThis.MediaStream,
  wasm = globalThis.WebAssembly,
  moduleUrl = workletUrl,
  sampleRate = RNNOISE_RATE,
  readyMs = READY_MS,
  amount = 1,
  onError = () => {},
} = {}) {
  const fail = (reason) => ({ stream, denoised: false, reason, stop() {} });
  const track = stream?.getAudioTracks?.()[0];
  if (!track) return fail('there is no microphone sound to clean');
  const support = denoiseSupport({ AudioCtx, NodeCtor, wasm });
  if (!support.ok) return fail(support.reason);
  let ctx;
  try {
    // Ask for 48 kHz so the browser does the rate conversion; where it will not (or cannot), the worklet converts itself.
    try { ctx = new AudioCtx({ sampleRate, latencyHint: 'interactive' }); } catch { ctx = new AudioCtx(); }
    await ctx.audioWorklet.addModule(moduleUrl);
    const source = ctx.createMediaStreamSource(new Stream([track]));
    const node = new NodeCtor(ctx, NAME, { numberOfInputs: 1, numberOfOutputs: 1, outputChannelCount: [1], channelCount: 1, channelCountMode: 'explicit', processorOptions: { amount } });
    const waiting = new Map(); // pending stats() calls
    const ready = new Promise((resolve, reject) => {
      const timer = setTimeout(() => reject(new Error('the noise filter did not start in time')), readyMs);
      node.port.onmessage = (e) => {
        const m = e.data || {};
        if (m.type === 'ready') { clearTimeout(timer); resolve(m); }
        else if (m.type === 'error') { clearTimeout(timer); reject(new Error(m.message)); onError(m.message); }
        else if (m.type === 'stats') { waiting.get('stats')?.(m); waiting.delete('stats'); }
      };
      node.onprocessorerror = () => { clearTimeout(timer); const msg = 'the noise filter stopped'; reject(new Error(msg)); onError(msg); };
    });
    const dest = ctx.createMediaStreamDestination();
    source.connect(node); node.connect(dest);
    await ctx.resume?.();
    const info = await ready;
    const processed = dest.stream.getAudioTracks()[0];
    if (!processed) throw new Error('no processed track');
    const out = new Stream([...(stream.getVideoTracks?.() || []), processed]);
    // Stopping the take stops the original microphone too (the recorder stops every sourceTrack and every track of the stream).
    out.sourceTracks = [...(stream.sourceTracks || []), track];
    out.stopMix = stream.stopMix; // a mixer behind this stream (computer sound + microphone) is still closed with the take
    return {
      stream: out, denoised: true, sampleRate: info.sampleRate,
      setAmount(v) { try { node.port.postMessage({ type: 'amount', amount: v }); } catch { /* gone */ } },
      stats: () => new Promise((resolve) => { waiting.set('stats', resolve); node.port.postMessage({ type: 'stats' }); setTimeout(() => resolve({}), 1000); }),
      stop() {
        try { node.port.postMessage({ type: 'dispose' }); } catch { /* gone */ }
        try { source.disconnect(); node.disconnect(); } catch { /* gone */ }
        try { node.port.close(); } catch { /* gone */ }
        processed.stop();
        ctx.close?.().catch?.(() => {});
      },
    };
  } catch (err) {
    try { ctx?.close?.(); } catch { /* gone */ }
    return fail(`the noise filter could not start: ${err?.message || err}`);
  }
}

/**
 * Clean every source that has sound.
 * @param {{ prefix?:string, stream:MediaStream }[]} sources
 * @returns {Promise<{ sources: object[], stops: (() => void)[], denoised: number, reason: string, stats: (() => Promise<object>)[] }>}
 *   reason is non-empty when some source with sound could not be cleaned (it is recorded as it was)
 */
export async function denoiseSources(sources, deps) {
  const stops = []; const stats = []; let denoised = 0; let reason = '';
  const out = [];
  for (const s of sources) {
    if (!s.stream?.getAudioTracks?.().length) { out.push(s); continue; }
    const r = await denoiseStream(s.stream, deps);
    if (r.denoised) { denoised += 1; stops.push(r.stop); stats.push(r.stats); out.push({ ...s, stream: r.stream }); } else { reason = reason || r.reason || 'unknown reason'; out.push(s); }
  }
  return { sources: out, stops, denoised, reason, stats };
}
