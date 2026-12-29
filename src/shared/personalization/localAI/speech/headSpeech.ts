/**
 * Free timed voice ("HeadTTS voices (free, in your browser)"): Kokoro with timing from the model itself. No key, no cost, the text stays on the
 * device. The 92 MB model is downloaded only after an explicit yes. The per-word times the model reports are kept with the audio. It never
 * falls back to a paid provider.
 */
import type { HeadRunner, HeadTiming } from './headRuntime'

export const HEAD_MODEL_MB = 92
const KEY = 'smartSpeech.headOk'
const abort = () => Object.assign(new Error('Cancelled'), { name: 'AbortError' })

export interface WordTime { word: string; startSec: number; endSec: number }
export interface HeadRequest { text: string; voice: string; speed?: number }
export interface HeadOptions {
  signal?: AbortSignal
  confirmDownload?: (info: { sizeMB: number }) => boolean | Promise<boolean>
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
  run?: HeadRunner
  onProgress?: (p: { loaded: number; total: number }) => void
}

const defaultConfirm = ({ sizeMB }: { sizeMB: number }) => (typeof globalThis.confirm === 'function'
  ? globalThis.confirm(`The HeadTTS voices need a one-time ${sizeMB} MB download (Kokoro with timing) to this browser. The text you type stays on your device. Download now?`)
  : false)

export const headDownloaded = (storage: HeadOptions['storage'] = globalThis.localStorage): boolean => {
  try { return storage?.getItem(KEY) === '1' } catch { return false }
}

/** Word times in seconds, from HeadTTS's millisecond arrays. */
export function wordTimesFromHead(t: Pick<HeadTiming, 'words' | 'wtimes' | 'wdurations'>): WordTime[] {
  return (t.words || []).map((w, i) => {
    const startSec = (t.wtimes?.[i] ?? 0) / 1000
    return { word: String(w).trim(), startSec: Number(startSec.toFixed(3)), endSec: Number((startSec + (t.wdurations?.[i] ?? 0) / 1000).toFixed(3)) }
  }).filter((w) => w.word)
}

/** @returns the samples and the native word times */
export async function generateHeadSpeech(request: HeadRequest, { signal, confirmDownload = defaultConfirm, storage = globalThis.localStorage, run, onProgress }: HeadOptions = {}): Promise<{ samples: Float32Array; sampleRate: number; words: WordTime[] }> {
  if (signal?.aborted) throw abort()
  if (!request.voice) throw new Error('Pick a HeadTTS voice first.')
  if (!headDownloaded(storage) && !(await confirmDownload({ sizeMB: HEAD_MODEL_MB }))) {
    throw Object.assign(new Error('The voice model was not downloaded. Pick another voice provider or try again.'), { name: 'AbortError' })
  }
  const synth = run ?? (await import('./headRuntime')).synthesizeHead
  const out = await synth({ text: String(request.text || ''), voice: request.voice, speed: request.speed }, { signal, onProgress })
  if (!out?.samples?.length) throw new Error('The voice returned no audio. Try different text or another voice.')
  // remembered only after the model really produced audio, so "downloaded" is true
  try { storage?.setItem(KEY, '1') } catch { /* storage blocked */ }
  return { samples: out.samples, sampleRate: out.sampleRate, words: wordTimesFromHead(out.timing) }
}
