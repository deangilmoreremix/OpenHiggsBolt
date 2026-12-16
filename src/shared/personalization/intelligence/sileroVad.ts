/**
 * Silero speech detection (MIT, onnx-community/silero-vad) for the pause list: it can only PROTECT spoken parts, never create pauses.
 * Runs on this device through onnxruntime-web. The small model is fetched once from Hugging Face, and only after the customer agrees
 * (see SilenceControls); the runtime files come from this repo's own onnxruntime-web, so nothing else is loaded from a CDN.
 * The module is imported lazily, so none of it is in the first bundle.
 * Adapted from the SmartVideo AI editor's vendored OpenChatCut runner (AGPL-3.0-or-later, same owner).
 */
import type { Tensor, InferenceSession } from 'onnxruntime-web/wasm'

export interface VadTimeSpan { startMs: number; endMs: number; confidence: number }
export interface VadRunResult { speechSpans: VadTimeSpan[]; confidence: number }

const REMOTE_MODEL_URL = 'https://huggingface.co/onnx-community/silero-vad/resolve/main/onnx/model.onnx'
const VAD_SAMPLE_RATE = 16_000
const WINDOW_SIZE = 512 // 32 ms at 16 kHz, Silero's native window
const MERGE_GAP_WINDOWS = 2

let sessionPromise: Promise<InferenceSession> | null = null
type Ort = typeof import('onnxruntime-web/wasm')
let ortPromise: Promise<Ort> | null = null
const loadOrt = (): Promise<Ort> => (ortPromise ??= import('onnxruntime-web/wasm'))

function loadSession(): Promise<InferenceSession> {
  if (!sessionPromise) {
    sessionPromise = (async () => {
      const ort = await loadOrt()
      ort.env.wasm.numThreads = 1
      // `new URL(path, import.meta.url)` names this repo's own runtime files and works in webpack and Vite alike.
      ort.env.wasm.wasmPaths = {
        mjs: new URL('../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.mjs', import.meta.url).href,
        wasm: new URL('../../../../node_modules/onnxruntime-web/dist/ort-wasm-simd-threaded.wasm', import.meta.url).href,
      }
      return ort.InferenceSession.create(REMOTE_MODEL_URL, { executionProviders: ['wasm'] })
    })().catch((error) => { sessionPromise = null; throw error })
  }
  return sessionPromise
}

/** Linear-decimate any sample rate down to 16 kHz mono (VAD quality is
 * insensitive to the resampling method). Pure and exported for verifies. */
export function resampleMonoTo16k(samples: Float32Array, sampleRate: number): Float32Array {
  if (sampleRate === VAD_SAMPLE_RATE) return samples;
  if (sampleRate < VAD_SAMPLE_RATE) throw new Error(`unsupported sample rate ${sampleRate}`);
  const ratio = sampleRate / VAD_SAMPLE_RATE;
  const length = Math.floor(samples.length / ratio);
  const out = new Float32Array(length);
  for (let i = 0; i < length; i += 1) {
    const position = i * ratio;
    const base = Math.floor(position);
    const fraction = position - base;
    const next = Math.min(base + 1, samples.length - 1);
    out[i] = samples[base]! + (samples[next]! - samples[base]!) * fraction;
  }
  return out;
}

/** Merge per-window speech probabilities into spans. Pure and exported for
 * verifies: gap tolerance and per-span confidence live entirely here. */
export function vadSpansFromProbabilities(
  probabilities: Float32Array,
  threshold: number,
  options: { windowMs?: number; mergeGapWindows?: number } = {},
): { spans: VadTimeSpan[]; confidence: number } {
  const windowMs = options.windowMs ?? (WINDOW_SIZE / VAD_SAMPLE_RATE) * 1000;
  const gap = Math.max(0, options.mergeGapWindows ?? MERGE_GAP_WINDOWS);
  const spans: VadTimeSpan[] = [];
  let start = -1;
  let lastSpeech = -1;
  let spanConfidenceSum = 0;
  let spanConfidenceCount = 0;
  let totalConfidenceSum = 0;
  let totalConfidenceCount = 0;
  const closeSpan = (endWindow: number): void => {
    if (start < 0) return;
    spans.push({
      startMs: Math.round(start * windowMs),
      endMs: Math.round((endWindow + 1) * windowMs),
      confidence: Math.round((spanConfidenceSum / spanConfidenceCount) * 1000) / 1000,
    });
    start = -1;
    spanConfidenceSum = 0;
    spanConfidenceCount = 0;
  };
  for (let i = 0; i < probabilities.length; i += 1) {
    if (probabilities[i] >= threshold) {
      if (start < 0) start = i;
      else if (i - lastSpeech > gap + 1) {
        closeSpan(lastSpeech);
        start = i;
      }
      lastSpeech = i;
      spanConfidenceSum += probabilities[i];
      spanConfidenceCount += 1;
      totalConfidenceSum += probabilities[i];
      totalConfidenceCount += 1;
    } else if (start >= 0 && i - lastSpeech > gap) {
      closeSpan(lastSpeech);
    }
  }
  closeSpan(probabilities.length - 1);
  const confidence = totalConfidenceCount > 0 ? totalConfidenceSum / totalConfidenceCount : 0;
  return { spans, confidence };
}

export async function runSileroVad(samples: Float32Array, sampleRate: number, threshold: number, signal?: AbortSignal): Promise<VadRunResult> {
  const ort = await loadOrt()
  const session = await loadSession()
  const mono = resampleMonoTo16k(samples, sampleRate)
  const windowCount = Math.floor(mono.length / WINDOW_SIZE)
  if (windowCount === 0) return { speechSpans: [], confidence: 0 }
  const probabilities = new Float32Array(windowCount)
  let state: Tensor = new ort.Tensor('float32', new Float32Array(2 * 128), [2, 1, 128])
  const sampleRateTensor = new ort.Tensor('int64', BigInt64Array.from([BigInt(VAD_SAMPLE_RATE)]), [])
  for (let window = 0; window < windowCount; window += 1) {
    if (signal?.aborted) throw new Error('VAD cancelled')
    const offset = window * WINDOW_SIZE
    const input = new ort.Tensor('float32', mono.slice(offset, offset + WINDOW_SIZE), [1, WINDOW_SIZE])
    const output = await session.run({ input, state, sr: sampleRateTensor })
    const probability = (output.output!.data as Float32Array)[0]!
    probabilities[window] = Math.min(1, Math.max(0, probability))
    state = output.stateN as Tensor
  }
  const { spans, confidence } = vadSpansFromProbabilities(probabilities, threshold)
  return { speechSpans: spans, confidence }
}
