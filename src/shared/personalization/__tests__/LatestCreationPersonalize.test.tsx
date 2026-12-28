// @vitest-environment jsdom
import { createElement, act } from 'react'
import { createRoot } from 'react-dom/client'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'

const openPersonalize = vi.fn()
vi.mock('../DemoPersonalizeProvider', () => ({
  useDemoPersonalize: () => ({ openPersonalize, isOpen: false, result: null }),
}))
// components/PersonalizeVideoAction.js holds JSX in a .js file, which vitest cannot parse: the same one-line wrapper here.
vi.mock('@/components/PersonalizeVideoAction', async () => {
  const { PersonalizeToolbarButton } = await import('../studioEntry')
  const { createElement } = await import('react')
  return { PersonalizeToolbarAction: (props: any) => createElement(PersonalizeToolbarButton, props) }
})
const list = vi.fn()
vi.mock('@/src/lib/accountGenerations.js', () => ({
  ACCOUNT_LIBRARY_CHANGED: 'account-library-changed',
  liveStudioHistory: () => [],
  listAccountGenerations: () => list(),
}))

import LatestCreationPersonalize from '../../../../components/LatestCreationPersonalize'

beforeAll(() => {
  ;(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true
})
let cleanup: (() => void) | null = null
afterEach(() => { cleanup?.(); cleanup = null; openPersonalize.mockClear() })

async function mount(tab: string) {
  const container = document.createElement('div')
  document.body.appendChild(container)
  const root = createRoot(container)
  await act(async () => { root.render(createElement(LatestCreationPersonalize, { studioTab: tab })) })
  cleanup = () => { act(() => root.unmount()); container.remove() }
  return container.querySelector('button') as HTMLButtonElement
}

describe('LatestCreationPersonalize', () => {
  it('asks for a file when the library is empty', async () => {
    list.mockResolvedValue([])
    const button = await mount('audio')
    const input = button.parentElement!.querySelector('input[type="file"]') as HTMLInputElement
    const ask = vi.spyOn(input, 'click').mockImplementation(() => {})
    act(() => button.click())
    expect(ask).toHaveBeenCalledTimes(1)
    expect(openPersonalize).not.toHaveBeenCalled()
  })

  it('hands over the newest library image/video', async () => {
    list.mockResolvedValue([
      { id: 'a', url: 'https://x.test/a.png', type: 'image', timestamp: '2026-12-01T00:00:00Z' },
      { id: 'b', url: 'https://x.test/b.mp4', type: 'video', timestamp: '2026-12-02T00:00:00Z' },
      { id: 'c', url: 'https://x.test/c.mp3', type: 'audio', timestamp: '2026-12-03T00:00:00Z' },
    ])
    const button = await mount('go-ai-viral')
    expect(button.title).toBe('Open the Personalization modal')
    act(() => button.click())
    const arg = openPersonalize.mock.calls[0][0]
    expect(arg.originStudio).toBe('go-ai-viral')
    expect(arg.source.sourceMedia).toBe('https://x.test/b.mp4')
  })

  it('still asks for a file when the account call fails', async () => {
    list.mockRejectedValue(new Error('offline'))
    const button = await mount('apps')
    expect(button.parentElement!.querySelector('input[type="file"]')).not.toBeNull()
  })
})
