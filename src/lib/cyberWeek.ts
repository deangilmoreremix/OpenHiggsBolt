/**
 * Cyber Week offer: SmartVideo GO Pro with every upgrade included, either as a
 * one-time lifetime payment or a yearly plan. Each option is a Stripe price
 * (env STRIPE_PRICE_CYBER_LIFETIME / STRIPE_PRICE_CYBER_YEARLY); the offer is
 * live while the lifetime price is active in Stripe.
 */
export const CYBER_WEEK = {
  /** Regular Pro lifetime price in dollars (matches the Pro plan in landingData). */
  regularPrice: 299,
  lifetimePrice: 199,
  yearlyPrice: 99,
  /** What each upgrade sells for on its own, in dollars per year. */
  upgradeValue: 397,
  /** Offer id sent to checkout. */
  offerId: 'cyber-week',
} as const;

/**
 * The separately sold upgrades that come with the Cyber Week plans.
 * `entitlement` is the access key a purchase grants; the two email upgrades
 * have none yet (they are not gated in this app), so they are shown but not granted.
 */
export const CYBER_UPGRADES: readonly { id: string; name: string; blurb: string; entitlement?: string }[] = [
  {
    id: 'go_viral_ai',
    name: 'GO-Viral',
    blurb: 'The full viral prompt feed, Seedance prompts and one-click send to your studios.',
    entitlement: 'go_viral_ai',
  },
  {
    id: 'video_outreach',
    name: 'Video Outreach',
    blurb: 'Personalized prospecting videos at scale, from list to send.',
    entitlement: 'video_outreach',
  },
  {
    id: 'smart_ai_warmup',
    name: 'Smart AI Warmup',
    blurb: 'Warm up your mailboxes and run cold email campaigns that reach the inbox.',
  },
  {
    id: 'smartvidsdr',
    name: 'SmartVidSDR',
    blurb: 'Your AI sales rep: video-first outreach and follow-ups on autopilot.',
  },
];

/** Entitlements both plans grant (a Stripe product-map value joins them with +). */
export const CYBER_BUNDLE_ENTITLEMENT = [
  'smartvideo_go',
  ...CYBER_UPGRADES.flatMap((u) => (u.entitlement ? [u.entitlement] : [])),
].join('+');

export type CyberWeekStatus = {
  /** True while the Cyber Week prices are live, not sold out and not past the end time. */
  active: boolean;
  /** Whether the yearly plan can be bought (its price is set up and active). */
  yearly: boolean;
  /** Spots left, or null when no cap is set. */
  seatsLeft: number | null;
  seatsTotal: number | null;
  /** Real Cyber Week purchases so far. */
  claimed: number;
  /** ISO end time, or null when none is set. */
  endsAt: string | null;
  /** Set only while checkout runs through Stripe Payment Links (the site cannot reach the Stripe API). */
  links?: { lifetime: string; yearly: string };
};

/** Stripe Payment Links for the two plans. The lifetime link is capped at 10 purchases in Stripe. */
export const CYBER_PAYMENT_LINKS = {
  lifetime: 'https://buy.stripe.com/7sY3cubkUeaA6e1bYA5Rm1h',
  yearly: 'https://buy.stripe.com/4gM14magQ2rS1XLfaM5Rm1f',
} as const;

/**
 * Fallback when the Stripe API cannot be reached: the offer shows only while
 * the owner's end time (CYBER_WEEK_ENDS_AT) is set and still in the future, and
 * buying goes through the Payment Links. No spot count is claimed.
 */
export function offerFromLinks(endsAt: string | null | undefined, now = Date.now()): CyberWeekStatus {
  const endMs = endsAt ? Date.parse(endsAt) : NaN;
  if (Number.isNaN(endMs) || endMs <= now) return INACTIVE_OFFER;
  return {
    active: true,
    yearly: true,
    seatsLeft: null,
    seatsTotal: null,
    claimed: 0,
    endsAt: new Date(endMs).toISOString(),
    links: { ...CYBER_PAYMENT_LINKS },
  };
}

export const INACTIVE_OFFER: CyberWeekStatus = {
  active: false,
  yearly: false,
  seatsLeft: null,
  seatsTotal: null,
  claimed: 0,
  endsAt: null,
};

type PriceLike = { active?: boolean | null } | null | undefined;

/**
 * Turns the two Stripe prices, the purchases counted so far and the owner's
 * limits (a seat cap and an end time, both optional) into the status the page
 * shows. Every claim the page makes about scarcity comes from here.
 */
export function offerFromPrices(
  lifetime: PriceLike,
  yearly: PriceLike,
  limits: { seatsTotal?: number | null; claimed?: number; endsAt?: string | null; now?: number } = {},
): CyberWeekStatus {
  if (!lifetime?.active) return INACTIVE_OFFER;
  const claimed = Math.max(0, limits.claimed ?? 0);
  const seatsTotal = limits.seatsTotal && limits.seatsTotal > 0 ? limits.seatsTotal : null;
  const seatsLeft = seatsTotal === null ? null : Math.max(0, seatsTotal - claimed);
  const endMs = limits.endsAt ? Date.parse(limits.endsAt) : NaN;
  const endsAt = Number.isNaN(endMs) ? null : new Date(endMs).toISOString();
  const now = limits.now ?? Date.now();
  if (seatsLeft === 0 || (endsAt !== null && endMs <= now)) return INACTIVE_OFFER;
  return { active: true, yearly: Boolean(yearly?.active), seatsLeft, seatsTotal, claimed, endsAt };
}

/** "3 days", "5 hours" or "40 minutes" until `endsAt`, or null if it is past or unset. */
export function timeLeft(endsAt: string | null, now = Date.now()): string | null {
  if (!endsAt) return null;
  const ms = Date.parse(endsAt) - now;
  if (!(ms > 0)) return null;
  const mins = Math.floor(ms / 60000);
  const unit = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  if (mins >= 2880) return unit(Math.floor(mins / 1440), 'day');
  if (mins >= 120) return unit(Math.floor(mins / 60), 'hour');
  return unit(Math.max(1, mins), 'minute');
}

export function formatPrice(n: number): string {
  return Number.isInteger(n) ? `$${n.toLocaleString('en-US')}` : `$${n.toFixed(2)}`;
}

/**
 * Features listed in the offer: every studio (minus GO-Viral and Smart AI Warmup,
 * which are upgrades) plus the four upgrades. A test checks this against the
 * studio list, so it cannot drift.
 */
export const FEATURE_COUNT = 32;
/** What the features add up to at their stand-alone price, per year: the number struck out next to the Cyber Week price. */
export const TOTAL_VALUE = FEATURE_COUNT * CYBER_WEEK.upgradeValue;

/** Total of the upgrades at their stand-alone price. */
export const UPGRADES_TOTAL_VALUE = CYBER_UPGRADES.length * CYBER_WEEK.upgradeValue;
