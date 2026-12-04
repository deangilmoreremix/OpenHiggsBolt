/** Cyber Week offer: prices -> status, and the checkout route's handling of `offer`. */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { offerFromPrices, offerFromLinks, timeLeft, CYBER_BUNDLE_ENTITLEMENT, CYBER_PAYMENT_LINKS } from '@/lib/cyberWeek';

const mockStripe = vi.hoisted(() => ({ createSession: vi.fn(), retrievePrice: vi.fn(), listSessions: vi.fn() }));

vi.mock('stripe', () => ({
  default: class Stripe {
    constructor(_key?: string, _opts?: unknown) {}
    checkout = { sessions: { create: mockStripe.createSession, list: mockStripe.listSessions } };
    prices = { retrieve: mockStripe.retrievePrice };
  },
}));

describe('offerFromLinks (Stripe API unreachable)', () => {
  const now = Date.parse('2026-12-04T12:00:00Z');
  it('is on with the Payment Links only while the owner end time is in the future, and claims no spot count', () => {
    const o = offerFromLinks('2026-12-05T04:59:00Z', now);
    expect(o).toMatchObject({ active: true, yearly: true, seatsLeft: null, links: CYBER_PAYMENT_LINKS });
  });
  it('is off with no end time or a past one', () => {
    expect(offerFromLinks(null, now).active).toBe(false);
    expect(offerFromLinks('2026-12-04T11:00:00Z', now).active).toBe(false);
  });
});

describe('offerFromPrices', () => {
  it('is live while the lifetime price is active, with yearly only if its price is too', () => {
    expect(offerFromPrices({ active: true }, { active: true })).toMatchObject({ active: true, yearly: true });
    expect(offerFromPrices({ active: true }, null)).toMatchObject({ active: true, yearly: false });
  });
  it('is off when the lifetime price is archived or missing', () => {
    expect(offerFromPrices({ active: false }, { active: true }).active).toBe(false);
    expect(offerFromPrices(null, { active: true }).active).toBe(false);
  });
  it('claims scarcity only from real numbers: spots left, buyers so far, end time', () => {
    const now = Date.parse('2026-12-04T12:00:00Z');
    expect(offerFromPrices({ active: true }, null, { now })).toMatchObject({ seatsLeft: null, claimed: 0, endsAt: null });
    expect(offerFromPrices({ active: true }, null, { seatsTotal: 50, claimed: 37, now })).toMatchObject({
      active: true, seatsLeft: 13, seatsTotal: 50, claimed: 37,
    });
    expect(offerFromPrices({ active: true }, null, { seatsTotal: 50, claimed: 50, now }).active).toBe(false);
    expect(offerFromPrices({ active: true }, null, { endsAt: '2026-12-04T11:00:00Z', now }).active).toBe(false);
    expect(offerFromPrices({ active: true }, null, { endsAt: '2026-12-06T12:00:00Z', now }).endsAt).toBe('2026-12-06T12:00:00.000Z');
  });
  it('words the time left', () => {
    const now = Date.parse('2026-12-04T12:00:00Z');
    expect(timeLeft('2026-12-07T12:00:00Z', now)).toBe('3 days');
    expect(timeLeft('2026-12-04T17:30:00Z', now)).toBe('5 hours');
    expect(timeLeft('2026-12-04T12:20:00Z', now)).toBe('20 minutes');
    expect(timeLeft('2026-12-04T11:00:00Z', now)).toBeNull();
    expect(timeLeft(null, now)).toBeNull();
  });
  it('the bundle grants Pro plus both upgrades', () => {
    expect(CYBER_BUNDLE_ENTITLEMENT).toBe('smartvideo_go+go_viral_ai+video_outreach');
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
    mockStripe.retrievePrice.mockReset().mockResolvedValue({ active: true });
    mockStripe.listSessions.mockReset().mockReturnValue((async function* () {})());
    Reflect.deleteProperty(process.env, 'CYBER_WEEK_SEATS_TOTAL');
    Reflect.deleteProperty(process.env, 'CYBER_WEEK_ENDS_AT');
    process.env.STRIPE_SECRET_KEY = 'sk_test_123';
    process.env.STRIPE_PRICE_LIFETIME = 'price_regular';
    process.env.STRIPE_PRICE_CYBER_LIFETIME = 'price_cyber_life';
    process.env.STRIPE_PRICE_CYBER_YEARLY = 'price_cyber_year';
    process.env.NEXT_PUBLIC_APP_URL = 'https://go.smartvid.app';
    delete process.env.NEXT_PUBLIC_STRIPE_PRODUCT_MAP;
    delete process.env.STRIPE_PRODUCT_MAP;
  });

  it('sells the one-time offer as a payment on the cyber lifetime price, with the bundle', async () => {
    const res = await post({ plan: 'pro_lifetime', offer: 'cyber-week', billing: 'lifetime' });
    expect(res.status).toBe(200);
    const p = mockStripe.createSession.mock.calls[0][0];
    expect(p.mode).toBe('payment');
    expect(p.line_items).toEqual([{ price: 'price_cyber_life', quantity: 1 }]);
    expect(p.metadata.entitlement).toBe('smartvideo_go+go_viral_ai+video_outreach');
    expect(p.metadata.offer).toBe('cyber-week');
  });

  it('sells the yearly offer as a subscription', async () => {
    const res = await post({ plan: 'pro_lifetime', offer: 'cyber-week', billing: 'yearly' });
    expect(res.status).toBe(200);
    const p = mockStripe.createSession.mock.calls[0][0];
    expect(p.mode).toBe('subscription');
    expect(p.line_items).toEqual([{ price: 'price_cyber_year', quantity: 1 }]);
    expect(p.metadata.plan).toBe('pro_yearly');
  });

  it('uses the product map when it names the cyber price', async () => {
    process.env.STRIPE_PRODUCT_MAP = '{"price_cyber_life":"smartvideo_go+video_outreach"}';
    await post({ offer: 'cyber-week', billing: 'lifetime' });
    expect(mockStripe.createSession.mock.calls[0][0].metadata.entitlement).toBe('smartvideo_go+video_outreach');
  });

  it('refuses with 409 instead of charging the regular price once the offer is gone', async () => {
    mockStripe.retrievePrice.mockResolvedValue({ active: false });
    const res = await post({ offer: 'cyber-week', billing: 'lifetime' });
    expect(res.status).toBe(409);
    expect((await res.json()).code).toBe('offer_unavailable');
    expect(mockStripe.createSession).not.toHaveBeenCalled();
  });

  it('refuses once every spot is taken, counting only paid Cyber Week sessions', async () => {
    process.env.CYBER_WEEK_SEATS_TOTAL = '2';
    mockStripe.listSessions.mockReturnValue(
      (async function* () {
        yield { metadata: { offer: 'cyber-week' }, payment_status: 'paid' };
        yield { metadata: { offer: 'cyber-week' }, payment_status: 'unpaid' }; // abandoned: not a buyer
        yield { metadata: {}, payment_status: 'paid' }; // a normal purchase
        yield { metadata: { offer: 'cyber-week' }, payment_status: 'paid' };
      })(),
    );
    const res = await post({ offer: 'cyber-week', billing: 'lifetime' });
    expect(res.status).toBe(409);
    expect(mockStripe.createSession).not.toHaveBeenCalled();
  });

  it('still sells while spots remain', async () => {
    process.env.CYBER_WEEK_SEATS_TOTAL = '3';
    mockStripe.listSessions.mockReturnValue(
      (async function* () {
        yield { metadata: { offer: 'cyber-week' }, payment_status: 'paid' };
      })(),
    );
    expect((await post({ offer: 'cyber-week', billing: 'lifetime' })).status).toBe(200);
  });

  it('refuses after the end time', async () => {
    process.env.CYBER_WEEK_ENDS_AT = '2020-01-01T00:00:00Z';
    expect((await post({ offer: 'cyber-week', billing: 'lifetime' })).status).toBe(409);
  });

  it('refuses when the price is not configured', async () => {
    delete process.env.STRIPE_PRICE_CYBER_YEARLY;
    const res = await post({ offer: 'cyber-week', billing: 'yearly' });
    expect(res.status).toBe(409);
  });

  it('leaves a normal checkout untouched', async () => {
    const res = await post({ plan: 'pro_lifetime' });
    expect(res.status).toBe(200);
    const p = mockStripe.createSession.mock.calls[0][0];
    expect(p.mode).toBe('payment');
    expect(p.line_items).toEqual([{ price: 'price_regular', quantity: 1 }]);
    expect(p.allow_promotion_codes).toBe(true);
    expect(mockStripe.retrievePrice).not.toHaveBeenCalled();
  });
});
