/**
 * HeadTTS in the browser: the Kokoro voice with timing made by the model itself (per-word times, phonemes and visemes). English voices only; the
 * model is a quantised 92 MB download after the person agrees. The runtime is vendored under public/vendor/headtts (loaded from this app's own
 * origin, together with the pinned transformers 4.3.1 module and its ONNX Runtime files, see headRuntimeFiles.ts); only the model and voice files
 * (huggingface.co) come from outside, after consent. Nothing is loaded from a CDN.
 * Cancelling stops its worker. Used only through headSpeech.ts, which keeps this out of the main bundle until it is needed.
 */
import { HEAD_RUNTIME_DIR, HEAD_TRANSFORMERS_FILE, verifyHeadRuntime } from './headRuntimeFiles'
const VENDOR = '/vendor/headtts/'

interface HeadInstance {
  connect: (url: null, onProgress?: (e: { loaded?: number; total?: number }) => void) => Promise<unknown>
  setup: (o: Record<string, unknown>) => Promise<unknown>
  synthesize: (o: { input: string }) => Promise<HeadMessage[]>
  clear?: () => void
}
interface HeadAudio { sampleRate: number; length: number; getChannelData: (c: number) => Float32Array }
interface HeadData { audio?: HeadAudio; words?: string[]; wtimes?: number[]; wdurations?: number[]; phonemes?: string[]; visemes?: string[]; vtimes?: number[]; vdurations?: number[]; error?: string }
interface HeadMessage { type: string; data?: HeadData }
export interface HeadTiming { words: string[]; wtimes: number[]; wdurations: number[]; phonemes: string[]; visemes: string[]; vtimes: number[]; vdurations: number[] }
export interface HeadResult { samples: Float32Array; sampleRate: number; duration: number; timing: HeadTiming }
export type HeadRunner = (input: { text: string; voice: string; speed?: number }, opts?: { signal?: AbortSignal; onProgress?: (p: { loaded: number; total: number }) => void }) => Promise<HeadResult>

let instance: HeadInstance | null = null
let connecting: Promise<HeadInstance> | null = null
const abortError = () => Object.assign(new Error('Cancelled'), { name: 'AbortError' })

// A native dynamic import of the vendored module: the bundler must not try to resolve a file that lives in /public.
const importUrl = new Function('u', 'return import(u)') as (u: string) => Promise<{ HeadTTS: new (o: Record<string, unknown>) => HeadInstance }>

function connect(onProgress?: (p: { loaded: number; total: number }) => void): Promise<HeadInstance> {
  if (instance) return Promise.resolve(instance)
  if (connecting) return connecting
  const origin = globalThis.location?.origin || ''
  connecting = (async () => {
    // The pinned runtime from this origin, checked before the worker needs it. A failure here is a clear, retryable error, never another engine.
    await verifyHeadRuntime(`${origin}${HEAD_RUNTIME_DIR}`)
    const { HeadTTS } = await importUrl(`${origin}${VENDOR}headtts.mjs`)
    const h = new HeadTTS({
      endpoints: ['wasm'], dtypeWasm: 'q8', // 92 MB; the default q4 is 305 MB
      workerModule: `${origin}${VENDOR}worker-tts.mjs`,
      transformersModule: `${origin}${HEAD_RUNTIME_DIR}${HEAD_TRANSFORMERS_FILE}`,
      dictionaryURL: `${origin}${VENDOR}`,
    })
    try {
      await h.connect(null, (e) => { if (e?.total) onProgress?.({ loaded: e.loaded ?? 0, total: e.total }) })
    } catch (err) { try { h.clear?.() } catch { /* ignore */ } throw err }
    instance = h
    return h
  })().finally(() => { connecting = null })
  return connecting
}

/** Stop a running synthesis. HeadTTS has no per-job cancel, so the engine is dropped and reconnects (from cache) next time. */
export function disposeHead(): void { try { instance?.clear?.() } catch { /* ignore */ } instance = null }

export const synthesizeHead: HeadRunner = async ({ text, voice, speed }, { signal, onProgress } = {}) => {
  if (signal?.aborted) throw abortError()
  const onAbort = () => disposeHead()
  signal?.addEventListener?.('abort', onAbort, { once: true })
  try {
    const h = await connect(onProgress)
    if (signal?.aborted) throw abortError()
    await h.setup({ voice, language: 'en-us', speed: Number(speed) || 1, audioEncoding: 'wav' })
    const msgs = await h.synthesize({ input: String(text) })
    if (signal?.aborted) throw abortError()
    const parts = msgs.filter((x) => x.type === 'audio' && x.data?.audio)
    if (!parts.length) throw new Error(msgs.find((x) => x.type === 'error')?.data?.error || 'The voice returned no audio.')
    // HeadTTS answers once per sentence, each with times counted from its own start: lay them end to end.
    const sr = parts[0].data!.audio!.sampleRate
    const total = parts.reduce((n, p) => n + p.data!.audio!.length, 0)
    const samples = new Float32Array(total)
    const merged: HeadTiming = { words: [], wtimes: [], wdurations: [], phonemes: [], visemes: [], vtimes: [], vdurations: [] }
    let at = 0
    for (const p of parts) {
      const d = p.data!; const offMs = (at / sr) * 1000
      samples.set(d.audio!.getChannelData(0), at); at += d.audio!.length
      merged.words.push(...(d.words || [])); merged.wdurations.push(...(d.wdurations || []))
      merged.wtimes.push(...(d.wtimes || []).map((t) => t + offMs))
      merged.phonemes.push(...(d.phonemes || [])); merged.visemes.push(...(d.visemes || [])); merged.vdurations.push(...(d.vdurations || []))
      merged.vtimes.push(...(d.vtimes || []).map((t) => t + offMs))
    }
    return { samples, sampleRate: sr, duration: total / sr, timing: merged }
  } catch (err) {
    if (signal?.aborted) throw abortError()
    throw err
  } finally { signal?.removeEventListener?.('abort', onAbort) }
}
