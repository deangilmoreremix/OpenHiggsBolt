// src/lib/recorder/liveChain.js
//
// The microphone's live processing for a take, in ONE AudioContext: input gain (+ limiter) -> RNNoise noise removal -> voice leveler.
// Before VO-06 finished, each stage opened its own AudioContext and its own MediaStream hop, and every hop added about 16 to 20 ms of delay, so
// the sound ran 30 ms (noise removal alone) to about 97 ms (all three stages) behind the picture, which the recorder takes straight from the
// camera. One context has one input hop and one output hop whatever is switched on, and the delay of the chain can be told exactly
// (the noise stage's own delay is reported by the worklet), so the recorder can hold the picture back by that much (delayVideo.js).
//
// Existing parts only: Web Audio, AudioWorklet, the RNNoise worklet, the leveler worklet. Nothing is uploaded. Every stage keeps its way out:
// a stage that cannot start is left out (and the reason is returned); if the context itself cannot be made the original stream is returned.
import { attachGain, clampGain } from './gainStream.js';
import { denoiseSupport } from './audio.js';
import { RNNOISE_RATE } from './rnnoiseFraming.js';

/** How many of the context's render periods (baseLatency) the microphone-in plus recorder-out hops of a one-context chain add. */
export const HOPS_IN_PERIODS = 3.2;

/**
 * @param {MediaStream} stream  a stream whose first audio track is the microphone (it is not stopped by this)
 * @param {{ micGain?: number, reduceNoise?: boolean, reduceNoiseAmount?: number, voiceLeveler?: boolean }} settings
 * @param {object} [deps]  AudioCtx, Stream, NodeCtor, wasm, denoiseModule, levelModule, onError (all default to the browser's own)
 * @returns {Promise<{ stream: MediaStream, applied: string[], skipped: string[], denoiseReason: string, levelFailed: boolean, latencyMs: number, setGain?: Function, setAmount?: Function, stats?: Function, stop: () => void }>}
 *   `latencyMs` is how much later the processed sound runs than the microphone itself (0 when nothing was applied); `stop()` releases everything.
 */
export async function buildLiveChain(stream, settings = {}, deps = {}) {
  const {
    AudioCtx = globalThis.AudioContext || globalThis.webkitAudioContext,
    Stream = globalThis.MediaStream,
    NodeCtor = globalThis.AudioWorkletNode,
    wasm = globalThis.WebAssembly,
    onError = () => {},
  } = deps;
  const plain = { stream, applied: [], skipped: [], denoiseReason: '', levelFailed: false, latencyMs: 0, stop() {} };
  const track = stream?.getAudioTracks?.()[0];
  const gain = Math.abs(Number(settings.micGain ?? 1) - 1) >= 0.01 ? clampGain(settings.micGain) : 1;
  let wantNoise = !!settings.reduceNoise; let wantLevel = !!settings.voiceLeveler;
  if (!track || !AudioCtx || !Stream || (gain === 1 && !wantNoise && !wantLevel)) return plain;
  let denoiseReason = '';
  if (wantNoise) {
    const support = denoiseSupport({ AudioCtx, NodeCtor, wasm });
    if (!support.ok) { wantNoise = false; denoiseReason = support.reason; }
  }
  if (wantLevel && (!NodeCtor || !('audioWorklet' in (AudioCtx.prototype || {})))) wantLevel = false;
  const levelFailedEarly = !!settings.voiceLeveler && !wantLevel;
  if (gain === 1 && !wantNoise && !wantLevel) return { ...plain, denoiseReason, levelFailed: levelFailedEarly, skipped: [...(settings.reduceNoise ? [`noise removal (${denoiseReason})`] : []), ...(levelFailedEarly ? ['voice leveler'] : [])] };

  let ctx;
  const tidy = [];
  const release = () => { for (const f of tidy.splice(0).reverse()) { try { f(); } catch { /* gone */ } } try { ctx?.close?.()?.catch?.(() => {}); } catch { /* gone */ } };
  try {
    // 48 kHz when the noise stage is used (the browser then does the rate conversion); otherwise the device's own rate.
    try { ctx = new AudioCtx({ ...(wantNoise ? { sampleRate: RNNOISE_RATE } : {}), latencyHint: 'interactive' }); } catch { ctx = new AudioCtx(); }
    const source = ctx.createMediaStreamSource(new Stream([track]));
    tidy.push(() => source.disconnect());
    let cur = source; const applied = []; const skipped = [];
    let handle = {};
    if (gain !== 1) { const g = attachGain(ctx, cur, gain); cur = g.out; handle.setGain = g.setGain; tidy.push(() => g.dispose()); applied.push('input gain'); }
    let noise = null;
    if (wantNoise) {
      try {
        const { attachDenoise } = deps.denoiseModule || await import('./denoiseStream.js');
        noise = await attachDenoise(ctx, cur, { NodeCtor, amount: settings.reduceNoiseAmount ?? 1, onError });
        tidy.push(() => noise.dispose()); cur = noise.node; handle.setAmount = noise.setAmount; handle.stats = noise.stats;
      } catch (err) { denoiseReason = `the noise filter could not start: ${err?.message || err}`; skipped.push(`noise removal (${denoiseReason})`); }
    } else if (settings.reduceNoise) skipped.push(`noise removal (${denoiseReason})`);
    let level = null; let levelFailed = levelFailedEarly;
    if (wantLevel) {
      try {
        const { attachLevel } = deps.levelModule || await import('./levelStream.js');
        level = await attachLevel(ctx, cur, { NodeCtor });
        tidy.push(() => level.dispose()); cur = level.node;
      } catch { levelFailed = true; skipped.push('voice leveler'); }
    } else if (levelFailed) skipped.push('voice leveler');
    const dest = ctx.createMediaStreamDestination();
    cur.connect(dest); tidy.push(() => dest.disconnect?.());
    await ctx.resume?.();
    let latencySamples = 0;
    if (noise) {
      try { const info = await noise.ready; latencySamples = Number(info?.latencySamples) || 0; applied.push('noise removal'); } catch (err) {
        // The filter did not come up: build the chain again without it (one context, the other stages as asked).
        release();
        const again = await buildLiveChain(stream, { ...settings, reduceNoise: false }, deps);
        const reason = `the noise filter could not start: ${err?.message || err}`;
        return { ...again, denoiseReason: reason, skipped: [`noise removal (${reason})`, ...again.skipped] };
      }
    }
    if (level) applied.push('voice leveler');
    if (!applied.length) { release(); return { ...plain, skipped, denoiseReason, levelFailed }; }
    const processed = dest.stream.getAudioTracks()[0];
    if (!processed) throw new Error('no processed track');
    const out = new Stream([...(stream.getVideoTracks?.() || []), processed]);
    // Stopping the take stops the original microphone too (the recorder stops every sourceTrack and every track of the stream).
    out.sourceTracks = [...(stream.sourceTracks || []), track];
    out.stopMix = stream.stopMix; // a mixer behind this stream (computer sound + microphone) is still closed with the take
    // The chain's own delay: the noise stage (reported by the worklet) plus the context's input and output hops. The two hops (microphone into the
    // context, context out to the recorder) were MEASURED at about 3 render periods of the context (32 ms where baseLatency is 10 ms, Chromium; see
    // docs/video-outreach/evidence/vo-06-live-sync.md): an estimate for other devices, verified there by the clap/flash measurement only on this one.
    const hops = Number(ctx.baseLatency) > 0 ? HOPS_IN_PERIODS * Number(ctx.baseLatency) * 1000 : 0;
    const latencyMs = (latencySamples / ctx.sampleRate) * 1000 + hops;
    return {
      ...handle, stream: out, applied, skipped, denoiseReason, levelFailed, latencyMs,
      stop() { try { processed.stop(); } catch { /* gone */ } release(); },
    };
  } catch {
    release();
    return plain;
  }
}

/**
 * The chain for every source that has sound.
 * @param {{ prefix?:string, stream:MediaStream }[]} sources
 * @returns {Promise<{ sources: object[], stops: (() => void)[], applied: number, denoiseReason: string, levelFailed: boolean, latencyMs: number, chains: object[] }>}
 */
export async function buildLiveChains(sources, settings, deps) {
  const stops = []; const out = []; const chains = []; let applied = 0; let denoiseReason = ''; let levelFailed = false; let latencyMs = 0;
  for (const s of sources) {
    if (!s.stream?.getAudioTracks?.().length) { out.push(s); continue; }
    const r = await buildLiveChain(s.stream, settings, deps);
    denoiseReason = denoiseReason || r.denoiseReason; levelFailed = levelFailed || r.levelFailed;
    if (r.applied.length) { applied += 1; stops.push(r.stop); chains.push(r); latencyMs = Math.max(latencyMs, r.latencyMs); out.push({ ...s, stream: r.stream, audioLatencyMs: r.latencyMs }); } else out.push(s);
  }
  return { sources: out, stops, applied, denoiseReason, levelFailed, latencyMs, chains };
}
