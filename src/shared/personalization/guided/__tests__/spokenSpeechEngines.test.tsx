// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({ run: vi.fn(), addAudioTrack: vi.fn(async () => undefined) }))

vi.mock('../../DemoPersonalizeProvider', () => ({
  useDemoPersonalize: () => ({ clientForm: { name: 'Ada Lovelace', businessName: 'Analytical Engines' }, source: { id: 's1', sourceMedia: 'https://cdn.test/v.mp4' }, previewVideo: null, addAudioTrack: h.addAudioTrack, updatePreviewComposition: vi.fn(), previewSettings: { audioTracks: [] }, removeAudioTrack: vi.fn() }),
}))
vi.mock('../../localAI/voice/useLocalVoice', () => ({
  useLocalVoice: () => ({ engine: { cancelAll: vi.fn() }, state: { consent: false, status: 'absent', cached: false, progress: 0, message: '' }, ensure: async () => { throw new Error('Kokoro must not start when Piper is chosen') } }),
}))
vi.mock('../../localAI/speech/supertonicWorkerClient', () => ({ runSupertonicTask: (...a: unknown[]) => h.run(...a), terminateSupertonicWorker: vi.fn() }))
vi.mock('../../localAI/speech/piperWorkerClient', () => ({ runPiperTask: (...a: unknown[]) => h.run(...a), terminatePiperWorker: vi.fn() }))

import { SpokenPersonalizationPanel } from '../SpokenPersonalizationPanel'
import { clearVoicedSentences } from '../../localAI/speech/speakLine'

class FakeAudioContext {
  async decodeAudioData() { const n = 2205; const d = new Float32Array(n).fill(0.3); return { length: n, sampleRate: 22050, numberOfChannels: 1, getChannelData: () => d } }
  async close() { /* nothing */ }
}

const open = () => { render(<SpokenPersonalizationPanel />); fireEvent.click(screen.getByTestId('spoken-toggle')) }

beforeEach(() => {
  clearVoicedSentences(); localStorage.clear(); vi.clearAllMocks()
  ;(globalThis as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext
  h.run.mockImplementation(async () => ({ wav: new Blob([new Uint8Array(8)], { type: 'audio/wav' }) }))
  window.confirm = vi.fn(() => true)
  URL.createObjectURL = vi.fn(() => 'blob:spoken'); URL.revokeObjectURL = vi.fn()
})
afterEach(cleanup)

const usePiper = () => {
  fireEvent.change(screen.getByTestId('spoken-provider'), { target: { value: 'piper' } })
  fireEvent.change(screen.getByTestId('spoken-voice'), { target: { value: 'en_US-ryan-medium' } })
  fireEvent.change(screen.getByTestId('spoken-script'), { target: { value: 'Hello {{firstName}}. Welcome to {{businessName}}.' } })
}

describe('Spoken personalization: free engines from the speech registry', () => {
  it('lists the free engines, switches to Piper without starting Kokoro, and shows its voices and download size', () => {
    open()
    expect(Array.from(screen.getByTestId('spoken-provider').querySelectorAll('option')).map((o) => o.textContent)).toEqual(['Kokoro voices (free, in your browser)', 'Piper voices (free, in your browser)', 'Supertonic voices (free, in your browser)', 'HeadTTS timed voices (free, in your browser)'])
    usePiper()
    expect(screen.getByTestId('spoken-language')).toBeTruthy()
    expect(screen.queryByTestId('spoken-download-btn')).toBeNull() // Kokoro's model download is not asked for
    expect(screen.getByTestId('spoken-engine-card').textContent).toMatch(/Piper.*one-time \d+ MB download.*nothing is sent to a paid service/)
    expect((screen.getByTestId('spoken-preview-btn') as HTMLButtonElement).disabled).toBe(false)
  })

  it('asks for the voice download first, then voices sentence by sentence through the Piper worker', async () => {
    open(); usePiper()
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-result')).toBeTruthy())
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('en_US-ryan-medium'))
    expect(h.run).toHaveBeenCalledTimes(2) // two sentences, two worker calls
    expect(h.run.mock.calls.map((c) => (c[1] as { text: string }).text)).toEqual(['Hello Ada.', 'Welcome to Analytical Engines.'])
    expect(screen.getByTestId('spoken-sentences').querySelectorAll('li')).toHaveLength(2)
    expect(screen.getByTestId('spoken-result').textContent).toMatch(/Hello Ada\. Welcome to Analytical Engines\./)
  })

  it('declining the download generates nothing and never calls another engine', async () => {
    window.confirm = vi.fn(() => false)
    open(); usePiper()
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-error').textContent).toMatch(/not downloaded/))
    expect(h.run).not.toHaveBeenCalled()
  })

  it('voices only the sentence asked for again', async () => {
    open(); usePiper()
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-sentences')).toBeTruthy())
    expect(h.run).toHaveBeenCalledTimes(2)
    fireEvent.click(screen.getByTestId('spoken-again-1'))
    await waitFor(() => expect(h.run).toHaveBeenCalledTimes(3))
    expect((h.run.mock.calls[2][1] as { text: string }).text).toBe('Welcome to Analytical Engines.')
  })

  it('says a saved pronunciation, keeps the written line, and saves it to the dictionary', async () => {
    open(); usePiper()
    fireEvent.change(screen.getByTestId('spoken-script'), { target: { value: 'Hello Nguyen.' } })
    fireEvent.change(screen.getByTestId('spoken-pron'), { target: { value: 'Nguyen = win' } })
    fireEvent.click(screen.getByTestId('spoken-dict-save'))
    expect(JSON.parse(localStorage.getItem('smartSpeech.pronunciations.v1') ?? '[]')).toMatchObject([{ written: 'Nguyen', spoken: 'win', layer: 'global' }])
    fireEvent.change(screen.getByTestId('spoken-pron'), { target: { value: '' } })
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-applied').textContent).toMatch(/Nguyen → win/))
    expect((h.run.mock.calls[0][1] as { text: string }).text).toBe('Hello win.')
  })
})

describe('Spoken personalization: quality check and shorter wording', () => {
  it('shows the quality list for the voiced line, from the real audio and line', async () => {
    open(); usePiper()
    fireEvent.change(screen.getByTestId('spoken-script'), { target: { value: 'Hello Ada. Welcome to Analytical Engines.' } })
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-qa')).toBeTruthy())
    expect(screen.getByTestId('spoken-qa-summary').textContent).toMatch(/passed/)
    expect(screen.getByTestId('spoken-qa-pronunciation').getAttribute('data-status')).toBe('review')
    expect(screen.getByTestId('spoken-qa-fit').getAttribute('data-status')).toBe('not-checked')
    expect(screen.getByTestId('spoken-qa-pass-tokens')).toBeTruthy()
    expect(screen.getByTestId('spoken-qa-pass-silent').textContent).toMatch(/RMS/)
  })

  it('Supertonic: switching keeps a valid language and voice, shows 398 MB, asks first, then voices in the chosen language', async () => {
    open()
    fireEvent.change(screen.getByTestId('spoken-provider'), { target: { value: 'supertonic' } })
    expect(screen.getByTestId('spoken-engine-card').textContent).toMatch(/Supertonic.*one-time 398 MB download/)
    expect((screen.getByTestId('spoken-language') as HTMLSelectElement).options).toHaveLength(31)
    fireEvent.change(screen.getByTestId('spoken-language'), { target: { value: 'es' } })
    expect((screen.getByTestId('spoken-voice') as HTMLSelectElement).options).toHaveLength(10)
    fireEvent.change(screen.getByTestId('spoken-script'), { target: { value: 'Hola Ana.' } })
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-result')).toBeTruthy())
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('398 MB'))
    expect(h.run).toHaveBeenCalledWith('speak', expect.objectContaining({ voice: 'F1', language: 'es', text: 'Hola Ana.' }), expect.anything())
  })

  it('Supertonic: declining the 398 MB download starts nothing and shows the message', async () => {
    window.confirm = vi.fn(() => false)
    open()
    fireEvent.change(screen.getByTestId('spoken-provider'), { target: { value: 'supertonic' } })
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-error').textContent).toMatch(/not downloaded/))
    expect(h.run).not.toHaveBeenCalled()
  })

  it('Supertonic: a worker failure is shown as is and no other engine is tried', async () => {
    h.run.mockImplementation(async () => { throw new Error('onnx/vocoder.onnx has the wrong size (1 bytes, expected 101424195). Try the download again.') })
    open()
    fireEvent.change(screen.getByTestId('spoken-provider'), { target: { value: 'supertonic' } })
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-error').textContent).toMatch(/wrong size/))
  })

  it('HeadTTS: English only (no language list), 20 voices, 92 MB', () => {
    open()
    fireEvent.change(screen.getByTestId('spoken-provider'), { target: { value: 'headtts' } })
    expect(screen.queryByTestId('spoken-language')).toBeNull()
    expect((screen.getByTestId('spoken-voice') as HTMLSelectElement).options).toHaveLength(20)
    expect(screen.getByTestId('spoken-engine-card').textContent).toMatch(/HeadTTS.*one-time 92 MB download/)
  })
})
