import { afterEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { GET } from '../app/api/stock/pexels/route'

const photo = (id: number) => ({ id, url: `https://pexels.com/p/${id}`, photographer: 'A', src: { medium: `m${id}`, large2x: `l${id}` } })
const video = (id: number) => ({ id, url: `https://pexels.com/v/${id}`, image: `i${id}`, user: { name: 'B' }, video_files: [{ link: `v${id}.mp4`, width: 1280, file_type: 'video/mp4' }] })

afterEach(() => vi.unstubAllGlobals())

describe('/api/stock/pexels', () => {
  it('sends the search words and kind upstream', async () => {
    const fetchMock = vi.fn(async (url: string) => new Response(JSON.stringify(url.includes('/videos/') ? { videos: [video(2)] } : { photos: [photo(1)] })))
    vi.stubGlobal('fetch', fetchMock)
    const v = await (await GET(new NextRequest('https://x.test/api/stock/pexels?kind=videos&q=coffee%20pouring'))).json()
    expect(fetchMock.mock.calls[0][0]).toBe('https://api.pexels.com/videos/search?query=coffee%20pouring&per_page=18&page=1')
    expect(v.items[0]).toMatchObject({ kind: 'videos', src: 'v2.mp4' })
    const i = await (await GET(new NextRequest('https://x.test/api/stock/pexels?q=dog'))).json()
    expect(fetchMock.mock.calls[1][0]).toBe('https://api.pexels.com/v1/search?query=dog&per_page=18&page=1')
    expect(i.items[0]).toMatchObject({ kind: 'images', src: 'l1' })
  })

  it('is never cached by a shared CDN, which ignores the query string', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ photos: [] }))))
    const res = await GET(new NextRequest('https://x.test/api/stock/pexels?q=dog'))
    expect(res.headers.get('Cache-Control')).toMatch(/^private/)
  })
})
