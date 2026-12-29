import fs from 'node:fs'
import path from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import { FREESOUND_DISABLED_MESSAGE, isFreesoundCommercialEnabled, keepResults, licenseAllowed, licenseCode, parseDetail, parseSearch, previewOf, searchUrl } from '@/src/server/freesound'

/** Freesound sourcing (upstream sfx-source.py) and /api/motion-studio/sfx, with Clerk, freesound.org and Supabase mocked. */

const fixture = (name: string) => fs.readFileSync(path.resolve('tests/fixtures/freesound', name), 'utf8')
const SEARCH = fixture('search-whoosh.html')
const DETAIL = fixture('sound-877978.html')

describe('freesound.org pages', () => {
  it('reads the search results in relevance order, with licence, length and preview', () => {
    const rows = parseSearch(SEARCH)
    expect(rows.length).toBe(3)
    expect(rows[0]).toMatchObject({ id: '877978', title: 'Whoosh Fast Pass-By', author: 'Qvantor', licenseLabel: 'Creative Commons 0', pageUrl: 'https://freesound.org/people/Qvantor/sounds/877978/' })
    expect(rows[0].previewUrl).toMatch(/^https:\/\/cdn\.freesound\.org\/previews\/877\/877978_19512113-hq\.mp3$/)
    expect(rows.every((r) => r.durationSec > 0 && r.durationSec <= 2)).toBe(true)
  })

  it('confirms the licence on the sound page', () => {
    const d = parseDetail(DETAIL, '877978', 'https://freesound.org/people/Qvantor/sounds/877978/')
    expect(d).toMatchObject({ license: 'CC0-1.0', author: 'Qvantor' })
    expect(() => parseDetail(DETAIL, '877978', 'https://freesound.org/s/877978/')).toThrow(/canonical/)
  })

  it('keeps CC0 (and CC BY only when credit is accepted); never NC, Sampling+ or unknown', () => {
    expect(licenseCode('http://creativecommons.org/publicdomain/zero/1.0/')).toBe('CC0-1.0')
    expect(licenseCode('https://creativecommons.org/licenses/by/4.0/')).toBe('CC-BY-4.0')
    expect(licenseCode('https://creativecommons.org/licenses/by-nc/4.0/')).toBeNull()
    expect(licenseCode('https://creativecommons.org/licenses/sampling+/1.0/')).toBeNull()
    expect(licenseAllowed('CC-BY-4.0', 'cc0')).toBe(false)
    expect(licenseAllowed('CC-BY-4.0', 'by')).toBe(true)
    expect(licenseAllowed(null, 'by')).toBe(false)
    const rows = parseSearch(SEARCH)
    const mixed = [{ ...rows[0], licenseLabel: 'Attribution NonCommercial' }, { ...rows[1], licenseLabel: 'Attribution' }, { ...rows[2], durationSec: 9 }]
    expect(keepResults(mixed, 'cc0', 2)).toEqual([])
    expect(keepResults(mixed, 'by', 2).map((r) => r.licenseLabel)).toEqual(['Attribution'])
  })

  it('takes previews only from cdn.freesound.org, for the same sound', () => {
    expect(() => previewOf('877978', 'https://evil.test/previews/877/877978_1-lq.mp3')).toThrow()
    expect(() => previewOf('877978', 'https://cdn.freesound.org/previews/877/123_1-lq.mp3')).toThrow()
    expect(searchUrl('whoosh', 'cc0', 2)).toContain('license%3A%22Creative+Commons+0%22')
  })
})

let userId: string | null = 'user_1'
const upload = vi.fn()
const list = vi.fn()
const realFetch = globalThis.fetch
const fetched: string[] = []
let detailHtml = DETAIL

beforeEach(() => {
  vi.resetModules()
  // Freesound is off by default (no commercial agreement); the tests below that exercise the sourcing turn it on.
  vi.stubEnv('FREESOUND_COMMERCIAL_ENABLED', '1')
  userId = 'user_1'
  fetched.length = 0
  detailHtml = DETAIL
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
  globalThis.fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = String(input)
    fetched.push(url)
    const html = { status: 200, headers: { 'content-type': 'text/html; charset=utf-8' } }
    if (url.startsWith('https://freesound.org/search/')) return new Response(SEARCH, html)
    if (url === 'https://freesound.org/s/877978/') return Object.defineProperty(new Response(detailHtml, html), 'url', { value: 'https://freesound.org/people/Qvantor/sounds/877978/' })
    if (url.startsWith('https://cdn.freesound.org/')) return new Response(new Uint8Array([1, 2, 3]), { status: 200 })
    return new Response('not found', { status: 404 })
  }) as typeof fetch
})

afterEach(() => {
  globalThis.fetch = realFetch
  vi.unstubAllEnvs()
})

const post = (body: unknown) =>
  new NextRequest(new URL('http://localhost/api/motion-studio/sfx'), { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) })
const load = () => import('@/app/api/motion-studio/sfx/route')

describe('POST /api/motion-studio/sfx without the commercial switch', () => {
  it('is off by default and for falsey values', () => {
    expect(isFreesoundCommercialEnabled({})).toBe(false)
    for (const v of ['', '0', 'false', 'no']) expect(isFreesoundCommercialEnabled({ FREESOUND_COMMERCIAL_ENABLED: v })).toBe(false)
    for (const v of ['1', 'true', 'YES', 'on']) expect(isFreesoundCommercialEnabled({ FREESOUND_COMMERCIAL_ENABLED: v })).toBe(true)
  })

  it('makes no request to Freesound or storage and says why', async () => {
    vi.stubEnv('FREESOUND_COMMERCIAL_ENABLED', '')
    const res = await (await load()).POST(post({ query: 'whoosh swish', maxDuration: 2 }))
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: FREESOUND_DISABLED_MESSAGE, code: 'FREESOUND_DISABLED' })
    expect(fetched).toEqual([])
    expect(list).not.toHaveBeenCalled()
    expect(upload).not.toHaveBeenCalled()
  })

  it('still refuses a signed-out caller first', async () => {
    vi.stubEnv('FREESOUND_COMMERCIAL_ENABLED', '')
    userId = null
    expect((await (await load()).POST(post({ query: 'whoosh' }))).status).toBe(401)
  })
})

describe('POST /api/motion-studio/sfx', () => {
  it('refuses a signed-out caller and odd search words', async () => {
    userId = null
    expect((await (await load()).POST(post({ query: 'whoosh' }))).status).toBe(401)
    userId = 'user_1'
    expect((await (await load()).POST(post({ query: '<script>' }))).status).toBe(400)
    expect(fetched).toEqual([])
  })

  it('finds a CC0 sound, confirms its licence and copies the HQ preview into the caller folder', async () => {
    const res = await (await load()).POST(post({ query: 'whoosh swish', maxDuration: 2 }))
    expect(res.status).toBe(200)
    const { sound } = await res.json()
    expect(sound).toMatchObject({ id: 'fs:877978', author: 'Qvantor', license: 'CC0-1.0', url: 'https://storage.test/uploads/smartvideo/user_1/motion-sfx/fs-877978.mp3' })
    expect(fetched.some((u) => u.endsWith('877978_19512113-hq.mp3'))).toBe(true)
    expect(upload).toHaveBeenCalledWith('smartvideo/user_1/motion-sfx/fs-877978.mp3', expect.anything(), { contentType: 'audio/mpeg', upsert: true })
  })

  it('reuses a copy made earlier', async () => {
    list.mockResolvedValue({ data: [{ name: 'fs-877978.mp3' }] })
    const { sound } = await (await (await load()).POST(post({ query: 'whoosh swish' }))).json()
    expect(sound.url).toContain('fs-877978.mp3')
    expect(upload).not.toHaveBeenCalled()
    expect(fetched.some((u) => u.startsWith('https://cdn.freesound.org/'))).toBe(false)
  })

  it('gives nothing when the sound page shows a licence outside the policy', async () => {
    detailHtml = DETAIL.replace('http://creativecommons.org/publicdomain/zero/1.0/', 'https://creativecommons.org/licenses/by-nc/4.0/')
    const { sound } = await (await (await load()).POST(post({ query: 'whoosh swish' }))).json()
    expect(sound).toBeNull()
    expect(upload).not.toHaveBeenCalled()
  })
})
