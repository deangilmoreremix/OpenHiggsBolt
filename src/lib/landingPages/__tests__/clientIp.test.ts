import { describe, it, expect, vi } from 'vitest'

vi.mock('@/lib/rateLimit', () => ({ rateLimit: () => ({ allowed: true }), rateLimit429: () => null, resolveRateLimitKey: (u: any, ip: any) => u || ip || 'anon' }))
vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId: null }) }))
import { clientIpOf } from '../server/http'

const req = (h: Record<string, string>) => ({ headers: new Headers(h) }) as any

describe('clientIpOf', () => {
  it('trusts the platform header over a forged x-forwarded-for', () => {
    expect(clientIpOf(req({ 'x-nf-client-connection-ip': '203.0.113.9', 'x-forwarded-for': '6.6.6.6, 1.1.1.1' }))).toBe('203.0.113.9')
  })
  it('falls back to the first x-forwarded-for entry, then x-real-ip, then nothing', () => {
    expect(clientIpOf(req({ 'x-forwarded-for': ' 198.51.100.4 , 10.0.0.1' }))).toBe('198.51.100.4')
    expect(clientIpOf(req({ 'x-real-ip': '192.0.2.8' }))).toBe('192.0.2.8')
    expect(clientIpOf(req({}))).toBeUndefined()
  })
})
