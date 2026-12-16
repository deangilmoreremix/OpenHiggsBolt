// @vitest-environment jsdom
/** The mini player: the same stage becomes a small fixed window you can drag, resize and put back, with playback carrying on. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { createDefaultPreviewSettings } from '../presets'
import type { PreviewInputProps } from '../types'

const handle = { pause: vi.fn(), play: vi.fn(), seekTo: vi.fn(), isPlaying: vi.fn(() => false), getCurrentFrame: vi.fn(() => 0), mute: vi.fn(), unmute: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn() }
let mounts = 0
vi.mock('@remotion/player', async () => {
  const React = await import('react')
  return {
    Player: React.forwardRef((_p: Record<string, unknown>, ref) => {
      React.useEffect(() => { mounts += 1 }, [])
      React.useImperativeHandle(ref, () => handle as never)
      return React.createElement('div')
    }),
    Thumbnail: () => null,
  }
})
vi.mock('../PersonalizationComposition', () => ({ PersonalizationComposition: () => null }))
import { PersonalizationPlayer } from '../PersonalizationPlayer'

const inputProps = (): PreviewInputProps => ({ videoUrl: '/v.webm', posterUrl: '/p.png', isImageSource: false, audioUrl: null, settings: createDefaultPreviewSettings(), brand: {} as PreviewInputProps['brand'] })
const open = () => { render(createElement(PersonalizationPlayer, { inputProps: inputProps() })); fireEvent.click(screen.getByTestId('preview-frames-toggle')) }
beforeEach(() => { localStorage.clear(); mounts = 0 })
afterEach(() => cleanup())

describe('mini player', () => {
  it('turns the stage into a small fixed window without rebuilding the player, and Restore puts it back', () => {
    open()
    const stage = screen.getByTestId('player-view-wrapper').parentElement!
    expect(stage.style.position).toBe('relative')
    fireEvent.click(screen.getByTestId('preview-mini'))
    expect(stage.style.position).toBe('fixed')
    expect(stage.getAttribute('data-mini')).toBe('br')
    expect(screen.getByTestId('mini-toolbar')).toBeTruthy()
    expect(mounts).toBe(1)                                  // the same player: playback and sound carry on
    fireEvent.click(document.querySelector('[data-mini-restore]')!)
    expect(stage.style.position).toBe('relative')
    expect(screen.queryByTestId('mini-toolbar')).toBeNull()
    expect(mounts).toBe(1)
  })

  it('resizes within limits and closes on Escape', () => {
    open()
    fireEvent.click(screen.getByTestId('preview-mini'))
    const stage = screen.getByTestId('player-view-wrapper').parentElement!
    const before = parseInt(stage.style.width, 10)
    fireEvent.click(document.querySelector('[data-mini-larger]')!)
    expect(parseInt(stage.style.width, 10)).toBeGreaterThan(before)
    fireEvent.click(document.querySelector('[data-mini-smaller]')!)
    fireEvent.click(document.querySelector('[data-mini-smaller]')!)
    expect(parseInt(stage.style.width, 10)).toBeLessThan(before)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(screen.queryByTestId('mini-toolbar')).toBeNull()
  })

  it('is not offered on a player without a transport', () => {
    render(createElement(PersonalizationPlayer, { inputProps: inputProps(), hideTransport: true }))
    expect(screen.queryByTestId('preview-mini')).toBeNull()
  })
})
