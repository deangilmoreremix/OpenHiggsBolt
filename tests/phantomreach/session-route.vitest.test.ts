/**
 * POST /api/phantomreach/session: only a signed-in customer with SmartVideo access gets a 60-second signed URL on the Phantom Reach pod.
 * Tokens are checked with the GATEWAY's own verifier (apps/phantomreach-brand/gateway/ssoToken.mjs), so the two sides cannot drift apart.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('stripe', () => ({ default: class Stripe { constructor() {} webhooks = { constructEvent: vi.fn() } } }))
vi.mock('@/src/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))
vi.mock('@/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))

const auth = vi.fn()
const resolveSmartVideoAccessForUser = vi.fn()
const getOpenAiKeyForUser = vi.fn()
vi.mock('@/src/lib/openaiKeyServer', () => ({ getOpenAiKeyForUser: () => getOpenAiKeyForUser() }))
vi.mock('@clerk/nextjs/server', () => ({ auth: () => auth() }))
vi.mock('@/access/resolveAccess', () => ({
  grantEntitlement: vi.fn(),
  resolveSmartVideoAccessForUser: (id: string) => resolveSmartVideoAccessForUser(id),
}))

import { POST, phantomreachOrigin } from '@/app/api/phantomreach/session/route'
import { SSO_AUDIENCE, verifyKeyPush, verifyToken } from '../../apps/phantomreach-brand/gateway/ssoToken.mjs'

const SECRET = 'x'.repeat(48)
const ORIGIN = 'https://phantomreach.smartvid.app'
const access = (over: Record<string, unknown> = {}) => ({
  clerkUserId: 'user_1', email: 'a@example.com', entitlements: {}, status: 'active', source: 'stripe',
  hasSmartVideoGo: true, hasSmartVideoViral: false, hasVideoOutreach: false, hasSmartAgentSdr: false, isSuperUser: false, ...over,
})
const tokenOf = async (res: Response) => new URL((await res.json()).url).searchParams.get('token') as string

let saved: NodeJS.ProcessEnv
const pushed: { url: string; body: string; redirect?: string }[] = []
beforeEach(() => {
  pushed.length = 0
  getOpenAiKeyForUser.mockReset(); getOpenAiKeyForUser.mockResolvedValue(null)
  vi.stubGlobal('fetch', vi.fn(async (url: string, init: { body: string; redirect?: string }) => { pushed.push({ url, body: init.body, redirect: init.redirect }); return { status: 204 } }))
  saved = { ...process.env }
  Object.assign(process.env, { PHANTOMREACH_SSO_SECRET: SECRET, PHANTOMREACH_URL: ORIGIN })
  auth.mockReset(); resolveSmartVideoAccessForUser.mockReset()
  auth.mockResolvedValue({ userId: 'user_1' })
  resolveSmartVideoAccessForUser.mockResolvedValue(access())
})
afterEach(() => { process.env = saved; vi.unstubAllGlobals() })

describe('POST /api/phantomreach/session', () => {
  it('401 when signed out', async () => {
    auth.mockResolvedValue({ userId: null })
    const res = await POST()
    expect(res.status).toBe(401)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('403 PAYMENT_REQUIRED when the user has no SmartVideo access', async () => {
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ hasSmartVideoGo: false }))
    const res = await POST()
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ error: 'PAYMENT_REQUIRED', entitlement: 'smartvideo_go' })
  })

  it('503 when the SSO secret is missing or weak, or the origin is not https', async () => {
    for (const patch of [{ PHANTOMREACH_SSO_SECRET: '' }, { PHANTOMREACH_SSO_SECRET: 'short' }, { PHANTOMREACH_URL: '' }, { PHANTOMREACH_URL: 'http://evil.test' }]) {
      Object.assign(process.env, { PHANTOMREACH_SSO_SECRET: SECRET, PHANTOMREACH_URL: ORIGIN }, patch)
      expect((await POST()).status, JSON.stringify(patch)).toBe(503)
    }
  })

  it('gives a buyer a 60-second URL on the pod that the gateway accepts', async () => {
    const res = await POST()
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const body = await res.json()
    expect(body.url.startsWith(`${ORIGIN}/_gate/exchange?token=`)).toBe(true)
    const token = new URL(body.url).searchParams.get('token') as string
    const claims = verifyToken(token, SECRET, Date.now())
    expect(claims).toMatchObject({ v: 1, aud: SSO_AUDIENCE, iss: 'higgs', sub: 'user_1' })
    expect(claims.exp - claims.iat).toBe(60)
  })

  it('the token is refused with another secret, after 60 seconds, and each one is unique', async () => {
    const a = await tokenOf(await POST())
    const b = await tokenOf(await POST())
    expect(a).not.toBe(b)
    const now = Date.now()
    expect(verifyToken(a, SECRET, now)).toBeTruthy()
    expect(verifyToken(a, 'y'.repeat(48), now)).toBeNull()
    expect(verifyToken(a, SECRET, now + 61_000)).toBeNull()
  })
})

describe('the person\'s own OpenAI key', () => {
  const KEY = 'sk-proj-abcdefghijklmnopqrstuvwxyz0123'

  it('is read on the server and pushed to the pod, signed, before the URL is returned', async () => {
    getOpenAiKeyForUser.mockResolvedValue(KEY)
    const res = await POST()
    expect(res.status).toBe(200)
    expect(pushed).toHaveLength(1)
    expect(pushed[0].url).toBe(`${ORIGIN}/_gate/key`)
    expect(pushed[0].redirect).toBe('error')
    expect(verifyKeyPush(pushed[0].body, SECRET, Date.now())).toMatchObject({ sub: 'user_1', key: KEY })
    expect(JSON.stringify(await res.json())).not.toContain(KEY)
  })

  it('a person with no key clears any earlier one on the pod', async () => {
    await POST()
    expect(verifyKeyPush(pushed[0].body, SECRET, Date.now())).toMatchObject({ sub: 'user_1', key: null })
  })

  it('a failed push does not stop the sign-in', async () => {
    getOpenAiKeyForUser.mockResolvedValue(KEY)
    vi.stubGlobal('fetch', vi.fn(async () => { throw new Error(`down ${KEY}`) }))
    const res = await POST()
    expect(res.status).toBe(200)
  })

  it('a failure reading the saved key (database or decryption error) does not stop the sign-in', async () => {
    getOpenAiKeyForUser.mockRejectedValue(new Error('database unavailable'))
    const res = await POST()
    expect(res.status).toBe(200)
    expect((await res.json()).url).toContain('/_gate/exchange?token=')
    expect(verifyKeyPush(pushed[0].body, SECRET, Date.now())).toMatchObject({ sub: 'user_1', key: null })
  })

  it('nothing is pushed for someone who is signed out or has no access', async () => {
    auth.mockResolvedValue({ userId: null })
    await POST()
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ hasSmartVideoGo: false }))
    auth.mockResolvedValue({ userId: 'user_1' })
    await POST()
    expect(pushed).toHaveLength(0)
  })
})

describe('phantomreachOrigin', () => {
  it('accepts https and drops the path; http only for localhost outside production', () => {
    expect(phantomreachOrigin({ PHANTOMREACH_URL: 'https://phantomreach.example.com/audits' })).toBe('https://phantomreach.example.com')
    expect(phantomreachOrigin({ PHANTOMREACH_URL: 'http://localhost:3000', NODE_ENV: 'development' })).toBe('http://localhost:3000')
    expect(phantomreachOrigin({ PHANTOMREACH_URL: 'http://localhost:3000', NODE_ENV: 'production' })).toBeNull()
    expect(phantomreachOrigin({ PHANTOMREACH_URL: 'javascript:alert(1)' })).toBeNull()
    expect(phantomreachOrigin({})).toBeNull()
  })
})
