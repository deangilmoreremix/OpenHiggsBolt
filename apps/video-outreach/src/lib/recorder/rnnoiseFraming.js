// src/lib/recorder/rnnoiseFraming.js
//
// Framing and sample-rate conversion for the optional "Reduce background noise" stage (RNNoise, run in an AudioWorklet by
// rnnoiseDenoise.worklet.js). Plain JavaScript with no browser or wasm dependency, so it runs inside the worklet and in unit tests.
//
// RNNoise only accepts 48 kHz mono audio in frames of exactly 480 samples (10 ms). An AudioWorklet is called with 128-sample
// blocks at the audio context's rate, which is 48 kHz when the context accepts the rate we ask for, and otherwise whatever the
// device uses (44.1 kHz is common). DenoiseEngine bridges the two: it converts to 48 kHz when needed, cuts the sound into
// 480-sample frames, hands each frame to the denoiser, converts the result back and returns exactly as many samples as it was given.
//
// The sound is delayed by one frame (10 ms) plus a few samples of rate-conversion look-ahead; the engine reports this as latencySamples.

export const RNNOISE_RATE = 48000;
export const RNNOISE_FRAME = 480;

/** A fixed-capacity first-in first-out queue of samples, so the audio thread does not allocate per block. */
export class SampleQueue {
  constructor(capacity = 16384) { this.buf = new Float32Array(capacity); this.head = 0; this.size = 0; }
  get length() { return this.size; }
  push(samples, count = samples.length) {
    if (this.size + count > this.buf.length) throw new RangeError('SampleQueue overflow');
    let w = (this.head + this.size) % this.buf.length;
    for (let i = 0; i < count; i += 1) { this.buf[w] = samples[i]; w = w + 1 === this.buf.length ? 0 : w + 1; }
    this.size += count;
  }
  /** Copy `count` samples into `into` (starting at `at`) and drop them from the queue. */
  pull(into, count, at = 0) {
    if (count > this.size) throw new RangeError('SampleQueue underflow');
    for (let i = 0; i < count; i += 1) { into[at + i] = this.buf[this.head]; this.head = this.head + 1 === this.buf.length ? 0 : this.head + 1; }
    this.size -= count;
  }
}

/**
 * Streaming sample-rate converter. Linear interpolation; when it lowers the rate it first averages over the span each output
 * sample covers, so detail above the new Nyquist frequency is not folded back as hiss. That is plenty for speech (RNNoise
 * itself works on a 48 kHz speech band) and keeps the worklet cheap. Equal rates pass the sound through untouched.
 */
export class StreamResampler {
  constructor(inRate, outRate) {
    this.step = inRate / outRate;
    this.same = inRate === outRate;
    this.buf = new Float32Array(0);
    this.pos = 0; // where the next output sample sits, in samples of `buf`
  }

  at(x) {
    const last = this.buf.length - 1;
    if (x <= 0) return this.buf[0];
    const i = Math.floor(x); const f = x - i;
    return i >= last ? this.buf[last] : this.buf[i] * (1 - f) + this.buf[i + 1] * f;
  }

  /** @param {Float32Array} input @returns {Float32Array} the converted samples that are ready (may be empty) */
  process(input) {
    if (this.same) return input;
    const merged = new Float32Array(this.buf.length + input.length);
    merged.set(this.buf); merged.set(input, this.buf.length);
    this.buf = merged;
    const half = this.step > 1 ? this.step / 2 : 0;
    const taps = this.step > 1 ? Math.ceil(this.step) * 2 : 1;
    const out = [];
    while (Math.floor(this.pos + half) + 1 < this.buf.length) {
      if (taps === 1) out.push(this.at(this.pos));
      else {
        let sum = 0;
        for (let k = 0; k < taps; k += 1) sum += this.at(this.pos - half + ((k + 0.5) / taps) * this.step);
        out.push(sum / taps);
      }
      this.pos += this.step;
    }
    const keep = Math.max(0, Math.floor(this.pos - half) - 1);
    if (keep > 0) { this.buf = this.buf.slice(keep); this.pos -= keep; }
    return Float32Array.from(out);
  }
}

/**
 * @typedef {{ processFrame(frame: Float32Array): Float32Array }} FrameDenoiser
 *   Takes 480 samples in -1..1 at 48 kHz and returns 480 cleaned samples in -1..1 (the wasm wrapper does RNNoise's int16 scaling).
 */
export class DenoiseEngine {
  /**
   * @param {{ sampleRate: number, denoiser: FrameDenoiser }} opts sampleRate is the audio context's rate
   */
  constructor({ sampleRate, denoiser }) {
    this.rate = sampleRate;
    this.denoiser = denoiser;
    this.down = new StreamResampler(sampleRate, RNNOISE_RATE);
    this.up = new StreamResampler(RNNOISE_RATE, sampleRate);
    this.inFrames = new SampleQueue(RNNOISE_FRAME * 8);
    this.outSamples = new SampleQueue(16384);
    this.frame = new Float32Array(RNNOISE_FRAME);
    this.underruns = 0;
    this.framesProcessed = 0;
    // One frame of silence (in the context's rate) plus a little slack for the converters' block-to-block jitter, so the output
    // does not run dry between blocks. This is the stage's whole delay.
    this.latencySamples = Math.ceil((RNNOISE_FRAME * sampleRate) / RNNOISE_RATE) + (sampleRate === RNNOISE_RATE ? 0 : 8);
    this.outSamples.push(new Float32Array(this.latencySamples));
  }

  /** Process one block. `output` is filled completely: with cleaned sound, or silence if the converters fell behind (counted in underruns). */
  process(input, output) {
    const n = output.length;
    const at48 = this.down.process(input.length === n ? input : input.subarray(0, n));
    this.inFrames.push(at48);
    while (this.inFrames.length >= RNNOISE_FRAME) {
      this.inFrames.pull(this.frame, RNNOISE_FRAME);
      const cleaned = this.denoiser.processFrame(this.frame);
      const back = this.up.process(cleaned);
      this.outSamples.push(back);
      this.framesProcessed += 1;
    }
    const have = Math.min(n, this.outSamples.length);
    this.outSamples.pull(output, have);
    if (have < n) { output.fill(0, have); this.underruns += 1; }
    return output;
  }
}
