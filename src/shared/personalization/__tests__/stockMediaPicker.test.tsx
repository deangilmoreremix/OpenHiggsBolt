// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StockMediaPicker, openResultsToItems, recordAttribution } from '../StockMediaPicker'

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

  const hit = { id: 'openverse-a1', name: 'Harbour', src: 'https://cdn.test/h.jpg', thumbnail: 'https://cdn.test/h-t.jpg', user: 'Ann', pageURL: 'https://flickr.test/h', license: { label: 'CC BY 2.0', url: 'https://creativecommons.org/licenses/by/2.0/', attributionRequired: true }, attribution: 'Harbour by Ann, CC BY 2.0, via Openverse' }

  it('searches Openverse by word, shows the licence, and saves the credit when a file is picked', async () => {
    sessionStorage.clear()
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url.startsWith('/api/openverse/') ? { results: [hit] } : { items: [] }), { status: 200 }))
    vi.stubGlobal('fetch', fetchMock)
    const onUrl = vi.fn(); const onPicked = vi.fn()
    render(<StockMediaPicker videos disabled={false} onUrl={onUrl} onFiles={vi.fn()} onPicked={onPicked} />)
    fireEvent.click(screen.getByTestId('pz-stock-open'))
    fireEvent.click(screen.getByTestId('pz-stock-source-openverse'))
    expect(screen.queryByTestId('pz-stock-tab-videos')).toBeNull()
    expect(screen.getByText(/Type what you are looking for/)).toBeTruthy()
    fireEvent.change(screen.getByTestId('pz-stock-search'), { target: { value: 'harbour' } })
    fireEvent.submit(screen.getByTestId('pz-stock-search').closest('form')!)
    await waitFor(() => expect(screen.getAllByTestId('pz-stock-item').length).toBe(1))
    expect(fetchMock).toHaveBeenCalledWith('/api/openverse/images/search?query=harbour', expect.anything())
    expect(screen.getByText(/CC BY 2\.0 · credit needed/)).toBeTruthy()
    fireEvent.click(screen.getByTestId('pz-stock-item'))
    await waitFor(() => expect(onPicked).toHaveBeenCalled())
    expect(onPicked.mock.calls[0][0]).toMatchObject({ source: 'openverse', license: 'CC BY 2.0', attributionRequired: true, attribution: 'Harbour by Ann, CC BY 2.0, via Openverse' })
    expect(JSON.parse(sessionStorage.getItem('pz-stock-attributions') || '[]')[0].attribution).toContain('Harbour by Ann')
  })

  it('says so when a free source is limiting searches', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('{}', { status: 429 })))
    render(<StockMediaPicker videos={false} onUrl={vi.fn()} onFiles={vi.fn()} />)
    fireEvent.click(screen.getByTestId('pz-stock-open'))
    fireEvent.click(screen.getByTestId('pz-stock-source-wikimedia'))
    fireEvent.change(screen.getByTestId('pz-stock-search'), { target: { value: 'x' } })
    fireEvent.submit(screen.getByTestId('pz-stock-search').closest('form')!)
    await waitFor(() => expect(screen.getByTestId('pz-stock-limited')).toBeTruthy())
  })

  it('maps results, drops ones without a file, and keeps one record per file', () => {
    expect(openResultsToItems('wikimedia', [hit, { ...hit, id: 'x', src: '' }]).map((i) => i.id)).toEqual(['openverse-a1'])
    const store: Record<string, string> = {}
    const st = { getItem: (k: string) => store[k] ?? null, setItem: (k: string, v: string) => { store[k] = v } }
    const pick = { source: 'openverse' as const, id: 'a', name: 'a', src: 'https://x', link: '', credit: '', license: 'CC BY', licenseUrl: '', attributionRequired: true, attribution: 'a', pickedAt: 't' }
    recordAttribution(pick, st); recordAttribution({ ...pick, attribution: 'b' }, st)
    const list = JSON.parse(store['pz-stock-attributions'])
    expect(list).toHaveLength(1); expect(list[0].attribution).toBe('b')
  })
})
