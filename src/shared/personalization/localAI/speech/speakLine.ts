/**
 * Voices one spoken line the way the Spoken personalization panel needs it: variables filled in, the pronunciation dictionary applied to what
 * the voice is told to say (the written line is never edited), then the line voiced ONE SENTENCE AT A TIME through the speech registry and
 * joined with a pause the person chose and a volume. One sentence can be voiced again without paying for the others.
 */
import { resolveTemplate, type VariableProfile } from '../../registry/variableRegistry'
import { aiAudioLabel, type AiAudioLabel } from '../voice/VoiceAuthorizationService'
import { audioStats } from '../runtime/wav'
import { dispatchSpeech, type DispatchDeps, type SpeechAudio } from './speechRegistry'
import type { WordTime } from './headSpeech'
import { createSentenceVoicer, splitSentences, stitchSentences, applyVolume } from './speechSentences.js'
import { spokenFor, parseEntries, loadEntries } from './pronunciationDictionary.js'

/** Word times that can be used by anything that reads them: inside [0, durationSec], start before end, in order. Native times are kept as they are unless they would break those rules. */
export function clampWords(words: WordTime[], durationSec: number): WordTime[] {
  const out: WordTime[] = []
  let cursor = 0
  for (const w of words) {
    if (!Number.isFinite(w.startSec) || !Number.isFinite(w.endSec)) continue
    const startSec = Math.max(cursor, w.startSec, 0)
    const endSec = Math.min(durationSec, Math.max(w.endSec, startSec + 0.01))
    if (startSec >= durationSec || endSec <= startSec) continue
    out.push({ ...w, startSec: +startSec.toFixed(3), endSec: +endSec.toFixed(3) })
    cursor = endSec
  }
  return out
}

export interface SpokenSentence { text: string; startSec: number; endSec: number; reused: boolean }
export interface SpokenLine {
  samples: Float32Array
  sampleRate: number
  durationSec: number
  /** The line with variables filled in, as written. */
  writtenText: string
  /** What the voice was told to say (dictionary applied). Same as `writtenText` when no entry applied. */
  spokenText: string
  applied: { written: string; spoken: string; layer: string }[]
  sentences: SpokenSentence[]
  /** Word times the voice engine itself reported (HeadTTS), laid out on the joined line in seconds. Null for engines that give none: the Whisper word-time step measures those from the audio. */
  words: WordTime[] | null
  fromCache: boolean
  preview: boolean
  label: AiAudioLabel
}
export class LineError extends Error {
  constructor(public code: 'missing-variables' | 'empty-text' | 'silent-output' | 'cancelled', message: string, public detail?: string[]) { super(message); this.name = 'LineError' }
}

export interface SpeakLineRequest {
  script: string
  profile: VariableProfile | null | undefined
  provider: string
  voice: string
  language?: string
  speed?: number
  /** Seconds of real silence between sentences (0 to 3). */
  pauseSec?: number
  /** Voice level, 0 to 2 (1 = as voiced). */
  volume?: number
  /** "word = how it is said" lines typed in the panel (the project layer of the dictionary). */
  pronunciationText?: string
  /** Hear it as written: the dictionary is not applied. */
  noDictionary?: boolean
  preview?: boolean
  /** Sentence numbers to voice again (bypassing the cache for those only). */
  again?: number[]
  businessName?: string
  recipientId?: string
}

const voicer = (() => {
  const pcm = new Map<string, SpeechAudio>()
  let current: ((text: string) => Promise<SpeechAudio>) | null = null
  let seq = 0
  const v = createSentenceVoicer({
    generate: async (text: string) => { const audio = await current!(text); const key = `pcm:${++seq}`; pcm.set(key, audio); return { url: key } },
    decode: async (key: string) => { const a = pcm.get(key)!; pcm.delete(key); return a },
  })
  return { v, run: <T,>(gen: (text: string) => Promise<SpeechAudio>, fn: () => Promise<T>): Promise<T> => { current = gen; return fn() } }
})()

/** Forget every voiced sentence (tests, or when the person wants all of it voiced fresh). */
export function clearVoicedSentences(): void { voicer.v.clear() }
export const voicedSentenceCount = (): number => voicer.v.generatedCount()

export async function speakLine(req: SpeakLineRequest, deps: DispatchDeps = {}, now: () => number = Date.now): Promise<SpokenLine> {
  const { text: writtenRaw, missing } = resolveTemplate(req.script, req.profile, { usePreviewData: !!req.preview })
  if (missing.length) throw new LineError('missing-variables', `Fill in ${missing.join(', ')} before generating speech.`, missing)
  const written = writtenRaw.replace(/\s+/g, ' ').trim()
  if (!written) throw new LineError('empty-text', 'Write something to say first.')

  const project = parseEntries(req.pronunciationText, { layer: 'project' }).entries
  const { spoken, applied } = req.noDictionary
    ? { spoken: written, applied: [] }
    : spokenFor(written, { provider: req.provider, language: req.language ?? 'en', voice: req.voice, businessName: req.businessName, recipientId: req.recipientId }, [...loadEntries(), ...project])
  const sentenceTexts: string[] = splitSentences(spoken)
  if (!sentenceTexts.length) throw new LineError('empty-text', 'Write something to say first.')

  const settingsKey = JSON.stringify([req.provider, req.voice, req.language ?? 'en', req.speed ?? 1])
  const gen = async (text: string) => {
    const audio = await dispatchSpeech({ provider: req.provider, voice: req.voice, language: req.language ?? 'en', text, speed: req.speed }, deps)
    // the Kokoro engine already refuses silence itself; every other engine is checked here, before the sentence is kept
    if (req.provider !== 'kokoro' && (!audio.samples.length || audioStats(audio.samples).rms < 1e-4)) throw new LineError('silent-output', 'The voice returned silence. Try different text or another voice.')
    return audio
  }
  const again = new Set(req.again ?? [])
  const parts = await voicer.run(gen, async () => {
    const out: { samples: Float32Array; sampleRate: number; cached: boolean; words?: WordTime[] }[] = []
    for (let i = 0; i < sentenceTexts.length; i++) {
      if (deps.signal?.aborted) throw new LineError('cancelled', 'Cancelled.')
      deps.onProgress?.(`Voicing sentence ${i + 1} of ${sentenceTexts.length}`, i / sentenceTexts.length)
      try { out.push(await voicer.v.voice(sentenceTexts[i], { settingsKey, fresh: again.has(i) })) }
      catch (e) { if ((e as Error).name === 'AbortError' && deps.signal?.aborted) throw new LineError('cancelled', 'Cancelled.'); throw e }
    }
    return out
  })
  const joined = stitchSentences(parts, req.pauseSec ?? 0)
  const samples: Float32Array = applyVolume(joined.samples, req.volume ?? 1)
  const native = parts.every((p) => p.words?.length)
  const durationSec0 = samples.length / joined.sampleRate
  const words = native ? clampWords(parts.flatMap((p, i) => (p.words ?? []).map((w) => ({ word: w.word, startSec: +(w.startSec + joined.bounds[i].startSec).toFixed(3), endSec: +(w.endSec + joined.bounds[i].startSec).toFixed(3) }))), durationSec0) : null
  return {
    samples, sampleRate: joined.sampleRate, durationSec: samples.length / joined.sampleRate, writtenText: written, spokenText: spoken, applied,
    sentences: sentenceTexts.map((text, i) => ({ text, startSec: joined.bounds[i].startSec, endSec: joined.bounds[i].endSec, reused: parts[i].cached })),
    words, fromCache: parts.every((p) => p.cached), preview: !!req.preview,
    label: aiAudioLabel(req.provider, req.provider === 'piper' ? `piper-${req.voice}` : req.provider === 'supertonic' ? 'supertonic-3' : req.provider === 'headtts' ? 'headtts-kokoro-q8' : 'kokoro-82m-q8', req.voice, now()),
  }
}
