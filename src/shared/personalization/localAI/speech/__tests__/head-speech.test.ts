import { describe, expect, it, vi } from 'vitest'
import { generateHeadSpeech, headDownloaded, wordTimesFromHead, HEAD_MODEL_MB } from '../headSpeech'
import * as R from '../speechRegistry'
import { speakLine, clearVoicedSentences } from '../speakLine'

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } } }
const T = { words: ['Hi ', 'Sarah, ', 'welcome.'], wtimes: [440, 692, 1313], wdurations: [272, 641, 900], phonemes: [], visemes: [], vtimes: [], vdurations: [] }
const fakeRun = vi.fn(async () => ({ samples: new Float32Array(24000).fill(0.2), sampleRate: 24000, duration: 1, timing: T }))

describe('HeadTTS registry entry', () => {
  it('is a free English engine with 20 American voices and native word times', () => {
    const def = R.providerDef('headtts')!
    expect(def).toMatchObject({ kind: 'free', paid: false, envs: ['wasm'], defaultVoice: 'af_heart' })
    expect(def.capabilities.wordTimestamps).toBe('native')
    expect(def.voices).toHaveLength(20)
    expect(def.voices.every(([id]) => /^a[fm]_/.test(id))).toBe(true)
    expect(R.voicesFor('headtts', 'en')).toHaveLength(20)
    expect(R.checkChoice({ provider: 'headtts', voice: 'bf_emma', language: 'en' })).toMatchObject({ ok: false })
    expect(R.checkChoice({ provider: 'headtts', voice: 'af_heart', language: 'es' })).toMatchObject({ ok: false, reason: expect.stringMatching(/does not offer Spanish/) })
    expect(R.modelStatus('headtts', 'af_heart', store())).toMatchObject({ state: 'not-downloaded', sizeMB: 92 })
  })
})

describe('HeadTTS consent, timing and failure', () => {
  it('converts milliseconds to seconds', () => {
    expect(wordTimesFromHead(T)[1]).toEqual({ word: 'Sarah,', startSec: 0.692, endSec: 1.333 })
  })
  it('asks with the size, stops when the person says no, remembers a yes', async () => {
    const run = vi.fn()
    await expect(generateHeadSpeech({ text: 'Hi', voice: 'af_heart' }, { storage: store(), confirmDownload: async ({ sizeMB }) => { expect(sizeMB).toBe(HEAD_MODEL_MB); return false }, run })).rejects.toThrow(/not downloaded/)
    expect(run).not.toHaveBeenCalled()
    const storage = store(); const confirmDownload = vi.fn(async () => true)
    const out = await generateHeadSpeech({ text: 'Hi Sarah, welcome.', voice: 'af_heart' }, { storage, confirmDownload, run: fakeRun })
    expect(out.words).toHaveLength(3)
    expect(headDownloaded(storage)).toBe(true)
    await generateHeadSpeech({ text: 'again', voice: 'af_heart' }, { storage, confirmDownload, run: fakeRun })
    expect(confirmDownload).toHaveBeenCalledTimes(1)
  })
  it('honours cancellation before any work', async () => {
    const c = new AbortController(); c.abort()
    await expect(generateHeadSpeech({ text: 'x', voice: 'af_heart' }, { signal: c.signal, run: fakeRun })).rejects.toMatchObject({ name: 'AbortError' })
  })
  it('a failing run reports the failure and calls no other engine', async () => {
    let other = false
    await expect(R.dispatchSpeech({ provider: 'headtts', voice: 'af_heart', language: 'en', text: 'Hi' }, {
      kokoro: async () => { other = true; return { samples: new Float32Array(1), sampleRate: 1 } },
      headtts: { storage: store(), confirmDownload: async () => true, run: async () => { throw new Error('The voice returned no audio.') } },
    })).rejects.toThrow('returned no audio')
    expect(other).toBe(false)
  })
  it('the native word times reach the spoken line, laid out after each sentence start', async () => {
    clearVoicedSentences()
    const line = await speakLine({ script: 'Hi Sarah. Welcome.', profile: {}, provider: 'headtts', voice: 'af_heart', language: 'en', pauseSec: 0.5 }, {
      headtts: { storage: store(), confirmDownload: async () => true, run: async () => ({ samples: new Float32Array(24000).fill(0.2), sampleRate: 24000, duration: 1, timing: { ...T, words: ['Hi ', 'Sarah.'], wtimes: [0, 400], wdurations: [300, 500], wdur: [] } as never }) },
    })
    expect(line.words).toHaveLength(4)
    expect(line.words![2].startSec).toBeCloseTo(1.5, 2) // second sentence starts after 1 s of speech and the 0.5 s pause
    expect(line.label.model).toBe('headtts-kokoro-q8')
  })
  it('engines that report no times leave words empty', async () => {
    clearVoicedSentences()
    const line = await speakLine({ script: 'Hi.', profile: {}, provider: 'supertonic', voice: 'F1', language: 'en' }, {
      supertonic: { storage: store(), confirmDownload: async () => true, run: async () => ({ wav: new Blob([new Uint8Array(4)]) }) },
      decode: async () => ({ samples: new Float32Array(2205).fill(0.3), sampleRate: 22050 }),
    })
    expect(line.words).toBeNull()
  })
  it('regenerated or edited speech gets its own fresh word times, never the previous line\'s', async () => {
    clearVoicedSentences()
    const mk = (text: string) => async () => ({ samples: new Float32Array(24000).fill(0.2), sampleRate: 24000, duration: 1, timing: { ...T, words: text.split(' ').map((w) => w + ' '), wtimes: text.split(' ').map((_, i) => i * 300), wdurations: text.split(' ').map(() => 250), wdur: [] } as never })
    const deps = (text: string) => ({ headtts: { storage: store(), confirmDownload: async () => true, run: mk(text) } })
    const first = await speakLine({ script: 'Hello Ada.', profile: {}, provider: 'headtts', voice: 'af_heart', language: 'en' }, deps('Hello Ada.'))
    expect(first.words!.map((w) => w.word.trim())).toEqual(['Hello', 'Ada.'])
    const edited = await speakLine({ script: 'Bonus for Grace.', profile: {}, provider: 'headtts', voice: 'af_heart', language: 'en' }, deps('Bonus for Grace.'))
    expect(edited.words!.map((w) => w.word.trim())).toEqual(['Bonus', 'for', 'Grace.'])
    // the same sentence voiced again (the engine said it differently this time): the new times replace the cached ones
    const again = await speakLine({ script: 'Hello Ada.', profile: {}, provider: 'headtts', voice: 'af_heart', language: 'en', again: [0] }, { headtts: { storage: store(), confirmDownload: async () => true, run: async () => ({ samples: new Float32Array(24000).fill(0.2), sampleRate: 24000, duration: 1, timing: { ...T, words: ['Hello ', 'Ada.'], wtimes: [100, 600], wdurations: [400, 300], wdur: [] } as never }) } })
    expect(again.words![0].startSec).toBeCloseTo(0.1, 3)
    expect(again.words![1].startSec).toBeCloseTo(0.6, 3)
  })
  it('word times are always inside the audio, in order, and start before they end', async () => {
    const { clampWords } = await import('../speakLine')
    const out = clampWords([{ word: 'a', startSec: -1, endSec: 0.5 }, { word: 'b', startSec: 0.4, endSec: 0.4 }, { word: 'c', startSec: 0.9, endSec: 5 }, { word: 'd', startSec: 7, endSec: 8 }], 2)
    expect(out.map((w) => w.word)).toEqual(['a', 'b', 'c'])
    for (let i = 0; i < out.length; i++) { expect(out[i].startSec).toBeLessThan(out[i].endSec); expect(out[i].endSec).toBeLessThanOrEqual(2); if (i) expect(out[i].startSec).toBeGreaterThanOrEqual(out[i - 1].endSec) }
  })
})
