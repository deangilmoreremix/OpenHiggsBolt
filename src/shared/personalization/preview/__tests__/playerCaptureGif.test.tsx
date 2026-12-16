// @vitest-environment jsdom
/** "Capture frame", "Copy frame" and "Make GIF" in the viewer's frame tools, with Remotion's Player, the still renderer and image decoding stubbed. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { createElement } from 'react'
import { createDefaultPreviewSettings } from '../presets'
import type { PreviewInputProps } from '../types'

let frame = 7
const handle = {
  pause: vi.fn(), play: vi.fn(), seekTo: vi.fn(), isPlaying: vi.fn(() => false),
  getCurrentFrame: vi.fn(() => frame), mute: vi.fn(), unmute: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(),
}
vi.mock('@remotion/player', async () => {
  const React = await import('react')
  return {
    Player: React.forwardRef((_p: Record<string, unknown>, ref) => {
      React.useImperativeHandle(ref, () => handle as never)
      return React.createElement('div')
    }),
    Thumbnail: () => null,
  }
})
vi.mock('../PersonalizationComposition', () => ({ PersonalizationComposition: () => null }))
const captureMock = vi.fn()
vi.mock('../webStill', () => ({ captureCompositionFrame: (o: unknown) => captureMock(o) }))
vi.mock('../../../../lib/playback/gifPreview.js', async (orig) => ({
  ...(await orig<object>()),
  blobToRgba: async () => ({ rgba: new Uint8ClampedArray(8 * 8 * 4).fill(200), width: 8, height: 8 }),
}))

import { PersonalizationPlayer } from '../PersonalizationPlayer'

const inputProps = (): PreviewInputProps => ({
  videoUrl: '/v.webm', posterUrl: '/p.png', isImageSource: false, audioUrl: null,
  settings: createDefaultPreviewSettings(), brand: {} as PreviewInputProps['brand'],
})
const ok = (f = 7) => ({ ok: true, blob: new Blob(['x'], { type: 'image/png' }), width: 8, height: 8, frame: f })
const open = () => {
  render(createElement(PersonalizationPlayer, { inputProps: inputProps() }))
  fireEvent.click(screen.getByTestId('preview-frames-toggle'))
}

let downloads: string[] = []
beforeEach(() => {
  localStorage.clear(); captureMock.mockReset(); downloads = []; frame = 7
  URL.createObjectURL = vi.fn(() => 'blob:x') as never
  URL.revokeObjectURL = vi.fn()
  HTMLAnchorElement.prototype.click = function click(this: HTMLAnchorElement) { downloads.push(this.download) }
})
afterEach(() => cleanup())

describe('viewer capture and GIF', () => {
  it('saves the finished frame at the frame being shown, from the project (no viewing-only changes)', async () => {
    captureMock.mockResolvedValue(ok(7))
    open()
    fireEvent.click(screen.getByTestId('preview-capture'))
    await waitFor(() => expect(screen.getByTestId('preview-capture-status').textContent).toMatch(/Saved frame 8/))
    expect((captureMock.mock.calls[0] as unknown as [{ frame: number; inputProps: object }])[0].frame).toBe(7)
    expect((captureMock.mock.calls[0] as unknown as [{ inputProps: object }])[0].inputProps).not.toHaveProperty('viewerOverride')
    expect(downloads).toEqual(['personalized-frame-8.png'])
  })

  it('says so in plain words when the frame cannot be captured, and saves nothing', async () => {
    captureMock.mockResolvedValue({ ok: false, reason: 'busy', error: 'A video render is still running. Try again when it finishes.' })
    open()
    fireEvent.click(screen.getByTestId('preview-capture'))
    await waitFor(() => expect(screen.getByTestId('preview-capture-status').textContent).toMatch(/still running/))
    expect(downloads).toEqual([])
  })

  it('makes a short GIF from the planned frames and downloads a .gif', async () => {
    captureMock.mockImplementation(async () => ok())
    open()
    fireEvent.click(screen.getByTestId('preview-gif'))
    await waitFor(() => expect(screen.getByTestId('preview-capture-status').textContent).toMatch(/GIF saved/))
    expect(captureMock.mock.calls.length).toBeGreaterThanOrEqual(8)
    expect(downloads.some((n) => n.endsWith('.gif'))).toBe(true)
  })

  it('Cancel stops the GIF after the current frame and downloads nothing', async () => {
    let release: (v: unknown) => void = () => {}
    captureMock.mockImplementation(() => new Promise((r) => { release = r }))
    open()
    fireEvent.click(screen.getByTestId('preview-gif'))
    await waitFor(() => expect(captureMock).toHaveBeenCalledTimes(1))
    fireEvent.click(screen.getByTestId('preview-gif-cancel'))
    release(ok())
    await waitFor(() => expect(screen.getByTestId('preview-capture-status').textContent).toMatch(/cancelled/i))
    expect(captureMock).toHaveBeenCalledTimes(1)
    expect(downloads).toEqual([])
  })
})
