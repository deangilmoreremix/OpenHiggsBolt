// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, afterEach, beforeAll } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { createProject } from '../model'

const gif = (fits: boolean) => ({
  gif: new Blob(['G'], { type: 'image/gif' }), still: new Blob(['J'], { type: 'image/jpeg' }), bytes: 10, frames: 3, fits, maxBytes: 2097152, reduced: [], fontFallback: [],
  settings: { seconds: 3, fps: 8, colors: 256, width: 600, height: 338 },
})
const state = { fits: true }
vi.mock('../personalized', async (orig) => ({
  ...(await orig<typeof import('../personalized')>()),
  browserDeps: vi.fn(async () => ({})),
  exportGif: vi.fn(async () => gif(state.fits)),
  recordExport: vi.fn(async () => {}),
}))
import ExportPanel from '../ExportPanel'

beforeAll(() => { URL.createObjectURL = vi.fn(() => 'blob:x'); URL.revokeObjectURL = vi.fn() })
afterEach(() => cleanup())

const make = async (onUseGif?: (r: unknown) => void) => {
  render(<ExportPanel project={createProject(1280, 720)} assets={{}} canRelayout={false} onResize={vi.fn()} onUseGif={onUseGif} />)
  fireEvent.click(screen.getByRole('button', { name: /Animated GIF and email-ready picture/ }))
  fireEvent.click(screen.getByRole('button', { name: 'Create GIF' }))
  await screen.findByTestId('gif-result')
}

describe('Use as animated cover', () => {
  it('hands the GIF and its still to the host when the GIF fits', async () => {
    state.fits = true
    const onUse = vi.fn()
    await make(onUse)
    fireEvent.click(screen.getByTestId('gif-use-cover'))
    expect(onUse).toHaveBeenCalledTimes(1)
    expect((onUse.mock.calls[0][0] as { settings: { width: number } }).settings.width).toBe(600)
  })
  it('is not offered when the GIF is over the limit', async () => {
    state.fits = false
    await make(vi.fn())
    expect(screen.queryByTestId('gif-use-cover')).toBeNull()
  })
  it('is not offered to a host that did not ask for the GIF', async () => {
    state.fits = true
    await make(undefined)
    expect(screen.queryByTestId('gif-use-cover')).toBeNull()
  })
})
