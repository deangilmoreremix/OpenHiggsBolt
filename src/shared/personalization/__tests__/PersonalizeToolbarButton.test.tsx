// @vitest-environment jsdom
/**
 * The prompt-bar Personalize control must ALWAYS be on screen (so the modal is
 * discoverable from the input), open the modal when there is media, and ask
 * for a file when there is none.
 */
import { createElement, act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const openPersonalize = vi.fn()
vi.mock('../DemoPersonalizeProvider', () => ({
  useDemoPersonalize: () => ({ openPersonalize, isOpen: false, result: null }),
}))

import { PersonalizeToolbarButton, type StudioPersonalizeOptions } from '../studioEntry'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})

const options = (url: string | null): StudioPersonalizeOptions => ({
  originStudio: 'image',
  studioProjectId: 'p1',
  media: { mediaType: 'image', url },
  prompt: { text: 'a dog' },
})

let cleanup: (() => void) | null = null
afterEach(() => {
  cleanup?.()
  cleanup = null
  openPersonalize.mockClear()
})

function mount(opts: StudioPersonalizeOptions) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  act(() => root.render(createElement(PersonalizeToolbarButton, { options: opts, className: 'c' })))
  cleanup = () => {
    act(() => root.unmount())
    container.remove()
  }
  return container.querySelector('button') as HTMLButtonElement
}

describe('PersonalizeToolbarButton', () => {
  it('renders and opens the modal when there is media', () => {
    const button = mount(options('https://cdn.example.test/dog.png'))
    expect(button.getAttribute('aria-disabled')).toBeNull()
    act(() => button.click())
    expect(openPersonalize).toHaveBeenCalledTimes(1)
    expect(openPersonalize.mock.calls[0][0].source.sourceMedia).toBe('https://cdn.example.test/dog.png')
  })

  it('with no media it stays clickable: asks for a file, then opens the modal with it', () => {
    URL.createObjectURL = vi.fn(() => 'blob:picked')
    const button = mount(options(null))
    expect(button.getAttribute('aria-disabled')).toBeNull()
    expect(button.disabled).toBe(false)
    const input = button.parentElement!.querySelector('input[type="file"]') as HTMLInputElement
    const ask = vi.spyOn(input, 'click').mockImplementation(() => {})
    act(() => button.click())
    expect(ask).toHaveBeenCalledTimes(1)
    const file = new File(['x'], 'clip.mp4', { type: 'video/mp4' })
    Object.defineProperty(input, 'files', { value: [file], configurable: true })
    act(() => { input.dispatchEvent(new Event('change', { bubbles: true })) })
    expect(URL.createObjectURL).toHaveBeenCalledWith(file)
  })
})
