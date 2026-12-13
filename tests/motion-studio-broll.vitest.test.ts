import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'

/** /api/motion-studio/broll with Clerk, the entitlement check, Pexels and Supabase storage mocked. */

let userId: string | null = 'user_1'
const upload = vi.fn()
const list = vi.fn()
const realFetch = globalThis.fetch
const realKey = process.env.PEXELS_API_KEY

const video = (id: number, duration: number, widths: number[]) => ({
  id,
  url: `https://www.pexels.com/video/clip-${id}/`,
  image: `https://images.pexels.com/videos/${id}/poster.jpeg`,
  duration,
  user: { name: `Author ${id}` },
  video_files: widths.map((w, n) => ({ id: n, file_type: 'video/mp4', width: w, height: Math.round((w * 9) / 16), link: `https://videos.pexels.com/${id}/${w}.mp4` })),
})

let searchVideos: unknown[] = []
let searchStatus = 200
const fetched: string[] = []

beforeEach(() => {
  vi.resetModules()
  userId = 'user_1'
  process.env.PEXELS_API_KEY = 'pexels-test-key'
  searchVideos = [video(1, 2, [1280]), video(2, 8, [640, 1280, 1920]), video(3, 12, [1366]), video(4, 40, [1280])]
  searchStatus = 200
  fetched.length = 0
  upload.mockReset().mockResolvedValue({ error: null })
  list.mockReset().mockResolvedValue({ data: [] })
  vi.doMock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId }) }))
  vi.doMock('@/access/apiRequireEntitlement', () => ({
    requireApiEntitlement: async () => (userId ? { allowed: true } : { allowed: false, status: 401 }),
    entitlementForbiddenResponse: () => new Response('{}', { status: 403 }),
  }))
  vi.doMock('@/access/entitlements', () => ({ ENTITLEMENTS: { SMARTVIDEO_GO: 'smartvideo_go' } }))
  vi.doMock('@/lib/supabase', () => ({
    createServerClient: () => ({
      storage: { from: () => ({ list, upload, getPublicUrl: (p: string) => ({ data: { publicUrl: `https://storage.test/uploads/${p}` } }) }) },
    }),
  }))
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input)
    fetched.push(url)
    if (url.startsWith('https://api.pexels.com/videos/search')) {
      expect((init?.headers as Record<string, string>)?.Authorization).toBe('pexels-test-key')
      return new Response(JSON.stringify({ videos: searchVideos }), { status: searchStatus })
    }
    if (url.startsWith('https://videos.pexels.com/')) return new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { 'content-length': '3' } })
    return new Response('not found', { status: 404 })
  }) as typeof fetch
})

afterEach(() => {
  globalThis.fetch = realFetch
  if (realKey === undefined) delete process.env.PEXELS_API_KEY
  else process.env.PEXELS_API_KEY = realKey
})

const post = (body: unknown) =>
  new NextRequest(new URL('http://localhost/api/motion-studio/broll'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })

const load = () => import('@/app/api/motion-studio/broll/route')

describe('POST /api/motion-studio/broll', () => {
  it('refuses a signed-out caller', async () => {
    userId = null
    const res = await (await load()).POST(post({ query: 'team meeting office' }))
    expect(res.status).toBe(401)
    expect(fetched).toEqual([])
  })

  it('rejects empty or odd search words', async () => {
    const { POST } = await load()
    expect((await POST(post({ query: '' }))).status).toBe(400)
    expect((await POST(post({ query: 'a'.repeat(80) }))).status).toBe(400)
    expect((await POST(post({ query: '<script>' }))).status).toBe(400)
  })

  it('picks a 4-20 s clip, the file nearest 1280 wide, and copies it into the caller folder', async () => {
    const res = await (await load()).POST(post({ query: 'team meeting office' }))
    const body = await res.json()
    expect(res.status).toBe(200)
    // Video 1 is too short (2 s), video 4 too long (40 s): the first suitable result is video 2.
    expect(body.clip).toMatchObject({ query: 'team meeting office', pick: 0, pexelsId: 2, durationSec: 8, credit: { author: 'Author 2', pexelsUrl: 'https://www.pexels.com/video/clip-2/' } })
    expect(body.clip.url).toBe('https://storage.test/uploads/smartvideo/user_1/motion-broll/pexels-2-1280.mp4')
    expect(fetched).toContain('https://videos.pexels.com/2/1280.mp4')
    expect(upload).toHaveBeenCalledWith('smartvideo/user_1/motion-broll/pexels-2-1280.mp4', expect.any(Buffer), { contentType: 'video/mp4', upsert: true })
  })

  it('Swap: pick 1 is the next suitable result', async () => {
    const body = await (await (await load()).POST(post({ query: 'team meeting office', pick: 1 }))).json()
    expect(body.clip.pexelsId).toBe(3)
  })

  it('reuses a copy made earlier instead of downloading again', async () => {
    list.mockResolvedValue({ data: [{ name: 'pexels-2-1280.mp4' }] })
    const body = await (await (await load()).POST(post({ query: 'team meeting office' }))).json()
    expect(body.clip.pexelsId).toBe(2)
    expect(upload).not.toHaveBeenCalled()
    expect(fetched.some((u) => u.startsWith('https://videos.pexels.com/'))).toBe(false)
  })

  it('answers clip: null when nothing suitable is found', async () => {
    searchVideos = [video(9, 60, [1280])]
    const res = await (await load()).POST(post({ query: 'team meeting office' }))
    expect(res.status).toBe(200)
    expect((await res.json()).clip).toBeNull()
  })

  it('a failed Pexels search is a clean 502', async () => {
    searchStatus = 500
    const res = await (await load()).POST(post({ query: 'team meeting office' }))
    expect(res.status).toBe(502)
    expect((await res.json()).code).toBe('BROLL_SEARCH_FAILED')
  })

  it('without a server key the feature says it is not set up', async () => {
    delete process.env.PEXELS_API_KEY
    const res = await (await load()).POST(post({ query: 'team meeting office' }))
    expect(res.status).toBe(503)
    expect((await res.json()).code).toBe('BROLL_UNAVAILABLE')
  })
})
