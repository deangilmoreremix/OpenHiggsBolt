/**
 * Free Piper voices ("Piper voices (free, in your browser)"): 124 voices in 34 languages. Each voice is its own one-time download,
 * shown and confirmed before it starts. The text stays on the device. It never falls back to a paid provider.
 * Piper has no timing output here: clip timing is measured from the audio.
 */
import { piperVoiceMB } from './piperVoices.js'
import { runPiperTask, type PiperProgress, type PiperRunner } from './piperWorkerClient'

const KEY = (voice: string) => `smartSpeech.piperOk:${voice}`
const abort = () => Object.assign(new Error('Cancelled'), { name: 'AbortError' })

export interface PiperRequest { text: string; voice: string; speed?: number }
export interface PiperOptions {
  signal?: AbortSignal
  confirmDownload?: (info: { sizeMB: number; voice: string }) => boolean | Promise<boolean>
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
  run?: PiperRunner
  onProgress?: (p: PiperProgress) => void
}

const defaultConfirm = ({ sizeMB, voice }: { sizeMB: number; voice: string }) => (typeof globalThis.confirm === 'function'
  ? globalThis.confirm(`The Piper voice ${voice} needs a one-time ${sizeMB} MB download (MIT runtime; the voice has its own licence) to this browser. The text you type stays on your device. Download now?`)
  : false)

export const piperVoiceDownloaded = (voice: string, storage: PiperOptions['storage'] = globalThis.localStorage): boolean => {
  try { return storage?.getItem(KEY(voice)) === '1' } catch { return false }
}

/** @returns the WAV the voice produced */
export async function generatePiperSpeech(request: PiperRequest, { signal, confirmDownload = defaultConfirm, storage = globalThis.localStorage, run = runPiperTask, onProgress }: PiperOptions = {}): Promise<Blob> {
  if (signal?.aborted) throw abort()
  const voice = String(request.voice || '')
  if (!voice) throw new Error('Pick a Piper voice first.')
  if (!piperVoiceDownloaded(voice, storage) && !(await confirmDownload({ sizeMB: Number(piperVoiceMB(voice)), voice }))) {
    throw Object.assign(new Error('The voice was not downloaded. Pick another voice provider or try again.'), { name: 'AbortError' })
  }
  const out = (await run('speak', { text: String(request.text || ''), voice, speed: request.speed }, { signal, onProgress })) as { wav?: Blob } | undefined
  if (!out?.wav) throw new Error('The voice returned no audio. Try different text or another voice.')
  try { storage?.setItem(KEY(voice), '1') } catch { /* storage blocked */ }
  return out.wav
}
