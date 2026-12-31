// @vitest-environment jsdom
// The "Design free" tab in OpenHiggsBolt's Thumbnail Studio: it opens the browser designer and, when a design is
// finished, adds it to the same gallery as the AI thumbnails (private, no AI call, nothing sent to the community).
import React from 'react'
import { describe, it, expect, vi, afterEach, beforeEach } from 'vitest'
import { render, screen, fireEvent, cleanup, waitFor } from '@testing-library/react'

const insert = vi.fn(async () => ({ error: null }))
vi.mock('@/shared/api/supabase', () => ({
  supabase: { from: () => ({ insert, select: () => ({ eq: () => ({ order: () => ({ limit: async () => ({ data: [] }) }) }) }) }) },
}))
vi.mock('@/access/SmartVideoAccessProvider', () => ({
  useSmartVideoAccess: () => ({ requireEntitlement: vi.fn(async () => true) }),
  ENTITLEMENTS: {},
}))
vi.mock('@/components/SocialPublishProvider', () => ({ PublishStep: () => null }))
vi.mock('@/components/VideoPageStep', () => ({ VideoPageStep: () => null }))
vi.mock('@/components/AiAssistantProvider', () => ({ AssistStep: () => null }))
vi.mock('@/shared/api/openai', () => ({ enhancePrompt: vi.fn() }))
vi.mock('@/shared/crossStudio', () => ({ readStoryboardHandoff: () => null, clearStoryboardHandoff: vi.fn() }))
// The real designer has its own tests; here it just finishes a design so the hand-off is what is under test.
vi.mock('@/components/social-publishing/thumbnail/designer/ThumbnailDesigner', () => ({
  default: (p: { onDone: (r: unknown) => void }) => (
    <button onClick={() => p.onDone({ dataUrl: (globalThis as { __free?: string }).__free || 'data:image/png;base64,QUJD', type: 'image/png', width: 1280, height: 720 })}>finish design</button>
  ),
}))
vi.mock('@/shared/components/ImageGen', async (orig) => {
  const real = await orig<Record<string, unknown>>()
  return {
    ...real,
    MuapiImageStream: () => null,
    ImageEditor: () => null,
    ImageGallery: ({ images, onDownload }: { images: Array<{ id: string; model: string; url: string; isPublic: boolean }>; onDownload?: (i: unknown) => void }) => (
      <ul data-testid="gallery">{images.map((i) => <li key={i.id} data-model={i.model} data-public={String(i.isPublic)} onDoubleClick={() => onDownload?.(i)}>{i.url}</li>)}</ul>
    ),
  }
})

import ThumbnailStudio from '../ThumbnailStudio'

describe('Thumbnail Studio: Design free tab', () => {
  beforeEach(() => { localStorage.clear(); insert.mockClear() })
  afterEach(() => cleanup())

  it('shows the free tab and says no AI credits are used', () => {
    render(<ThumbnailStudio />)
    fireEvent.click(screen.getByRole('button', { name: /Design free/ }))
    expect(screen.getByText(/uses no AI credits/i)).toBeTruthy()
  })

  it('adds a finished design to Mine as a private picture and sends nothing to the community', async () => {
    render(<ThumbnailStudio />)
    fireEvent.click(screen.getByRole('button', { name: /Design free/ }))
    fireEvent.click(screen.getByText('finish design'))
    await waitFor(() => expect(screen.getByTestId('gallery')).toBeTruthy())
    const item = screen.getByTestId('gallery').querySelector('li')!
    expect(item.getAttribute('data-model')).toBe('free-designer')
    expect(item.getAttribute('data-public')).toBe('false')
    expect(item.textContent).toBe('data:image/png;base64,QUJD')
    expect(insert).not.toHaveBeenCalled()
  })

  it('keeps working when the browser storage is full', async () => {
    const real = Storage.prototype.setItem
    // a big exported picture does not fit; small writes still work, as in a real browser near its limit
    ;(globalThis as { __free?: string }).__free = `data:image/png;base64,${'A'.repeat(5000)}`
    const throwing = vi.fn(function (this: Storage, k: string, v: string) {
      if (String(v).length > 1000) throw new DOMException('full', 'QuotaExceededError')
      return real.call(this, k, v)
    })
    // An earlier gallery, kept at a web address, that is already saved in this browser.
    const prior = [{ id: 'old-1', url: 'https://cdn.example/a.png', prompt: 'earlier', model: 'x', quality: 'high', format: 'png', aspectRatio: '16:9', width: 1280, height: 720, isPublic: false, sessionId: 's', createdAt: new Date().toISOString() }]
    const stored = JSON.stringify(prior)
    localStorage.setItem('thumbnail_studio_local', stored)
    Storage.prototype.setItem = throwing
    try {
      render(<ThumbnailStudio />)
      fireEvent.click(screen.getByRole('button', { name: /Design free/ }))
      fireEvent.click(screen.getByText('finish design'))
      await waitFor(() => expect(screen.getByTestId('gallery').querySelector('li')).toBeTruthy())
      expect(throwing.mock.calls.some(([, v]) => String(v).length > 1000)).toBe(true) // it did try, and carried on
      // The browser could not keep it, and the user is told; nothing saved earlier is thrown away to make room.
      expect(screen.getByTestId('gallery-storage-full').textContent).toMatch(/no room left/)
      expect(localStorage.getItem('thumbnail_studio_local')).toBe(stored)
    } finally {
      Storage.prototype.setItem = real
      delete (globalThis as { __free?: string }).__free
    }
  })

  it('downloads a free design without fetching its data: URL (the site CSP blocks that) and opens no popup', async () => {
    const fetchSpy = vi.fn(async () => { throw new TypeError('Refused to connect (CSP)') })
    const open = vi.fn()
    vi.stubGlobal('fetch', fetchSpy)
    vi.stubGlobal('open', open)
    const make = vi.fn((_b: Blob) => 'blob:thumb')
    URL.createObjectURL = make
    URL.revokeObjectURL = vi.fn()
    const click = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {})
    try {
      render(<ThumbnailStudio />)
      fireEvent.click(screen.getByRole('button', { name: /Design free/ }))
      fireEvent.click(screen.getByText('finish design'))
      await waitFor(() => expect(screen.getByTestId('gallery').querySelector('li')).toBeTruthy())
      fireEvent.doubleClick(screen.getByTestId('gallery').querySelector('li')!)
      await waitFor(() => expect(click).toHaveBeenCalled())
      expect(make.mock.calls[0][0].type).toBe('image/png')
      expect(make.mock.calls[0][0].size).toBe(3)
      expect(fetchSpy.mock.calls.some((c: unknown[]) => String(c[0]).startsWith('data:'))).toBe(false)
      expect(open).not.toHaveBeenCalled()
    } finally { click.mockRestore(); vi.unstubAllGlobals() }
  })
})
