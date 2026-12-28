/**
 * POST /api/smartcut/session: only a paying customer (or the super user) gets a one-use URL on the hosted SmartChat editor.
 * Tokens are checked with the editor gate's own verifier (apps/openchatcut/hosted/token.mjs), so the two sides cannot drift apart.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'

vi.mock('@/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))

const auth = vi.fn()
const resolveSmartVideoAccessForUser = vi.fn()
vi.mock('@clerk/nextjs/server', () => ({ auth: () => auth() }))
vi.mock('@/access/resolveAccess', () => ({
  resolveSmartVideoAccessForUser: (id: string, options?: unknown) => resolveSmartVideoAccessForUser(id, options),
}))

import * as route from '@/app/api/smartcut/session/route'
import { verifyToken } from '../apps/openchatcut/hosted/token.mjs'

const { POST, smartcutOrigin } = route
const SECRET = 'x'.repeat(48)
const ORIGIN = 'https://editor.example.test'
const ENV = { SMARTCUT_SSO_SECRET: SECRET, SMARTCUT_URL: `${ORIGIN}/` }

// What resolveSmartVideoAccessForUser returns. hasSmartVideoGo is true for every signed-in account, so it must not count.
const access = (over: Record<string, unknown> = {}) => ({
  status: 'active', entitlements: { smartvideo_go: true }, hasSmartVideoGo: true, isSuperUser: false, ...over,
})

let saved: NodeJS.ProcessEnv
beforeEach(() => {
  saved = { ...process.env }
  Object.assign(process.env, ENV)
  auth.mockReset().mockResolvedValue({ userId: 'user_123' })
  resolveSmartVideoAccessForUser.mockReset().mockResolvedValue(access())
})
afterEach(() => { process.env = saved; vi.restoreAllMocks() })

describe('POST /api/smartcut/session', () => {
  it('exports POST only, so Next answers 405 to anything else', () => {
    for (const method of ['GET', 'PUT', 'PATCH', 'DELETE']) expect(route).not.toHaveProperty(method)
  })

  it('401 when signed out', async () => {
    auth.mockResolvedValue({ userId: null })
    const res = await POST()
    expect(res.status).toBe(401)
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it.each([
    ['a free account with no row (base SmartVideo GO, state paid)', access({ status: 'inactive', entitlements: {} })],
    ['a row whose status is inactive', access({ status: 'inactive' })],
    ['an expired purchase', access({ status: 'expired' })],
    ['a revoked purchase', access({ status: 'revoked' })],
    ['a preview row', access({ status: 'preview' })],
    ['an active row with nothing granted', access({ entitlements: {} })],
    ['an active row with only false values', access({ entitlements: { smartvideo_go: false, founders: false } })],
    ['no access record', null],
  ])('403 PAYMENT_REQUIRED for %s', async (_name, record) => {
    resolveSmartVideoAccessForUser.mockResolvedValue(record)
    const res = await POST()
    expect(res.status).toBe(403)
    expect(res.headers.get('cache-control')).toBe('no-store')
    expect(await res.json()).toMatchObject({ error: 'PAYMENT_REQUIRED', upgradeRequired: true })
  })

  it.each([
    ['an active purchase', access()],
    ['a lifetime purchase', access({ status: 'lifetime', entitlements: { founders: true } })],
    ['any other product', access({ entitlements: { video_outreach: true } })],
    ['the super user with no row', access({ status: 'inactive', entitlements: {}, isSuperUser: true })],
  ])('admits %s', async (_name, record) => {
    resolveSmartVideoAccessForUser.mockResolvedValue(record)
    expect((await POST()).status).toBe(200)
    expect(resolveSmartVideoAccessForUser).toHaveBeenCalledWith('user_123', { throwOnReadError: true })
  })

  it('502, not 403, when the purchase cannot be checked', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    resolveSmartVideoAccessForUser.mockRejectedValue(new Error('database unavailable'))
    const res = await POST()
    expect(res.status).toBe(502)
    expect(await res.json()).toEqual({ error: 'clerk_unavailable' })
    expect(res.headers.get('cache-control')).toBe('no-store')
  })

  it('503 when it is not configured', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    for (const patch of [{ SMARTCUT_SSO_SECRET: '' }, { SMARTCUT_SSO_SECRET: 'short' }, { SMARTCUT_URL: '' }, { SMARTCUT_URL: 'http://evil.test' }]) {
      Object.assign(process.env, ENV, patch)
      const res = await POST()
      expect(res.status, JSON.stringify(patch)).toBe(503)
      expect(await res.json()).toEqual({ error: 'not_configured' })
    }
  })

  it('gives the customer an exchange URL the gate accepts', async () => {
    const res = await POST()
    expect(res.status).toBe(200)
    expect(res.headers.get('cache-control')).toBe('no-store')
    const { url } = await res.json()
    expect(url.startsWith(`${ORIGIN}/_gate/exchange?token=`)).toBe(true)
    const token = new URL(url).searchParams.get('token')
    expect(verifyToken(token, SECRET, ORIGIN)?.sub).toBe('user_123')
    expect(verifyToken(token, SECRET, 'https://other-editor.example.test')).toBeNull()
  })

  it('allows a localhost editor outside production only', () => {
    expect(smartcutOrigin({ SMARTCUT_URL: 'http://localhost:5199' })).toBe('http://localhost:5199')
    expect(smartcutOrigin({ SMARTCUT_URL: 'http://localhost:5199', NODE_ENV: 'production' })).toBeNull()
  })
})
