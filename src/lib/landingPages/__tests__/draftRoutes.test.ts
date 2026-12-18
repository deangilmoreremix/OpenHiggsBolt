/* eslint-disable @typescript-eslint/no-explicit-any */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextResponse } from 'next/server'

const state: { user: string | null } = { user: 'user_a' }
const drafts = {
  saveDraft: vi.fn(async (_db: any, u: string, id: string, b: any) => ({ puck: b.puck, title: b.title, owner: u, id })),
  getDraft: vi.fn(async () => null), discardDraft: vi.fn(async () => {}),
  addVersion: vi.fn(async () => ({ version: { id: 'v' }, added: true })), listVersions: vi.fn(async () => []),
  getVersion: vi.fn(async () => ({ id: 'v' })), deleteVersion: vi.fn(async () => {}),
}
vi.mock('@/src/lib/landingPages/server/drafts.js', () => drafts)
vi.mock('@/src/lib/landingPages/server/http', () => ({
  signedInUser: async () => state.user,
  unauthenticated: () => NextResponse.json({ error: 'UNAUTHENTICATED' }, { status: 401 }),
  serviceDb: async () => ({}),
  limited: () => null,
  readJson: async (req: Request) => { try { const b = JSON.parse(await req.text()); return b && typeof b === 'object' && !Array.isArray(b) ? b : null } catch { return null } },
  errorResponse: (e: any) => NextResponse.json({ error: e.message, code: e.code }, { status: e.status || 500 }),
}))

const ctx = (extra: any = {}) => ({ params: Promise.resolve({ id: 'pg1', ...extra }) })
const req = (method: string, body?: any) => new Request('http://x/api', { method, body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body) }) as any

describe('draft and version routes', () => {
  beforeEach(() => { state.user = 'user_a'; Object.values(drafts).forEach((f) => f.mockClear()) })

  it('refuse a signed-out caller on every method without touching the data layer', async () => {
    state.user = null
    const draft = await import('../../../../app/api/landing-pages/[id]/draft/route')
    const versions = await import('../../../../app/api/landing-pages/[id]/versions/route')
    const one = await import('../../../../app/api/landing-pages/[id]/versions/[versionId]/route')
    const calls = [draft.GET(req('GET'), ctx()), draft.PUT(req('PUT', {}), ctx()), draft.DELETE(req('DELETE'), ctx()), versions.GET(req('GET'), ctx()), versions.POST(req('POST', {}), ctx()), one.GET(req('GET'), ctx({ versionId: 'v' })), one.DELETE(req('DELETE'), ctx({ versionId: 'v' }))]
    for (const r of await Promise.all(calls)) expect(r.status).toBe(401)
    Object.values(drafts).forEach((f) => expect(f).not.toHaveBeenCalled())
  })
  it('passes the SIGNED-IN user id, never one from the body', async () => {
    const draft = await import('../../../../app/api/landing-pages/[id]/draft/route')
    const res = await draft.PUT(req('PUT', { puck: { content: [] }, title: 't', baseUpdatedAt: 'x', clerk_user_id: 'user_b' }), ctx())
    expect(res.status).toBe(200)
    expect(drafts.saveDraft.mock.calls[0][1]).toBe('user_a')
  })
  it('rejects a body that is not JSON', async () => {
    const draft = await import('../../../../app/api/landing-pages/[id]/draft/route')
    expect((await draft.PUT(req('PUT', 'not json'), ctx())).status).toBe(400)
    const versions = await import('../../../../app/api/landing-pages/[id]/versions/route')
    expect((await versions.POST(req('POST', '[1]'), ctx())).status).toBe(400)
  })
  it('answers 201 for a new version and 200 when it was a duplicate', async () => {
    const versions = await import('../../../../app/api/landing-pages/[id]/versions/route')
    expect((await versions.POST(req('POST', { puck: {} }), ctx())).status).toBe(201)
    drafts.addVersion.mockResolvedValueOnce({ version: { id: 'v' }, added: false } as any)
    expect((await versions.POST(req('POST', { puck: {} }), ctx())).status).toBe(200)
  })
})
