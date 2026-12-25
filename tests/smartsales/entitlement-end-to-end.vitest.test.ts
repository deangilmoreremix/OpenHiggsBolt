/**
 * SmartSales AI is free. POST /api/smartsales/session with the REAL route and Clerk's auth/currentUser stubbed: any signed-in customer
 * with a verified email gets a token, whatever their entitlement row says (revoked, inactive, past due, another product, no row at all);
 * signed-out callers get 401 and nobody is told to pay (no 403 PAYMENT_REQUIRED). Another customer's token is for that customer only.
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

describe('free SmartSales AI, end to end through the real route', () => {
  it.each([
    ['a revoked purchase (status canceled)', 'canceled', { smartsalesai: true }],
    ['an inactive row', 'inactive', { smartsalesai: true }],
    ['a past-due row', 'past_due', {}],
    ['another product only (smartvideo_go / viral / sdr)', 'active', { smartvideo_go: true, smartvideo_viral: true, smart_agent_sdr: true }],
    ['an active purchase', 'active', { smartsalesai: true }],
    ['a lifetime purchase', 'lifetime', { smartsalesai: true }],
  ])('%s: signs in, never 403 / PAYMENT_REQUIRED', async (_n, status, ent) => {
    rows = [row('user_x', status, ent)]
    const res = await call('user_x')
    expect(res.status).toBe(200)
    const url = new URL((await res.json()).url)
    const v = verifyToken(url.searchParams.get('token') as string, SECRET)
    expect(v.ok && v.claims.sub).toBe('user_x')
  })

  it('no entitlement row at all still signs in, and the row table is never needed', async () => {
    const res = await call('user_nobody')
    expect(res.status).toBe(200)
    const v = verifyToken(new URL((await res.json()).url).searchParams.get('token') as string, SECRET)
    expect(v.ok && v.claims.sub).toBe('user_nobody')
  })

  it("each customer gets a token for themselves only (the subject is the caller's Clerk id)", async () => {
    rows = [row('user_buyer', 'active', { smartsalesai: true })]
    const a = verifyToken(new URL((await (await call('user_other')).json()).url).searchParams.get('token') as string, SECRET)
    const b = verifyToken(new URL((await (await call('user_buyer')).json()).url).searchParams.get('token') as string, SECRET)
    expect(a.ok && a.claims.sub).toBe('user_other')
    expect(b.ok && b.claims.sub).toBe('user_buyer')
  })

  it('an unverified email is still refused (403 email_not_verified), free or not', async () => {
    auth.mockResolvedValue({ userId: 'user_u' })
    currentUser.mockResolvedValue({ ...clerkUser('user_u', 'u@example.com'), emailAddresses: [{ id: 'em_1', emailAddress: 'u@example.com', verification: { status: 'unverified' } }] })
    const res = await POST(new Request('http://localhost/api/smartsales/session', { method: 'POST' }))
    expect(res.status).toBe(403)
    expect((await res.json()).error).toBe('email_not_verified')
  })

  it('signed out: 401 and nothing else is reached', async () => {
    auth.mockResolvedValue({ userId: null })
    expect((await POST(new Request('http://localhost/api/smartsales/session', { method: 'POST' }))).status).toBe(401)
  })

  it('the super user still signs in with no row at all', async () => {
    const { SUPER_USER_EMAIL } = await import('@/access/entitlements')
    const res = await call('user_super', SUPER_USER_EMAIL)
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
