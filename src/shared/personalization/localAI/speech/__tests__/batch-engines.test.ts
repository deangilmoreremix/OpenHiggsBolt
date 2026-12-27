import { beforeEach, describe, expect, it, vi } from 'vitest'

const terminate = vi.hoisted(() => ({ piper: vi.fn(), supertonic: vi.fn(), head: vi.fn() }))
vi.mock('../piperWorkerClient', () => ({ runPiperTask: vi.fn(), terminatePiperWorker: terminate.piper }))
vi.mock('../supertonicWorkerClient', () => ({ runSupertonicTask: vi.fn(), terminateSupertonicWorker: terminate.supertonic }))
vi.mock('../headRuntime', () => ({ synthesizeHead: vi.fn(), disposeHead: terminate.head }))

import * as R from '../speechRegistry'
import { clearVoicedSentences } from '../speakLine'
import { BatchPersonalizationQueue, memoryQueueStore, type BatchRecord } from '../../batch/BatchPersonalizationQueue'
import { memoryBlobStore, speechProcessor } from '../../batch/speechBatch'

const store = () => { const m = new Map<string, string>(); return { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, v: string) => { m.set(k, v) } } }
const tone = (n = 24000) => new Float32Array(n).fill(0.2)
const rec = (id: string, name: string, business: string, offer: string): BatchRecord => ({ id, label: business, profile: { variables: { firstName: name, businessName: business, offer } } as never })
const ADA = rec('a', 'Ada', 'Analytical Engines', 'zephyr discount')
const GRACE = rec('g', 'Grace', 'Compiler Works', 'quokka bundle')
const SCRIPT = 'Hi {{firstName}}, {{businessName}} gets the {{offer}}.'

beforeEach(() => { clearVoicedSentences(); vi.clearAllMocks(); vi.stubGlobal('fetch', vi.fn(async () => { throw new Error('network must not be used') })) })

async function runBatch(provider: string, voice: string, language: string, deps: Record<string, unknown>) {
  const texts: Array<{ text: string; voice: string; language: string }> = []
  const q = new BatchPersonalizationQueue({
    store: memoryQueueStore(), concurrency: 1, maxRetries: 0, resolveRecord: () => undefined,
    processor: speechProcessor({ engine: { synthesize: vi.fn() } as never, blobs: memoryBlobStore(), script: SCRIPT, voice, provider, language, batchId: 'b', decode: async () => ({ samples: tone(), sampleRate: 24000 }), ...deps } as never),
  })
  q.add([ADA, GRACE])
  await new Promise<void>((res) => { q.subscribe(() => { if (q.getState() === 'finished' || q.getState() === 'cancelled') res() }); q.start() })
  return { q, texts }
}

describe('batch per recipient, each free engine', () => {
  it.each([
    ['supertonic', 'F2', 'fr'],
    ['headtts', 'am_adam', 'en'],
  ])('%s: each recipient hears only their own details, with the chosen voice and language', async (provider, voice, language) => {
    const seen: Array<{ text: string; voice: string; language?: string }> = []
    const rt = async (input: { text: string; voice: string; language?: string }) => { seen.push(input); return { samples: tone(), sampleRate: 24000, duration: 1, timing: { words: [], wtimes: [], wdurations: [], phonemes: [], visemes: [], vtimes: [], vdurations: [] }, wav: new Blob(['x']) } }
    const deps = provider === 'supertonic'
      ? { supertonic: { storage: store(), confirmDownload: async () => true, run: async (_t: string, input: never) => rt(input) } }
      : { headtts: { storage: store(), confirmDownload: async () => true, run: rt } }
    const { q } = await runBatch(provider, voice, language, deps)
    expect(q.counts()).toMatchObject({ done: 2, failed: 0 })
    expect(seen).toHaveLength(2)
    expect(seen.every((s) => s.voice === voice)).toBe(true)
    if (provider === 'supertonic') expect(seen.every((s) => s.language === language)).toBe(true)
    const [a, g] = seen.map((s) => s.text)
    expect(a).toMatch(/Ada.*Analytical Engines.*zephyr discount/)
    expect(g).toMatch(/Grace.*Compiler Works.*quokka bundle/)
    expect(a).not.toMatch(/Grace|Compiler|quokka/)
    expect(g).not.toMatch(/Ada|Analytical|zephyr/)
    expect(fetch).not.toHaveBeenCalled()
  })

  it('kokoro: each recipient is voiced with their own details and the chosen voice; no network', async () => {
    const calls: Array<{ script: string; voice: string }> = []
    const engine = { synthesize: vi.fn(async (r: { script: string; voice: string }) => { calls.push(r); return { samples: tone(), sampleRate: 24000 } }) }
    const { q } = await runBatch('kokoro', 'am_michael', 'en', { engine })
    expect(q.counts()).toMatchObject({ done: 2, failed: 0 })
    expect(calls.map((c) => c.voice)).toEqual(['am_michael', 'am_michael'])
    expect(calls[0].script).toMatch(/Ada.*Analytical Engines/); expect(calls[0].script).not.toMatch(/Grace|Compiler|quokka/)
    expect(calls[1].script).toMatch(/Grace.*Compiler Works/); expect(calls[1].script).not.toMatch(/Ada|Analytical|zephyr/)
    expect(fetch).not.toHaveBeenCalled()
  })
})

describe('failure, cancel and retry', () => {
  it('a failing free engine fails the job; no other engine and no paid route is called; Retry runs the same engine again', async () => {
    let fail = true; const run = vi.fn(async () => { if (fail) throw new Error('The voice returned no audio.'); return { samples: tone(), sampleRate: 24000, duration: 1, timing: { words: [], wtimes: [], wdurations: [], phonemes: [], visemes: [], vtimes: [], vdurations: [] } } })
    const kokoro = vi.fn()
    const { q } = await runBatch('headtts', 'af_heart', 'en', { engine: { synthesize: kokoro }, headtts: { storage: store(), confirmDownload: async () => true, run } })
    expect(q.counts()).toMatchObject({ done: 0, failed: 2 })
    expect(q.getJobs()[0].error).toMatch(/no audio/)
    expect(kokoro).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled(); expect(terminate.piper).not.toHaveBeenCalled()
    fail = false
    await new Promise<void>((res) => { q.subscribe(() => { if (q.getState() === 'finished') res() }); q.retryFailed(); q.resume() })
    expect(q.counts()).toMatchObject({ done: 2, failed: 0 })
    expect(run).toHaveBeenCalledTimes(4)
  })

  it('cancel mid-batch stops the running line and the rest; none counts as done; retry completes them', async () => {
    let release!: () => void; let started!: () => void; const s = new Promise<void>((r) => { started = r })
    let first = true
    const run = vi.fn(async (_i: unknown, o?: { signal?: AbortSignal }) => {
      if (first) { first = false; started(); await new Promise<void>((res, rej) => { release = res; o?.signal?.addEventListener('abort', () => rej(Object.assign(new Error('Cancelled'), { name: 'AbortError' }))) }) }
      return { samples: tone(), sampleRate: 24000, duration: 1, timing: { words: [], wtimes: [], wdurations: [], phonemes: [], visemes: [], vtimes: [], vdurations: [] } }
    })
    const blobs = memoryBlobStore(); const put = vi.spyOn(blobs, 'put')
    const q = new BatchPersonalizationQueue({ store: memoryQueueStore(), concurrency: 1, maxRetries: 0, resolveRecord: () => undefined, processor: speechProcessor({ engine: { synthesize: vi.fn() } as never, blobs, script: SCRIPT, voice: 'af_heart', provider: 'headtts', language: 'en', batchId: 'c', headtts: { storage: store(), confirmDownload: async () => true, run } }) })
    q.add([ADA, GRACE]); q.start(); await s
    q.cancel()
    await new Promise((r) => setTimeout(r, 20))
    release?.()
    expect(q.counts().done).toBe(0)
    expect(put).not.toHaveBeenCalled()
    expect(q.getJobs().every((j) => j.status === 'cancelled')).toBe(true)
    await new Promise<void>((res) => { q.subscribe(() => { if (q.getState() === 'finished') res() }); q.retryFailed(); q.resume() })
    expect(q.counts()).toMatchObject({ done: 2, cancelled: 0 })
  })
})

describe('one heavy engine in memory', () => {
  const ok = { samples: tone(), sampleRate: 24000 }
  const deps = (extra: object = {}) => ({
    kokoro: async () => ok, releaseKokoro: vi.fn(),
    supertonic: { storage: store(), confirmDownload: async () => true, run: async () => ({ wav: new Blob(['x']) }) },
    headtts: { storage: store(), confirmDownload: async () => true, run: async () => ({ ...ok, duration: 1, timing: { words: [], wtimes: [], wdurations: [], phonemes: [], visemes: [], vtimes: [], vdurations: [] } }) },
    decode: async () => ok, ...extra,
  })
  it('switching engines releases the engine that ran before (workers terminated, Kokoro freed) and keeps files cached', async () => {
    const d = deps()
    await R.releaseEnginesExcept('none'); vi.clearAllMocks() // start clean
    await R.dispatchSpeech({ provider: 'kokoro', voice: 'af_heart', language: 'en', text: 'a' }, d)
    await R.dispatchSpeech({ provider: 'supertonic', voice: 'F1', language: 'en', text: 'a' }, d)
    expect(d.releaseKokoro).toHaveBeenCalledTimes(1)
    expect(R.residentEngines()).toEqual(['supertonic'])
    await R.dispatchSpeech({ provider: 'headtts', voice: 'af_heart', language: 'en', text: 'a' }, d)
    expect(terminate.supertonic).toHaveBeenCalledTimes(1)
    expect(R.residentEngines()).toEqual(['headtts'])
    await R.dispatchSpeech({ provider: 'kokoro', voice: 'af_heart', language: 'en', text: 'a' }, d)
    expect(terminate.head).toHaveBeenCalledTimes(1)
    await R.dispatchSpeech({ provider: 'kokoro', voice: 'af_heart', language: 'en', text: 'b' }, d)
    expect(terminate.head).toHaveBeenCalledTimes(1) // same engine again: nothing released
  })
})

describe('unsupported choices are clear errors, never swapped', () => {
  it('names the problem and what to pick for an unknown engine, language or voice', async () => {
    const d = { kokoro: vi.fn(), releaseKokoro: vi.fn() }
    await expect(R.dispatchSpeech({ provider: 'elevenlabs', voice: 'x', language: 'en', text: 'a' }, d)).rejects.toThrow(/"elevenlabs" is not a speech engine here.*Kokoro, Piper, Supertonic, HeadTTS/)
    await expect(R.dispatchSpeech({ provider: 'kokoro', voice: 'af_heart', language: 'ja', text: 'a' }, d)).rejects.toThrow(/Kokoro does not offer Japanese/)
    await expect(R.dispatchSpeech({ provider: 'supertonic', voice: 'Z9', language: 'en', text: 'a' }, d)).rejects.toThrow(/not one of Supertonic's voices/)
    await expect(R.dispatchSpeech({ provider: 'headtts', voice: 'af_heart', language: 'fr', text: 'a' }, d)).rejects.toThrow(/HeadTTS does not offer French/)
    expect(d.kokoro).not.toHaveBeenCalled(); expect(fetch).not.toHaveBeenCalled(); expect(R.PROVIDER_IDS.every((id) => !R.isPaidProvider(id))).toBe(true)
  })
})

describe('duration fitting uses the measured audio', () => {
  it('the batch result and the spoken line report the length of the samples the voice returned, speaking once per line', async () => {
    const synth = vi.fn(async () => ({ samples: tone(36000), sampleRate: 24000 })) // 1.5 s, whatever the text length suggests
    const blobs = memoryBlobStore()
    const out = await speechProcessor({ engine: { synthesize: synth } as never, blobs, script: 'Hi {{firstName}}.', voice: 'af_heart', provider: 'kokoro', language: 'en', batchId: 'd' })(ADA, { signal: new AbortController().signal, attempt: 1, onProgress: () => undefined })
    expect(out.durationSec).toBe(1.5)
    expect(synth).toHaveBeenCalledTimes(1)
    expect((await blobs.get(out.audioKey))!.size).toBe(44 + 36000 * 2)
  })
})
