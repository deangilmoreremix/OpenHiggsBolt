/**
 * POST /api/smartagentsdr/session: only a customer who bought SmartAgentSDR (or the super user), with a Clerk-verified email, gets a
 * 60-second signed URL on the pod. Tokens are checked with the POD's own verifier, so the two sides cannot drift apart.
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

import { POST, agentsdrOrigin } from '@/app/api/smartagentsdr/session/route'
import { verifySsoToken } from '../../apps/agentsdr/host/overlay/src/lib/auth/ssoToken'

const SECRET = 'x'.repeat(48)
const ORIGIN = 'https://agentsdr.smartvid.app'
const access = (over: Record<string, unknown> = {}) => ({
  clerkUserId: 'user_1', email: 'a@example.com', entitlements: {}, status: 'active', source: 'stripe',
  hasSmartVideoGo: true, hasSmartVideoViral: false, hasVideoOutreach: false, hasSmartAgentSdr: false, isSuperUser: false, ...over,
})
const clerkUser = (over: Record<string, unknown> = {}) => ({
  id: 'user_1', firstName: 'Ada', lastName: 'Lovelace', username: null, primaryEmailAddressId: 'em_1',
  emailAddresses: [{ id: 'em_1', emailAddress: 'Ada@Example.com', verification: { status: 'verified' } }], ...over,
})
const tokenOf = async (res: Response) => new URL((await res.json()).url).searchParams.get('token') as string

let saved: NodeJS.ProcessEnv
beforeEach(() => {
  saved = { ...process.env }
  Object.assign(process.env, { SMARTAGENTSDR_SSO_SECRET: SECRET, SMARTAGENTSDR_URL: ORIGIN })
  auth.mockReset(); currentUser.mockReset(); resolveSmartVideoAccessForUser.mockReset()
  auth.mockResolvedValue({ userId: 'user_1' })
  resolveSmartVideoAccessForUser.mockResolvedValue(access({ hasSmartAgentSdr: true }))
  currentUser.mockResolvedValue(clerkUser())
})
afterEach(() => { process.env = saved })

describe('POST /api/smartagentsdr/session', () => {
  it('401 when signed out', async () => {
    auth.mockResolvedValue({ userId: null })
    const res = await POST()
    expect(res.status).toBe(401)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('403 PAYMENT_REQUIRED for a signed-in user who has not bought it, whatever else they own', async () => {
    for (const over of [{}, { hasSmartVideoViral: true }, { hasVideoOutreach: true }, { entitlements: { smartvideo_go: true, founders: true } }]) {
      resolveSmartVideoAccessForUser.mockResolvedValue(access(over))
      const res = await POST()
      expect(res.status, JSON.stringify(over)).toBe(403)
      expect(await res.json()).toMatchObject({ error: 'PAYMENT_REQUIRED', entitlement: 'smart_agent_sdr' })
    }
  })

  it('503 when the SSO secret is missing or weak, or the origin is not https', async () => {
    for (const patch of [{ SMARTAGENTSDR_SSO_SECRET: '' }, { SMARTAGENTSDR_SSO_SECRET: 'short' }, { SMARTAGENTSDR_URL: '' }, { SMARTAGENTSDR_URL: 'http://evil.test' }]) {
      Object.assign(process.env, { SMARTAGENTSDR_SSO_SECRET: SECRET, SMARTAGENTSDR_URL: ORIGIN }, patch)
      expect((await POST()).status, JSON.stringify(patch)).toBe(503)
    }
  })

  it('403 email_not_verified when Clerk has not verified the primary email', async () => {
    currentUser.mockResolvedValue(clerkUser({ emailAddresses: [{ id: 'em_1', emailAddress: 'a@b.test', verification: { status: 'unverified' } }] }))
    const res = await POST()
    expect(res.status).toBe(403)
    expect(await res.json()).toEqual({ error: 'email_not_verified' })
  })

  it('gives a buyer a 60-second URL on the pod that the pod verifies', async () => {
    const res = await POST()
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const url = new URL((await res.clone().json()).url)
    expect(url.origin).toBe(ORIGIN)
    expect(url.pathname).toBe('/api/auth/sso/exchange')
    expect(url.searchParams.get('brand')).toBe('ohb')
    const verified = verifySsoToken(await tokenOf(res), SECRET)
    expect(verified.ok).toBe(true)
    if (verified.ok) {
      expect(verified.claims).toMatchObject({ v: 1, aud: 'smartagentsdr', iss: 'higgs', sub: 'user_1', email: 'ada@example.com', name: 'Ada Lovelace' })
      expect(verified.claims.exp - verified.claims.iat).toBe(60)
    }
  })

  it('every call gets a new single-use token id, and a token signed with another secret is rejected by the pod', async () => {
    const a = verifySsoToken(await tokenOf(await POST()), SECRET)
    const b = verifySsoToken(await tokenOf(await POST()), SECRET)
    expect(a.ok && b.ok && a.claims.jti !== b.claims.jti).toBe(true)
    expect(verifySsoToken(await tokenOf(await POST()), 'y'.repeat(48)).ok).toBe(false)
  })

  it('the super user is allowed without a purchase', async () => {
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ isSuperUser: true }))
    expect((await POST()).status).toBe(200)
  })
})

describe('agentsdrOrigin', () => {
  it('accepts https, and localhost only outside production', () => {
    expect(agentsdrOrigin({ SMARTAGENTSDR_URL: 'https://a.test/x' })).toBe('https://a.test')
    expect(agentsdrOrigin({ NEXT_PUBLIC_AGENTSDR_URL: 'https://b.test' })).toBe('https://b.test')
    expect(agentsdrOrigin({ SMARTAGENTSDR_URL: 'http://localhost:3000', NODE_ENV: 'development' })).toBe('http://localhost:3000')
    expect(agentsdrOrigin({ SMARTAGENTSDR_URL: 'http://localhost:3000', NODE_ENV: 'production' })).toBeNull()
    expect(agentsdrOrigin({ SMARTAGENTSDR_URL: 'http://evil.test' })).toBeNull()
    expect(agentsdrOrigin({ SMARTAGENTSDR_URL: 'javascript:alert(1)' })).toBeNull()
  })
})
