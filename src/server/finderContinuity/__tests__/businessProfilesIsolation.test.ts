import { beforeEach, describe, expect, it, vi } from 'vitest'

// Saved business profiles are private to the signed-in account: the owner id comes from auth only, never from the URL or the body.
const rpc = vi.fn()
vi.mock('@/server/finderContinuity/withFinderUser', () => ({
  readJson: async (req: Request) => { try { return { ok: true, body: await req.json() } } catch { return { ok: false } } },
  withFinderUser: async (_req: unknown, _route: string, _o: unknown, fn: (c: unknown) => Promise<Response>) =>
    fn({ userId: 'user_B', correlationId: 'cid', supabase: { rpc }, log: () => {} }),
}))
vi.mock('next/server', () => ({
  NextRequest: Request,
  NextResponse: { json: (body: unknown, init?: { status?: number }) => new Response(JSON.stringify(body), { status: init?.status ?? 200, headers: { 'content-type': 'application/json' } }) },
}))

import { DELETE, GET, POST } from '../../../../app/api/personalization/business-profiles/route'

beforeEach(() => rpc.mockReset())

describe('business profiles: owner B never reaches owner A', () => {
  it('list uses the signed-in id even when the URL names another', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    await GET(new Request('http://x/api?clerk_user_id=user_A&owner=user_A') as never)
    expect(rpc).toHaveBeenCalledWith('personalization_business_profiles_list', { p_clerk_user_id: 'user_B' })
  })
  it('save ignores an owner id in the body', async () => {
    rpc.mockResolvedValue({ data: null, error: null })
    await POST(new Request('http://x/api', { method: 'POST', body: JSON.stringify({ clientId: 'c1', client: { name: 'Bella' }, savedProfile: {}, clientUpdatedAt: '2026-12-10T10:00:00Z', clerk_user_id: 'user_A', p_clerk_user_id: 'user_A' }) }) as never)
    for (const call of rpc.mock.calls) expect(call[1].p_clerk_user_id).toBe('user_B')
  })
  it('delete is keyed by the signed-in id and a profile that is not B\'s answers 404', async () => {
    rpc.mockResolvedValue({ data: false, error: null })
    const res = await DELETE(new Request('http://x/api?clientId=c1&clerk_user_id=user_A', { method: 'DELETE' }) as never)
    expect(rpc).toHaveBeenCalledWith('personalization_business_profiles_delete', { p_clerk_user_id: 'user_B', p_client_id: 'c1' })
    expect(res.status).toBe(404)
  })
})
