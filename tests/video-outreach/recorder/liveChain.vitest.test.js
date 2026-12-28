// @vitest-environment jsdom
// VO-06: the live microphone chain (gain -> noise removal -> leveler) runs in ONE AudioContext, reports its own delay, and the picture is held back by that delay.
import { describe, it, expect, vi } from 'vitest';
import { buildLiveChain, buildLiveChains } from '@vo/lib/recorder/liveChain.js';
import { delayVideoTrack, delayStreamVideo, canDelayVideo } from '@vo/lib/recorder/delayVideo.js';

class Stream { constructor(tracks = []) { this.t = tracks; this.sourceTracks = undefined; } getAudioTracks() { return this.t.filter((x) => x.kind === 'audio'); } getVideoTracks() { return this.t.filter((x) => x.kind === 'video'); } getTracks() { return this.t; } }
const track = (kind = 'audio') => ({ kind, stop: vi.fn() });
function world({ baseLatency = 0.01, sampleRate = 48000 } = {}) {
  const made = [];
  class Ctx {
    constructor(o = {}) { this.o = o; this.sampleRate = o.sampleRate || sampleRate; this.baseLatency = baseLatency; this.closed = false; this.nodes = []; made.push(this); }
    node(name, extra = {}) { const n = { name, connect: vi.fn(), disconnect: vi.fn(), ...extra }; this.nodes.push(n); return n; }
    createMediaStreamSource() { return this.node('source'); }
    createGain() { return this.node('gain', { gain: { value: 1 } }); }
    createDynamicsCompressor() { const n = this.node('limiter'); for (const k of ['threshold', 'knee', 'ratio', 'attack', 'release']) n[k] = { value: 0 }; return n; }
    createMediaStreamDestination() { return this.node('dest', { stream: new Stream([track()]) }); }
    resume() { return Promise.resolve(); }
    close() { this.closed = true; return Promise.resolve(); }
  }
  Ctx.prototype.audioWorklet = {};
  return { Ctx, made };
}
const noiseModule = (latencySamples = 1439, fail = '') => ({
  attachDenoise: vi.fn(async (ctx, input) => { const node = ctx.node('rnnoise'); input.connect(node); return { node, ready: fail ? Promise.reject(new Error(fail)) : Promise.resolve({ sampleRate: ctx.sampleRate, latencySamples }), setAmount() {}, stats: async () => ({}), dispose: vi.fn() }; }),
});
const levelModule = (fail = false) => ({ attachLevel: vi.fn(async (ctx, input) => { if (fail) throw new Error('no worklet'); const node = ctx.node('leveler'); input.connect(node); return { node, dispose: vi.fn() }; }) });
const mic = () => new Stream([track('video'), track('audio')]);
const deps = (w, extra = {}) => ({ AudioCtx: w.Ctx, Stream, NodeCtor: class {}, wasm: { instantiate() {} }, ...extra });

describe('one AudioContext for the whole live chain', () => {
  it('gain + noise removal + leveler open exactly ONE context (they used to open three)', async () => {
    const w = world();
    const r = await buildLiveChain(mic(), { micGain: 2, reduceNoise: true, voiceLeveler: true }, deps(w, { denoiseModule: noiseModule(), levelModule: levelModule() }));
    expect(w.made).toHaveLength(1);
    expect(r.applied).toEqual(['input gain', 'noise removal', 'voice leveler']);
    expect(w.made[0].o.sampleRate).toBe(48000); // RNNoise's own rate, so the browser does the conversion
    // the graph is source -> gain -> limiter -> rnnoise -> leveler -> destination
    const names = w.made[0].nodes.map((n) => n.name);
    expect(names).toEqual(expect.arrayContaining(['source', 'gain', 'limiter', 'rnnoise', 'leveler', 'dest']));
  });
  it('the chain reports its delay: the noise stage plus the context hops (3.2 x baseLatency)', async () => {
    const w = world({ baseLatency: 0.01 });
    const r = await buildLiveChain(mic(), { reduceNoise: true }, deps(w, { denoiseModule: noiseModule(1439) }));
    expect(r.latencyMs).toBeCloseTo((1439 / 48000) * 1000 + 32, 3);
    const g = await buildLiveChain(mic(), { micGain: 2 }, deps(world()));
    expect(g.latencyMs).toBeCloseTo(32, 3);
  });
  it('is a pass-through (no context at all) when nothing is switched on', async () => {
    const w = world(); const s = mic();
    const r = await buildLiveChain(s, {}, deps(w));
    expect(r.stream).toBe(s); expect(w.made).toHaveLength(0); expect(r.latencyMs).toBe(0);
  });
  it('keeps the picture track and the original microphone (stopped with the take), and stop() closes the context', async () => {
    const w = world(); const s = mic();
    const r = await buildLiveChain(s, { voiceLeveler: true }, deps(w, { levelModule: levelModule() }));
    expect(r.stream.getVideoTracks()).toEqual(s.getVideoTracks());
    expect(r.stream.sourceTracks).toContain(s.getAudioTracks()[0]);
    r.stop(); expect(w.made[0].closed).toBe(true);
  });
  it('a noise filter that will not start is rebuilt WITHOUT it (still one context, the other stages stay)', async () => {
    const w = world();
    const r = await buildLiveChain(mic(), { micGain: 2, reduceNoise: true }, deps(w, { denoiseModule: noiseModule(0, 'wasm failed') }));
    expect(r.applied).toEqual(['input gain']);
    expect(r.denoiseReason).toMatch(/wasm failed/);
    expect(w.made.filter((c) => !c.closed)).toHaveLength(1); // the failed attempt's context was closed
  });
  it('a module that cannot load leaves that stage out and says why; a leveler failure is reported', async () => {
    const w = world();
    const bad = { attachDenoise: async () => { throw new Error('blocked'); } };
    const r = await buildLiveChain(mic(), { reduceNoise: true, voiceLeveler: true }, deps(w, { denoiseModule: bad, levelModule: levelModule(true) }));
    expect(r.applied).toEqual([]); expect(r.denoiseReason).toMatch(/blocked/); expect(r.levelFailed).toBe(true);
    expect(w.made.every((c) => c.closed)).toBe(true);
  });
  it('without AudioWorklet or WebAssembly the noise stage is skipped with the browser reason and gain still works', async () => {
    const w = world();
    const r = await buildLiveChain(mic(), { micGain: 2, reduceNoise: true }, deps(w, { wasm: null, denoiseModule: noiseModule() }));
    expect(r.applied).toEqual(['input gain']); expect(r.denoiseReason).toMatch(/WebAssembly/);
  });
  it('buildLiveChains: a source with no sound is left alone and each chained source records its audio delay', async () => {
    const w = world(); const silent = new Stream([track('video')]);
    const r = await buildLiveChains([{ prefix: 'webcam', stream: mic() }, { prefix: 'display', stream: silent }], { micGain: 2 }, deps(w));
    expect(r.applied).toBe(1); expect(r.sources[1].stream).toBe(silent); expect(r.sources[0].audioLatencyMs).toBeCloseTo(32, 3); expect(r.latencyMs).toBeCloseTo(32, 3);
  });
});

describe('holding the picture back by the chain delay', () => {
  const frameFeed = () => {
    const frames = []; let push = () => {}; let ended = false;
    const readable = { getReader: () => ({ read: () => (frames.length ? Promise.resolve({ value: frames.shift(), done: false }) : ended ? Promise.resolve({ done: true }) : new Promise((res) => { push = () => res({ value: frames.shift(), done: false }); })), cancel: vi.fn() }) };
    return { readable, send: (f) => { frames.push(f); push(); }, end: () => { ended = true; } };
  };
  it('reports whether this browser can (insertable streams)', () => {
    expect(canDelayVideo({ Processor: class {}, Generator: class {} })).toBe(true);
    expect(canDelayVideo({})).toBe(false);
  });
  it('returns the original track unchanged when it cannot, when the delay is 0, or for an audio track', () => {
    const v = track('video');
    expect(delayVideoTrack(v, 40, {})).toMatchObject({ track: v, delayed: false });
    expect(delayVideoTrack(v, 0, { Processor: class {}, Generator: class {} })).toMatchObject({ track: v, delayed: false });
    expect(delayVideoTrack(track('audio'), 40, { Processor: class {}, Generator: class {} }).delayed).toBe(false);
  });
  it('holds each frame for the delay, in order, and closes frames still waiting on stop()', async () => {
    vi.useFakeTimers();
    try {
      const feed = frameFeed(); const written = []; let clock = 0;
      class Processor { constructor() { this.readable = feed.readable; } }
      class Generator { constructor() { this.writable = { getWriter: () => ({ write: async (f) => { written.push([f.id, clock]); }, close: vi.fn() }) }; this.stop = vi.fn(); } }
      const d = delayVideoTrack(track('video'), 40, { Processor, Generator, now: () => clock, later: (f, t) => setTimeout(() => { clock += t; f(); }, t) });
      expect(d.delayed).toBe(true);
      const f1 = { id: 1, close: vi.fn() }; const f2 = { id: 2, close: vi.fn() };
      feed.send(f1); await Promise.resolve(); await Promise.resolve();
      await vi.advanceTimersByTimeAsync(40);
      expect(written).toEqual([[1, 40]]);
      feed.send(f2); await Promise.resolve(); await Promise.resolve();
      d.stop(); expect(f2.close).toHaveBeenCalled(); // never written, so it is released
    } finally { vi.useRealTimers(); }
  });
  it('delayStreamVideo keeps the microphone track and what must be stopped with the take', () => {
    const cam = track('video'); const m = track('audio'); const s = new Stream([cam, m]); s.sourceTracks = [track('audio')]; s.stopMix = () => {};
    class Generator { constructor() { this.kind = 'video'; this.stop = vi.fn(); this.writable = { getWriter: () => ({ write: async () => {}, close() {} }) }; } }
    class Processor { constructor() { this.readable = { getReader: () => ({ read: () => new Promise(() => {}), cancel() {} }) }; } }
    const r = delayStreamVideo(s, 50, { Stream, Processor, Generator });
    expect(r.delayed).toBe(true); expect(r.stream.getAudioTracks()).toEqual([m]); expect(r.stream.getVideoTracks()[0]).not.toBe(cam);
    expect(r.stream.sourceTracks).toContain(cam); expect(r.stream.stopMix).toBe(s.stopMix);
    expect(delayStreamVideo(new Stream([m]), 50, { Stream, Processor, Generator }).delayed).toBe(false); // no picture, nothing to hold back
  });
});
