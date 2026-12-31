import { describe, it, expect, vi } from 'vitest'
import { createResearchClient, DiscoveryError, MAX_PICTURES, discoverWebsitePictures, normalizeSiteUrl, picturesFromAssets } from '../websiteDiscovery'

const json = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } })
const clientFor = (fetchImpl: typeof fetch) => createResearchClient({ fetchImpl, sleep: async () => {} })
const asset = (sourceUrl: string, category = 'product', extra: Record<string, unknown> = {}) => ({ id: sourceUrl, sourceUrl, previewUrl: sourceUrl, category, selected: false, recommended: false, rejected: false, ...extra })

describe('normalizeSiteUrl', () => {
  it('adds https and accepts a bare domain', () => {
    expect(normalizeSiteUrl('nairdental.com')).toBe('https://nairdental.com/')
    expect(normalizeSiteUrl('  http://www.x.co/a ')).toBe('http://www.x.co/a')
  })
  it('refuses anything that is not a plain web address', () => {
    for (const bad of ['', '   ', 'javascript:alert(1)', 'file:///etc/passwd', 'ftp://a.com', 'localhost', 'two words.com', 'https://u:p@a.com']) expect(normalizeSiteUrl(bad)).toBeNull()
  })
  it('refuses numeric and bracketed addresses and over-long input', () => {
    for (const bad of ['http://127.0.0.1', '192.168.1.1', 'https://10.0.0.5/x', 'http://[::1]/', `https://a.com/${'x'.repeat(2100)}`]) expect(normalizeSiteUrl(bad)).toBeNull()
    expect(normalizeSiteUrl('nairdental.com/about')).toBe('https://nairdental.com/about')
  })
})

describe('picturesFromAssets', () => {
  it('keeps each address once, maps categories, keeps the site logo a logo and drops irrelevant or rejected ones', () => {
    const out = picturesFromAssets([
      asset('https://a.com/l.png', 'brand', { isSiteLogo: true }), asset('https://a.com/p.jpg', 'product'), asset('https://a.com/p.jpg', 'product'),
      asset('https://a.com/s.webp', 'storefront'), asset('https://a.com/t.png', 'team'), asset('https://a.com/x.png', 'irrelevant'), asset('https://a.com/r.png', 'product', { rejected: true }),
      asset('javascript:x', 'product'), { url: 'https://a.com/raw.png', category: 'logo' }, 5, null,
    ])
    expect(out).toEqual([
      { url: 'https://a.com/l.png', kind: 'logo' }, { url: 'https://a.com/p.jpg', kind: 'product' }, { url: 'https://a.com/s.webp', kind: 'reference' },
      { url: 'https://a.com/t.png', kind: 'other' }, { url: 'https://a.com/raw.png', kind: 'logo' },
    ])
  })
  it('caps one search and tolerates a missing answer', () => {
    expect(picturesFromAssets(Array.from({ length: MAX_PICTURES + 25 }, (_, i) => asset(`https://a.com/${i}.png`)))).toHaveLength(MAX_PICTURES)
    expect(picturesFromAssets(null)).toEqual([])
    expect(picturesFromAssets('nope')).toEqual([])
  })
})

describe('discoverWebsitePictures', () => {
  it('starts a job on the existing discovery service, follows it and returns what was found', async () => {
    let polls = 0
    const calls: Array<{ url: string; method: string; body?: string }> = []
    const fetchImpl = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(url), method: init?.method || 'GET', body: init?.body as string | undefined })
      if (init?.method === 'POST') return json(202, { jobId: 'job 1', status: 'processing' })
      polls += 1
      return polls < 3 ? json(200, { status: 'running', pagesCrawled: 2 }) : json(200, { status: 'complete', result: { discoveredAssets: [asset('https://a.com/l.png', 'logo')] } })
    }) as unknown as typeof fetch
    const out = await discoverWebsitePictures('a.com', { client: clientFor(fetchImpl) })
    expect(out).toEqual([{ url: 'https://a.com/l.png', kind: 'logo' }])
    expect(calls[0]).toMatchObject({ url: '/api/personalization/discover-assets', method: 'POST' })
    expect(JSON.parse(calls[0].body!)).toMatchObject({ websiteUrl: 'https://a.com/', depth: 'quick' })
    expect(calls[1].url).toBe('/api/personalization/discover-assets/status?jobId=job%201')
  })

  it('uses an answer that is already complete without polling', async () => {
    const fetchImpl = vi.fn(async () => json(200, { jobId: 'j', status: 'complete', discoveredAssets: [asset('https://a.com/p.png')] })) as unknown as typeof fetch
    expect(await discoverWebsitePictures('a.com', { client: clientFor(fetchImpl) })).toEqual([{ url: 'https://a.com/p.png', kind: 'product' }])
    expect(fetchImpl).toHaveBeenCalledTimes(1)
  })

  it('refuses a bad address without calling the server', async () => {
    const fetchImpl = vi.fn() as unknown as typeof fetch
    await expect(discoverWebsitePictures('not a site', { client: clientFor(fetchImpl) })).rejects.toThrow(DiscoveryError)
    expect(fetchImpl).not.toHaveBeenCalled()
  })

  it('says so when the service is busy or cannot be reached', async () => {
    await expect(discoverWebsitePictures('a.com', { client: clientFor((async () => json(429, {})) as unknown as typeof fetch) })).rejects.toThrow(/busy/)
    await expect(discoverWebsitePictures('a.com', { client: clientFor((async () => { throw new Error('offline') }) as unknown as typeof fetch) })).rejects.toThrow(/could not be reached/)
  })

  it('keeps pictures a failed job had already found, and explains a failure that found none', async () => {
    const make = (result: unknown) => clientFor((async (_u: RequestInfo | URL, init?: RequestInit) => (init?.method === 'POST' ? json(202, { jobId: 'j' }) : json(200, { status: 'error', errorMessage: 'render failed', result }))) as unknown as typeof fetch)
    expect(await discoverWebsitePictures('a.com', { client: make({ discoveredAssets: [asset('https://a.com/p.png')] }) })).toHaveLength(1)
    await expect(discoverWebsitePictures('a.com', { client: make(undefined) })).rejects.toThrow(/render failed/)
  })

  it('cancels the job on the server when the search is aborted', async () => {
    const ctl = new AbortController()
    const urls: string[] = []
    const fetchImpl = vi.fn(async (url: RequestInfo | URL, init?: RequestInit) => {
      urls.push(`${init?.method || 'GET'} ${String(url)}`)
      if (init?.method === 'POST' && String(url).endsWith('/cancel')) return json(200, { ok: true })
      if (init?.method === 'POST') return json(202, { jobId: 'j' })
      ctl.abort()
      return json(200, { status: 'running' })
    }) as unknown as typeof fetch
    await expect(discoverWebsitePictures('a.com', { client: clientFor(fetchImpl), signal: ctl.signal })).rejects.toThrow(/cancelled/)
    expect(urls).toContain('POST /api/personalization/discover-assets/cancel')
  })
})
