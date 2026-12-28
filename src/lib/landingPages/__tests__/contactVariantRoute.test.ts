/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

const state: { user: string | null; limited: boolean } = { user: 'user_a', limited: false }
const admin = {
  setContactVariant: vi.fn(async (_db: any, u: string, page: string, contact: string, v: any) => ({ id: contact, page_id: page, owner: u, fields: { variant: v } })),
  clearContactVariant: vi.fn(async (_db: any, u: string, page: string, contact: string) => ({ id: contact, page_id: page, owner: u, fields: {} })),
}
vi.mock('@/src/lib/landingPages/server/contactVariantAdmin.js', () => admin)
vi.mock('@/src/lib/landingPages/server/http', () => ({
  signedInUser: async () => state.user,
  unauthenticated: () => NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 }),
  serviceDb: async () => ({}),
  limited: () => (state.limited ? NextResponse.json({ error: 'slow down' }, { status: 429 }) : null),
  readJson: async (req: Request) => { try { const b = JSON.parse(await req.text()); return b && typeof b === 'object' && !Array.isArray(b) ? b : null } catch { return null } },
  errorResponse: (e: any) => NextResponse.json({ error: e.message, code: e.code }, { status: e.status || 500 }),
}))

const ctx = () => ({ params: Promise.resolve({ id: 'pg1', contactId: 'abcdef123456' }) })
const req = (method: string, body?: any) => new Request('http://x/api', { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }) as any

describe('contact variant route', () => {
  beforeEach(() => { state.user = 'user_a'; state.limited = false; Object.values(admin).forEach((f) => f.mockClear()) })

  it('refuses a signed-out caller without touching the data layer', async () => {
    state.user = null
    const route = await import('../../../../app/api/landing-pages/[id]/contacts/[contactId]/variant/route')
    expect((await route.PUT(req('PUT', { variant: {} }), ctx())).status).toBe(401)
    expect((await route.DELETE(req('DELETE'), ctx())).status).toBe(401)
    expect(admin.setContactVariant).not.toHaveBeenCalled(); expect(admin.clearContactVariant).not.toHaveBeenCalled()
  })

  it('passes the signed-in user, page and contact from the URL, and only the variant from the body', async () => {
    const route = await import('../../../../app/api/landing-pages/[id]/contacts/[contactId]/variant/route')
    const res = await route.PUT(req('PUT', { variant: { headline: 'Hi' }, clerk_user_id: 'user_b', fields: { email: 'x' }, profileRevision: 99 }), ctx())
    expect(res.status).toBe(200)
    expect(admin.setContactVariant).toHaveBeenCalledWith({}, 'user_a', 'pg1', 'abcdef123456', { headline: 'Hi' })
    expect((await route.DELETE(req('DELETE'), ctx())).status).toBe(200)
    expect(admin.clearContactVariant).toHaveBeenCalledWith({}, 'user_a', 'pg1', 'abcdef123456')
  })

  it('rejects a body that is not JSON with 400 and is rate limited with 429', async () => {
    const route = await import('../../../../app/api/landing-pages/[id]/contacts/[contactId]/variant/route')
    expect((await route.PUT(req('PUT', 'not json'), ctx())).status).toBe(400)
    state.limited = true
    expect((await route.PUT(req('PUT', { variant: {} }), ctx())).status).toBe(429)
    expect((await route.DELETE(req('DELETE'), ctx())).status).toBe(429)
    expect(admin.setContactVariant).not.toHaveBeenCalled()
  })

  it('turns a data-layer error into its status', async () => {
    const route = await import('../../../../app/api/landing-pages/[id]/contacts/[contactId]/variant/route')
    admin.setContactVariant.mockRejectedValueOnce(Object.assign(new Error('Not yours'), { status: 404, code: 'NOT_FOUND' }))
    const res = await route.PUT(req('PUT', { variant: { headline: 'x' } }), ctx())
    expect(res.status).toBe(404)
  })
})
