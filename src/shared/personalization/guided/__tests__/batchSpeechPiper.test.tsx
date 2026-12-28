// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'

const h = vi.hoisted(() => ({ run: vi.fn() }))
vi.mock('../../localAI/voice/useLocalVoice', () => ({
  useLocalVoice: () => ({ engine: null, state: { consent: false, status: 'absent', cached: false, progress: 0, message: '' }, ensure: async () => ({ modelState: () => ({ consent: false }), prepare: async () => undefined }) }),
}))
vi.mock('../../localAI/speech/supertonicWorkerClient', () => ({ runSupertonicTask: (...a: unknown[]) => h.run(...a), terminateSupertonicWorker: vi.fn() }))
vi.mock('../../localAI/speech/piperWorkerClient', () => ({ runPiperTask: (...a: unknown[]) => h.run(...a), terminatePiperWorker: vi.fn() }))
vi.mock('../../clientProfile', () => ({ loadClients: () => [
  { id: 'a', businessName: 'Zed Plumbing', name: 'Zed Owner', updatedAt: '2026-01-01' },
  { id: 'b', businessName: 'Pine Dental', name: 'Pine Owner', updatedAt: '2026-01-02' },
] }))
vi.mock('../../localAI/batch/speechBatch', async (orig) => ({ ...(await orig<typeof import('../../localAI/batch/speechBatch')>()), idbBlobStore: () => ({ ...({} as object), put: async () => undefined, get: async () => undefined, clearPrefix: async () => undefined }) }))

import { BatchSpeechPanel } from '../BatchSpeechPanel'

class FakeAudioContext {
  async decodeAudioData() { const n = 2205; const d = new Float32Array(n).fill(0.3); return { length: n, sampleRate: 22050, numberOfChannels: 1, getChannelData: () => d } }
  async close() { /* nothing */ }
}
const open = () => { render(<BatchSpeechPanel />); fireEvent.click(screen.getByTestId('batch-toggle')) }

beforeEach(() => {
  localStorage.clear(); vi.clearAllMocks()
  ;(globalThis as unknown as { AudioContext: unknown }).AudioContext = FakeAudioContext
  h.run.mockImplementation(async () => ({ wav: new Blob([new Uint8Array(8)], { type: 'audio/wav' }) }))
})
afterEach(cleanup)

const usePiper = () => {
  fireEvent.change(screen.getByTestId('batch-provider'), { target: { value: 'piper' } })
  fireEvent.change(screen.getByTestId('batch-voice'), { target: { value: 'en_US-ryan-medium' } })
  fireEvent.change(screen.getByTestId('batch-script'), { target: { value: 'Hi {{businessName}}.' } })
}

describe('Batch spoken lines with the speech registry', () => {
  it('offers Piper voices per language and shows the engine card', () => {
    open(); usePiper()
    expect(screen.getByTestId('batch-language')).toBeTruthy()
    expect(screen.getByTestId('batch-engine-card').textContent).toMatch(/Piper/)
    fireEvent.change(screen.getByTestId('batch-language'), { target: { value: 'de' } })
    expect((screen.getByTestId('batch-voice') as HTMLSelectElement).value).toMatch(/^de_/)
  })

  it('asks before the first Piper download; refusing stops the batch and calls no other engine', async () => {
    window.confirm = vi.fn(() => false)
    open(); usePiper()
    fireEvent.click(screen.getByTestId('batch-start'))
    await waitFor(() => expect(screen.getByTestId('batch-error').textContent).toMatch(/not downloaded/))
    expect(window.confirm).toHaveBeenCalledTimes(1)
    expect(h.run).not.toHaveBeenCalled()
  })

  it('speaks each saved contact their own line once the download is agreed', async () => {
    window.confirm = vi.fn(() => true)
    open(); usePiper()
    fireEvent.click(screen.getByTestId('batch-start'))
    await waitFor(() => expect(screen.getByTestId('batch-summary').textContent).toMatch(/2 of 2 done/))
    expect(h.run.mock.calls.map((c) => (c[1] as { text: string }).text).sort()).toEqual(['Hi Pine Dental.', 'Hi Zed Plumbing.'])
  })

  it('Supertonic: the 398 MB download is asked once before the batch; refusing starts no job', async () => {
    window.confirm = vi.fn(() => false)
    open()
    fireEvent.change(screen.getByTestId('batch-provider'), { target: { value: 'supertonic' } })
    fireEvent.change(screen.getByTestId('batch-language'), { target: { value: 'fr' } })
    fireEvent.change(screen.getByTestId('batch-script'), { target: { value: 'Bonjour {{businessName}}.' } })
    fireEvent.click(screen.getByTestId('batch-start'))
    await waitFor(() => expect(screen.getByTestId('batch-error').textContent).toMatch(/not downloaded/))
    expect(window.confirm).toHaveBeenCalledWith(expect.stringContaining('398 MB'))
    expect(h.run).not.toHaveBeenCalled()
  })

  it('Supertonic: speaks each contact in the chosen language once agreed', async () => {
    window.confirm = vi.fn(() => true)
    open()
    fireEvent.change(screen.getByTestId('batch-provider'), { target: { value: 'supertonic' } })
    fireEvent.change(screen.getByTestId('batch-language'), { target: { value: 'fr' } })
    fireEvent.change(screen.getByTestId('batch-script'), { target: { value: 'Bonjour {{businessName}}.' } })
    fireEvent.click(screen.getByTestId('batch-start'))
    await waitFor(() => expect(screen.getByTestId('batch-summary').textContent).toMatch(/2 of 2 done/))
    expect(h.run.mock.calls.every((c) => (c[1] as { language: string }).language === 'fr')).toBe(true)
    expect(window.confirm).toHaveBeenCalledTimes(1)
  })
})
