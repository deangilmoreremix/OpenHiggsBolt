// @vitest-environment jsdom
/**
 * The prompt-bar Personalize control must ALWAYS be on screen (so the modal is
 * discoverable from the input), open the modal when there is media, and be
 * disabled — saying why — when there is none.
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
  act(() => root.render(createElement(PersonalizeToolbarButton, { options: opts, className: 'c', disabledClassName: 'd' })))
  cleanup = () => {
    act(() => root.unmount())
    container.remove()
  }
  return container.querySelector('button') as HTMLButtonElement
}

describe('PersonalizeToolbarButton', () => {
  it('renders and opens the modal when there is media', () => {
    const button = mount(options('https://cdn.example.test/dog.png'))
    expect(button.getAttribute('aria-disabled')).toBe('false')
    act(() => button.click())
    expect(openPersonalize).toHaveBeenCalledTimes(1)
    expect(openPersonalize.mock.calls[0][0].source.sourceMedia).toBe('https://cdn.example.test/dog.png')
  })

  it('still renders with no media, disabled with a reason, and opens nothing', () => {
    const button = mount(options(null))
    expect(button).not.toBeNull()
    expect(button.getAttribute('aria-disabled')).toBe('true')
    expect(button.className).toContain('d')
    expect(button.title).toMatch(/upload or generate/i)
    act(() => button.click())
    expect(openPersonalize).not.toHaveBeenCalled()
  })
})
