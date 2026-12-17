import { beforeEach, describe, expect, it, vi } from 'vitest'
import { NextRequest } from 'next/server'
import type { DomainIo } from '../src/lib/emailMarketing/domainCheck'

/** /api/bizintel/domain-check with Clerk mocked and the DNS / TLS / RDAP layer replaced by an injected fake. */

let userId: string | null = 'user_1'
let addresses = ['93.184.216.34']
const tlsCalls: string[] = []

vi.mock('@clerk/nextjs/server', () => ({ auth: async () => ({ userId }) }))
vi.mock('../src/lib/emailMarketing/domainCheckNode', () => ({
  createNodeIo: (): DomainIo => ({
    txt: async (n) => (n === 'ok.example.com' ? ['v=spf1 -all'] : n === '_dmarc.ok.example.com' ? ['v=DMARC1; p=reject; rua=mailto:d@ok.example.com'] : []),
    mx: async () => [{ exchange: 'mx.ok.example.com', priority: 10 }],
    addresses: async () => addresses,
    tls: async (ip, host) => { tlsCalls.push(`${ip}|${host}`); return { protocol: 'TLSv1.3', authorized: true, authorizationError: '', issuer: 'CA', subject: 's', validFrom: '', validTo: new Date(Date.now() + 9e9).toISOString(), daysLeft: 100, altNames: ['ok.example.com'] } },
    rdap: async () => null,
  }),
}))

const post = (body: unknown) => new NextRequest(new URL('http://localhost/api/bizintel/domain-check'), { method: 'POST', headers: { 'content-type': 'application/json', 'x-forwarded-for': '203.0.113.9' }, body: typeof body === 'string' ? body : JSON.stringify(body) })
const load = () => import('../app/api/bizintel/domain-check/route')

beforeEach(() => { vi.resetModules(); userId = 'user_1'; addresses = ['93.184.216.34']; tlsCalls.length = 0 })

describe('POST /api/bizintel/domain-check', () => {
  it('needs a signed-in user', async () => {
    userId = null
    const { POST } = await load()
    expect((await POST(post({ domain: 'ok.example.com' }))).status).toBe(401)
  })
  it('returns a readiness report', async () => {
    const { POST } = await load()
    const res = await POST(post({ domain: 'ok.example.com' }))
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = await res.json()
    expect(body.report.spf.data.status).toBe('ok')
    expect(body.report.dmarc.data.parsed.policy).toBe('reject')
    expect(tlsCalls).toEqual(['93.184.216.34|ok.example.com'])
  })
  it('refuses bad input and internal addresses without opening TLS', async () => {
    const { POST } = await load()
    for (const domain of ['127.0.0.1', 'localhost', '169.254.169.254', 'db.internal', 'a.com:8443']) expect((await POST(post({ domain }))).status).toBe(400)
    expect((await POST(post('{nope'))).status).toBe(400)
    addresses = ['10.0.0.9']
    expect((await POST(post({ domain: 'rebind.example.com' }))).status).toBe(422)
    expect(tlsCalls).toEqual([])
  })
  it('rate limits per user', async () => {
    const { POST } = await load()
    const statuses: number[] = []
    for (let i = 0; i < 12; i++) statuses.push((await POST(post({ domain: 'ok.example.com' }))).status)
    expect(statuses.slice(0, 10).every((s) => s === 200)).toBe(true)
    expect(statuses[10]).toBe(429)
  })
})
