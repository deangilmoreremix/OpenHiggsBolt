// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { StockMediaPicker } from '../StockMediaPicker'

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
})
