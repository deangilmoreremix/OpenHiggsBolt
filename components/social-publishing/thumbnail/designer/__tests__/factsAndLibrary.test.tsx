// @vitest-environment jsdom
import React from 'react'
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { cleanup, render, screen, fireEvent, waitFor, within } from '@testing-library/react'

vi.mock('../designerAssets', async (orig) => {
  const real = await orig<typeof import('../designerAssets')>()
  return { ...real, loadImage: vi.fn(async (src: string) => { if (!/ok|^data:image/.test(src)) throw new Error('blocked'); const c = document.createElement('canvas'); c.width = 400; c.height = 300; return c as unknown as HTMLImageElement }) }
})
const deep = vi.fn()
vi.mock('../personalized/siteScan', async (orig) => ({ ...(await orig<typeof import('../personalized/siteScan')>()), deepScanSite: (...a: unknown[]) => deep(...a) }))
const listLibraryMedia = vi.fn()
vi.mock('@/apps/video-pages/libraryMedia', () => ({ listLibraryMedia: (...a: unknown[]) => listLibraryMedia(...a) }))

import PersonalizePanel from '../PersonalizePanel'
import { libraryItems } from '../libraryPictures'
import { brandToThumbData } from '../personalized'

const measure = (t: string, f: string) => t.length * Number(/(\d+)px/.exec(f)?.[1] ?? 16) * 0.55
const H = 'https://nair.example'
const SCAN = {
  website: `${H}/`, depth: 'deep', degraded: '', pagesCrawled: 5,
  pictures: [{ url: `${H}/logo-ok.png`, kind: 'logo', sourcePage: `${H}/`, label: 'Logo', method: 'html', score: 0.9, altText: 'Nair logo', suggestedRole: 'logo' }],
  facts: {
    headline: { text: 'A calmer dentist visit', sourceUrl: `${H}/`, method: 'html' },
    offer: { text: 'Free first consult', sourceUrl: `${H}/offers`, method: 'html' },
    location: { text: 'Austin, TX', sourceUrl: `${H}/contact`, method: 'jsonld' },
    colors: ['#0b5fa5'],
  },
}
afterEach(() => cleanup())
beforeEach(() => { deep.mockReset(); listLibraryMedia.mockReset(); listLibraryMedia.mockResolvedValue([]); localStorage.clear() })

async function openDeep(initial: Record<string, string> = { website: 'nairdental.com' }) {
  deep.mockResolvedValue(SCAN)
  const onApply = vi.fn()
  render(<PersonalizePanel width={1280} height={720} measure={measure} onApply={onApply} initialData={initial} />)
  fireEvent.click(screen.getByRole('tab', { name: /Contact details/ }))
  const box = screen.getByTestId('website-pictures')
  fireEvent.click(within(box).getByRole('button', { name: 'Deep' }))
  fireEvent.click(within(box).getByRole('button', { name: 'Find' }))
  await waitFor(() => expect(within(box).getByTestId('scan-facts')).toBeTruthy())
  return { box, onApply }
}
const val = (name: RegExp) => (screen.getByRole('textbox', { name }) as HTMLInputElement).value

describe('Deep read facts fill the Personalize fields', () => {
  it('puts the headline, offer, city and brand colour found on the site into empty fields', async () => {
    const { box } = await openDeep()
    fireEvent.click(within(box).getByRole('button', { name: 'Use as headline' }))
    fireEvent.click(within(box).getByRole('button', { name: 'Use as offer' }))
    fireEvent.click(within(box).getByRole('button', { name: /Use .* as city|Use as city|Use as location|Use as the city/i }))
    expect(val(/^Headline/)).toBe('A calmer dentist visit')
    expect(val(/^Offer/)).toBe('Free first consult')
    expect(val(/^City or area/)).toBe('Austin, TX')
    fireEvent.click(within(box).getByRole('button', { name: /Use #0b5fa5 as the main brand colour/ }))
    expect(screen.queryByTestId('fact-confirm')).toBeNull()
  })
  it('never replaces something the person typed until they confirm', async () => {
    const { box } = await openDeep({ website: 'nairdental.com', offer: '20% off cleanings' })
    fireEvent.click(within(box).getByRole('button', { name: 'Use as offer' }))
    expect(val(/^Offer/)).toBe('20% off cleanings')
    fireEvent.click(screen.getByTestId('fact-keep'))
    expect(val(/^Offer/)).toBe('20% off cleanings')
    fireEvent.click(within(box).getByRole('button', { name: 'Use as offer' }))
    fireEvent.click(screen.getByTestId('fact-replace'))
    expect(val(/^Offer/)).toBe('Free first consult')
  })
  it('clears website wording when the design moves to another business, but not what was typed', async () => {
    const { box } = await openDeep()
    fireEvent.click(within(box).getByRole('button', { name: 'Use as headline' }))
    fireEvent.change(screen.getByRole('textbox', { name: /^City or area/ }), { target: { value: 'Dallas' } })
    fireEvent.change(screen.getByRole('textbox', { name: /^Website/ }), { target: { value: 'smileco.com' } })
    await waitFor(() => expect(val(/^Headline/)).toBe(''))
    expect(val(/^City or area/)).toBe('Dallas')
  })
  it('applies the headline to the design', async () => {
    const { box, onApply } = await openDeep({ website: 'nairdental.com', firstName: 'Priya' })
    fireEvent.click(within(box).getByRole('button', { name: 'Use as headline' }))
    fireEvent.click(screen.getByRole('tab', { name: /Choose a layout|Layouts/ }))
    fireEvent.click(screen.getAllByLabelText('Use Personal greeting')[0])
    const layers = onApply.mock.calls.at(-1)![0].layers as Array<{ text?: string }>
    expect(layers.some((l) => (l.text ?? '').includes('A calmer dentist visit'))).toBe(true)
  })
})

describe('the Personalization Modal brand block', () => {
  it('carries a hex brand colour and a place, and drops a colour that is not a hex', () => {
    expect(brandToThumbData({ brandColor: '#0b5fa5', location: ' Austin, TX ' })).toMatchObject({ brandColor: '#0b5fa5', location: 'Austin, TX' })
    expect(brandToThumbData({ brandColor: 'red; background:url(x)' }).brandColor).toBeUndefined()
  })
  it('seeds the headline field from the modal and applies it', async () => {
    render(<PersonalizePanel width={1280} height={720} measure={measure} onApply={() => {}} initialData={{ headline: 'Smile more', location: 'Austin, TX' }} />)
    fireEvent.click(screen.getByRole('tab', { name: /Contact details/ }))
    expect(val(/^Headline/)).toBe('Smile more'); expect(val(/^City or area/)).toBe('Austin, TX')
  })
})

describe('the customer asset library', () => {
  it('keeps only pictures a browser can show, once each, newest first as listed', () => {
    const rows = [
      { url: 'https://cdn.example/a-ok.png', kind: 'image', name: 'A' }, { url: 'https://cdn.example/a-ok.png', kind: 'image', name: 'dup' },
      { url: 'http://insecure.example/b.png', kind: 'image', name: 'B' }, { url: 'https://cdn.example/v.mp4', kind: 'video', name: 'V' },
      { url: 'javascript:alert(1)', kind: 'image', name: 'X' },
    ]
    expect(libraryItems(rows).map((i) => i.url)).toEqual(['https://cdn.example/a-ok.png'])
  })
  it('lists library pictures in the picker and places a chosen one in the right slot for this business', async () => {
    listLibraryMedia.mockResolvedValue([{ id: '1', url: 'https://cdn.example/my-logo-ok.png', kind: 'image', name: 'My logo', created_at: '' }])
    const onApply = vi.fn()
    render(<PersonalizePanel width={1280} height={720} measure={measure} onApply={onApply} initialData={{ website: 'nairdental.com', firstName: 'Priya' }} />)
    fireEvent.click(screen.getByRole('tab', { name: /Contact details/ }))
    const box = screen.getByTestId('website-pictures')
    fireEvent.click(await within(box).findByRole('button', { name: /Picture My logo/ }))
    expect(within(box).getByTestId('asset-source').textContent).toMatch(/asset library/)
    fireEvent.click(within(box).getByRole('button', { name: 'Business logo' }))
    await waitFor(() => expect(screen.getByText(/Business logo ✓/, { selector: 'label' })).toBeTruthy())
    // It belongs to this business now, so a different website holds it back.
    fireEvent.change(screen.getByRole('textbox', { name: /^Website/ }), { target: { value: 'smileco.com' } })
    expect((await screen.findByTestId('foreign-assets')).textContent).toMatch(/left off this design/)
  })
  it('a library that cannot be read leaves the picker working', async () => {
    listLibraryMedia.mockRejectedValue(new Error('not signed in'))
    render(<PersonalizePanel width={1280} height={720} measure={measure} onApply={() => {}} initialData={{ website: 'nairdental.com' }} />)
    fireEvent.click(screen.getByRole('tab', { name: /Contact details/ }))
    expect(screen.getByTestId('website-pictures')).toBeTruthy()
  })
})
