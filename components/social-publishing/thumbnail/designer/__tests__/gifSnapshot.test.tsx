// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'

vi.mock('../personalized', async (orig) => ({
  ...(await orig<typeof import('../personalized')>()),
  browserDeps: vi.fn(async () => ({})),
  exportGif: vi.fn(async () => ({
    gif: new Blob(['G'], { type: 'image/gif' }), still: new Blob(['J'], { type: 'image/jpeg' }), bytes: 10, frames: 3, fits: true, maxBytes: 2097152, reduced: [], fontFallback: [],
    settings: { seconds: 3, fps: 8, colors: 256, width: 600, height: 338 },
  })),
  recordExport: vi.fn(async () => {}),
}))
import ThumbnailDesigner from '../ThumbnailDesigner'
import type { DesignProject } from '../model'

beforeAll(() => { URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn() })
afterEach(() => cleanup())

describe('Use as animated cover hands back the design the GIF was made from', () => {
  it('not a design edited after the GIF was generated', async () => {
    const onGifDone = vi.fn()
    render(<ThumbnailDesigner aspectRatio="16:9" headline="Hello" onDone={vi.fn()} onCancel={vi.fn()} onGifDone={onGifDone} />)
    fireEvent.click(screen.getByRole('button', { name: /Animated GIF and email-ready picture/ }))
    fireEvent.click(screen.getByRole('button', { name: 'Create GIF' }))
    await screen.findByTestId('gif-result')
    // Edit after the GIF exists: a new headline layer joins the design.
    fireEvent.click(screen.getByRole('button', { name: /^Headline$/ }))
    fireEvent.click(screen.getByTestId('gif-use-cover'))
    expect(onGifDone).toHaveBeenCalledTimes(1)
    const sent = onGifDone.mock.calls[0][0].project as DesignProject
    // The Headline button added a layer after the GIF; the handed-back project must not have it.
    fireEvent.click(screen.getByRole('button', { name: /Create GIF/ }))
    await waitFor(() => expect(screen.getByTestId('gif-use-cover')).toBeTruthy())
    fireEvent.click(screen.getByTestId('gif-use-cover'))
    const later = onGifDone.mock.calls[1][0].project as DesignProject
    expect(later.layers.length).toBe(sent.layers.length + 1)
  })
})
