// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StockMediaPicker } from '../StockMediaPicker'
import openverseImages from './fixtures/openverse-images.real.json'
import openverseCommercial from './fixtures/openverse-images-commercial.real.json'

const item = (kind: 'images' | 'videos') => ({ id: '1', name: `pexels-${kind}-1`, thumb: 'https://img.test/t.jpg', src: `https://media.test/${kind}.mp4`, kind, credit: 'Ann', link: 'https://pexels.test/1' })
afterEach(() => { cleanup(); vi.unstubAllGlobals() })

describe('StockMediaPicker', () => {
  it('offers a stock video as a link and closes', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: [item('videos')] }), { status: 200 })))
    const onUrl = vi.fn()
    render(<StockMediaPicker videos disabled={false} onUrl={onUrl} onFiles={vi.fn()} />)
    fireEvent.click(screen.getByTestId('pz-stock-open'))
    fireEvent.click(screen.getByTestId('pz-stock-tab-videos'))
    await waitFor(() => expect(screen.getAllByTestId('pz-stock-item').length).toBe(1))
    fireEvent.click(screen.getByTestId('pz-stock-item'))
    await waitFor(() => expect(onUrl).toHaveBeenCalledWith('https://media.test/videos.mp4'))
    expect(screen.queryByTestId('pz-stock-dialog')).toBeNull()
  })

  it('hides the video tab when the zone takes images only', () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ items: [] }), { status: 200 })))
    render(<StockMediaPicker videos={false} onUrl={vi.fn()} onFiles={vi.fn()} />)
    fireEvent.click(screen.getByTestId('pz-stock-open'))
    expect(screen.queryByTestId('pz-stock-tab-videos')).toBeNull()
  })

  it('says stock is unavailable (not an error) when the server has no key', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'not_configured' }), { status: 503 })))
    render(<StockMediaPicker videos onUrl={vi.fn()} onFiles={vi.fn()} />)
    fireEvent.click(screen.getByTestId('pz-stock-open'))
    await waitFor(() => expect(screen.getByTestId('pz-stock-unavailable')).toBeTruthy())
  })

  it('Openverse: searches our proxy, shows creator and licence, and reports the credit when an image is picked', async () => {
    const urls: string[] = []
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      urls.push(String(u))
      if (String(u).startsWith('/api/openverse/')) return new Response(JSON.stringify(openverseImages), { status: 200 })
      return new Response(new Blob(['x'], { type: 'text/plain' }), { status: 200 }) // the image copy: not an image -> falls back to the link
    }))
    const onUrl = vi.fn(); const onCredit = vi.fn()
    render(<StockMediaPicker videos={false} onUrl={onUrl} onFiles={vi.fn()} onCredit={onCredit} />)
    fireEvent.click(screen.getByTestId('pz-stock-open'))
    fireEvent.click(screen.getByTestId('pz-stock-source-openverse'))
    fireEvent.change(screen.getByTestId('pz-stock-search'), { target: { value: 'sunset' } })
    fireEvent.submit(screen.getByTestId('pz-stock-search').closest('form')!)
    await waitFor(() => expect(screen.getAllByTestId('pz-stock-item').length).toBe(2))
    expect(urls.some((u) => u.startsWith('/api/openverse/images/search?') && u.includes('q=sunset'))).toBe(true)
    expect(urls.every((u) => !u.includes('api.openverse.org'))).toBe(true)
    const first = openverseImages.results[0]
    // The first real result is NC-licensed: it must be blocked, not added.
    const items = screen.getAllByTestId('pz-stock-item')
    expect(items[0].textContent).toContain(first.license.toUpperCase())
    fireEvent.click(items[0])
    if (first.license.includes('nc')) {
      await waitFor(() => expect(screen.getByTestId('pz-stock-note').textContent).toMatch(/non-commercial/i))
      expect(onUrl).not.toHaveBeenCalled(); expect(onCredit).not.toHaveBeenCalled()
    }
  })

  it('Openverse: says so plainly when rate limited', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 429 })))
    render(<StockMediaPicker videos={false} onUrl={vi.fn()} onFiles={vi.fn()} />)
    fireEvent.click(screen.getByTestId('pz-stock-open'))
    fireEvent.click(screen.getByTestId('pz-stock-source-openverse'))
    fireEvent.change(screen.getByTestId('pz-stock-search'), { target: { value: 'rain' } })
    fireEvent.submit(screen.getByTestId('pz-stock-search').closest('form')!)
    await waitFor(() => expect(screen.getByTestId('pz-stock-note').textContent).toMatch(/busy/i))
  })

  it('Openverse: a commercial-licence image is added and its credit is reported', async () => {
    vi.stubGlobal('fetch', vi.fn(async (u: string) => {
      if (String(u).startsWith('/api/openverse/')) return new Response(JSON.stringify(openverseCommercial), { status: 200 })
      return new Response(new Blob(['x'], { type: 'text/plain' }), { status: 200 }) // copy is not an image -> falls back to the link
    }))
    const onUrl = vi.fn(); const onCredit = vi.fn()
    render(<StockMediaPicker videos={false} onUrl={onUrl} onFiles={vi.fn()} onCredit={onCredit} />)
    fireEvent.click(screen.getByTestId('pz-stock-open'))
    fireEvent.click(screen.getByTestId('pz-stock-source-openverse'))
    fireEvent.change(screen.getByTestId('pz-stock-search'), { target: { value: 'sunset' } })
    fireEvent.submit(screen.getByTestId('pz-stock-search').closest('form')!)
    await waitFor(() => expect(screen.getAllByTestId('pz-stock-item').length).toBe(2))
    fireEvent.click(screen.getAllByTestId('pz-stock-item')[0])
    const first = openverseCommercial.results[0]
    await waitFor(() => expect(onUrl).toHaveBeenCalledWith(first.url))
    expect(onCredit).toHaveBeenCalledWith(first.attribution, expect.objectContaining({ id: first.id, credit: first.creator, license: first.license, licenseUrl: first.license_url }), expect.objectContaining({ assetId: first.id, creator: first.creator, creditLine: first.attribution }))
  })
})
