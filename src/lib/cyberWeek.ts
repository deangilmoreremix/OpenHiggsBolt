/**
 * Cyber Week offer: 50% off the Pro lifetime plan for a limited number of
 * buyers. The real limit lives in Stripe (the coupon's max_redemptions), so the
 * seats shown on the page are the seats Stripe will actually honour.
 */
export const CYBER_WEEK = {
  /** Regular price in dollars (matches the Pro plan in landingData). */
  regularPrice: 299,
  percentOff: 50,
  /** Sale price in dollars. */
  salePrice: 149.5,
  /** Offer id sent to checkout. */
  offerId: 'cyber-week',
} as const;

export type CyberWeekStatus = {
  /** True while the coupon is valid and has seats left. */
  active: boolean;
  seatsLeft: number;
  seatsTotal: number;
};

export const INACTIVE_OFFER: CyberWeekStatus = { active: false, seatsLeft: 0, seatsTotal: 0 };

type CouponLike = {
  valid?: boolean | null;
  max_redemptions?: number | null;
  times_redeemed?: number | null;
  percent_off?: number | null;
};

/** Turns a Stripe coupon into the status the page shows. A coupon with no cap, or the wrong discount, is not shown as an offer. */
export function offerFromCoupon(coupon: CouponLike | null | undefined): CyberWeekStatus {
  if (!coupon || !coupon.valid) return INACTIVE_OFFER;
  if (coupon.percent_off !== CYBER_WEEK.percentOff) return INACTIVE_OFFER;
  const total = coupon.max_redemptions;
  if (!total || total < 1) return INACTIVE_OFFER; // no cap = not a limited offer
  const seatsLeft = Math.max(0, total - (coupon.times_redeemed ?? 0));
  return { active: seatsLeft > 0, seatsLeft, seatsTotal: total };
}

export function formatPrice(n: number): string {
  return Number.isInteger(n) ? `$${n}` : `$${n.toFixed(2)}`;
}
