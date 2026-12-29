/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

const save = vi.fn(async (_db: any, _key: string, r: any) => ({ status: 'stored', contactId: 'c1', data: { name: r.name }, kind: 'lead-form', path: 'p', pageId: 'RealPageId1' }))
const interaction = vi.fn(async (..._a: any[]) => true)
const deliver = vi.fn(async (..._a: any[]) => undefined)
const limit = vi.fn((..._a: any[]): any => null)
vi.mock('next/server', async (orig) => ({ ...(await orig<any>()), after: (fn: () => any) => { void fn() } }))
vi.mock('@/src/lib/landingPages/server/interactions.js', () => ({ recordLeadInteraction: interaction, SESSION_RE: /^[A-Za-z0-9_-]{8,64}$/ }))
vi.mock('@/src/lib/landingPages/server/leadsHeat.js', () => ({ deliverLead: deliver }))
vi.mock('@/src/lib/landingPages/server/videoReply.js', async (orig) => ({ ...(await orig<any>()), saveVideoReply: save }))
vi.mock('@/src/lib/landingPages/server/http', async () => {
  const { HttpError } = await import('@/src/lib/landingPages/server/errors.js')
  return {
    limited: limit, limitedSharedByAddress: async (scope: string, req: Request, o: any) => limit(`lp-${scope}:${req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for')}`, o), publicKey: (p: string, req: Request) => `${p}:${req.headers.get('x-nf-client-connection-ip') || req.headers.get('x-forwarded-for')}`,
    serviceDb: async () => ({}), signedInUser: async () => null, unauthenticated: () => NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 }),
    errorResponse: (e: any) => (e instanceof HttpError ? NextResponse.json({ error: e.message, code: e.code }, { status: e.status }) : NextResponse.json({ error: 'x' }, { status: 500 })),
  }
})

const ctx = (id = 'my-custom-link') => ({ params: Promise.resolve({ id }) })
const WEBM = new Uint8Array([0x1a, 0x45, 0xdf, 0xa3, 1, 2, 3, 4])
const post = (headers: Record<string, string>, body: BodyInit | null = WEBM as any, url = 'http://x/api/landing-pages/my-custom-link/response') =>
  new Request(url, { method: 'POST', headers, body, ...(body && typeof body !== 'string' && !(body instanceof Uint8Array) ? { duplex: 'half' } : {}) } as any) as any

describe('POST /api/landing-pages/[id]/response', () => {
  beforeEach(() => { save.mockClear(); interaction.mockClear(); deliver.mockClear(); limit.mockReset(); limit.mockReturnValue(null) })

  it('requires a Content-Length (411) and rejects a non-numeric or zero one (400)', async () => {
    const { POST } = await import('../../../../app/api/landing-pages/[id]/response/route')
    const noLength = new Request('http://x/api', { method: 'POST', headers: { 'content-type': 'video/webm' } }) as any
    noLength.headers.delete('content-length')
    expect((await POST(noLength, ctx())).status).toBe(411)
    for (const bad of ['abc', '-5', '0', '1.5', 'NaN', 'Infinity']) {
      const req = { headers: new Headers({ 'content-type': 'video/webm', 'content-length': bad }), body: null, nextUrl: new URL('http://x/api') } as any
      expect((await POST(req, ctx())).status, bad).toBe(400)
    }
    expect(save).not.toHaveBeenCalled()
  })
  it('refuses a declared size over the limit (413) without reading the body', async () => {
    const { POST } = await import('../../../../app/api/landing-pages/[id]/response/route')
    const getReader = vi.fn()
    const req = { headers: new Headers({ 'content-type': 'video/webm', 'content-length': String(26 * 1024 * 1024) }), body: { getReader } } as any
    expect((await POST(req, ctx())).status).toBe(413)
    expect(getReader).not.toHaveBeenCalled()
  })
  it('aborts with 413 when the stream is bigger than the limit although Content-Length claimed less', async () => {
    const { POST } = await import('../../../../app/api/landing-pages/[id]/response/route')
    let cancelled = false; let sent = 0
    const body = new ReadableStream({ pull(c) { sent += 1024 * 1024; c.enqueue(new Uint8Array(1024 * 1024)) }, cancel() { cancelled = true } })
    const req = { headers: new Headers({ 'content-type': 'video/webm', 'content-length': '1000' }), body } as any
    const res = await POST(req, ctx())
    expect(res.status).toBe(413)
    expect(cancelled).toBe(true); expect(sent).toBeLessThan(30 * 1024 * 1024); expect(save).not.toHaveBeenCalled()
  })
  it('reads the answers from X-Reply-* headers (not the URL) and uses the REAL page id for interaction and delivery', async () => {
    const { POST } = await import('../../../../app/api/landing-pages/[id]/response/route')
    const { replyHeaders } = await import('@/src/lib/landingPages/videoReply.js')
    const h = replyHeaders({ name: 'Zoë', email: 'z@example.com', contactId: 'c1', submissionId: 'sub12345', session: 'session1234', attribution: { source: 'mail' } })
    const res = await POST(post({ 'content-type': 'video/webm', 'content-length': String(WEBM.length), ...h }, WEBM, 'http://x/api/landing-pages/my-custom-link/response?name=IGNORED&email=ignored@example.com'), ctx())
    expect(res.status).toBe(200)
    const [, key, reply] = save.mock.calls[0]
    expect(key).toBe('my-custom-link')
    expect(reply).toMatchObject({ name: 'Zoë', email: 'z@example.com', contactId: 'c1', submissionId: 'sub12345', attribution: { source: 'mail' }, mime: 'video/webm' })
    expect(reply.bytes).toEqual(WEBM)
    expect(interaction).toHaveBeenCalledWith({}, 'RealPageId1', 'session1234', 'c1')
    expect(deliver.mock.calls[0][1]).toMatchObject({ pageId: 'RealPageId1', contactId: 'c1' })
  })
  it('is limited per client before the body is read, and the key uses the platform client-IP header first', async () => {
    const { POST } = await import('../../../../app/api/landing-pages/[id]/response/route')
    limit.mockReturnValueOnce(NextResponse.json({ error: 'slow down' }, { status: 429 }))
    expect((await POST(post({ 'content-type': 'video/webm', 'content-length': '8' }), ctx())).status).toBe(429)
    expect(save).not.toHaveBeenCalled()
    limit.mockReturnValue(null)
    await POST(post({ 'content-type': 'video/webm', 'content-length': '8', 'x-nf-client-connection-ip': '203.0.113.9', 'x-forwarded-for': '1.2.3.4' }), ctx())
    expect(limit.mock.calls.at(-1)![0]).toBe('lp-reply:203.0.113.9')
  })
})
