/**
 * The entitlement gate of POST /api/smartsales/session with the REAL resolveSmartVideoAccessForUser and requireApiEntitlement:
 * only Clerk (auth/currentUser) and the Supabase row are stubbed. A revoked, expired, lapsed or missing smartsalesai
 * entitlement mints no token; an active or lifetime one does; the super user passes; another user's row never counts.
 * This is local verification: no live Clerk, no live Supabase.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('stripe', () => ({ default: class Stripe { constructor() {} webhooks = { constructEvent: vi.fn() } } }))

type Row = { clerk_user_id: string; email: string; entitlements: Record<string, boolean>; status: string; source: string } | null
let rows: Row[] = []
const query = () => {
  const filters: Array<[string, unknown]> = []
  const chain: any = {
    select: () => chain,
    eq: (col: string, val: unknown) => { filters.push([col, val]); return chain },
    maybeSingle: async () => ({ data: rows.find((r) => r && filters.every(([c, v]) => (r as any)[c] === v)) ?? null, error: null }),
    update: () => chain,
  }
  return chain
}
const admin = { from: () => query() }
vi.mock('@/src/lib/supabaseServer', () => ({ getSupabaseAdmin: () => admin }))
vi.mock('@/lib/supabaseServer', () => ({ getSupabaseAdmin: () => admin }))

const auth = vi.fn()
const currentUser = vi.fn()
vi.mock('@clerk/nextjs/server', () => ({ auth: () => auth(), currentUser: () => currentUser() }))

import { POST } from '@/app/api/smartsales/session/route'
import { verifyToken } from '@/src/lib/smartsalesToken'

const SECRET = 's'.repeat(48)
const clerkUser = (id: string, email: string) => ({
  id, firstName: 'T', lastName: 'U', username: null, primaryEmailAddressId: 'em_1',
  emailAddresses: [{ id: 'em_1', emailAddress: email, verification: { status: 'verified' } }],
})
const row = (id: string, status: string, ent: Record<string, boolean>): Row => ({ clerk_user_id: id, email: `${id}@example.com`, entitlements: ent, status, source: 'stripe' })
const call = (id: string, email = `${id}@example.com`) => {
  auth.mockResolvedValue({ userId: id })
  currentUser.mockResolvedValue(clerkUser(id, email))
  return POST(new Request('http://localhost/api/smartsales/session', { method: 'POST' }))
}

let saved: NodeJS.ProcessEnv
beforeEach(() => {
  saved = { ...process.env }
  Object.assign(process.env, { SMARTSALES_SSO_SECRET: SECRET, SMARTSALES_URL: 'https://smartsales.smartvid.app' })
  rows = []
  auth.mockReset(); currentUser.mockReset()
})
afterEach(() => { process.env = saved; vi.restoreAllMocks() })

describe('smartsalesai entitlement, end to end through the real resolver', () => {
  it.each([
    ['revoked (status canceled)', 'canceled'],
    ['inactive', 'inactive'],
    ['past due', 'past_due'],
  ])('%s: 403 PAYMENT_REQUIRED and no token in the body', async (_n, status) => {
    rows = [row('user_x', status, { smartsalesai: true })]
    const res = await call('user_x')
    expect(res.status).toBe(403)
    const text = await res.text()
    expect(JSON.parse(text).error).toBe('PAYMENT_REQUIRED')
    expect(text).not.toMatch(/token=|"url"/)
  })

  it('a different entitlement (smartvideo_go / viral / sdr) is not smartsalesai', async () => {
    rows = [row('user_y', 'active', { smartvideo_go: true, smartvideo_viral: true, smart_agent_sdr: true })]
    expect((await call('user_y')).status).toBe(403)
  })

  it('no row at all: 403', async () => {
    expect((await call('user_nobody')).status).toBe(403)
  })

  it('an active purchase signs in, with the right subject and a token the pod accepts', async () => {
    rows = [row('user_ok', 'active', { smartsalesai: true })]
    const res = await call('user_ok')
    expect(res.status).toBe(200)
    const url = new URL((await res.json()).url)
    const v = verifyToken(url.searchParams.get('token') as string, SECRET)
    expect(v.ok && v.claims.sub).toBe('user_ok')
  })

  it('a lifetime purchase signs in', async () => {
    rows = [row('user_life', 'lifetime', { smartsalesai: true })]
    expect((await call('user_life')).status).toBe(200)
  })

  it("another customer's row never grants access (rows are matched on the Clerk id)", async () => {
    rows = [row('user_buyer', 'active', { smartsalesai: true })]
    expect((await call('user_other')).status).toBe(403)
    expect((await call('user_buyer')).status).toBe(200)
  })

  it('signed out: 401 and the resolver is never reached', async () => {
    auth.mockResolvedValue({ userId: null })
    expect((await POST(new Request('http://localhost/api/smartsales/session', { method: 'POST' }))).status).toBe(401)
  })

  it('the super user passes with no row at all', async () => {
    const { SUPER_USER_EMAIL } = await import('@/access/entitlements')
    const superEmail = SUPER_USER_EMAIL
    const res = await call('user_super', superEmail)
    expect(res.status).toBe(200)
  })
})

describe('token expiry: the TS verifier is strict, the PHP pod tolerates 30 s', () => {
  it('a token one second past exp is refused here (PHP accepts up to 30 s: see SsoTokenTest and live-check.mjs)', async () => {
    const { signToken } = await import('@/src/lib/smartsalesToken')
    const now = Math.floor(Date.now() / 1000)
    const claims = { v: 1, aud: 'smartsalesai', iss: 'remix', sub: 'u', email: 'u@example.com', name: 'U', iat: now - 61, exp: now - 1, jti: 'j1' } as any
    const t = signToken(claims, SECRET)
    const r = verifyToken(t, SECRET)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.reason).toBe('expired')
    expect(verifyToken(signToken({ ...claims, exp: now + 5, iat: now }, SECRET), SECRET).ok).toBe(true)
  })
})
