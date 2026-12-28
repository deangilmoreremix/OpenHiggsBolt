// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within, act } from '@testing-library/react'

let release: (() => void) | null = null
vi.mock('../designerAssets', async (orig) => {
  const real = await orig<typeof import('../designerAssets')>()
  return {
    ...real,
    loadImage: vi.fn(async (src: string) => {
      if (/slow/.test(src)) await new Promise<void>((r) => { release = r })
      const c = document.createElement('canvas'); c.width = 400; c.height = 300; return c as unknown as HTMLImageElement
    }),
  }
})
const deep = vi.fn()
vi.mock('../personalized/siteScan', async (orig) => ({ ...(await orig<typeof import('../personalized/siteScan')>()), deepScanSite: (...a: unknown[]) => deep(...a) }))
import PersonalizePanel from '../PersonalizePanel'

const measure = (t: string, f: string) => t.length * Number(/(\d+)px/.exec(f)?.[1] ?? 16) * 0.55
const H = 'https://nair.example'
const SCAN = { website: `${H}/`, depth: 'deep', degraded: '', pagesCrawled: 3, pictures: [{ url: `${H}/logo-slow.png`, kind: 'logo', sourcePage: `${H}/`, label: 'Logo', method: 'html', score: 0.9, altText: 'Nair logo', suggestedRole: 'logo' }], facts: null }

afterEach(() => cleanup())
beforeEach(() => { deep.mockReset(); localStorage.clear(); release = null })

async function startPending() {
  deep.mockResolvedValue(SCAN)
  const onApply = vi.fn()
  render(<PersonalizePanel width={1280} height={720} measure={measure} onApply={onApply} initialData={{ website: 'nairdental.com', businessName: '' }} />)
  fireEvent.click(screen.getByRole('tab', { name: /Contact details/ }))
  const box = screen.getByTestId('website-pictures')
  fireEvent.click(within(box).getByRole('button', { name: 'Deep' }))
  fireEvent.click(within(box).getByRole('button', { name: 'Find' }))
  await waitFor(() => expect(within(box).getByTestId('website-picture-list')).toBeTruthy())
  fireEvent.click(within(box).getByRole('button', { name: /Picture Nair logo/ }))
  fireEvent.click(within(box).getByRole('button', { name: 'Business logo' }))
  await waitFor(() => expect(release).toBeTruthy())
  return { onApply }
}

describe('a picture still loading when the business changes', () => {
  it('is dropped instead of being given to the new business', async () => {
    const { onApply } = await startPending()
    fireEvent.change(screen.getByRole('textbox', { name: /^Website/ }), { target: { value: 'smileco.com' } })
    await act(async () => { release!(); await Promise.resolve() })
    await new Promise((r) => setTimeout(r, 30))
    expect(screen.queryByText(/Business logo ✓/, { selector: 'label' })).toBeNull()
    expect(screen.queryByTestId('foreign-assets')).toBeNull()
    fireEvent.change(screen.getByRole('textbox', { name: /First name/ }), { target: { value: 'Sam' } })
    fireEvent.click(screen.getAllByLabelText('Use Personal greeting')[0])
    expect(onApply.mock.calls.at(-1)![1].data.logoUrl).toBe('')
  })
  it('still lands when the business did not change', async () => {
    await startPending()
    await act(async () => { release!(); await Promise.resolve() })
    await waitFor(() => expect(screen.getByText(/Business logo ✓/, { selector: 'label' })).toBeTruthy())
  })
})
