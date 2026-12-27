/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

const state: { user: string | null } = { user: 'user_a' }
const lib = {
  listLibrary: vi.fn(async (_db: any, u: string) => ({ sections: [], templates: [], kits: [], owner: u })),
  saveLibraryItem: vi.fn(async (_db: any, _u: string, kind: string, item: any) => ({ item: { ...item, kind }, replaced: 0 })),
  removeLibraryItem: vi.fn(async () => ({})),
}
vi.mock('@/src/lib/landingPages/server/library.js', () => lib)
vi.mock('@/src/lib/landingPages/server/http', () => ({
  signedInUser: async () => state.user,
  unauthenticated: () => NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 }),
  serviceDb: async () => ({}),
  limited: () => null,
  readJson: async (req: Request) => { try { const b = JSON.parse(await req.text()); return b && typeof b === 'object' && !Array.isArray(b) ? b : null } catch { return null } },
  errorResponse: (e: any) => NextResponse.json({ error: e.message, code: e.code }, { status: e.status || 500 }),
}))

const req = (method: string, body?: any, qs = '') => new Request(`http://x/api/landing-pages/library${qs}`, { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }) as any

describe('library route (VP-038, VP-039, VP-031)', () => {
  beforeEach(() => { state.user = 'user_a'; Object.values(lib).forEach((f) => f.mockClear()) })
  it('refuses a signed-out caller on every method without touching the data layer', async () => {
    state.user = null
    const route = await import('../../../../app/api/landing-pages/library/route')
    for (const r of [await route.GET(), await route.PUT(req('PUT', { kind: 'section', item: {} })), await route.DELETE(req('DELETE', undefined, '?kind=section&id=x'))]) expect(r.status).toBe(401)
    Object.values(lib).forEach((f) => expect(f).not.toHaveBeenCalled())
  })
  it('uses the SIGNED-IN user id, never one from the body or the query', async () => {
    const route = await import('../../../../app/api/landing-pages/library/route')
    await route.PUT(req('PUT', { kind: 'template', item: { id: 't1' }, clerk_user_id: 'user_b' }))
    expect(lib.saveLibraryItem.mock.calls[0][1]).toBe('user_a')
    await route.DELETE(req('DELETE', undefined, '?kind=template&id=t1&clerk_user_id=user_b'))
    expect(lib.removeLibraryItem.mock.calls[0].slice(1)).toEqual(['user_a', 'template', 't1'])
    const res = await route.GET(); expect(((await res.json()) as any).owner).toBe('user_a')
  })
  it('answers 400 to a body that is not JSON', async () => {
    const route = await import('../../../../app/api/landing-pages/library/route')
    expect((await route.PUT(req('PUT', 'not json'))).status).toBe(400)
  })
})
