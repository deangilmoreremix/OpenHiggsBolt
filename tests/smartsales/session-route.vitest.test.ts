/**
 * POST /api/smartsales/session: only a customer who bought SmartSales AI (or the super user), with a Clerk-verified email, gets a
 * 60-second signed URL on the pod. Tokens are verified with the same verifier the contract documents (aud, iss, exp, iat, jti).
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('stripe', () => ({ default: class Stripe { constructor() {} webhooks = { constructEvent: vi.fn() } } }))
vi.mock('@/src/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))
vi.mock('@/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))

const auth = vi.fn()
const currentUser = vi.fn()
const resolveSmartVideoAccessForUser = vi.fn()
vi.mock('@clerk/nextjs/server', () => ({ auth: () => auth(), currentUser: () => currentUser() }))
vi.mock('@/access/resolveAccess', () => ({
  grantEntitlement: vi.fn(),
  resolveSmartVideoAccessForUser: (id: string) => resolveSmartVideoAccessForUser(id),
}))

import { POST } from '@/app/api/smartsales/session/route'
import { smartsalesOrigin } from '@/src/lib/smartsalesServer'
import { signToken, verifyToken, AUDIENCE, AUDIENCE_KEY } from '@/src/lib/smartsalesToken'

const SECRET = 's'.repeat(48)
const ORIGIN = 'https://smartsales.smartvid.app'
const access = (over: Record<string, unknown> = {}) => ({
  clerkUserId: 'user_1', email: 'a@example.com', entitlements: {}, status: 'active', source: 'stripe',
  hasSmartVideoGo: true, hasSmartVideoViral: false, hasVideoOutreach: false, hasSmartAgentSdr: false, hasSmartSalesAI: false, isSuperUser: false, ...over,
})
const clerkUser = (over: Record<string, unknown> = {}) => ({
  id: 'user_1', firstName: 'Ada', lastName: 'Lovelace', username: null, primaryEmailAddressId: 'em_1',
  emailAddresses: [{ id: 'em_1', emailAddress: 'Ada@Example.com', verification: { status: 'verified' } }], ...over,
})
const req = (body?: unknown) => new Request('http://localhost/api/smartsales/session', { method: 'POST', body: body === undefined ? undefined : JSON.stringify(body) })
const urlOf = async (res: Response) => new URL((await res.json()).url)
const tokenOf = async (res: Response) => (await urlOf(res)).searchParams.get('token') as string

let saved: NodeJS.ProcessEnv
beforeEach(() => {
  saved = { ...process.env }
  Object.assign(process.env, { SMARTSALES_SSO_SECRET: SECRET, SMARTSALES_URL: ORIGIN })
  auth.mockReset(); currentUser.mockReset(); resolveSmartVideoAccessForUser.mockReset()
  auth.mockResolvedValue({ userId: 'user_1' })
  resolveSmartVideoAccessForUser.mockResolvedValue(access({ hasSmartSalesAI: true }))
  currentUser.mockResolvedValue(clerkUser())
})
afterEach(() => { process.env = saved; vi.restoreAllMocks() })

describe('POST /api/smartsales/session', () => {
  it('401 when signed out, never touching the secret', async () => {
    auth.mockResolvedValue({ userId: null })
    const res = await POST(req())
    expect(res.status).toBe(401)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('403 PAYMENT_REQUIRED for a signed-in user without smartsalesai, whatever else they own', async () => {
    for (const over of [{}, { hasSmartVideoViral: true }, { hasSmartAgentSdr: true }, { entitlements: { smartvideo_go: true, founders: true } }]) {
      resolveSmartVideoAccessForUser.mockResolvedValue(access(over))
      const res = await POST(req())
      expect(res.status, JSON.stringify(over)).toBe(403)
      expect(await res.json()).toMatchObject({ error: 'PAYMENT_REQUIRED', entitlement: 'smartsalesai' })
      expect(res.headers.get('cache-control')).toBe('no-store')
    }
  })

  it('the super user passes without a purchase', async () => {
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ isSuperUser: true }))
    expect((await POST(req())).status).toBe(200)
  })

  it('a buyer with a verified email gets a no-store URL on the pod origin with a verifiable 60 s token', async () => {
    const before = Math.floor(Date.now() / 1000)
    const res = await POST(req())
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const url = await urlOf(res)
    expect(url.origin).toBe(ORIGIN)
    expect(url.pathname).toBe('/api/host/sso/exchange')
    const v = verifyToken(url.searchParams.get('token') as string, SECRET)
    expect(v.ok).toBe(true)
    if (!v.ok) return
    expect(v.claims).toMatchObject({ v: 1, aud: AUDIENCE, iss: 'remix', sub: 'user_1', email: 'ada@example.com', name: 'Ada Lovelace' })
    expect(v.claims.exp - v.claims.iat).toBe(60)
    expect(v.claims.iat).toBeGreaterThanOrEqual(before)
    expect(v.claims.jti).toMatch(/^[0-9a-f]{32}$/)
  })

  it('expires: the token is refused after 60 s, with the wrong secret, the wrong audience, or tampered', async () => {
    const token = await tokenOf(await POST(req()))
    const now = Date.now()
    expect(verifyToken(token, SECRET, now + 30_000).ok).toBe(true)
    expect(verifyToken(token, SECRET, now + 61_000)).toEqual({ ok: false, reason: 'expired' })
    expect(verifyToken(token, 'x'.repeat(48))).toEqual({ ok: false, reason: 'signature' })
    expect(verifyToken(token, SECRET, now, AUDIENCE_KEY)).toEqual({ ok: false, reason: 'audience' })
    const [body, sig] = token.split('.')
    const forged = Buffer.from(JSON.stringify({ ...JSON.parse(Buffer.from(body, 'base64url').toString()), sub: 'user_2' })).toString('base64url')
    expect(verifyToken(`${forged}.${sig}`, SECRET)).toEqual({ ok: false, reason: 'signature' })
  })

  it('mints a fresh single-use token on every call', async () => {
    const a = await tokenOf(await POST(req()))
    const b = await tokenOf(await POST(req()))
    expect(a).not.toBe(b)
    const jti = (t: string) => JSON.parse(Buffer.from(t.split('.')[0], 'base64url').toString()).jti
    expect(jti(a)).not.toBe(jti(b))
  })

  it('two different Clerk users get different subjects, emails and tokens', async () => {
    const first = await tokenOf(await POST(req()))
    auth.mockResolvedValue({ userId: 'user_2' })
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ clerkUserId: 'user_2', hasSmartSalesAI: true }))
    currentUser.mockResolvedValue(clerkUser({
      id: 'user_2', firstName: 'Grace', lastName: 'Hopper', primaryEmailAddressId: 'em_2',
      emailAddresses: [{ id: 'em_2', emailAddress: 'grace@example.com', verification: { status: 'verified' } }],
    }))
    const second = await tokenOf(await POST(req()))
    const claims = (t: string) => (verifyToken(t, SECRET) as { ok: true; claims: Record<string, string> }).claims
    expect(claims(first).sub).toBe('user_1')
    expect(claims(second).sub).toBe('user_2')
    expect(claims(second).email).toBe('grace@example.com')
    expect(first).not.toBe(second)
  })

  it('403 email_not_verified when the primary email is not verified by Clerk', async () => {
    currentUser.mockResolvedValue(clerkUser({ emailAddresses: [{ id: 'em_1', emailAddress: 'a@example.com', verification: { status: 'unverified' } }] }))
    const res = await POST(req())
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'email_not_verified' })
  })

  it('503 not_configured for a missing, short or non-https configuration, without logging the secret', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {})
    const log = vi.spyOn(console, 'log').mockImplementation(() => {})
    const cases: Array<Record<string, string | undefined>> = [
      { SMARTSALES_SSO_SECRET: undefined }, { SMARTSALES_SSO_SECRET: 'short' }, { SMARTSALES_URL: undefined },
      { SMARTSALES_URL: 'http://smartsales.example.com' }, { SMARTSALES_URL: 'not a url' },
    ]
    for (const over of cases) {
      process.env = { ...saved, SMARTSALES_SSO_SECRET: SECRET, SMARTSALES_URL: ORIGIN }
      for (const [k, v] of Object.entries(over)) { if (v === undefined) delete process.env[k]; else process.env[k] = v }
      delete process.env.NEXT_PUBLIC_SMARTSALES_URL
      const res = await POST(req())
      expect(res.status, JSON.stringify(over)).toBe(503)
      expect(await res.json()).toEqual({ error: 'not_configured' })
    }
    const everything = JSON.stringify([...err.mock.calls, ...log.mock.calls])
    expect(everything).not.toContain(SECRET)
    expect(everything).not.toContain('short')
  })

  it('never logs the token or the secret on a successful sign-in', async () => {
    const spies = (['log', 'info', 'warn', 'error', 'debug'] as const).map((m) => vi.spyOn(console, m).mockImplementation(() => {}))
    const token = await tokenOf(await POST(req()))
    const logged = JSON.stringify(spies.flatMap((s) => s.mock.calls))
    expect(logged).not.toContain(token)
    expect(logged).not.toContain(SECRET)
  })

  it('carries a validated, length-capped practice context next to the token', async () => {
    const res = await POST(req({ context: {
      source: 'leadfinder', businessId: 'b-1', businessName: 'N'.repeat(500), videoId: 42, evil: 'x', industryId: { a: 1 }, lessonId: '  l-3 ',
    } }))
    const url = await urlOf(res)
    expect(url.searchParams.get('source')).toBe('leadfinder')
    expect(url.searchParams.get('businessId')).toBe('b-1')
    expect(url.searchParams.get('businessName')).toHaveLength(200)
    expect(url.searchParams.get('videoId')).toBe('42')
    expect(url.searchParams.get('lessonId')).toBe('l-3')
    expect(url.searchParams.has('evil')).toBe(false)
    expect(url.searchParams.has('industryId')).toBe(false)
  })

  it('a context without a source, or a malformed body, still signs the customer in without context', async () => {
    expect([...(await urlOf(await POST(req({ context: { businessId: 'b' } })))).searchParams.keys()].sort()).toEqual(['brand', 'token'])
    const bad = new Request('http://localhost/x', { method: 'POST', body: '{not json' })
    const res = await POST(bad)
    expect(res.status).toBe(200)
    expect([...(await urlOf(res)).searchParams.keys()].sort()).toEqual(['brand', 'token'])
  })

  it('smartsalesOrigin accepts https only (http://localhost only outside production)', () => {
    expect(smartsalesOrigin({ SMARTSALES_URL: 'https://x.example.com/path' })).toBe('https://x.example.com')
    expect(smartsalesOrigin({ SMARTSALES_URL: 'http://x.example.com' })).toBeNull()
    expect(smartsalesOrigin({ SMARTSALES_URL: 'http://localhost:8080', NODE_ENV: 'development' })).toBe('http://localhost:8080')
    expect(smartsalesOrigin({ SMARTSALES_URL: 'http://localhost:8080', NODE_ENV: 'production' })).toBeNull()
    expect(smartsalesOrigin({})).toBeNull()
  })

  it('signToken output follows the wire format base64url(claims).base64url(hmac)', () => {
    const t = signToken({ v: 1, aud: AUDIENCE, iss: 'remix', sub: 'u', email: 'e', name: '', iat: 1, exp: 2, jti: 'j' }, SECRET)
    expect(t).toMatch(/^[A-Za-z0-9_-]+\.[A-Za-z0-9_-]{43}$/)
  })
})
