/**
 * Speech registry: the ONE list of speech engines the Spoken personalization panel (and the batch speech panel) use. Languages, voices
 * (per provider and language), model size and download state, what the browser can run, automatic engine choice and the fallback policy all
 * come from here. Plain data and small functions: no model code is loaded until a voice is generated (loaders are dynamic imports).
 *
 * FALLBACK POLICY (FALLBACK_POLICY below, enforced by checkChoice / dispatchSpeech):
 *   - a voice that does not exist for the selected provider and language is an ERROR, never swapped for another voice;
 *   - a language the provider does not offer is an ERROR, never swapped for English;
 *   - a free in-browser voice that fails is an ERROR; it never becomes a paid call (no paid engine is registered here at all);
 *   - automatic selection (selectProvider) only ever chooses free in-browser engines, and tells the person what it chose and why.
 */
import { KOKORO_VOICES } from '../voice/LocalVoiceEngine'
import { PIPER_VOICE_ROWS, PIPER_LANGUAGES, piperLanguageOf, piperVoiceMB } from './piperVoices.js'
import { generatePiperSpeech, piperVoiceDownloaded, type PiperOptions } from './piperSpeech'
import { terminatePiperWorker } from './piperWorkerClient'
import { terminateSupertonicWorker } from './supertonicWorkerClient'
import { generateSupertonicSpeech, supertonicDownloaded, SUPERTONIC_MB, type SupertonicOptions } from './supertonicSpeech'
import { generateHeadSpeech, headDownloaded, HEAD_MODEL_MB, type HeadOptions, type WordTime } from './headSpeech'
import { SUPERTONIC_VOICES, SUPERTONIC_LANGS } from './supertonicCore.js'

export type ProviderId = 'kokoro' | 'piper' | 'supertonic' | 'headtts'

export const FALLBACK_POLICY = Object.freeze({
  voice: 'never replaced: an unavailable voice is an error the person fixes',
  language: 'never replaced: a language the engine does not offer is an error',
  paid: 'never used: only free in-browser engines are registered, so a failure is reported, not retried on a paid host',
  automatic: 'only free in-browser engines are chosen automatically, and the choice is shown with its reason',
})

export interface ProviderDef {
  id: ProviderId
  label: string
  title: string
  kind: 'free'
  paid: false
  envs: ('webgpu' | 'wasm')[]
  modelMB: number
  modelName: string
  licence: string
  perVoiceModel: boolean
  dictionary: boolean
  /** 'aligned' = word times come from aligning the audio afterwards; 'native' = the engine reports them. */
  capabilities: { wordTimestamps: 'aligned' | 'native' | false; speed: boolean; pitch: boolean; pronunciation: boolean }
  voices: ReadonlyArray<readonly [id: string, label: string]>
  languages: ReadonlyArray<readonly [code: string, name: string]>
  voiceLanguage: (voiceId: string) => string
  /** True when every voice speaks every language of the engine (Supertonic): a voice is then never tied to one language. */
  voicesSpeakAll?: boolean
  defaultVoice: string
  speed: readonly [min: number, max: number]
}

/** The 31 languages Supertonic offers, named. Every one passed with all ten voices (see docs/evidence/smart-speech). */
const SUPERTONIC_NAMES: Record<string, string> = {
  en: 'English', es: 'Spanish', fr: 'French', de: 'German', it: 'Italian', pt: 'Portuguese', nl: 'Dutch', sv: 'Swedish', da: 'Danish', fi: 'Finnish', pl: 'Polish', uk: 'Ukrainian', ru: 'Russian', ro: 'Romanian',
  hu: 'Hungarian', bg: 'Bulgarian', cs: 'Czech', sk: 'Slovak', hr: 'Croatian', sl: 'Slovenian', et: 'Estonian', lv: 'Latvian', lt: 'Lithuanian', el: 'Greek', ja: 'Japanese', ko: 'Korean', hi: 'Hindi',
  id: 'Indonesian', vi: 'Vietnamese', ar: 'Arabic', tr: 'Turkish',
}
const SUPERTONIC_LANGUAGES = (SUPERTONIC_LANGS as readonly string[]).map((c) => [c, SUPERTONIC_NAMES[c] ?? c.toUpperCase()] as const)
const SUPERTONIC_VOICE_LIST = (SUPERTONIC_VOICES as readonly string[]).map((v) => [v, `Voice ${v} — ${v[0] === 'F' ? 'female' : 'male'}`] as const)

/** HeadTTS speaks American English with the Kokoro voices (its phonemiser is American English; the British voices are left out on purpose). All 20 passed. */
const HEAD_VOICE_LIST: ReadonlyArray<readonly [string, string]> = [
  ['af_heart', 'Heart — US female'], ['af_alloy', 'Alloy — US female'], ['af_aoede', 'Aoede — US female'], ['af_bella', 'Bella — US female'], ['af_jessica', 'Jessica — US female'],
  ['af_kore', 'Kore — US female'], ['af_nicole', 'Nicole — US female'], ['af_nova', 'Nova — US female'], ['af_river', 'River — US female'], ['af_sarah', 'Sarah — US female'], ['af_sky', 'Sky — US female'],
  ['am_adam', 'Adam — US male'], ['am_echo', 'Echo — US male'], ['am_eric', 'Eric — US male'], ['am_fenrir', 'Fenrir — US male'], ['am_liam', 'Liam — US male'],
  ['am_michael', 'Michael — US male'], ['am_onyx', 'Onyx — US male'], ['am_puck', 'Puck — US male'], ['am_santa', 'Santa — US male'],
]

const DEFS: Record<ProviderId, ProviderDef> = {
  kokoro: {
    id: 'kokoro', label: 'Kokoro', title: 'Kokoro voices (free, in your browser)', kind: 'free', paid: false, envs: ['webgpu', 'wasm'], modelMB: 93,
    modelName: 'Kokoro 82M', licence: 'Apache-2.0', perVoiceModel: false, dictionary: true,
    capabilities: { wordTimestamps: 'aligned', speed: true, pitch: false, pronunciation: true },
    voices: KOKORO_VOICES.map((v) => [v.id, v.label] as const), languages: [['en', 'English']], voiceLanguage: () => 'en', defaultVoice: 'af_heart', speed: [0.6, 1.5],
  },
  piper: {
    id: 'piper', label: 'Piper', title: 'Piper voices (free, in your browser)', kind: 'free', paid: false, envs: ['wasm'], modelMB: 63,
    modelName: 'Piper voice (one download per voice)', licence: 'MIT runtime; each voice has its own licence', perVoiceModel: true, dictionary: true,
    capabilities: { wordTimestamps: 'aligned', speed: true, pitch: false, pronunciation: true },
    voices: (PIPER_VOICE_ROWS as unknown as string[][]).map((r) => [r[0], `${r[3][0].toUpperCase()}${r[3].slice(1)} — ${r[2].replace('_', '-')}, ${r[4].replace('_', ' ')} quality, ${r[5]} MB`] as const),
    languages: PIPER_LANGUAGES as unknown as [string, string][], voiceLanguage: piperLanguageOf, defaultVoice: 'en_US-ryan-medium', speed: [0.6, 1.6],
  },
  supertonic: {
    id: 'supertonic', label: 'Supertonic', title: 'Supertonic voices (free, in your browser)', kind: 'free', paid: false, envs: ['wasm'], modelMB: SUPERTONIC_MB,
    modelName: 'Supertonic 3 (31 languages, 10 voices)', licence: '', perVoiceModel: false, dictionary: true,
    capabilities: { wordTimestamps: 'aligned', speed: true, pitch: false, pronunciation: true },
    voices: SUPERTONIC_VOICE_LIST, languages: SUPERTONIC_LANGUAGES, voiceLanguage: () => '', voicesSpeakAll: true, defaultVoice: 'F1', speed: [0.5, 2],
  },
  headtts: {
    id: 'headtts', label: 'HeadTTS', title: 'HeadTTS timed voices (free, in your browser)', kind: 'free', paid: false, envs: ['wasm'], modelMB: HEAD_MODEL_MB,
    modelName: 'HeadTTS (Kokoro with word timing, English)', licence: '', perVoiceModel: false, dictionary: true,
    capabilities: { wordTimestamps: 'native', speed: true, pitch: false, pronunciation: true },
    voices: HEAD_VOICE_LIST, languages: [['en', 'English']], voiceLanguage: () => 'en', defaultVoice: 'af_heart', speed: [0.6, 1.5],
  },
}

export const PROVIDER_IDS = Object.keys(DEFS) as ProviderId[]
export const FREE_PROVIDER_IDS = PROVIDER_IDS.filter((id) => DEFS[id].kind === 'free')
export const providerDef = (id: string): ProviderDef | null => DEFS[id as ProviderId] ?? null
export const providerLabel = (id: string) => DEFS[id as ProviderId]?.label ?? String(id)
export const isPaidProvider = (id: string) => !!DEFS[id as ProviderId]?.paid
export const usesDictionary = (id: string) => !!DEFS[id as ProviderId]?.dictionary

const NAMES = new Map<string, string>()
for (const def of Object.values(DEFS)) for (const [c, n] of def.languages) NAMES.set(c, n)
export const languageName = (code: string) => NAMES.get(code) ?? String(code).toUpperCase()
export const isRtl = (code: string) => ['ar', 'he', 'fa', 'ur'].includes(code)

export function providerLanguages(id: string): string[] { return DEFS[id as ProviderId]?.languages.map(([c]) => c) ?? [] }

/** Every language any provider offers, with the providers that offer it. Built from the providers' own lists, never typed in twice. */
export function languageList(): { code: string; name: string; rtl: boolean; providers: ProviderId[] }[] {
  const map = new Map<string, ProviderId[]>()
  for (const id of PROVIDER_IDS) for (const c of providerLanguages(id)) map.set(c, [...(map.get(c) ?? []), id])
  return [...map.entries()].map(([code, providers]) => ({ code, name: languageName(code), rtl: isRtl(code), providers })).sort((a, b) => a.name.localeCompare(b.name))
}

export const voiceKey = (provider: string, id: string) => `${provider}:${id}`
export function parseVoiceKey(key: string): { provider: string; voice: string } | null {
  const i = String(key || '').indexOf(':')
  return i > 0 ? { provider: key.slice(0, i), voice: key.slice(i + 1) } : null
}

/** The voices of a provider that speak `language` (the panel's Voice list). */
export function voicesFor(provider: string, language: string): ReadonlyArray<readonly [string, string]> {
  const def = providerDef(provider)
  if (!def) return []
  if (def.voicesSpeakAll) return def.languages.some(([c]) => c === language) ? def.voices : []
  return def.voices.filter(([id]) => def.voiceLanguage(id) === language)
}

/** Voices as records the library list can filter: provider, language, locale and size. */
export function providerVoices(provider: string): { key: string; provider: string; id: string; label: string; language: string; locale: string | null; modelMB: number }[] {
  const def = providerDef(provider)
  if (!def) return []
  return def.voices.map(([id, label]) => {
    const row = provider === 'piper' ? (PIPER_VOICE_ROWS as unknown as (string | number)[][]).find((r) => r[0] === id) : null
    return { key: voiceKey(provider, id), provider, id, label, language: def.voicesSpeakAll ? 'multi' : def.voiceLanguage(id), locale: row ? String(row[2]) : def.voicesSpeakAll ? null : id[0] === 'b' ? 'en_GB' : 'en_US', modelMB: def.perVoiceModel ? Number(piperVoiceMB(id)) : def.modelMB }
  })
}

type Store = Pick<Storage, 'getItem'> | null | undefined
const read = (storage: Store, key: string) => { try { return storage?.getItem(key) } catch { return null } }

/** Model size, requirement and download state for a provider (and voice, for per-voice models). */
export function modelStatus(provider: string, voice: string, storage: Store = globalThis.localStorage) {
  const def = providerDef(provider)
  if (!def) return { state: 'unknown' as const, sizeMB: 0, requirement: '' }
  const sizeMB = def.perVoiceModel ? Number(piperVoiceMB(voice)) : def.modelMB
  const done = provider === 'piper' ? piperVoiceDownloaded(voice, storage as never) : provider === 'supertonic' ? supertonicDownloaded(storage as never) : provider === 'headtts' ? headDownloaded(storage as never) : (() => { const raw = read(storage, 'cinegen.localai.audio.consent.v1'); return !!raw && /kokoro/i.test(raw) })()
  return { state: (done ? 'downloaded' : 'not-downloaded') as 'downloaded' | 'not-downloaded', sizeMB, requirement: `${def.modelName}: one-time ${sizeMB} MB download to this browser, then offline` }
}

/** Is this provider + voice + language a real combination? Never answers "use another one"; says what is wrong. */
export function checkChoice({ provider, voice, language }: { provider: string; voice: string; language?: string }): { ok: true } | { ok: false; reason: string } {
  const def = providerDef(provider)
  if (!def) return { ok: false, reason: provider ? `"${provider}" is not a speech engine here. Pick one of: ${PROVIDER_IDS.map((id) => DEFS[id].label).join(', ')}. No other engine is tried for you.` : 'Pick a voice provider.' }
  if (language && !def.languages.some(([c]) => c === language)) return { ok: false, reason: `${def.label} does not offer ${languageName(language)}. Pick another language or engine.` }
  if (!def.voices.some(([id]) => id === voice)) return { ok: false, reason: `The voice "${voice}" is not one of ${def.label}'s voices. Pick a voice from the list.` }
  if (language && !def.voicesSpeakAll && def.voiceLanguage(voice) !== language) return { ok: false, reason: `The voice "${voice}" does not speak ${languageName(language)}. Pick a ${languageName(language)} voice.` }
  return { ok: true }
}

/**
 * Automatic engine choice among the FREE in-browser engines. Never picks a paid engine (none exist here) and never changes anything on its own:
 * the caller shows the choice and its reason, and the person applies it.
 */
export function selectProvider({ language = 'en', provider, installedOnly = false, storage = globalThis.localStorage }: { language?: string; provider?: string; installedOnly?: boolean; storage?: Store } = {}) {
  const skipped: string[] = []
  const candidates = FREE_PROVIDER_IDS.filter((id) => (!provider || provider === id)).filter((id) => {
    const def = DEFS[id]
    if (!def.languages.some(([c]) => c === language)) { skipped.push(`${def.label}: does not offer ${languageName(language)}`); return false }
    if (installedOnly && modelStatus(id, def.defaultVoice, storage).state !== 'downloaded') { skipped.push(`${def.label}: not downloaded yet`); return false }
    return true
  })
  if (!candidates.length) return { ok: false as const, reason: `No free in-browser voice speaks ${languageName(language)}${skipped.length ? ` (${skipped.join('; ')})` : ''}.`, skipped }
  const pick = candidates[0]
  return { ok: true as const, provider: pick, reason: `${DEFS[pick].label} is free, runs in this browser and speaks ${languageName(language)}.`, skipped }
}

/** What the "About this engine" card shows: every field comes from the definition, none is typed again in the UI. */
export function providerCard(provider: string, voice: string, storage: Store = globalThis.localStorage) {
  const def = providerDef(provider)
  if (!def) return null
  const m = modelStatus(provider, voice, storage)
  return { provider: def.id, label: def.label, model: def.modelName, licence: def.licence, runsOn: def.envs.map((e) => e.toUpperCase()).join(' or '), free: true, sizeMB: m.sizeMB, downloadState: m.state, languages: def.languages.length, voices: def.voices.length, speed: def.speed, wordTimestamps: def.capabilities.wordTimestamps, pronunciation: def.capabilities.pronunciation }
}

export interface SpeechRequest { provider: string; voice: string; language?: string; text: string; speed?: number }
export interface SpeechAudio { samples: Float32Array; sampleRate: number; /** Word times the engine itself reported (HeadTTS only), in seconds from the start of this audio. */ words?: WordTime[] }
export interface DispatchDeps {
  /** Kokoro runs through the app's audio model manager (LocalVoiceEngine), which the panel owns. */
  kokoro?: (req: SpeechRequest, signal?: AbortSignal) => Promise<SpeechAudio>
  piper?: PiperOptions
  supertonic?: SupertonicOptions
  headtts?: HeadOptions
  decode?: (wav: Blob) => Promise<SpeechAudio>
  /** Frees the Kokoro model's memory (files stay cached). Called when another engine takes over. */
  releaseKokoro?: () => void | Promise<void>
  signal?: AbortSignal
  onProgress?: (message: string, fraction?: number) => void
}

/** Decodes a WAV blob to mono samples with the browser's decoder. */
export async function decodeWavToMono(wav: Blob, Ctx: typeof AudioContext = globalThis.AudioContext || (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext as typeof AudioContext): Promise<SpeechAudio> {
  if (!Ctx) throw new Error('This browser cannot decode audio.')
  const ctx = new Ctx()
  try {
    const buf = await ctx.decodeAudioData(await wav.arrayBuffer())
    const out = new Float32Array(buf.length)
    for (let c = 0; c < buf.numberOfChannels; c++) { const ch = buf.getChannelData(c); for (let i = 0; i < out.length; i++) out[i] += ch[i] / buf.numberOfChannels }
    return { samples: out, sampleRate: buf.sampleRate }
  } finally { void ctx.close?.().catch?.(() => undefined) }
}

/**
 * Only one heavy engine stays in memory. The engines that ran in this page are remembered here; when a line goes to a different engine, the
 * others are released (worker terminated, model freed). Downloaded files stay cached, so coming back never downloads again.
 */
const resident = new Set<ProviderId>()
export const residentEngines = (): ProviderId[] => [...resident]

export async function releaseEnginesExcept(active: string, deps: Pick<DispatchDeps, 'releaseKokoro'> = {}): Promise<void> {
  for (const id of [...resident]) {
    if (id === active) continue
    resident.delete(id)
    try {
      if (id === 'piper') terminatePiperWorker()
      else if (id === 'supertonic') terminateSupertonicWorker()
      else if (id === 'headtts') (await import('./headRuntime')).disposeHead()
      else if (id === 'kokoro') await deps.releaseKokoro?.()
    } catch { /* releasing is best effort: the next engine still runs */ }
  }
}

/** Dispatches one line through the registered engine. Checks the choice first; a failure is reported, never retried on another engine. */
export async function dispatchSpeech(req: SpeechRequest, deps: DispatchDeps = {}): Promise<SpeechAudio> {
  const ok = checkChoice(req)
  if (!ok.ok) throw new Error(ok.reason)
  const def = DEFS[req.provider as ProviderId]
  // Say so before anything is downloaded; a missing capability never switches to another (or a paid) engine.
  if (req.provider !== 'kokoro') {
    if (typeof WebAssembly === 'undefined') throw new Error(`${def.label} needs WebAssembly, which this browser does not offer. Nothing was downloaded and no other voice (paid or free) was used. Try a current Chrome, Edge, Firefox or Safari.`)
  }
  await releaseEnginesExcept(req.provider, deps)
  resident.add(req.provider as ProviderId)
  const speed = Math.min(def.speed[1], Math.max(def.speed[0], req.speed ?? 1))
  if (req.provider === 'kokoro') {
    if (!deps.kokoro) throw new Error('The Kokoro voice is not ready. Download the voice model first.')
    return deps.kokoro({ ...req, speed }, deps.signal)
  }
  if (req.provider === 'supertonic') {
    const wav = await generateSupertonicSpeech({ text: req.text, voice: req.voice, language: req.language ?? 'en', speed }, { ...deps.supertonic, signal: deps.signal, onProgress: (p) => deps.onProgress?.(`Downloading Supertonic ${Math.round((p.progress ?? 0) * 100)}%`, p.progress) })
    return (deps.decode ?? decodeWavToMono)(wav)
  }
  if (req.provider === 'headtts') {
    return generateHeadSpeech({ text: req.text, voice: req.voice, speed }, { ...deps.headtts, signal: deps.signal, onProgress: (p) => deps.onProgress?.(`Downloading HeadTTS ${Math.round((p.loaded / p.total) * 100)}%`, p.loaded / p.total) })
  }
  const wav = await generatePiperSpeech({ text: req.text, voice: req.voice, speed }, { ...deps.piper, signal: deps.signal, onProgress: (p) => deps.onProgress?.(`Downloading ${req.voice} ${Math.round((p.progress ?? 0) * 100)}%`, p.progress) })
  return (deps.decode ?? decodeWavToMono)(wav)
}
