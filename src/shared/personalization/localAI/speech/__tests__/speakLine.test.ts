// @vitest-environment jsdom
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { speakLine, clearVoicedSentences, voicedSentenceCount, LineError } from '../speakLine'

const tone = (sec: number, rate = 1000, v = 0.5) => ({ samples: new Float32Array(Math.round(sec * rate)).fill(v), sampleRate: rate })
import { profileFromLead } from '../../../registry/variableRegistry'
const profile = profileFromLead({ businessName: 'Acme Dental', contactName: 'Sarah Lee' })
const base = { script: 'Hi {{first_name}}. Welcome to {{business_name}}! Schedule a visit.', profile, provider: 'kokoro', voice: 'af_heart', language: 'en' }

describe('speakLine', () => {
  beforeEach(() => { clearVoicedSentences(); localStorage.clear() })

  it('voices the line sentence by sentence, joins them with a real pause and reports where each sentence sits', async () => {
    const kokoro = vi.fn(async () => tone(1))
    const r = await speakLine({ ...base, pauseSec: 0.5 }, { kokoro })
    expect(kokoro).toHaveBeenCalledTimes(3)
    expect(r.sentences.map((s) => s.text)).toEqual(['Hi Sarah.', 'Welcome to Acme Dental!', 'Schedule a visit.'])
    expect(r.durationSec).toBeCloseTo(3 + 2 * 0.5, 2)
    expect(r.sentences[1].startSec).toBeCloseTo(1.5, 2)
    // the gap is silence
    expect(r.samples[1250]).toBe(0)
  })

  it('voices again only the sentence asked for; the others come from the cache', async () => {
    const kokoro = vi.fn(async () => tone(1))
    const before = voicedSentenceCount()
    await speakLine(base, { kokoro })
    expect(voicedSentenceCount() - before).toBe(3)
    const r = await speakLine({ ...base, again: [1] }, { kokoro })
    expect(kokoro).toHaveBeenCalledTimes(4)
    expect(r.sentences.map((s) => s.reused)).toEqual([true, false, true])
  })

  it('applies the volume, and a changed voice setting voices everything again', async () => {
    const kokoro = vi.fn(async () => tone(1))
    const quiet = await speakLine({ ...base, volume: 0.5 }, { kokoro })
    expect(quiet.samples[10]).toBeCloseTo(0.25, 5)
    await speakLine({ ...base, speed: 1.2 }, { kokoro })
    expect(kokoro).toHaveBeenCalledTimes(6)
  })

  it('tells the voice how to say a word but keeps the written line', async () => {
    const said: string[] = []
    const kokoro = async (req: { text: string }) => { said.push(req.text); return tone(1) }
    const r = await speakLine({ ...base, script: 'Hello Nguyen.', pronunciationText: 'Nguyen = win' }, { kokoro })
    expect(said).toEqual(['Hello win.'])
    expect(r.writtenText).toBe('Hello Nguyen.')
    expect(r.applied).toEqual([{ written: 'Nguyen', spoken: 'win', layer: 'project' }])
    const plain = await speakLine({ ...base, script: 'Hello Nguyen.', pronunciationText: 'Nguyen = win', noDictionary: true }, { kokoro })
    expect(plain.spokenText).toBe('Hello Nguyen.')
  })

  it('refuses missing variables, silence and a stop; nothing is swapped for another engine', async () => {
    await expect(speakLine({ ...base, profile: {} as never }, { kokoro: async () => tone(1) })).rejects.toMatchObject({ code: 'missing-variables' })
    await expect(speakLine({ ...base, script: 'Hi.', provider: 'piper', voice: 'en_US-ryan-medium' }, {
      piper: { storage: { getItem: () => '1', setItem: () => undefined }, run: async () => ({ wav: new Blob([new Uint8Array(4)]) }) }, decode: async () => tone(1, 1000, 0),
    })).rejects.toMatchObject({ code: 'silent-output' })
    const c = new AbortController(); c.abort()
    await expect(speakLine({ ...base, script: 'Hi.' }, { kokoro: async () => tone(1), signal: c.signal })).rejects.toBeInstanceOf(LineError)
    await expect(speakLine({ ...base, script: 'Hi.', provider: 'piper', voice: 'en_US-ryan-medium', language: 'ar' }, {})).rejects.toThrow(/does not speak Arabic|does not offer/)
  })

  it('clearVoicedSentences drops every recipient-specific sentence (Clear batch purge)', async () => {
    const kokoro = vi.fn(async () => tone(1))
    await speakLine(base, { kokoro })
    await speakLine(base, { kokoro })
    expect(kokoro).toHaveBeenCalledTimes(3) // second run served from the cache
    clearVoicedSentences()
    await speakLine(base, { kokoro })
    expect(kokoro).toHaveBeenCalledTimes(6)
  })
})
