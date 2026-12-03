// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({
  addAudioTrack: vi.fn(async () => undefined),
  updatePreviewComposition: vi.fn(),
  transcribe: vi.fn(),
  consent: false,
  prepare: vi.fn(async () => { h.consent = true }),
  synthesize: vi.fn(),
  tracks: [] as Array<{ id: string; name: string }>,
  client: { name: 'Ada Lovelace', businessName: 'Analytical Engines' } as Record<string, string>,
}))

vi.mock('../../DemoPersonalizeProvider', () => ({
  useDemoPersonalize: () => ({
    clientForm: h.client, source: { id: 's1', sourceMedia: 'https://cdn.test/v.mp4' }, previewVideo: null,
    addAudioTrack: h.addAudioTrack, updatePreviewComposition: h.updatePreviewComposition,
    previewSettings: { audioTracks: h.tracks }, removeAudioTrack: vi.fn(),
  }),
}))
vi.mock('../../localAI/audio/decodeToMono', () => ({ decodeToMono: async () => ({ samples: new Float32Array(16000), sampleRate: 16000, durationSec: 1 }) }))
vi.mock('../../localAI/audio/personalizeSoundtrack', async () => {
  const real = await vi.importActual<typeof import('../../localAI/audio/personalizeSoundtrack')>('../../localAI/audio/personalizeSoundtrack')
  return { ...real, buildPersonalizedSoundtrack: async () => ({ samples: new Float32Array(16000), sampleRate: 16000, warnings: [], windows: [], driftSec: 0 }) }
})
vi.mock('../../localAI/transcribe', () => ({
  transcribeVideo: (...a: unknown[]) => h.transcribe(...a),
  WHISPER_CHOICES: [{ id: 'onnx-community/whisper-base_timestamped', label: 'Accurate timing (80 MB)' }, { id: 'onnx-community/whisper-tiny_timestamped', label: 'Fast (40 MB)' }],
}))
vi.mock('../../localAI/voice/useLocalVoice', () => ({
  useLocalVoice: () => {
    const engine = { cancelAll: vi.fn(), toWav: () => new Blob(['wav'], { type: 'audio/wav' }), modelState: () => ({ consent: h.consent }), prepare: h.prepare, synthesize: h.synthesize }
    return { engine, state: { consent: h.consent, status: h.consent ? 'ready' : 'absent', cached: false, progress: 0, message: '' }, ensure: async () => engine }
  },
}))

import { SpokenPersonalizationPanel, parsePronunciations } from '../SpokenPersonalizationPanel'

const spoken = (text: string, preview = false) => ({ samples: new Float32Array(2400), sampleRate: 24000, durationSec: 0.1, spokenText: text, fromCache: false, preview, label: { aiGenerated: true } })
let view: ReturnType<typeof render>
const open = () => { view = render(<SpokenPersonalizationPanel />); fireEvent.click(screen.getByTestId('spoken-toggle')) }

beforeEach(() => {
  h.tracks = []; h.consent = false; h.client = { name: 'Ada Lovelace', businessName: 'Analytical Engines' }
  vi.clearAllMocks()
  h.synthesize.mockImplementation(async (r: { script: string; preview?: boolean }) => spoken(r.script.replace('{{first_name}}', 'Ada').replace('{{business_name}}', 'Analytical Engines'), r.preview))
  window.confirm = vi.fn(() => true)
  URL.createObjectURL = vi.fn(() => 'blob:spoken')
  URL.revokeObjectURL = vi.fn()
  h.transcribe.mockResolvedValue({ text: 'x', captions: [{ text: 'Hi', startMs: 0, endMs: 300 }, { text: 'John,', startMs: 350, endMs: 800 }, { text: 'welcome', startMs: 1000, endMs: 1500 }] })
})
afterEach(cleanup)

describe('Spoken personalization panel (this app)', () => {
  it('is collapsed and downloads nothing until the person presses the button and agrees', async () => {
    render(<SpokenPersonalizationPanel />)
    expect(screen.queryByTestId('spoken-script')).toBeNull()
    fireEvent.click(screen.getByTestId('spoken-toggle'))
    expect(h.prepare).not.toHaveBeenCalled()
    expect((screen.getByTestId('spoken-preview-btn') as HTMLButtonElement).disabled).toBe(true) // no model yet
    fireEvent.click(screen.getByTestId('spoken-download-btn'))
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('93 MB'))
    await waitFor(() => expect(h.prepare).toHaveBeenCalledTimes(1))
  })

  it('does not download when the person declines', async () => {
    window.confirm = vi.fn(() => false)
    open(); fireEvent.click(screen.getByTestId('spoken-download-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-error').textContent).toMatch(/not downloaded/))
    expect(h.prepare).not.toHaveBeenCalled()
  })

  it('speaks the line with this business details, shows what was said, and adds it to the audio mix as a voiceover', async () => {
    h.consent = true
    open()
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-result').textContent).toMatch(/Hi Ada, I made this video for Analytical Engines\./))
    expect(h.synthesize.mock.calls[0][0].profile.variables).toMatchObject({ firstName: 'Ada', businessName: 'Analytical Engines' })
    fireEvent.click(screen.getByTestId('spoken-add-btn'))
    await waitFor(() => expect(h.addAudioTrack).toHaveBeenCalledTimes(1))
    const [file, kind] = h.addAudioTrack.mock.calls[0] as unknown as [File, string]
    expect(kind).toBe('voiceover'); expect(file.type).toBe('audio/wav')
  })

  it('blocks a line with a missing value (never speaking a literal brace), and a sample-data preview can never be added to the video', async () => {
    h.consent = true; h.client = { name: 'Ada Lovelace' } // no business name
    open()
    expect(screen.getByTestId('spoken-missing').textContent).toMatch(/businessName/)
    expect((screen.getByTestId('spoken-preview-btn') as HTMLButtonElement).disabled).toBe(true)
    fireEvent.click(screen.getByTestId('spoken-sample'))
    await waitFor(() => expect((screen.getByTestId('spoken-preview-btn') as HTMLButtonElement).disabled).toBe(false))
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-result').textContent).toMatch(/sample data/))
    expect((screen.getByTestId('spoken-add-btn') as HTMLButtonElement).disabled).toBe(true)
  })

  it('passes pronunciation overrides, voice and speed to the engine', async () => {
    h.consent = true
    open()
    fireEvent.change(screen.getByTestId('spoken-pron'), { target: { value: 'Nguyen = win\nbad line' } })
    fireEvent.change(screen.getByTestId('spoken-voice'), { target: { value: 'bf_emma' } })
    fireEvent.change(screen.getByTestId('spoken-speed'), { target: { value: '1.2' } })
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(h.synthesize).toHaveBeenCalled())
    expect(h.synthesize.mock.calls[0][0]).toMatchObject({ voice: 'bf_emma', speed: 1.2, pronunciations: { Nguyen: 'win' } })
    expect(parsePronunciations('A = b\n= x\nc =')).toEqual({ A: 'b' })
  })

  it('inserts a variable at the cursor', () => {
    open()
    fireEvent.change(screen.getByTestId('spoken-script'), { target: { value: 'Hello ' } })
    const ta = screen.getByTestId('spoken-script') as HTMLTextAreaElement
    ta.setSelectionRange(6, 6)
    fireEvent.change(screen.getByTestId('spoken-insert'), { target: { value: 'firstName' } })
    expect(ta.value).toBe('Hello {{firstName}}')
  })
})

describe('Spoken panel safety', () => {
  const speak = async () => {
    h.consent = true
    open()
    fireEvent.click(screen.getByTestId('spoken-preview-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-result')).toBeTruthy())
  }
  it('blocks adding speech once the script changed after it was generated', async () => {
    await speak()
    expect((screen.getByTestId('spoken-add-btn') as HTMLButtonElement).disabled).toBe(false)
    fireEvent.change(screen.getByTestId('spoken-script'), { target: { value: 'A different line for {{firstName}}' } })
    expect(screen.getByTestId('spoken-stale')).toBeTruthy()
    expect((screen.getByTestId('spoken-add-btn') as HTMLButtonElement).disabled).toBe(true)
  })
  it('refuses to add when the audio mix is full', async () => {
    h.tracks = Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, name: `Music ${i}.mp3` }))
    await speak()
    fireEvent.click(screen.getByTestId('spoken-add-btn'))
    await waitFor(() => expect(screen.getByTestId('spoken-error').textContent).toMatch(/audio mix is full/))
    expect(h.addAudioTrack).not.toHaveBeenCalled()
  })
})

describe('Transcript editor in this app (sourceMedia is a URL string)', () => {
  it('transcribes the source video URL with the chosen model, and makes a selected word a variable', async () => {
    open()
    fireEvent.change(screen.getByTestId('transcript-model'), { target: { value: 'onnx-community/whisper-tiny_timestamped' } })
    fireEvent.click(screen.getByTestId('transcript-start'))
    await waitFor(() => expect(screen.getByTestId('transcript-words')).toBeTruthy())
    expect(h.transcribe).toHaveBeenCalledWith('https://cdn.test/v.mp4', expect.objectContaining({ model: 'onnx-community/whisper-tiny_timestamped' }))
    fireEvent.click(screen.getAllByTestId('transcript-word').find((b) => b.textContent === 'John,')!)
    fireEvent.change(screen.getByTestId('transcript-variable-pick'), { target: { value: 'firstName' } })
    fireEvent.click(screen.getByTestId('transcript-make'))
    expect(screen.getByTestId('transcript-template').textContent).toBe('Hi {{firstName}}, welcome')
    expect(screen.getByTestId('transcript-plan').textContent).toContain('“Ada”')
  })

  const buildOnce = async () => {
    h.consent = true
    open()
    fireEvent.click(screen.getByTestId('transcript-start'))
    await waitFor(() => expect(screen.getByTestId('transcript-words')).toBeTruthy())
    fireEvent.click(screen.getAllByTestId('transcript-word').find((b) => b.textContent === 'John,')!)
    fireEvent.click(screen.getByTestId('transcript-make'))
    fireEvent.click(screen.getByTestId('transcript-build'))
    await waitFor(() => expect(screen.getByTestId('transcript-built')).toBeTruthy())
  }

  it('drops the built audio when the business details change', async () => {
    await buildOnce()
    expect((screen.getByTestId('transcript-add') as HTMLButtonElement).disabled).toBe(false)
    h.client = { ...h.client, name: 'Grace Hopper' }
    view.rerender(<SpokenPersonalizationPanel />)
    expect(screen.getByTestId('transcript-stale').textContent).toMatch(/Build it again/)
    expect(screen.queryByTestId('transcript-add')).toBeNull()
  })

  it('does not mute the video when the audio mix is full', async () => {
    h.tracks = Array.from({ length: 6 }, (_, i) => ({ id: `t${i}`, name: `Music ${i}.mp3` }))
    await buildOnce()
    fireEvent.click(screen.getByTestId('transcript-add'))
    await waitFor(() => expect(screen.getByTestId('transcript-error').textContent).toMatch(/audio mix is full/))
    expect(h.addAudioTrack).not.toHaveBeenCalled()
    expect(h.updatePreviewComposition).not.toHaveBeenCalled()
  })
})
