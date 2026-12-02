/**
 * Video Outreach is sold as its own Stripe product. Only a `video_outreach` entitlement with a qualifying status
 * unlocks it: base SmartVideo GO access (free for everyone), GO-Viral, reseller and founders purchases do not.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest'

vi.mock('stripe', () => ({ default: class Stripe { constructor() {} webhooks = { constructEvent: vi.fn() } } }))
vi.mock('@/src/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))
vi.mock('@/lib/supabaseServer', () => ({ getSupabaseAdmin: vi.fn() }))

const auth = vi.fn()
const resolveSmartVideoAccessForUser = vi.fn()
vi.mock('@clerk/nextjs/server', () => ({ auth: () => auth(), currentUser: vi.fn() }))
vi.mock('@/access/resolveAccess', () => ({
  grantEntitlement: vi.fn(),
  resolveSmartVideoAccessForUser: (id: string) => resolveSmartVideoAccessForUser(id),
}))

import { ENTITLEMENTS, hasSmartVideoGo, hasVideoOutreach } from '../entitlements'
import { requireApiEntitlement } from '../apiRequireEntitlement'
import { getStripeProductMap, resolveEntitlementFromMetadata, resolveEntitlementFromSession } from '@/app/api/webhooks/stripe/route'

const access = (over: Record<string, unknown> = {}) => ({
  clerkUserId: 'user_1', email: 'a@example.com', entitlements: {}, status: 'inactive', source: 'stripe',
  hasSmartVideoGo: true, hasSmartVideoViral: false, hasVideoOutreach: false, isSuperUser: false, ...over,
})

beforeEach(() => { auth.mockReset(); resolveSmartVideoAccessForUser.mockReset(); delete process.env.STRIPE_PRODUCT_MAP; delete process.env.NEXT_PUBLIC_STRIPE_PRODUCT_MAP })

describe('hasVideoOutreach', () => {
  it('is granted by a video_outreach purchase with a qualifying status', () => {
    expect(hasVideoOutreach({ smartvideo_go: true, video_outreach: true }, 'active')).toBe(true)
    expect(hasVideoOutreach({ smartvideo_go: true, video_outreach: true }, 'lifetime')).toBe(true)
    expect(hasVideoOutreach({ smartvideo_go: true, video_outreach: true }, undefined)).toBe(true) // rows from before the status column
  })

  it('is not granted without the purchase, whatever else the user owns or the base access says', () => {
    expect(hasSmartVideoGo({ smartvideo_go: true }, 'active')).toBe(true) // base access is free for everyone...
    expect(hasVideoOutreach({ smartvideo_go: true }, 'active')).toBe(false) // ...and is not Video Outreach
    expect(hasVideoOutreach({ smartvideo_go: true, go_viral_ai: true }, 'active')).toBe(false)
    expect(hasVideoOutreach({ smartvideo_go: true, smartvideo_viral: true, founders: true }, 'active')).toBe(false)
    expect(hasVideoOutreach({} as any, 'active')).toBe(false)
  })

  it.each(['preview', 'pending', 'expired', 'revoked', 'inactive'])('a %s purchase does not unlock it', (status) => {
    expect(hasVideoOutreach({ smartvideo_go: true, video_outreach: true }, status)).toBe(false)
  })
})

describe('API gate for the video_outreach entitlement', () => {
  it('401 when signed out', async () => {
    auth.mockResolvedValue({ userId: null })
    expect(await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)).toEqual({ allowed: false, status: 401 })
  })

  it('403 for a signed-in user without the purchase (even though they have base access)', async () => {
    auth.mockResolvedValue({ userId: 'user_1' })
    resolveSmartVideoAccessForUser.mockResolvedValue(access())
    expect(await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)).toEqual({ allowed: false, status: 403, entitlement: 'video_outreach' })
  })

  it('403 for a GO-Viral buyer: it is a separate product', async () => {
    auth.mockResolvedValue({ userId: 'user_1' })
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ hasSmartVideoViral: true, entitlements: { go_viral_ai: true } }))
    expect((await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)).allowed).toBe(false)
  })

  it('allowed for a buyer and for the super user', async () => {
    auth.mockResolvedValue({ userId: 'user_1' })
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ hasVideoOutreach: true }))
    expect(await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)).toEqual({ allowed: true })
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ isSuperUser: true }))
    expect(await requireApiEntitlement(ENTITLEMENTS.VIDEO_OUTREACH)).toEqual({ allowed: true })
  })
})

describe('Stripe grants it through the existing webhook', () => {
  it('a price mapped to video_outreach in STRIPE_PRODUCT_MAP resolves to the entitlement', () => {
    process.env.STRIPE_PRODUCT_MAP = JSON.stringify({ price_outreach: 'video_outreach', price_go: 'smartvideo_go' })
    expect(getStripeProductMap().price_outreach).toBe('video_outreach')
    const session: any = { line_items: { data: [{ price: { id: 'price_outreach' } }] } }
    expect(resolveEntitlementFromSession(session)).toBe('video_outreach')
  })

  it('checkout metadata naming video_outreach is accepted (and unknown keys are still refused)', () => {
    expect(resolveEntitlementFromMetadata({ metadata: { entitlement: 'video_outreach' } } as any)).toBe('video_outreach')
    expect(resolveEntitlementFromMetadata({ metadata: { entitlement: 'not_a_real_key' } } as any)).toBe('')
  })
})
