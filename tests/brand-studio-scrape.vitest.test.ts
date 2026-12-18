import { describe, expect, it, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'
import { scrapeSite } from '../src/lib/brandStudio/siteScrape'
import { isThin, looksBlocked, mergeScrapes, sanitizeSite, UnsafeUrlError, type SiteScrape } from '../src/lib/brandStudio/staticScrape'

const site = (o: Partial<SiteScrape> = {}): SiteScrape => ({ url: 'https://a.test', title: 'Acme', description: '', bodyText: 'x'.repeat(900), ogImage: null, favicon: null, logoCandidates: [], fonts: [], rawColors: [], images: [], videos: [], screenshot: null, blocked: false, ...o })

describe('block / thin detection', () => {
  it('flags challenge pages and empties', () => {
    expect(looksBlocked({ title: 'Robot Check', bodyText: 'x'.repeat(100) })).toBe(true)
    expect(looksBlocked({ title: '', bodyText: '' })).toBe(true)
    expect(looksBlocked({ title: 'Acme', bodyText: 'x'.repeat(900) })).toBe(false)
    // A real article that merely contains a trigger word in a long body is not a block page.
    expect(looksBlocked({ title: 'Access denied: why courts say no', bodyText: 'x'.repeat(2000) })).toBe(false)
  })
  it('flags thin pages', () => { expect(isThin({ bodyText: 'short' })).toBe(true); expect(isThin({ bodyText: 'x'.repeat(800) })).toBe(false) })
})

describe('scrapeSite orchestration', () => {
  it('uses the browser result when it is rich', async () => {
    const statik = vi.fn()
    const r = await scrapeSite('https://a.test', { browser: async () => site({ screenshot: 'AAA' }), statik })
    expect(r?.screenshot).toBe('AAA'); expect(statik).not.toHaveBeenCalled()
  })
  it('falls back to the static read when the browser fails', async () => {
    const r = await scrapeSite('https://a.test', { browser: async () => { throw new Error('no chromium') }, statik: async () => site({ title: 'Static' }) })
    expect(r?.title).toBe('Static')
  })
  it('replaces a block page with the static read and drops the block page’s screenshot and styling', async () => {
    const r = await scrapeSite('https://a.test', { browser: async () => site({ title: 'Robot Check', bodyText: 'verify', screenshot: 'BLOCK', rawColors: ['#111111'] }), statik: async () => site({ title: 'Real' }) })
    expect(r?.title).toBe('Real'); expect(r?.screenshot).toBeNull(); expect(r?.rawColors).toEqual([])
  })
  it('clears a block page entirely when the static read is blocked too', async () => {
    const block = site({ title: 'Robot Check', bodyText: 'verify', screenshot: 'BLOCK', images: ['https://x/i.png'] })
    const r = await scrapeSite('https://a.test', { browser: async () => block, statik: async () => block })
    expect(r).toMatchObject({ blocked: true, title: '', bodyText: '', screenshot: null, images: [] })
  })
  it('merges a thin browser page with richer static text, keeping the screenshot and computed colours', async () => {
    const r = await scrapeSite('https://a.test', { browser: async () => site({ bodyText: 'thin', screenshot: 'SHOT', rawColors: ['rgb(1, 2, 3)'] }), statik: async () => site({ bodyText: 'y'.repeat(1500), rawColors: ['#aaaaaa'] }) })
    expect(r?.bodyText.length).toBe(1500); expect(r?.screenshot).toBe('SHOT'); expect(r?.rawColors).toEqual(['rgb(1, 2, 3)'])
  })
  it('skips the fallback when the shared budget is spent', async () => {
    const statik = vi.fn(); let t = 0
    await scrapeSite('https://a.test', { browser: async () => { t += 26_000; return site({ bodyText: 'thin' }) }, statik, now: () => t })
    expect(statik).not.toHaveBeenCalled()
  })
  it('never swallows an SSRF refusal', async () => {
    await expect(scrapeSite('http://10.0.0.1', { browser: async () => { throw new UnsafeUrlError('blocked') }, statik: async () => site() })).rejects.toBeInstanceOf(UnsafeUrlError)
  })
  it('merge unions media and prefers the browser screenshot', () => {
    const m = mergeScrapes(site({ screenshot: 'S', images: ['a'] }), site({ images: ['b', 'a'] }))
    expect(m.images).toEqual(['a', 'b']); expect(m.screenshot).toBe('S')
  })
})

describe('sanitizeSite (client-supplied scrape is untrusted)', () => {
  it('keeps known fields, drops junk urls and oversized/invalid screenshots', () => {
    const s = sanitizeSite({ title: 'T', bodyText: 'b', images: ['https://ok/i.png', 'javascript:alert(1)', 5], screenshot: '<script>', evil: 1, logoCandidates: ['file:///etc/passwd'] }, 'https://a.test')!
    expect(s.images).toEqual(['https://ok/i.png']); expect(s.screenshot).toBeNull(); expect(s.logoCandidates).toEqual([]); expect(s).not.toHaveProperty('evil')
  })
  it('returns null for non-objects', () => expect(sanitizeSite('x', 'https://a.test')).toBeNull())
})

describe('/api/brand-studio scrape action', () => {
  beforeEach(() => { vi.resetModules(); vi.resetAllMocks() })
  const mockUser = () => {
    vi.doMock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: 'u' }) }))
    vi.doMock('@/access/resolveAccess', () => ({ resolveSmartVideoAccessForUser: vi.fn(async () => ({ clerkUserId: 'u', email: 'a@b.c', entitlements: { smartvideo_go: true }, status: 'active', source: 'manual', hasSmartVideoGo: true })) }))
  }
  it('returns the scrape for a public site', async () => {
    mockUser()
    vi.doMock('@/src/lib/brandStudio/siteScrape', () => ({ scrapeSite: async (u: string) => ({ url: u, title: 'Hi', bodyText: 'b', screenshot: 'S', images: [], videos: [], fonts: [], rawColors: [], logoCandidates: [], ogImage: null, favicon: null, description: '' }) }))
    const { POST } = await import('@/app/api/brand-studio/route')
    const res = await POST(new NextRequest('http://x/b', { method: 'POST', headers: { 'x-api-key': 'k' }, body: JSON.stringify({ action: 'scrape', url: 'acme.test' }) }))
    const j = await res.json()
    expect(res.status).toBe(200); expect(j.data.url).toBe('https://acme.test'); expect(j.data.screenshot).toBe('S')
  })
  it('400s on a private address', async () => {
    mockUser()
    vi.doMock('@/src/lib/brandStudio/siteScrape', async () => { const m = await import('../src/lib/brandStudio/staticScrape'); return { scrapeSite: async () => { throw new m.UnsafeUrlError('URL not allowed') } } })
    const { POST } = await import('@/app/api/brand-studio/route')
    const res = await POST(new NextRequest('http://x/b', { method: 'POST', headers: { 'x-api-key': 'k' }, body: JSON.stringify({ action: 'scrape', url: 'http://169.254.169.254/' }) }))
    expect(res.status).toBe(400)
  })
})
