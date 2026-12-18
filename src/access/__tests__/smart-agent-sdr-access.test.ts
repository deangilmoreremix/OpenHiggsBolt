/**
 * SmartAgentSDR is sold as its own Stripe product. Only a `smart_agent_sdr` entitlement with a qualifying status unlocks it: base SmartVideo
 * GO access (free for everyone), GO-Viral, Video Outreach, reseller and founders purchases do not.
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

import { ENTITLEMENTS, hasSmartAgentSdr, hasSmartVideoGo } from '../entitlements'
import { requireApiEntitlement } from '../apiRequireEntitlement'
import { resolveEntitlementFromMetadata, resolveEntitlementFromSession } from '@/app/api/webhooks/stripe/route'

const access = (over: Record<string, unknown> = {}) => ({
  clerkUserId: 'user_1', email: 'a@example.com', entitlements: {}, status: 'inactive', source: 'stripe',
  hasSmartVideoGo: true, hasSmartVideoViral: false, hasVideoOutreach: false, hasSmartAgentSdr: false, isSuperUser: false, ...over,
})
beforeEach(() => { auth.mockReset(); resolveSmartVideoAccessForUser.mockReset(); delete process.env.STRIPE_PRODUCT_MAP; delete process.env.NEXT_PUBLIC_STRIPE_PRODUCT_MAP })

describe('hasSmartAgentSdr', () => {
  it('is granted by a smart_agent_sdr purchase with a qualifying status', () => {
    expect(hasSmartAgentSdr({ smartvideo_go: true, smart_agent_sdr: true }, 'active')).toBe(true)
    expect(hasSmartAgentSdr({ smartvideo_go: true, smart_agent_sdr: true }, 'lifetime')).toBe(true)
  })
  it('is not granted without the purchase, whatever else the user owns', () => {
    expect(hasSmartVideoGo({ smartvideo_go: true }, 'active')).toBe(true)
    expect(hasSmartAgentSdr({ smartvideo_go: true }, 'active')).toBe(false)
    expect(hasSmartAgentSdr({ smartvideo_go: true, video_outreach: true, go_viral_ai: true, founders: true }, 'active')).toBe(false)
    expect(hasSmartAgentSdr({} as any, 'active')).toBe(false)
  })
  it.each(['preview', 'pending', 'expired', 'revoked', 'inactive'])('a %s purchase does not unlock it', (status) => {
    expect(hasSmartAgentSdr({ smartvideo_go: true, smart_agent_sdr: true }, status)).toBe(false)
  })
})

describe('API gate for the smart_agent_sdr entitlement', () => {
  it('401 when signed out; 403 without the purchase; allowed with it; allowed for the super user', async () => {
    auth.mockResolvedValue({ userId: null })
    expect(await requireApiEntitlement(ENTITLEMENTS.SMART_AGENT_SDR)).toEqual({ allowed: false, status: 401 })
    auth.mockResolvedValue({ userId: 'user_1' })
    resolveSmartVideoAccessForUser.mockResolvedValue(access())
    expect(await requireApiEntitlement(ENTITLEMENTS.SMART_AGENT_SDR)).toEqual({ allowed: false, status: 403, entitlement: 'smart_agent_sdr' })
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ hasSmartAgentSdr: true }))
    expect(await requireApiEntitlement(ENTITLEMENTS.SMART_AGENT_SDR)).toEqual({ allowed: true })
    resolveSmartVideoAccessForUser.mockResolvedValue(access({ isSuperUser: true }))
    expect(await requireApiEntitlement(ENTITLEMENTS.SMART_AGENT_SDR)).toEqual({ allowed: true })
  })
})

describe('selling it through Stripe', () => {
  it('a price mapped to smart_agent_sdr records that entitlement', () => {
    process.env.STRIPE_PRODUCT_MAP = JSON.stringify({ price_sdr: 'smart_agent_sdr' })
    expect(resolveEntitlementFromSession({ line_items: { data: [{ price: { id: 'price_sdr' } }] } } as any)).toBe('smart_agent_sdr')
  })
  it('checkout metadata can name it, and unknown keys are still refused', () => {
    expect(resolveEntitlementFromMetadata({ metadata: { entitlement: 'smart_agent_sdr' } } as any)).toBe('smart_agent_sdr')
    expect(resolveEntitlementFromMetadata({ metadata: { entitlement: 'smart_agent_sdr_free' } } as any)).toBe('')
  })
})
