import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

// A public address for every host, so the safe-fetch checks pass without any real DNS.
vi.mock('node:dns/promises', () => ({ lookup: vi.fn(async () => [{ address: '93.184.216.34', family: 4 }]) }))

import { discoverBusinessAssetsFreeFirst as discoverUntyped } from '../../../netlify/functions/_shared/_personalizationAssets.js'

// The JS module's inferred parameter type leaves out websiteUrl, so give it the shape it really takes.
const discoverBusinessAssetsFreeFirst = discoverUntyped as unknown as (options: { websiteUrl: string; allowPaidFallback?: boolean }) => Promise<{ providerAttempts: string[] }>

const FIRECRAWL = 'https://firecrawl.test/v2/scrape'
const calls: string[] = []
const page = '<html><head><title>Bare Co</title></head><body><h1>Bare Co</h1><p>We have no pictures yet.</p></body></html>'

beforeEach(() => {
  calls.length = 0
  process.env.FIRECRAWL_API_KEY = 'fc-test-key'
  process.env.FIRECRAWL_API_URL = FIRECRAWL
  delete process.env.PERSONALIZATION_BROWSER_DISCOVERY_URL
  vi.stubGlobal('fetch', vi.fn(async (input: string | URL) => {
    const url = String(input)
    calls.push(url)
    if (url.startsWith(FIRECRAWL)) return new Response(JSON.stringify({ success: true, data: { images: [] } }), { status: 200, headers: { 'content-type': 'application/json' } })
    if (/robots\.txt|sitemap/.test(url)) return new Response('', { status: 404 })
    return new Response(page, { status: 200, headers: { 'content-type': 'text/html' } })
  }))
})
afterEach(() => { vi.unstubAllGlobals(); delete process.env.FIRECRAWL_API_KEY; delete process.env.FIRECRAWL_API_URL })

const firecrawlCalls = () => calls.filter((u) => u.startsWith(FIRECRAWL)).length
let n = 0
const site = () => `https://bare-co-${++n}.example/`

describe('the paid scraper is never used unless the caller asks for it', () => {
  it('does not call the paid scraper by default, even with a key in the environment and a site that gave nothing', async () => {
    const out = await discoverBusinessAssetsFreeFirst({ websiteUrl: site() })
    expect(calls.length).toBeGreaterThan(0)
    expect(firecrawlCalls()).toBe(0)
    expect(out.providerAttempts).not.toContain('FIRECRAWL')
  })

  it('does not call it for a truthy value that is not exactly true', async () => {
    await discoverBusinessAssetsFreeFirst({ websiteUrl: site(), allowPaidFallback: 'true' as unknown as boolean })
    await discoverBusinessAssetsFreeFirst({ websiteUrl: site(), allowPaidFallback: 1 as unknown as boolean })
    expect(firecrawlCalls()).toBe(0)
  })

  it('calls it only when the caller opts in, the free stages found too little, and a key exists', async () => {
    const out = await discoverBusinessAssetsFreeFirst({ websiteUrl: site(), allowPaidFallback: true })
    expect(firecrawlCalls()).toBe(1)
    expect(out.providerAttempts).toContain('FIRECRAWL')
    // The free stages always run first.
    expect(out.providerAttempts.indexOf('SMARTVIDEO_STATIC')).toBeLessThan(out.providerAttempts.indexOf('FIRECRAWL'))
  })

  it('does not call it when opted in but no key is configured', async () => {
    delete process.env.FIRECRAWL_API_KEY
    await discoverBusinessAssetsFreeFirst({ websiteUrl: site(), allowPaidFallback: true })
    expect(firecrawlCalls()).toBe(0)
  })
})
