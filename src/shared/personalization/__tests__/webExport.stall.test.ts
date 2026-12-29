// @vitest-environment jsdom
/**
 * A render that stops reporting progress is stopped and reported in plain words, even when the renderer ignores the abort.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { RENDER_STALL_MS, RENDER_STALLED_MESSAGE, exportPersonalizedVideo, isExportActive, resetActiveExport } from '../webExport'
import { audioCodecPresets, makeInputProps, makeStubBlob, videoCodecPresets } from './_webRendererHarness'

const mocks = vi.hoisted(() => ({
  canRenderMediaOnWeb: vi.fn(),
  renderMediaOnWeb: vi.fn(),
  getEncodableVideoCodecs: vi.fn(),
  getEncodableAudioCodecs: vi.fn(),
}))
vi.mock('@remotion/web-renderer', () => ({
  canRenderMediaOnWeb: mocks.canRenderMediaOnWeb,
  renderMediaOnWeb: mocks.renderMediaOnWeb,
  getEncodableVideoCodecs: mocks.getEncodableVideoCodecs,
  getEncodableAudioCodecs: mocks.getEncodableAudioCodecs,
}))

beforeEach(() => {
  resetActiveExport()
  vi.clearAllMocks()
  mocks.getEncodableVideoCodecs.mockImplementation(videoCodecPresets.full)
  mocks.getEncodableAudioCodecs.mockImplementation(audioCodecPresets.full)
  mocks.canRenderMediaOnWeb.mockResolvedValue({ canRender: true, issues: [] as unknown[] })
  vi.useFakeTimers()
})
afterEach(() => { vi.useRealTimers() })

describe('render stall watchdog', () => {
  it('stops a render that never reports progress, with a plain message, and frees the renderer', async () => {
    let seenSignal: AbortSignal | undefined
    // never settles and never listens to the abort: the worst case
    mocks.renderMediaOnWeb.mockImplementation(({ signal }: { signal: AbortSignal }) => { seenSignal = signal; return new Promise(() => {}) })
    const run = exportPersonalizedVideo({ inputProps: makeInputProps() })
    await vi.advanceTimersByTimeAsync(RENDER_STALL_MS - 1000)
    expect(isExportActive()).toBe(true)
    await vi.advanceTimersByTimeAsync(2000)
    const result = await run
    expect(result).toMatchObject({ ok: false, reason: 'render-failed', error: RENDER_STALLED_MESSAGE })
    expect(seenSignal?.aborted).toBe(true)
    expect(isExportActive()).toBe(false)
  })

  it('does not stop a render that keeps reporting progress, however long it takes', async () => {
    let report!: (p: number) => void
    let finish!: () => void
    mocks.renderMediaOnWeb.mockImplementation(({ onProgress }: { onProgress: (p: { progress: number }) => void }) => {
      report = (progress) => onProgress({ progress })
      return new Promise((resolve) => { finish = () => resolve({ getBlob: async () => makeStubBlob() }) })
    })
    const run = exportPersonalizedVideo({ inputProps: makeInputProps() })
    await vi.advanceTimersByTimeAsync(0)
    for (let i = 1; i <= 5; i += 1) {
      await vi.advanceTimersByTimeAsync(RENDER_STALL_MS - 5000)
      report(i / 10)
    }
    finish()
    expect((await run).ok).toBe(true)
  })
})
