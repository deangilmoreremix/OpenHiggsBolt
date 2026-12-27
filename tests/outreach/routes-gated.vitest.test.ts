/**
 * Video Outreach is sold separately: every /api/outreach handler must refuse a signed-out user (401) and a signed-in
 * user without the purchase (403 PAYMENT_REQUIRED) BEFORE touching the database, and let a buyer through.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'
import { NextRequest } from 'next/server'

const auth = vi.fn()
const resolveSmartVideoAccessForUser = vi.fn()
vi.mock('@clerk/nextjs/server', () => ({ auth: () => auth() }))
vi.mock('@/access/resolveAccess', () => ({ resolveSmartVideoAccessForUser: (id: string) => resolveSmartVideoAccessForUser(id) }))

// The shared HTTP helper imports the rate limiter from the repo-root lib/, which the test alias maps elsewhere.
vi.mock('@/lib/rateLimit', () => ({ rateLimit: () => ({ allowed: true }), rateLimit429: vi.fn(), resolveRateLimitKey: () => 'k' }))

const createServerClient = vi.fn()
vi.mock('@/lib/supabase', () => ({ createServerClient: () => createServerClient() }))

import * as campaigns from '@/app/api/outreach/campaigns/route'
import * as campaign from '@/app/api/outreach/campaigns/[id]/route'
import * as recipients from '@/app/api/outreach/campaigns/[id]/recipients/route'

const ID = '11111111-1111-4111-8111-111111111111'
const ctx = { params: Promise.resolve({ id: ID }) }
const req = (method: string, body?: unknown) =>
  new NextRequest('http://localhost/api/outreach/campaigns', { method, ...(body ? { body: JSON.stringify(body), headers: { 'content-type': 'application/json' } } : {}) })

const HANDLERS: [string, (r: NextRequest) => Promise<Response>][] = [
  ['GET /campaigns', (r) => campaigns.GET(r)],
  ['POST /campaigns', (r) => campaigns.POST(r)],
  ['GET /campaigns/:id', (r) => campaign.GET(r, ctx)],
  ['PATCH /campaigns/:id', (r) => campaign.PATCH(r, ctx)],
  ['DELETE /campaigns/:id', (r) => campaign.DELETE(r, ctx)],
  ['POST /campaigns/:id/recipients', (r) => recipients.POST(r, ctx)],
  ['PATCH /campaigns/:id/recipients', (r) => recipients.PATCH(r, ctx)],
  ['DELETE /campaigns/:id/recipients', (r) => recipients.DELETE(r, ctx)],
]

const access = (hasVideoOutreach: boolean, over: Record<string, unknown> = {}) => ({
  clerkUserId: 'user_1', email: 'a@example.com', entitlements: {}, status: 'active', source: 'stripe',
  hasSmartVideoGo: true, hasSmartVideoViral: false, hasVideoOutreach, isSuperUser: false, ...over,
})

beforeEach(() => {
  auth.mockReset(); resolveSmartVideoAccessForUser.mockReset(); createServerClient.mockReset()
  createServerClient.mockImplementation(() => { throw new Error('the database must not be touched') })
})

describe('every /api/outreach handler is gated', () => {
  it('covers every exported handler (a new one must be added here)', () => {
    const exported = [...Object.keys(campaigns), ...Object.keys(campaign), ...Object.keys(recipients)].filter((k) => /^(GET|POST|PATCH|PUT|DELETE)$/.test(k))
    expect(exported).toHaveLength(HANDLERS.length)
  })

  it.each(HANDLERS)('%s → 401 when signed out', async (_n, call) => {
    auth.mockResolvedValue({ userId: null })
    const res = await call(req('POST', { name: 'x' }))
    expect(res.status).toBe(401)
    expect(createServerClient).not.toHaveBeenCalled()
  })

  it.each(HANDLERS)('%s → 403 PAYMENT_REQUIRED for a signed-in user without the purchase', async (_n, call) => {
    auth.mockResolvedValue({ userId: 'user_1' })
    resolveSmartVideoAccessForUser.mockResolvedValue(access(false))
    const res = await call(req('POST', { name: 'x' }))
    expect(res.status).toBe(403)
    expect(await res.json()).toMatchObject({ error: 'PAYMENT_REQUIRED', entitlement: 'video_outreach', upgradeRequired: true })
    expect(createServerClient).not.toHaveBeenCalled()
  })

  it('a GO-Viral buyer is still refused: it is a separate product', async () => {
    auth.mockResolvedValue({ userId: 'user_1' })
    resolveSmartVideoAccessForUser.mockResolvedValue(access(false, { hasSmartVideoViral: true, entitlements: { go_viral_ai: true } }))
    expect((await campaigns.GET(req('GET'))).status).toBe(403)
  })

  it('a buyer gets through to their own data, scoped to their user id', async () => {
    auth.mockResolvedValue({ userId: 'user_1' })
    resolveSmartVideoAccessForUser.mockResolvedValue(access(true))
    const eq: [string, unknown][] = []
    const q: any = { select: () => q, order: () => q, limit: () => q, eq: (c: string, v: unknown) => { eq.push([c, v]); return q }, then: (res: any) => res({ data: [{ id: ID, name: 'Mine', outreach_recipients: [{ count: 2 }] }], error: null }) }
    createServerClient.mockReturnValue({ from: () => q })
    const res = await campaigns.GET(req('GET'))
    expect(res.status).toBe(200)
    expect((await res.json()).campaigns[0]).toMatchObject({ name: 'Mine', recipient_count: 2 })
    expect(eq).toContainEqual(['clerk_user_id', 'user_1'])
  })

  it('the super user gets through', async () => {
    auth.mockResolvedValue({ userId: 'user_1' })
    resolveSmartVideoAccessForUser.mockResolvedValue(access(false, { isSuperUser: true }))
    const q: any = { select: () => q, order: () => q, limit: () => q, eq: () => q, then: (res: any) => res({ data: [], error: null }) }
    createServerClient.mockReturnValue({ from: () => q })
    expect((await campaigns.GET(req('GET'))).status).toBe(200)
  })
})
