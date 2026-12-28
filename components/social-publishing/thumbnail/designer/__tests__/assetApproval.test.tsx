// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'

// Real decoding needs a browser; here a picture "loads" when its address contains "ok" and fails otherwise.
vi.mock('../designerAssets', async (orig) => {
  const real = await orig<typeof import('../designerAssets')>()
  return { ...real, loadImage: vi.fn(async (src: string) => { if (!/ok/.test(src)) throw new Error('blocked'); const c = document.createElement('canvas'); c.width = 400; c.height = 300; return c as unknown as HTMLImageElement }) }
})
const discover = vi.fn()
vi.mock('../personalized/websiteDiscovery', async (orig) => ({ ...(await orig<typeof import('../personalized/websiteDiscovery')>()), discoverWebsitePictures: (...a: unknown[]) => discover(...a) }))
const download = vi.fn()
vi.mock('@/shared/personalization/backgroundRemoval/loadImageBlob', () => ({ loadImageBlob: (...a: unknown[]) => download(...a) }))

import PersonalizePanel from '../PersonalizePanel'
import { DiscoveryError } from '../personalized/websiteDiscovery'

const measure = (t: string, f: string) => t.length * Number(/(\d+)px/.exec(f)?.[1] ?? 16) * 0.55
const FOUND = [
  { url: 'https://nair.example/logo-ok.png', kind: 'logo' }, { url: 'https://nair.example/chair-ok.jpg', kind: 'product' },
  { url: 'https://nair.example/home-ok.webp', kind: 'reference' }, { url: 'https://nair.example/blocked.png', kind: 'other' },
]

async function open(website = 'nairdental.com') {
  render(<PersonalizePanel width={1280} height={720} measure={measure} onApply={() => {}} initialData={{ website }} />)
  fireEvent.click(screen.getByRole('tab', { name: /Contact details/ }))
  return screen.getByTestId('website-pictures')
}
const find = async (box: HTMLElement) => { fireEvent.click(within(box).getByRole('button', { name: 'Find' })); await waitFor(() => expect(within(box).getByTestId('website-picture-list')).toBeTruthy()) }

afterEach(() => cleanup())
beforeEach(() => { discover.mockReset(); download.mockReset(); localStorage.clear() })

describe('approving, rejecting and giving roles to found pictures', () => {
  it('hides a rejected picture, keeps it hidden after a new search, and can show it again', async () => {
    discover.mockResolvedValue(FOUND)
    const box = await open()
    await find(box)
    fireEvent.click(within(box).getByRole('button', { name: /Picture chair-ok\.jpg/ }))
    fireEvent.click(within(box).getByTestId('asset-reject'))
    expect(within(box).queryByRole('button', { name: /Picture chair-ok\.jpg/ })).toBeNull()
    expect(within(box).getByText(/Hidden pictures \(1\)/)).toBeTruthy()
    await find(box) // searching again must not bring it back
    expect(within(box).queryByRole('button', { name: /Picture chair-ok\.jpg/ })).toBeNull()
    fireEvent.click(within(box).getByTestId('asset-restore'))
    expect(within(box).getByRole('button', { name: /Picture chair-ok\.jpg/ })).toBeTruthy()
    expect(within(box).queryByTestId('asset-rejected')).toBeNull()
  })



})
