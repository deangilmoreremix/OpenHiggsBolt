/**
 * /api/thumbnail serves other people's uploads (our public storage buckets) from this site's own origin. An SVG opened as a page runs its scripts,
 * which would then act as whoever opened the link. Pictures only, and never a document.
 */
import { afterEach, describe, expect, it, vi } from 'vitest'
import { GET } from '../app/api/thumbnail/route.js'

afterEach(() => { vi.unstubAllGlobals() })

const serve = async (type: string | null, body = '<svg xmlns="http://www.w3.org/2000/svg"><script>alert(document.domain)</script></svg>') => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(new TextEncoder().encode(body), { status: 200, headers: type ? { 'content-type': type } : {} })))
  return GET(new Request(`https://go.smartvid.app/api/thumbnail?url=${encodeURIComponent('https://cdn.muapi.ai/outputs/x')}`))
}

describe('GET /api/thumbnail never serves something that can run a script', () => {
  it.each(['image/svg+xml', 'image/svg+xml; charset=utf-8', 'IMAGE/SVG+XML', 'image/svg', 'image/anything+xml', 'image/png, text/html', 'text/html', null])('refuses %s', async (type) => {
    const res = await serve(type)
    expect(res.status).toBe(502)
    expect(await res.text()).not.toContain('<script')
  })
  it.each(['image/png', 'image/jpeg', 'image/webp', 'image/avif', 'image/gif', 'image/jpeg; charset=binary', 'image/x-icon'])('still serves %s, and tells the browser not to guess another type', async (type) => {
    const res = await serve(type, 'bytes')
    expect(res.status).toBe(200)
    expect(res.headers.get('content-type')).toBe(type.split(';')[0])
    expect(res.headers.get('x-content-type-options')).toBe('nosniff')
    expect(res.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox")
  })
})
