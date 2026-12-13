import { beforeEach, describe, expect, it, vi } from 'vitest'

const rpc = vi.fn()
vi.mock('@/server/finderContinuity/withFinderUser', () => ({
  readJson: async (req: Request) => { try { return { ok: true, body: await req.json() } } catch { return { ok: false } } },
  withFinderUser: async (_req: unknown, _route: string, _o: unknown, fn: (c: unknown) => Promise<Response>) =>
    fn({ userId: 'user_A', correlationId: 'cid', supabase: { rpc }, log: () => {} }),
}))
vi.mock('next/server', () => ({
  NextRequest: Request,
  NextResponse: { json: (body: unknown, init?: { status?: number }) => new Response(JSON.stringify(body), { status: init?.status ?? 200, headers: { 'content-type': 'application/json' } }) },
}))

import { DELETE, GET, PUT } from '../../../../app/api/personalization/bulk-approvals/route'

const put = (body: unknown) => PUT(new Request('http://x/api/personalization/bulk-approvals', { method: 'PUT', body: typeof body === 'string' ? body : JSON.stringify(body) }) as never)
const del = (qs: string) => DELETE(new Request(`http://x/api/personalization/bulk-approvals${qs}`, { method: 'DELETE' }) as never)

beforeEach(() => rpc.mockReset())

describe('GET', () => {
  it('lists the caller’s approvals only (the user id comes from auth, never from the request)', async () => {
    rpc.mockResolvedValue({ data: [{ host: 'bella.com', review: { approvedSig: 's' }, revision: 2, approved: true }], error: null })
    const res = await GET(new Request('http://x/api/personalization/bulk-approvals?clerk_user_id=user_B') as never)
    expect(rpc).toHaveBeenCalledWith('personalization_bulk_approvals_list', { p_clerk_user_id: 'user_A' })
    const body = await res.json()
    expect(body.approvals[0]).toMatchObject({ host: 'bella.com', revision: 2, approved: true })
  })
  it('maps a database failure to a safe 502', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: 'XX000', message: 'secret internals' } })
    const res = await GET(new Request('http://x/') as never)
    expect(res.status).toBe(502)
    expect(JSON.stringify(await res.json())).not.toContain('secret internals')
  })
})

describe('PUT', () => {
  it('sends cleaned items with the authenticated user and the caller’s expected revision', async () => {
    rpc.mockResolvedValue({ data: [{ host: 'bella.com', result: 'ok', row: { host: 'bella.com', revision: 3, review: { approvedSig: 's' } } }], error: null })
    const res = await put({ items: [{ host: 'WWW.Bella.com', campaignId: 'c1', review: { approvedSig: 's', approvedAt: '2026-12-10T10:00:00Z' }, expectedRevision: 2, clerk_user_id: 'user_B' }] })
    expect(res.status).toBe(200)
    const [name, args] = rpc.mock.calls[0]
    expect(name).toBe('personalization_bulk_approvals_put_many')
    expect(args.p_clerk_user_id).toBe('user_A')
    expect(args.p_items[0]).toMatchObject({ host: 'bella.com', campaignId: 'c1', approved: true, expectedRevision: 2 })
    expect(JSON.stringify(args)).not.toContain('user_B')
    expect(await res.json()).toMatchObject({ ok: true, conflicts: 0, results: [{ host: 'bella.com', result: 'ok' }] })
  })
  it('reports a refused (stale) write as a conflict carrying the current approval', async () => {
    rpc.mockResolvedValue({ data: [{ host: 'bella.com', result: 'conflict', row: { host: 'bella.com', revision: 5, review: { approvedSig: 'theirs' } } }], error: null })
    const body = await (await put({ items: [{ host: 'bella.com', review: {}, expectedRevision: 1 }] })).json()
    expect(body.ok).toBe(false)
    expect(body.conflicts).toBe(1)
    expect(body.results[0].current).toMatchObject({ revision: 5, review: { approvedSig: 'theirs' } })
  })
  it('answers 502 when the database result is missing items, so nothing is reported as saved', async () => {
    rpc.mockResolvedValue({ data: [], error: null })
    const res = await put({ items: [{ host: 'bella.com', review: { approvedSig: 's' }, expectedRevision: 0 }] })
    expect(res.status).toBe(502)
    expect((await res.json()).code).toBe('BAD_RPC_RESULT')
    rpc.mockResolvedValue({ data: 'not a list', error: null })
    expect((await put({ items: [{ host: 'bella.com', review: {}, expectedRevision: 0 }] })).status).toBe(502)
  })
  it('refuses bad input before touching the database', async () => {
    for (const bad of ['{not json', {}, { items: [] }, { items: [{ host: 'a b' }] }, { items: [{ host: 'a.com', expectedRevision: -3 }] }]) {
      const res = await put(bad as never)
      expect(res.status).toBe(400)
    }
    expect(rpc).not.toHaveBeenCalled()
  })
  it('a limit error from the database is a 409, not a crash', async () => {
    rpc.mockResolvedValue({ data: null, error: { code: '54000', message: 'limit' } })
    expect((await put({ items: [{ host: 'a.com' }] })).status).toBe(409)
  })
})

describe('DELETE', () => {
  it('needs a host and the revision you last saw', async () => {
    expect((await del('')).status).toBe(400)
    expect((await del('?host=a.com')).status).toBe(400)
    expect((await del('?host=a.com&revision=-1')).status).toBe(400)
    expect(rpc).not.toHaveBeenCalled()
  })
  it.each([['ok', 200], ['conflict', 409], ['missing', 404]])('%s → %i', async (result, status) => {
    rpc.mockResolvedValue({ data: result, error: null })
    const res = await del('?host=Bella.com&revision=2')
    expect(res.status).toBe(status)
    expect(rpc).toHaveBeenCalledWith('personalization_bulk_approvals_delete', { p_clerk_user_id: 'user_A', p_host: 'bella.com', p_expected_revision: 2 })
  })
})
