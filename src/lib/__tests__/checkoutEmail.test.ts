import { describe, it, expect, vi, beforeEach } from 'vitest'

const h = vi.hoisted(() => ({ user: null as unknown, create: vi.fn() }))
vi.mock('@clerk/nextjs/server', () => ({
  auth: async () => ({ userId: (h.user as { id: string } | null)?.id ?? null }),
  currentUser: async () => { if (h.user instanceof Error) throw h.user; return h.user },
}))
vi.mock('stripe', () => ({ default: class { checkout = { sessions: { create: h.create } } } }))
vi.mock('@/access/resolveAccess', () => ({ getAccountRow: async () => ({ entitlements: { apps_studio_diy: true }, status: 'active' }) }))

import { checkoutEmailParam } from '../checkoutEmail'

const user = (status: string) => ({
  id: 'user_1',
  primaryEmailAddressId: 'e2',
  emailAddresses: [
    { id: 'e1', emailAddress: 'second@example.com', verification: { status: 'verified' } },
    { id: 'e2', emailAddress: 'me@example.com', verification: { status } },
  ],
})

beforeEach(() => {
  h.user = user('verified')
  h.create.mockReset().mockResolvedValue({ id: 'cs', url: 'https://checkout.stripe.com/x' })
})

describe('the address filled in at Stripe', () => {
  it('is the verified primary address of the signed-in buyer', async () => {
    expect(await checkoutEmailParam('user_1')).toEqual({ customer_email: 'me@example.com' })
  })

  it('is left to Stripe for a guest, an unverified address, another user, or when Clerk fails', async () => {
    expect(await checkoutEmailParam(null)).toEqual({})
    expect(await checkoutEmailParam('user_2')).toEqual({})
    h.user = user('unverified')
    expect(await checkoutEmailParam('user_1')).toEqual({})
    h.user = new Error('clerk is down')
    expect(await checkoutEmailParam('user_1')).toEqual({})
  })

  it('reaches every checkout, with the buyer id', async () => {
    Object.assign(process.env, {
      STRIPE_SECRET_KEY: 'sk_test_1', STRIPE_PRICE_LIFETIME: 'p', STRIPE_PRICE_GO_VIRAL: 'p',
      RESELLER_STRIPE_PRICE_DIY: 'p', RESELLER_STRIPE_PRICE_UPGRADE: 'p',
    })
    const post = async (route: Promise<{ POST: (req: any) => Promise<Response> }>, body: object) =>
      expect((await (await route).POST(new Request('http://localhost/x', { method: 'POST', body: JSON.stringify(body) }))).status).toBe(200)
    await post(import('@/app/api/stripe/checkout/route'), {})
    await post(import('@/app/api/stripe/checkout/route'), { product: 'go-viral', billing: 'once' })
    await post(import('@/app/api/reseller/checkout/route'), { package: 'diy' })
    await post(import('@/app/api/reseller/upgrade/route'), {})
    expect(h.create).toHaveBeenCalledTimes(4)
    for (const [params] of h.create.mock.calls) {
      expect(params).toMatchObject({ customer_email: 'me@example.com', metadata: { clerk_user_id: 'user_1' } })
    }
  })

  it('is left out when Stripe rejects it, so the buyer can still pay', async () => {
    Object.assign(process.env, { STRIPE_SECRET_KEY: 'sk_test_1', STRIPE_PRICE_LIFETIME: 'p' })
    const { POST } = await import('@/app/api/stripe/checkout/route')
    const post = async () => (await POST(new Request('http://localhost/x', { method: 'POST', body: '{}' }) as any)).status
    h.create.mockRejectedValueOnce(Object.assign(new Error('Invalid email address'), { type: 'StripeInvalidRequestError', code: 'email_invalid', param: 'customer_email' }))
    expect(await post()).toBe(200)
    expect(h.create.mock.calls[1][0]).not.toHaveProperty('customer_email')
    expect(h.create.mock.calls[1][0]).toMatchObject({ metadata: { clerk_user_id: 'user_1' } })

    h.create.mockReset().mockRejectedValue(Object.assign(new Error('No such price'), { type: 'StripeInvalidRequestError', param: 'line_items' }))
    expect(await post()).toBe(500)
    expect(h.create).toHaveBeenCalledTimes(1)
  })
})
