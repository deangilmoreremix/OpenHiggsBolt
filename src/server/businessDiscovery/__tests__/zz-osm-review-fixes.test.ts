/**
 * VO-10 D1 review round: edge cases of the OSM usage-policy clients. MOCKED fetch only; the real services are never called.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { discoverBusinesses, AllOverpassProvidersFailed, __resetOverpassCircuitBreakerForTests } from '../overpassProvider'
import { geocodeText, __resetNominatimClientForTests } from '../nominatimClient'
import { __resetNominatimRateGateForTests } from '../nominatimRateGate'
import { searchBusinessesViaNominatim, NominatimSearchUnavailable, __resetNominatimSearchCircuitForTests, __nominatimSearchCircuitStateForTests } from '../nominatimSearchProvider'
import { OsmRateLimited } from '../osmPolicy'

const A = 'https://a.overpass.test/api/interpreter'
const B = 'https://b.overpass.test/api/interpreter'
const search = (over: Record<string, unknown> = {}) => ({ niche: 'restaurants-food', latitude: 26.1, longitude: -80.1, radiusMiles: 10, __endpoints: [A, B], ...over })
const el = { type: 'node', id: 1, lat: 26.1, lon: -80.1, tags: { amenity: 'restaurant', name: 'Review Eats' } }
const ok = (body: unknown) => ({ ok: true, status: 200, headers: new Headers(), json: async () => body }) as unknown as Response
const st = (code: number, h: Record<string, string> = {}) => ({ ok: false, status: code, headers: new Headers(h), json: async () => ({}) }) as unknown as Response
const delay = (ms: number) => new Promise((r) => setTimeout(r, ms))

beforeEach(() => {
  __resetOverpassCircuitBreakerForTests(); __resetNominatimClientForTests(); __resetNominatimRateGateForTests(); __resetNominatimSearchCircuitForTests()
  vi.restoreAllMocks()
})
afterEach(() => vi.restoreAllMocks())

describe('Overpass: payload validation and remarks', () => {
  it('an HTTP 200 without an elements array tries the next endpoint', async () => {
    const urls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (i) => { urls.push(String(i)); return urls.length === 1 ? ok({}) : ok({ elements: [el] }) })
    await expect(discoverBusinesses(search())).resolves.toHaveLength(1)
    expect(urls).toEqual([A, B])
  }, 15_000)

  it('an honest empty answer stops the fallback', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => ok({ elements: [] }))
    await expect(discoverBusinesses(search())).resolves.toEqual([])
    expect(f).toHaveBeenCalledTimes(1)
  })

  it('a runtime-error remark is rejected even when partial elements came with it, and is not cached', async () => {
    const urls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (i) => { urls.push(String(i)); return urls.length === 1 ? ok({ elements: [el], remark: 'runtime error: Query timed out in "query" at line 1' }) : ok({ elements: [el, { ...el, id: 2, tags: { amenity: 'restaurant', name: 'Second' } }] }) })
    expect(await discoverBusinesses(search())).toHaveLength(2)
    expect(urls).toEqual([A, B])
  }, 15_000)
})

describe('Overpass: body read stays inside the timeout / stage budget', () => {
  it('a caller abort settles the search even when an endpoint stalls while sending the body', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => ({ ok: true, status: 200, headers: new Headers(), json: () => new Promise(() => {}) }) as unknown as Response)
    const ac = new AbortController()
    const p = discoverBusinesses(search({ signal: ac.signal })).catch((e) => e)
    setTimeout(() => ac.abort(), 300)
    const r = await Promise.race([p, delay(4000).then(() => 'HUNG')])
    expect(r).not.toBe('HUNG')
    expect(r).toBeInstanceOf(AllOverpassProvidersFailed)
  }, 10_000)

  it('a stalled body hits the per-request timeout and the next endpoint answers', async () => {
    const urls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (i) => {
      urls.push(String(i))
      if (urls.length === 1) return { ok: true, status: 200, headers: new Headers(), json: () => new Promise(() => {}) } as unknown as Response
      return ok({ elements: [el] })
    })
    await expect(discoverBusinesses(search())).resolves.toHaveLength(1)
    expect(urls).toEqual([A, B])
  }, 20_000)
})

describe('Overpass: shared backoff', () => {
  it('rechecks an endpoint\'s backoff after the gate wait: a queued search does not hit an endpoint that just said 429', async () => {
    const urls: string[] = []
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (i) => { urls.push(String(i)); return String(i) === A ? st(429, { 'Retry-After': '90' }) : ok({ elements: [el] }) })
    await Promise.all([discoverBusinesses(search({ radiusMiles: 4 })), discoverBusinesses(search({ radiusMiles: 6 }))])
    expect(urls.filter((u) => u === A)).toHaveLength(1)
  }, 15_000)

  it('keeps the LONGEST backoff when a shorter Retry-After arrives later', async () => {
    let n = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => {
      n += 1
      if (n === 1) { await delay(1600); return st(429, { 'Retry-After': '2' }) }
      return st(429, { 'Retry-After': '90' })
    })
    const one = [A]
    await Promise.all([discoverBusinesses(search({ __endpoints: one, radiusMiles: 4 })).catch(() => 0), discoverBusinesses(search({ __endpoints: one, radiusMiles: 6 })).catch(() => 0)])
    const err = await discoverBusinesses(search({ __endpoints: one, radiusMiles: 8 })).catch((e) => e)
    expect(err).toBeInstanceOf(AllOverpassProvidersFailed)
    expect(err.retryAfterMs).toBeGreaterThan(80_000)
  }, 15_000)
})

describe('Nominatim client: gate queueing and shared backoff', () => {
  it('rechecks the shared backoff after the gate wait', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => st(429, { 'Retry-After': '90' }))
    const [a, b] = await Promise.all([geocodeText('Place One').catch((e) => e), geocodeText('Place Two').catch((e) => e)])
    expect(a).toBeInstanceOf(OsmRateLimited)
    expect(b).toBeInstanceOf(OsmRateLimited)
    expect(b.retryAfterMs).toBeGreaterThan(80_000)
    expect(f).toHaveBeenCalledTimes(1)
  }, 15_000)

  it('the lookup deadline includes time queued at the gate', async () => {
    const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => ok([{ lat: '1', lon: '2', display_name: 'x' }]))
    const t0 = Date.now()
    const [, , third] = await Promise.all([geocodeText('Q1'), geocodeText('Q2'), geocodeText('Q3', { timeoutMs: 500 }).catch((e) => e)])
    expect((third as Error).name).toBe('AbortError')
    expect(Date.now() - t0).toBeLessThan(2500) // gave up at ~0.5 s, not after the 2.2 s queue
    await delay(1500)
    expect(f).toHaveBeenCalledTimes(2) // the abandoned lookup never sent anything
  }, 15_000)
})

describe('Nominatim business search: shared backoff is not a provider failure', () => {
  const opts = { niche: 'restaurants-food', latitude: 30.26, longitude: -97.74, radiusMiles: 15, location: 'Austin, TX', __baseUrl: 'https://nominatim.test' }

  it('carries the wait from ANY failed query and does not trip the failure circuit', async () => {
    let n = 0
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => { n += 1; if (n === 1) throw new Error('ECONNRESET'); return st(429, { 'Retry-After': '30' }) })
    const err = await searchBusinessesViaNominatim(opts).catch((e) => e)
    expect(err).toBeInstanceOf(NominatimSearchUnavailable)
    expect(err.retryAfterMs).toBeGreaterThan(25_000)
    // one real network failure counted; the 429 and the locally-rejected queries did not count
    expect(__nominatimSearchCircuitStateForTests().consecutiveFailures).toBeLessThanOrEqual(1)
  }, 20_000)

  it('several locally-rejected queries during a backoff leave the circuit closed', async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async () => st(429, { 'Retry-After': '30' }))
    const err = await searchBusinessesViaNominatim(opts).catch((e) => e)
    expect(err.retryAfterMs).toBeGreaterThan(25_000)
    expect(__nominatimSearchCircuitStateForTests().consecutiveFailures).toBe(0)
    expect(__nominatimSearchCircuitStateForTests().openUntil).toBe(0)
  }, 20_000)
})
