/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

const state: { user: string | null } = { user: 'user_a' }
const review = vi.fn(async (_db: any, _u: string, _id: string, b: any) => ({ leadId: b.leadId, review: b.review }))
vi.mock('@/src/lib/landingPages/server/videoReply.js', () => ({ reviewVideoReply: review }))
vi.mock('@/src/lib/landingPages/server/leadsHeat.js', () => ({ pageLeads: vi.fn() }))
vi.mock('@/src/lib/landingPages/server/http', () => ({
  signedInUser: async () => state.user,
  unauthenticated: () => NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 }),
  serviceDb: async () => ({}),
  readJson: async (req: Request) => { try { const b = JSON.parse(await req.text()); return b && typeof b === 'object' && !Array.isArray(b) ? b : null } catch { return null } },
  errorResponse: (e: any) => NextResponse.json({ error: e.message, code: e.code }, { status: e.status || 500 }),
}))

const ctx = () => ({ params: Promise.resolve({ id: 'page123456' }) })
const patch = (body: any) => new Request('http://x/api', { method: 'PATCH', body: typeof body === 'string' ? body : JSON.stringify(body) }) as any

describe('PATCH /api/landing-pages/[id]/leads', () => {
  beforeEach(() => { state.user = 'user_a'; review.mockClear() })
  it('refuses a signed-out caller without touching the data layer', async () => {
    state.user = null
    const { PATCH } = await import('../../../../app/api/landing-pages/[id]/leads/route')
    expect((await PATCH(patch({ leadId: 1, review: 'approved' }), ctx())).status).toBe(401)
    expect(review).not.toHaveBeenCalled()
  })
  it('passes the signed-in user, page and body, never an owner from the body', async () => {
    const { PATCH } = await import('../../../../app/api/landing-pages/[id]/leads/route')
    const res = await PATCH(patch({ leadId: 5, review: 'rejected', clerk_user_id: 'user_b' }), ctx())
    expect(res.status).toBe(200)
    expect(await res.json()).toEqual({ leadId: 5, review: 'rejected' })
    expect(review.mock.calls[0][1]).toBe('user_a')
    expect(review.mock.calls[0][2]).toBe('page123456')
  })
  it('rejects a body that is not a JSON object', async () => {
    const { PATCH } = await import('../../../../app/api/landing-pages/[id]/leads/route')
    expect((await PATCH(patch('nope'), ctx())).status).toBe(400)
    expect((await PATCH(patch('[1]'), ctx())).status).toBe(400)
    expect(review).not.toHaveBeenCalled()
  })
  it('maps the server errors (404 for another owner) to the response', async () => {
    const { HttpError } = await import('@/src/lib/landingPages/server/errors.js')
    review.mockRejectedValueOnce(new HttpError(404, 'NOT_FOUND', 'Reply not found') as never)
    const { PATCH } = await import('../../../../app/api/landing-pages/[id]/leads/route')
    expect((await PATCH(patch({ leadId: 5, review: 'approved' }), ctx())).status).toBe(404)
  })
})
