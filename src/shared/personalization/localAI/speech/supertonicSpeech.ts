/**
 * Free Supertonic voices ("Supertonic voices (free, in your browser)"): 10 preset voices, 31 languages, one shared model of four files. The
 * download (about 398 MB) is shown and confirmed before it starts. The text stays on the device. It never falls back to a paid provider.
 * Supertonic has no timing output: clip timing is measured from the audio.
 */
import { SUPERTONIC_TOTAL_MB } from './supertonicCore.js'
import { runSupertonicTask, type SupertonicProgress, type SupertonicRunner } from './supertonicWorkerClient'

export const SUPERTONIC_MB: number = SUPERTONIC_TOTAL_MB
const KEY = 'smartSpeech.supertonicOk'
const abort = () => Object.assign(new Error('Cancelled'), { name: 'AbortError' })

export interface SupertonicRequest { text: string; voice: string; language: string; speed?: number }
export interface SupertonicOptions {
  signal?: AbortSignal
  confirmDownload?: (info: { sizeMB: number }) => boolean | Promise<boolean>
  storage?: Pick<Storage, 'getItem' | 'setItem'> | null
  run?: SupertonicRunner
  onProgress?: (p: SupertonicProgress) => void
}

const defaultConfirm = ({ sizeMB }: { sizeMB: number }) => (typeof globalThis.confirm === 'function'
  ? globalThis.confirm(`The Supertonic voices need a one-time ${sizeMB} MB download to this browser (four model files, size and checksum checked). The text you type stays on your device. Download now?`)
  : false)

export const supertonicDownloaded = (storage: SupertonicOptions['storage'] = globalThis.localStorage): boolean => {
  try { return storage?.getItem(KEY) === '1' } catch { return false }
}

/** @returns the WAV the voice produced */
export async function generateSupertonicSpeech(request: SupertonicRequest, { signal, confirmDownload = defaultConfirm, storage = globalThis.localStorage, run = runSupertonicTask, onProgress }: SupertonicOptions = {}): Promise<Blob> {
  if (signal?.aborted) throw abort()
  if (!request.voice) throw new Error('Pick a Supertonic voice first.')
  if (!supertonicDownloaded(storage) && !(await confirmDownload({ sizeMB: SUPERTONIC_MB }))) {
    throw Object.assign(new Error('The voice model was not downloaded. Pick another voice provider or try again.'), { name: 'AbortError' })
  }
  const out = (await run('speak', { text: String(request.text || ''), voice: request.voice, language: request.language, speed: request.speed }, { signal, onProgress })) as { wav?: Blob } | undefined
  if (!out?.wav) throw new Error('The voice returned no audio. Try different text or another voice.')
  try { storage?.setItem(KEY, '1') } catch { /* storage blocked */ }
  return out.wav
}
