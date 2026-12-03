/** Cyber Week offer: coupon -> status, and the checkout route's handling of `offer`. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { offerFromCoupon } from '@/lib/cyberWeek';

const mockStripe = vi.hoisted(() => ({ createSession: vi.fn(), retrieveCoupon: vi.fn() }));

vi.mock('stripe', () => ({
  default: class Stripe {
    constructor(_key?: string, _opts?: unknown) {}
    checkout = { sessions: { create: mockStripe.createSession } };
    coupons = { retrieve: mockStripe.retrieveCoupon };
  },
}));

const live = { valid: true, percent_off: 50, max_redemptions: 50, times_redeemed: 12 };

describe('offerFromCoupon', () => {
  it('counts seats left from the Stripe cap', () => {
    expect(offerFromCoupon(live)).toEqual({ active: true, seatsLeft: 38, seatsTotal: 50 });
  });
  it('is inactive when sold out, invalid, uncapped or the wrong discount', () => {
    expect(offerFromCoupon({ ...live, times_redeemed: 50 }).active).toBe(false);
    expect(offerFromCoupon({ ...live, valid: false }).active).toBe(false);
    expect(offerFromCoupon({ ...live, max_redemptions: null }).active).toBe(false);
    expect(offerFromCoupon({ ...live, percent_off: 20 }).active).toBe(false);
    expect(offerFromCoupon(null).active).toBe(false);
  });
});

async function post(body: unknown) {
  vi.resetModules();
  const route = await import('@/app/api/stripe/checkout/route');
  return route.POST(
    new Request('http://localhost/api/stripe/checkout', { method: 'POST', body: JSON.stringify(body) }) as any,
  );
}

describe('checkout with the Cyber Week offer', () => {
  beforeEach(() => {
    mockStripe.createSession.mockReset().mockResolvedValue({ id: 'cs_1', url: 'https://checkout.stripe.com/x' });
    mockStripe.retrieveCoupon.mockReset().mockResolvedValue(live);
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';
    process.env.STRIPE_PRICE_LIFETIME = 'price_lifetime';
    process.env.STRIPE_CYBER_WEEK_COUPON = 'CYBERWEEK50';
    process.env.NEXT_PUBLIC_APP_URL = 'https://go.smartvid.app';
  });

  it('applies the coupon (and not promotion codes) while seats remain', async () => {
    const res = await post({ plan: 'pro_lifetime', offer: 'cyber-week' });
    expect(res.status).toBe(200);
    const params = mockStripe.createSession.mock.calls[0][0];
    expect(params.discounts).toEqual([{ coupon: 'CYBERWEEK50' }]);
    expect(params.allow_promotion_codes).toBeUndefined();
    expect(params.metadata.offer).toBe('cyber-week');
  });

  it('refuses with 409 instead of charging full price once the offer is gone', async () => {
    mockStripe.retrieveCoupon.mockResolvedValue({ ...live, times_redeemed: 50 });
    const res = await post({ plan: 'pro_lifetime', offer: 'cyber-week' });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('offer_unavailable');
    expect(mockStripe.createSession).not.toHaveBeenCalled();
  });

  it('leaves a normal checkout untouched', async () => {
    const res = await post({ plan: 'pro_lifetime' });
    expect(res.status).toBe(200);
    const params = mockStripe.createSession.mock.calls[0][0];
    expect(params.allow_promotion_codes).toBe(true);
    expect(params.discounts).toBeUndefined();
    expect(mockStripe.retrieveCoupon).not.toHaveBeenCalled();
  });
});
