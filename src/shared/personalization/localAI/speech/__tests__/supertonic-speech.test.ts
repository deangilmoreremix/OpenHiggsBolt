import { describe, expect, it, vi } from 'vitest'
import { generateSupertonicSpeech, supertonicDownloaded, SUPERTONIC_MB } from '../supertonicSpeech'
import { SUPERTONIC_FILES, SUPERTONIC_LANGS, SUPERTONIC_VOICES, SUPERTONIC_BASE } from '../supertonicCore.js'
import * as R from '../speechRegistry'

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } } }
const run = vi.fn(async () => ({ wav: new Blob([new Uint8Array(4)], { type: 'audio/wav' }) }))

describe('Supertonic registry entry', () => {
  it('is a free in-browser engine with 10 voices and 31 languages, every voice speaking every language', () => {
    const def = R.providerDef('supertonic')!
    expect(def).toMatchObject({ kind: 'free', paid: false, envs: ['wasm'], defaultVoice: 'F1' })
    expect(def.voices.map(([id]) => id)).toEqual([...SUPERTONIC_VOICES])
    expect(def.languages).toHaveLength(31)
    expect(def.languages.map(([c]) => c).sort()).toEqual([...SUPERTONIC_LANGS].sort())
    expect(R.voicesFor('supertonic', 'ar')).toHaveLength(10)
    expect(R.voicesFor('supertonic', 'xx')).toEqual([])
    expect(R.checkChoice({ provider: 'supertonic', voice: 'M3', language: 'ja' })).toEqual({ ok: true })
  })
  it('refuses a voice or language it does not have instead of swapping it', () => {
    expect(R.checkChoice({ provider: 'supertonic', voice: 'F9', language: 'en' })).toMatchObject({ ok: false, reason: expect.stringMatching(/not one of Supertonic/) })
    expect(R.checkChoice({ provider: 'supertonic', voice: 'F1', language: 'sw' })).toMatchObject({ ok: false, reason: expect.stringMatching(/does not offer/) })
  })
  it('shows the real size of the four files: about 398 MB', () => {
    expect(SUPERTONIC_FILES).toHaveLength(4)
    expect(SUPERTONIC_MB).toBe(398)
    expect(R.modelStatus('supertonic', 'F1', store())).toMatchObject({ state: 'not-downloaded', sizeMB: 398 })
    expect(SUPERTONIC_BASE).toMatch(/^https:\/\/huggingface\.co\//)
  })
})

describe('Supertonic consent, switching and failure', () => {
  it('asks once with the size, remembers the yes, and passes voice, language and speed to the worker', async () => {
    const storage = store(); const confirmDownload = vi.fn(async () => true)
    expect(supertonicDownloaded(storage)).toBe(false)
    await generateSupertonicSpeech({ text: 'Hola', voice: 'F2', language: 'es', speed: 1.1 }, { storage, confirmDownload, run })
    expect(confirmDownload).toHaveBeenCalledWith({ sizeMB: 398 })
    expect(run).toHaveBeenCalledWith('speak', { text: 'Hola', voice: 'F2', language: 'es', speed: 1.1 }, expect.anything())
    expect(supertonicDownloaded(storage)).toBe(true)
    await generateSupertonicSpeech({ text: 'Hola', voice: 'F2', language: 'es' }, { storage, confirmDownload, run })
    expect(confirmDownload).toHaveBeenCalledTimes(1)
  })
  it('declining downloads nothing and starts no worker', async () => {
    const r = vi.fn()
    await expect(generateSupertonicSpeech({ text: 'x', voice: 'F1', language: 'en' }, { storage: store(), confirmDownload: async () => false, run: r })).rejects.toThrow(/not downloaded/)
    expect(r).not.toHaveBeenCalled()
    const c = new AbortController(); c.abort()
    await expect(generateSupertonicSpeech({ text: 'x', voice: 'F1', language: 'en' }, { signal: c.signal, run: r })).rejects.toMatchObject({ name: 'AbortError' })
  })
  it('a failing worker reports its message and never calls another engine', async () => {
    let kokoro = false, piper = false
    await expect(R.dispatchSpeech({ provider: 'supertonic', voice: 'F1', language: 'en', text: 'Hi' }, {
      kokoro: async () => { kokoro = true; return { samples: new Float32Array(1), sampleRate: 1 } },
      piper: { storage: store(), confirmDownload: async () => { piper = true; return true }, run: async () => ({ wav: new Blob() }) },
      supertonic: { storage: store(), confirmDownload: async () => true, run: async () => { throw new Error('F1.json failed its integrity check. It was not used.') } },
    })).rejects.toThrow('integrity check')
    expect(kokoro || piper).toBe(false)
  })
  it('dispatch clamps speed to 0.5 to 2 and hands the WAV to the decoder', async () => {
    const seen: unknown[] = []
    const out = await R.dispatchSpeech({ provider: 'supertonic', voice: 'M1', language: 'de', text: 'Hallo', speed: 5 }, {
      supertonic: { storage: store(), confirmDownload: async () => true, run: async (_t, input) => { seen.push(input); return { wav: new Blob([new Uint8Array(4)]) } } },
      decode: async () => ({ samples: new Float32Array(10), sampleRate: 44100 }),
    })
    expect((seen[0] as { speed: number }).speed).toBe(2)
    expect(out.sampleRate).toBe(44100)
  })
})
