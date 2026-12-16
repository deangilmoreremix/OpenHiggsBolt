/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

const state: { user: string | null } = { user: 'user_a' }
const data = {
  listReplies: vi.fn(async () => [{ id: 'r1' }]),
  setReplyStatus: vi.fn(async (_db: any, _u: string, _p: string, id: string, status: string) => ({ id, status })),
  signReply: vi.fn(async () => ({ url: 'https://signed.example/x', expiresIn: 120 })),
  deleteReply: vi.fn(async () => {}),
}
vi.mock('@/src/lib/landingPages/server/videoReplies.js', () => data)
vi.mock('@/src/lib/landingPages/server/http', () => ({
  signedInUser: async () => state.user,
  unauthenticated: () => NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 }),
  serviceDb: async () => ({}),
  limited: () => null,
  readJson: async (req: Request) => { try { const b = JSON.parse(await req.text()); return b && typeof b === 'object' && !Array.isArray(b) ? b : null } catch { return null } },
  errorResponse: (e: any) => NextResponse.json({ error: e.message, code: e.code }, { status: e.status || 500 }),
}))

const ctx = () => ({ params: Promise.resolve({ id: 'page00001' }) })
const req = (method: string, body?: any, url = 'http://x/api') => { const r: any = new Request(url, { method, body: body === undefined ? undefined : JSON.stringify(body) }); r.nextUrl = new URL(url); return r }

describe('video replies route (owner only)', () => {
  beforeEach(() => { state.user = 'user_a'; Object.values(data).forEach((f) => f.mockClear()) })

  it('refuses a signed-out caller on every method without touching the data layer', async () => {
    state.user = null
    const route = await import('../../../../app/api/landing-pages/[id]/video-replies/route')
    const rs = await Promise.all([route.GET(req('GET'), ctx()), route.POST(req('POST', { action: 'sign', id: 'x' }), ctx()), route.PATCH(req('PATCH', { id: 'x', status: 'seen' }), ctx()), route.DELETE(req('DELETE', undefined, 'http://x/api?replyId=x'), ctx())])
    rs.forEach((r) => expect(r.status).toBe(401))
    Object.values(data).forEach((f) => expect(f).not.toHaveBeenCalled())
  })
  it('passes the signed-in user, never one from the body, and returns the list', async () => {
    const route = await import('../../../../app/api/landing-pages/[id]/video-replies/route')
    const res = await route.GET(req('GET'), ctx())
    expect(await res.json()).toEqual({ replies: [{ id: 'r1' }] })
    expect((data.listReplies.mock.calls as any[][])[0][1]).toBe('user_a')
    await route.PATCH(req('PATCH', { id: 'r1', status: 'seen', clerk_user_id: 'user_b' }), ctx())
    expect((data.setReplyStatus.mock.calls as any[][])[0].slice(1)).toEqual(['user_a', 'page00001', 'r1', 'seen'])
  })
  it('POST only signs; any other action is a 400', async () => {
    const route = await import('../../../../app/api/landing-pages/[id]/video-replies/route')
    expect((await route.POST(req('POST', { action: 'sign', id: 'r1' }), ctx())).status).toBe(200)
    expect((await route.POST(req('POST', { action: 'delete', id: 'r1' }), ctx())).status).toBe(400)
    expect(data.deleteReply).not.toHaveBeenCalled()
  })
  it('DELETE takes the reply id from the query string', async () => {
    const route = await import('../../../../app/api/landing-pages/[id]/video-replies/route')
    expect((await route.DELETE(req('DELETE', undefined, 'http://x/api?replyId=r1'), ctx())).status).toBe(200)
    expect((data.deleteReply.mock.calls as any[][])[0].slice(1)).toEqual(['user_a', 'page00001', 'r1'])
  })
})
