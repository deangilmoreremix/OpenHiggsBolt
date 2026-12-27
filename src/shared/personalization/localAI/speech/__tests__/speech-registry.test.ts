// The speech registry is the single source the Spoken personalization panel uses: language list, voices, model state, automatic choice, fallback policy.
import { describe, expect, it } from 'vitest'
import * as R from '../speechRegistry'

const store = (o: Record<string, string> = {}) => ({ getItem: (k: string) => o[k] ?? null, setItem: (k: string, v: string) => { o[k] = v } })

describe('one registry', () => {
  it('lists only free in-browser engines: no paid provider exists to fall back to', () => {
    expect(R.PROVIDER_IDS).toEqual(['kokoro', 'piper', 'supertonic', 'headtts'])
    expect(R.PROVIDER_IDS.every((id) => !R.isPaidProvider(id))).toBe(true)
    expect(R.FREE_PROVIDER_IDS).toEqual(R.PROVIDER_IDS)
    expect(R.FALLBACK_POLICY.paid).toMatch(/never used/)
  })
  it('language list comes from the providers\' own lists', () => {
    const langs = R.languageList()
    expect(langs.find((l) => l.code === 'ar')).toMatchObject({ name: 'Arabic', rtl: true, providers: ['piper', 'supertonic'] })
    expect(langs.find((l) => l.code === 'en')!.providers).toEqual(['kokoro', 'piper', 'supertonic', 'headtts'])
  })
  it('voices per provider and language', () => {
    expect(R.voicesFor('piper', 'ar').every(([id]) => id.startsWith('ar_'))).toBe(true)
    expect(R.voicesFor('kokoro', 'en')).toHaveLength(12)
    expect(R.voicesFor('kokoro', 'ar')).toEqual([])
    expect(R.providerVoices('piper').find((v) => v.id === 'es_MX-ald-medium')).toMatchObject({ language: 'es', locale: 'es_MX', modelMB: 63 })
    expect(R.parseVoiceKey(R.voiceKey('piper', 'en_US-ryan-medium'))).toEqual({ provider: 'piper', voice: 'en_US-ryan-medium' })
  })
  it('model state: downloaded only when the engine recorded a finished download', () => {
    expect(R.modelStatus('piper', 'en_US-ryan-medium', store()).state).toBe('not-downloaded')
    expect(R.modelStatus('piper', 'en_US-ryan-medium', store({ 'smartSpeech.piperOk:en_US-ryan-medium': '1' })).state).toBe('downloaded')
    expect(R.modelStatus('kokoro', 'af_heart', store({ 'cinegen.localai.audio.consent.v1': '{"kokoro-82m-q8":true}' })).state).toBe('downloaded')
  })
})

describe('fallback policy', () => {
  it('never swaps a voice or a language', () => {
    expect(R.checkChoice({ provider: 'piper', voice: 'en_US-ryan-medium', language: 'ar' })).toMatchObject({ ok: false })
    expect(R.checkChoice({ provider: 'kokoro', voice: 'af_heart', language: 'ar' })).toMatchObject({ ok: false, reason: expect.stringMatching(/does not offer Arabic/) })
    expect(R.checkChoice({ provider: 'piper', voice: 'nope', language: 'en' })).toMatchObject({ ok: false })
    expect(R.checkChoice({ provider: 'piper', voice: 'en_US-ryan-medium', language: 'en' })).toEqual({ ok: true })
  })
  it('a failing free engine reports the failure and never calls another engine', async () => {
    let kokoroCalled = false
    await expect(R.dispatchSpeech({ provider: 'piper', voice: 'en_US-ryan-medium', language: 'en', text: 'Hi' }, {
      kokoro: async () => { kokoroCalled = true; return { samples: new Float32Array(1), sampleRate: 1 } },
      piper: { storage: store(), confirmDownload: async () => true, run: async () => { throw new Error('network down') } },
    })).rejects.toThrow('network down')
    expect(kokoroCalled).toBe(false)
  })
  it('automatic selection only chooses free engines and says why', () => {
    const r = R.selectProvider({ language: 'ar' })
    expect(r).toMatchObject({ ok: true, provider: 'piper' })
    expect(R.selectProvider({ language: 'xx' })).toMatchObject({ ok: false })
    expect(R.selectProvider({ language: 'en', installedOnly: true, storage: store() })).toMatchObject({ ok: false })
  })
  it('the engine card is built from the definition', () => {
    expect(R.providerCard('piper', 'en_US-ryan-medium', store())).toMatchObject({ provider: 'piper', free: true, downloadState: 'not-downloaded', languages: 34 })
  })
})
