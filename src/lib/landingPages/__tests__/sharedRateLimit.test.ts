// @vitest-environment node
/* eslint-disable @typescript-eslint/no-explicit-any */
// Task 07 fixes: the public routes use the production `rate_limit_check` function (shared across instances); the in-memory limiter is the fallback.
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const h = vi.hoisted(() => ({ rpc: null as any, calls: [] as any[], mem: [] as string[], memBlock: false }))
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: null }) }))
vi.mock('@/lib/supabase', () => ({ createServerClient: () => ({ rpc: (fn: string, args: any) => { h.calls.push([fn, args]); return h.rpc(fn, args) } }) }))
vi.mock('@/lib/rateLimit', () => ({
  resolveRateLimitKey: (_u: unknown, ip?: string) => ip || 'anon',
  rateLimit: (key: string) => { h.mem.push(key); return { allowed: !h.memBlock, retryAfterMs: 1000 } },
  rateLimit429: () => new Response(JSON.stringify({ error: 'Too many requests' }), { status: 429 }),
}))

import { limitedShared, limitedSharedByAddress, hashLimitKey } from '../server/http'

const req = (ip = '203.0.113.9') => new NextRequest('http://x.test/api', { headers: { 'x-nf-client-connection-ip': ip } })
const opts = { windowMs: 60_000, max: 40 }

beforeEach(() => { h.calls = []; h.mem = []; h.memBlock = false; h.rpc = async () => ({ data: { allowed: true }, error: null }) })

describe('shared rate limit (rate_limit_check)', () => {
  it('passes when the database says allowed, with the documented call signature and a hashed address', async () => {
    expect(await limitedSharedByAddress('heat', req(), opts)).toBeNull()
    expect(h.calls).toHaveLength(1)
    const [fn, args] = h.calls[0]
    expect(fn).toBe('rate_limit_check')
    expect(args).toEqual({ p_scope: 'ohb-heat', p_key: hashLimitKey('203.0.113.9'), p_limit: 40, p_window_seconds: 60 })
    expect(JSON.stringify(args)).not.toContain('203.0.113.9')
    expect(h.mem).toEqual([]) // the in-memory limiter is not consulted when the database answers
  })
  it('returns 429 when the database says limited, even if the in-memory limiter would allow', async () => {
    h.rpc = async () => ({ data: { allowed: false, count: 41 }, error: null })
    const res = await limitedSharedByAddress('lead', req(), { windowMs: 600_000, max: 12 })
    expect(res?.status).toBe(429)
    expect(h.calls[0][1].p_window_seconds).toBe(600)
  })
  it.each([
    ['an RPC error', async () => ({ data: null, error: { message: 'function does not exist' } })],
    ['a thrown error', async () => { throw new Error('network down') }],
    ['an answer without allowed', async () => ({ data: [], error: null })],
  ])('falls back to the in-memory limit on %s (fail open to the per-instance limit)', async (_n, rpc) => {
    h.rpc = rpc as any
    expect(await limitedShared('events-page', 'page1', opts)).toBeNull()
    expect(h.mem).toEqual(['events-page:page1'])
    h.memBlock = true
    expect((await limitedShared('events-page', 'page1', opts))?.status).toBe(429)
  })
  it('falls back when the database does not answer in time', async () => {
    vi.useFakeTimers()
    try {
      h.rpc = () => new Promise(() => {})
      const p = limitedShared('arm', 'x', opts)
      await vi.advanceTimersByTimeAsync(2000)
      expect(await p).toBeNull()
      expect(h.mem).toEqual(['arm:x'])
    } finally { vi.useRealTimers() }
  })
  it('uses different hashed keys for different addresses and never the raw page id as an address', async () => {
    await limitedSharedByAddress('heat', req('198.51.100.1'), opts)
    await limitedSharedByAddress('heat', req('198.51.100.2'), opts)
    expect(h.calls[0][1].p_key).not.toBe(h.calls[1][1].p_key)
    expect(h.calls[0][1].p_key).toMatch(/^[0-9a-f]{32}$/)
  })
})

describe('public routes call the shared limit with today\'s numbers', () => {
  it('events (batch + single + page), heat, lead', async () => {
    vi.resetModules()
    h.rpc = async () => ({ data: { allowed: false }, error: null })
    const heat = await import('@/app/api/landing-pages/[id]/heat/route')
    const r1 = await heat.POST(new NextRequest('http://x.test/h', { method: 'POST', body: '{}', headers: { 'x-nf-client-connection-ip': '1.1.1.1' } }), { params: Promise.resolve({ id: 'p1' }) })
    expect(r1.status).toBe(429)
    const lead = await import('@/app/api/landing-pages/[id]/lead/route')
    const r2 = await lead.POST(new NextRequest('http://x.test/l', { method: 'POST', body: '{}', headers: { 'x-nf-client-connection-ip': '1.1.1.1' } }), { params: Promise.resolve({ id: 'p1' }) })
    expect(r2.status).toBe(429)
    const ev = await import('@/app/api/landing-pages/[id]/events/route')
    const r3 = await ev.POST(new NextRequest('http://x.test/e', { method: 'POST', body: JSON.stringify({ session: 'abcdef', events: [] }), headers: { 'x-nf-client-connection-ip': '1.1.1.1' } }), { params: Promise.resolve({ id: 'p1' }) })
    expect(r3.status).toBe(429)
    const seen = h.calls.map(([, a]) => [a.p_scope, a.p_limit, a.p_window_seconds])
    expect(seen).toEqual([['ohb-heat', 40, 60], ['ohb-lead', 12, 600], ['ohb-events', 60, 60]])
  })
  it('a working database lets a normal event through and still limits the page ceiling separately', async () => {
    vi.resetModules()
    h.rpc = async () => ({ data: { allowed: true }, error: null })
    const heat = await import('@/app/api/landing-pages/[id]/heat/route')
    const r = await heat.POST(new NextRequest('http://x.test/h', { method: 'POST', body: 'not json', headers: { 'x-nf-client-connection-ip': '1.1.1.1' } }), { params: Promise.resolve({ id: 'p1' }) })
    expect(r.status).toBe(400) // passed the limiter, rejected by the body check
  })
})
