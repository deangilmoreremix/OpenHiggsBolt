// @vitest-environment jsdom
/** Viewing-only picture and zoom controls on the personalization player, with Remotion's Player stubbed. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { createElement } from 'react'
import { createDefaultPreviewSettings } from '../presets'
import type { PreviewInputProps } from '../types'

const handle = {
  pause: vi.fn(), play: vi.fn(), seekTo: vi.fn(), isPlaying: vi.fn(() => false),
  getCurrentFrame: vi.fn(() => 0), mute: vi.fn(), unmute: vi.fn(), addEventListener: vi.fn(), removeEventListener: vi.fn(),
}
let playerProps: Record<string, unknown> = {}
vi.mock('@remotion/player', async () => {
  const React = await import('react')
  return {
    Player: React.forwardRef((props: Record<string, unknown>, ref) => {
      playerProps = props
      React.useImperativeHandle(ref, () => handle as never)
      return React.createElement('div', { 'data-testid': 'stub-player' })
    }),
    Thumbnail: () => null,
  }
})
vi.mock('../PersonalizationComposition', () => ({ PersonalizationComposition: () => null }))

import { PersonalizationPlayer } from '../PersonalizationPlayer'
import { BeforeAfterPreview } from '../BeforeAfterPreview'

const inputProps = (): PreviewInputProps => ({
  videoUrl: '/v.webm', posterUrl: '/p.png', isImageSource: false, audioUrl: null,
  settings: createDefaultPreviewSettings(), brand: {} as PreviewInputProps['brand'],
})
const wrapper = () => screen.getAllByTestId('player-view-wrapper')[0] as HTMLElement
const openTools = () => fireEvent.click(screen.getByTestId('preview-adjust-toggle'))

beforeEach(() => { playerProps = {} })
afterEach(() => cleanup())

describe('viewing-only picture and zoom', () => {
  it('shows no filter or transform until the viewer changes something', () => {
    render(createElement(PersonalizationPlayer, { inputProps: inputProps() }))
    expect(wrapper().style.filter).toBe('')
    expect(wrapper().style.transform).toBe('')
    expect(screen.queryByTestId('viewer-adjust')).toBeNull()
  })
  it('a preset filters the preview wrapper; reset clears it; the composition input is untouched', () => {
    const input = inputProps()
    const before = JSON.stringify(input)
    render(createElement(PersonalizationPlayer, { inputProps: input }))
    openTools()
    fireEvent.click(document.querySelector('[data-viewer-panel="picture"]')!)
    fireEvent.click(document.querySelector('[data-picture-preset="blackWhite"]')!)
    expect(wrapper().style.filter).toMatch(/grayscale\(100%\)/)
    expect(playerProps.inputProps).not.toHaveProperty('viewerOverride')
    fireEvent.click(document.querySelector('[data-picture-reset]')!)
    expect(wrapper().style.filter).toBe('')
    expect(JSON.stringify(input)).toBe(before)
  })
  it('hold-to-compare drops the filter while pressed and restores it on release', () => {
    render(createElement(PersonalizationPlayer, { inputProps: inputProps() }))
    openTools()
    fireEvent.click(document.querySelector('[data-viewer-panel="picture"]')!)
    fireEvent.click(document.querySelector('[data-picture-preset="vivid"]')!)
    const hold = document.querySelector('[data-picture-compare]')!
    fireEvent.pointerDown(hold)
    expect(wrapper().style.filter).toBe('')
    fireEvent.pointerUp(hold)
    expect(wrapper().style.filter).not.toBe('')
  })
  it('zoom and reset change only the wrapper transform', () => {
    render(createElement(PersonalizationPlayer, { inputProps: inputProps() }))
    openTools()
    fireEvent.click(document.querySelector('[data-viewer-panel="view"]')!)
    fireEvent.click(document.querySelector('[data-zoom="2"]')!)
    expect(wrapper().style.transform).not.toBe('')
    expect(document.querySelector('[data-zoom-readout]')!.textContent).toBe('200%')
    fireEvent.click(document.querySelector('[data-view="reset"]')!)
    expect(wrapper().style.transform).toBe('')
  })
  it('side by side, the Before pane follows the After pane\'s picture filter', () => {
    render(createElement(BeforeAfterPreview, { inputProps: inputProps(), defaultMode: 'split' }))
    openTools()
    fireEvent.click(document.querySelector('[data-viewer-panel="picture"]')!)
    fireEvent.click(document.querySelector('[data-picture-preset="blackWhite"]')!)
    const wrappers = screen.getAllByTestId('player-view-wrapper') as HTMLElement[]
    expect(wrappers).toHaveLength(2)
    expect(wrappers[0].style.filter).toMatch(/grayscale\(100%\)/)
    expect(wrappers[1].style.filter).toMatch(/grayscale\(100%\)/)
  })
})
