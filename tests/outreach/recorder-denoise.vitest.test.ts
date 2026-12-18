import { describe, expect, it, vi } from 'vitest'
import { existsSync } from 'node:fs'

// "Reduce background noise" (RNNoise): framing, sample-rate conversion, settings, capability detection and the fall-back path.
// The worklet file and denoiseStream.js pull in Vite-only imports (?worker&url, the wasm package), so they are stood in or skipped here;
// the browser behaviour is covered by scripts/e2e-outreach/recorder.cjs.
vi.mock('../../apps/video-outreach/src/lib/recorder/rnnoiseDenoise.worklet.js?worker&url', () => ({ default: '/worklet.js' }))

const rec = '../../apps/video-outreach/src/lib/recorder'
const fr = await import(`${rec}/rnnoiseFraming.js`)
const audio = await import(`${rec}/audio.js`)

const sine = (rate: number, hz: number, n: number, amp = 0.5, from = 0) => Float32Array.from({ length: n }, (_, i) => amp * Math.sin((2 * Math.PI * hz * (i + from)) / rate))
const rmsOf = (a: ArrayLike<number>, from = 0, to = a.length) => { let s = 0; for (let i = from; i < to; i++) s += a[i] * a[i]; return Math.sqrt(s / Math.max(1, to - from)) }
/** run a whole signal through an engine in 128-sample worklet blocks */
function run(rate: number, x: Float32Array, denoiser: { processFrame(f: Float32Array): Float32Array }, block = 128) {
  const eng = new fr.DenoiseEngine({ sampleRate: rate, denoiser })
  const out = new Float32Array(x.length)
  for (let i = 0; i + block <= x.length; i += block) eng.process(x.subarray(i, i + block), out.subarray(i, i + block))
  return { out, eng }
}
const identity = () => { const frames: number[] = []; return { frames, processFrame: (f: Float32Array) => { frames.push(f.length); return Float32Array.from(f) } } }

describe('SampleQueue', () => {
  it('is first in, first out across the end of its buffer', () => {
    const q = new fr.SampleQueue(8); const out = new Float32Array(5)
    q.push(Float32Array.from([1, 2, 3, 4, 5, 6])); q.pull(out, 5); expect([...out]).toEqual([1, 2, 3, 4, 5])
    q.push(Float32Array.from([7, 8, 9, 10, 11, 12, 13])); expect(q.length).toBe(8)
    const all = new Float32Array(8); q.pull(all, 8); expect([...all]).toEqual([6, 7, 8, 9, 10, 11, 12, 13])
  })
  it('refuses to overflow or underflow instead of corrupting sound', () => {
    const q = new fr.SampleQueue(4)
    expect(() => q.push(new Float32Array(5))).toThrow(/overflow/)
    expect(() => q.pull(new Float32Array(1), 1)).toThrow(/underflow/)
  })
})

describe('StreamResampler', () => {
  it('passes equal rates through untouched', () => {
    const x = sine(48000, 440, 300); expect(new fr.StreamResampler(48000, 48000).process(x)).toBe(x)
  })
  it('44.1 kHz to 48 kHz gives about 480/441 as many samples and keeps the pitch and level of a tone', () => {
    const r = new fr.StreamResampler(44100, 48000); const parts: Float32Array[] = []
    for (let i = 0; i < 100; i++) parts.push(r.process(sine(44100, 1000, 441, 0.5, i * 441)))
    const out = Float32Array.from(parts.flatMap((p) => [...p]))
    expect(Math.abs(out.length - 48000)).toBeLessThanOrEqual(2)
    expect(rmsOf(out, 2000, 40000)).toBeCloseTo(0.5 / Math.SQRT2, 1)
    let cross = 0; for (let i = 2001; i < 40000; i++) if (out[i - 1] < 0 && out[i] >= 0) cross++
    expect(cross / ((40000 - 2000) / 48000)).toBeGreaterThan(995); expect(cross / ((40000 - 2000) / 48000)).toBeLessThan(1005)
  })
  it('is the same whatever the block size (streaming equals one big call)', () => {
    const x = sine(44100, 700, 4410); const whole = new fr.StreamResampler(44100, 48000).process(x)
    const r = new fr.StreamResampler(44100, 48000); const parts: number[] = []
    for (let i = 0; i < x.length; i += 128) parts.push(...r.process(x.subarray(i, i + 128)))
    expect(parts.length).toBe(whole.length)
    for (let i = 0; i < whole.length; i++) expect(parts[i]).toBeCloseTo(whole[i], 5)
  })
  it('96 kHz to 48 kHz halves the length and does not fold a 40 kHz tone down into the speech band', () => {
    const r = new fr.StreamResampler(96000, 48000)
    const out = r.process(sine(96000, 40000, 9600, 0.5))
    expect(Math.abs(out.length - 4800)).toBeLessThanOrEqual(2)
    expect(rmsOf(out, 50, out.length - 50)).toBeLessThan(0.15) // plain decimation would keep the full 0.35
    const speech = new fr.StreamResampler(96000, 48000).process(sine(96000, 1000, 9600, 0.5))
    expect(rmsOf(speech, 50, speech.length - 50)).toBeGreaterThan(0.3)
  })
})

describe('DenoiseEngine framing', () => {
  it('48 kHz: hands the denoiser only whole 480-sample frames and returns the sound unchanged, one frame late', () => {
    const x = sine(48000, 300, 48000); const id = identity()
    const { out, eng } = run(48000, x, id)
    expect(id.frames.length).toBe(100); expect(new Set(id.frames)).toEqual(new Set([480]))
    expect(eng.latencySamples).toBe(480); expect(eng.underruns).toBe(0)
    for (let i = 480; i < x.length; i += 97) expect(out[i]).toBeCloseTo(x[i - 480], 6)
    for (let i = 0; i < 480; i++) expect(out[i]).toBe(0) // the delay is silence, not garbage
  })
  it('keeps the frame boundary when blocks do not divide 480 (128 and 100 sample blocks give the same sound)', () => {
    const x = sine(48000, 250, 9600)
    const a = run(48000, x, identity(), 128).out; const b = run(48000, x.subarray(0, 9600 - (9600 % 100)), identity(), 100).out
    for (let i = 600; i < 9000; i += 53) expect(a[i]).toBeCloseTo(b[i], 6)
  })
  it('44.1 kHz: converts to 48 kHz for the denoiser, back again, never runs dry and returns every sample asked for', () => {
    const rate = 44100; const x = sine(rate, 800, rate * 2); const id = identity()
    const { out, eng } = run(rate, x, id)
    expect(new Set(id.frames)).toEqual(new Set([480]))
    expect(id.frames.length).toBeGreaterThanOrEqual(199); expect(id.frames.length).toBeLessThanOrEqual(200)
    expect(eng.underruns).toBe(0)
    // after the start-up delay the tone comes out at the same level and pitch
    const start = eng.latencySamples + 600
    expect(rmsOf(out, start, x.length)).toBeCloseTo(0.5 / Math.SQRT2, 1)
    let cross = 0; for (let i = start + 1; i < x.length; i++) if (out[i - 1] < 0 && out[i] >= 0) cross++
    const hz = cross / ((x.length - start) / rate)
    expect(hz).toBeGreaterThan(790); expect(hz).toBeLessThan(810)
  })
  it('works for other device rates too (16 kHz, 32 kHz, 96 kHz)', () => {
    for (const rate of [16000, 32000, 96000]) {
      const { out, eng } = run(rate, sine(rate, 400, rate), identity())
      expect(eng.underruns).toBe(0)
      expect(rmsOf(out, rate / 2, rate)).toBeCloseTo(0.5 / Math.SQRT2, 1)
    }
  })
  it('processes a denoiser result, not the input (the cleaned frame is what comes back)', () => {
    const half = { processFrame: (f: Float32Array) => f.map((v) => v / 2) }
    const { out } = run(48000, sine(48000, 300, 4800), half)
    expect(rmsOf(out, 1000, 4800)).toBeCloseTo(0.25 / Math.SQRT2, 2)
  })
})

describe('settings and capability detection', () => {
  it('Reduce background noise is off by default and saved and restored like the other recorder settings', () => {
    expect(audio.AUDIO_DEFAULTS.reduceNoise).toBe(false)
    const store: Record<string, string> = {}
    const storage = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v } }
    expect(audio.loadAudioSettings(storage).reduceNoise).toBe(false)
    audio.saveAudioSettings({ ...audio.AUDIO_DEFAULTS, reduceNoise: true, voiceLeveler: true }, storage)
    const back = audio.loadAudioSettings(storage)
    expect(back.reduceNoise).toBe(true); expect(back.voiceLeveler).toBe(true); expect(back.noiseSuppression).toBe(true)
    store['recorder-audio-settings'] = JSON.stringify({ reduceNoise: 'yes' })
    expect(audio.loadAudioSettings(storage).reduceNoise).toBe(false) // only real booleans are accepted
  })
  it('needs both AudioWorklet and WebAssembly, and says which is missing', () => {
    class Ctx { } ; (Ctx.prototype as any).audioWorklet = {}
    class Node { }
    expect(audio.denoiseSupport({ AudioCtx: Ctx, NodeCtor: Node, wasm: { instantiate() {} } })).toEqual({ ok: true, reason: '' })
    expect(audio.denoiseSupport({ AudioCtx: class { }, NodeCtor: Node, wasm: { instantiate() {} } })).toMatchObject({ ok: false, reason: expect.stringMatching(/AudioWorklet/) })
    expect(audio.denoiseSupport({ AudioCtx: Ctx, NodeCtor: undefined, wasm: { instantiate() {} } })).toMatchObject({ ok: false, reason: expect.stringMatching(/AudioWorklet/) })
    expect(audio.denoiseSupport({ AudioCtx: Ctx, NodeCtor: Node, wasm: null })).toMatchObject({ ok: false, reason: expect.stringMatching(/WebAssembly/) })
    expect(audio.denoiseSupport({ AudioCtx: undefined, NodeCtor: Node, wasm: { instantiate() {} } }).ok).toBe(false)
  })
})

describe('denoiseStream: plain microphone path on any failure, everything released on stop', async () => {
  const { denoiseStream, denoiseSources } = await import(`${rec}/denoiseStream.js`)
  const track = () => ({ stopped: false, stop() { this.stopped = true } })
  class FakeStream { tracks: any[]; sourceTracks?: any[]; stopMix?: any; constructor(t: any[] = []) { this.tracks = t } getAudioTracks() { return this.tracks.filter((t) => t.kind === 'audio') } getVideoTracks() { return this.tracks.filter((t) => t.kind === 'video') } getTracks() { return this.tracks } }
  const mic = () => new FakeStream([{ ...track(), kind: 'audio' }])
  function world({ addModule = async () => {}, ready = true, post = undefined as any } = {}) {
    const log = { closed: 0, disconnected: 0, posted: [] as any[], portClosed: 0 }
    const processed = { ...track(), kind: 'audio' }
    class Ctx {
      static last: any
      constructor(public opts?: any) { Ctx.last = this; (this as any).sampleRate = opts?.sampleRate || 44100 }
      audioWorklet = { addModule }
      createMediaStreamSource() { return { connect() {}, disconnect() { log.disconnected++ } } }
      createMediaStreamDestination() { return { stream: new FakeStream([processed]) } }
      resume() { return Promise.resolve() }
      close() { log.closed++; return Promise.resolve() }
    }
    class Node {
      port: any; onprocessorerror: any
      constructor() { this.port = { onmessage: null, postMessage: (m: any) => log.posted.push(m), close: () => log.portClosed++ }; setTimeout(() => this.port.onmessage?.({ data: post || (ready ? { type: 'ready', sampleRate: 48000 } : { type: 'error', message: 'wasm trap' }) }), 0) }
      connect() {} disconnect() { log.disconnected++ }
    }
    return { Ctx, Node, log, processed }
  }
  const deps = (w: any, extra = {}) => ({ AudioCtx: w.Ctx, NodeCtor: w.Node, Stream: FakeStream, wasm: { instantiate() {} }, moduleUrl: '/w.js', ...extra })

  it('without AudioWorklet or WebAssembly the same stream comes back with a reason, and nothing was opened', async () => {
    const m = mic()
    const w = world(); delete (w.Ctx.prototype as any).audioWorklet
    const r = await denoiseStream(m, deps(w))
    expect(r.denoised).toBe(false); expect(r.stream).toBe(m); expect(r.reason).toMatch(/AudioWorklet/)
    const w2 = world(); (w2.Ctx.prototype as any).audioWorklet = {}
    const r2 = await denoiseStream(m, deps(w2, { wasm: null }))
    expect(r2.denoised).toBe(false); expect(r2.stream).toBe(m); expect(r2.reason).toMatch(/WebAssembly/)
    expect(w2.Ctx.last).toBeUndefined()
  })
  it('a module that will not load returns the original stream with the reason, and closes the context it opened', async () => {
    const m = mic(); const w = world({ addModule: async () => { throw new Error('404 worklet') } }); (w.Ctx.prototype as any).audioWorklet = {}
    const r = await denoiseStream(m, deps(w))
    expect(r.stream).toBe(m); expect(r.denoised).toBe(false); expect(r.reason).toMatch(/404 worklet/); expect(w.log.closed).toBe(1)
  })
  it('RNNoise failing to start inside the worklet returns the original stream and closes the context', async () => {
    const m = mic(); const w = world({ ready: false }); (w.Ctx.prototype as any).audioWorklet = {}
    const onError = vi.fn()
    const r = await denoiseStream(m, deps(w, { onError }))
    expect(r.stream).toBe(m); expect(r.denoised).toBe(false); expect(r.reason).toMatch(/wasm trap/); expect(w.log.closed).toBe(1); expect(onError).toHaveBeenCalledWith('wasm trap')
  })
  it('a worklet that never answers times out to the plain path', async () => {
    const m = mic(); const w = world({ post: { type: 'nothing' } }); (w.Ctx.prototype as any).audioWorklet = {}
    const r = await denoiseStream(m, deps(w, { readyMs: 20 }))
    expect(r.stream).toBe(m); expect(r.reason).toMatch(/did not start in time/)
  })
  it('on success asks for 48 kHz, returns a new stream whose source tracks include the microphone, and stop releases everything', async () => {
    const m = mic(); const w = world(); (w.Ctx.prototype as any).audioWorklet = {}
    const r = await denoiseStream(m, deps(w))
    expect(r.denoised).toBe(true); expect(r.stream).not.toBe(m)
    expect(w.Ctx.last.opts.sampleRate).toBe(48000)
    expect(r.stream.sourceTracks).toContain(m.getAudioTracks()[0])
    r.stop()
    expect(w.processed.stopped).toBe(true); expect(w.log.closed).toBe(1); expect(w.log.portClosed).toBe(1)
    expect(w.log.posted).toContainEqual({ type: 'dispose' }); expect(w.log.disconnected).toBeGreaterThanOrEqual(2)
  })
  it('denoiseSources leaves silent sources alone and reports a failure without throwing', async () => {
    const silent = new FakeStream([]); const m = mic()
    const w = world({ ready: false }); (w.Ctx.prototype as any).audioWorklet = {}
    const r = await denoiseSources([{ prefix: 'a', stream: silent }, { prefix: 'b', stream: m }], deps(w))
    expect(r.denoised).toBe(0); expect(r.reason).toMatch(/wasm trap/); expect(r.sources[0].stream).toBe(silent); expect(r.sources[1].stream).toBe(m)
  })
})

// The real RNNoise wasm, run in node through the same engine the worklet uses. Skipped where the studio's own dependencies are not installed.
const hasWasm = existsSync(`${process.cwd()}/apps/video-outreach/node_modules/@jitsi/rnnoise-wasm/dist/rnnoise-sync.js`)
describe.skipIf(!hasWasm)('RNNoise (real wasm) on a synthetic noisy voice', () => {
  /** a voice-like buzz (140 Hz harmonics, formants, syllables 0.3 s on / 0.2 s off) plus white noise */
  function synth(rate: number, seconds: number, noiseRms: number) {
    const n = Math.round(rate * seconds); const sig = new Float32Array(n); const noise = new Float32Array(n); const gate = new Uint8Array(n)
    let seed = 1; const rnd = () => { seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0; return seed / 2 ** 32 }
    let ph = 0
    for (let i = 0; i < n; i++) {
      const t = i / rate; const on = t % 0.5 < 0.3 ? 1 : 0
      const env = on * Math.min(1, (t % 0.5) / 0.03) * (0.7 + 0.3 * Math.sin(2 * Math.PI * 3 * t))
      const f0 = 140 * (1 + 0.03 * Math.sin(2 * Math.PI * 5 * t)); ph += (2 * Math.PI * f0) / rate
      let v = 0; for (let h = 1; h <= 20; h++) { const fh = h * f0; v += ((1 / (1 + ((fh - 700) / 300) ** 2)) + 0.6 / (1 + ((fh - 1800) / 400) ** 2) + 0.2 / (1 + ((fh - 3000) / 500) ** 2)) * Math.sin(h * ph) / Math.sqrt(h) }
      sig[i] = env * v; gate[i] = on; noise[i] = (rnd() + rnd() + rnd() + rnd() - 2) * 1.7
    }
    const sRms = rmsOf(sig.filter((_, i) => gate[i])); const nRms = rmsOf(noise)
    for (let i = 0; i < n; i++) { sig[i] *= 0.1 / sRms; noise[i] *= noiseRms / nRms }
    return { sig, noise, gate, n }
  }
  for (const rate of [48000, 44100]) {
    it(`${rate} Hz: the noise floor between words drops by more than 15 dB and the voice level stays within 3 dB`, async () => {
      const { createRnnoiseDenoiser } = await import(`${rec}/rnnoiseDenoise.worklet.js`)
      const { sig, noise, gate, n } = synth(rate, 6, 0.03)
      const x = new Float32Array(n).map((_, i) => sig[i] + noise[i])
      const denoiser = createRnnoiseDenoiser()
      const { out, eng } = run(rate, x, denoiser); denoiser.dispose()
      const lat = eng.latencySamples; const skip = rate // first second is model warm-up
      const pick = (a: Float32Array, f: (i: number) => boolean) => { let s = 0; let c = 0; for (let i = skip; i < n; i++) if (f(i)) { s += a[i] * a[i]; c++ } return Math.sqrt(s / c) }
      const before = pick(x, (i) => !gate[i])
      const after = pick(out, (i) => !gate[i] && !gate[Math.max(0, i - lat)] && !gate[Math.max(0, i - lat - Math.round(0.05 * rate))])
      const dropDb = 20 * Math.log10(before / after)
      const voiceDb = 20 * Math.log10(pick(out, (i) => !!gate[Math.max(0, i - lat)]) / pick(x, (i) => !!gate[i]))
      expect(dropDb).toBeGreaterThan(15)
      expect(Math.abs(voiceDb)).toBeLessThan(3)
      expect(eng.underruns).toBe(0)
    })
  }
})
