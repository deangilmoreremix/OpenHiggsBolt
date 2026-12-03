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
  /** True while the Cyber Week prices are live. */
  active: boolean;
  /** Whether the yearly plan can be bought (its price is set up and active). */
  yearly: boolean;
};

export const INACTIVE_OFFER: CyberWeekStatus = { active: false, yearly: false };

type PriceLike = { active?: boolean | null } | null | undefined;

/** Turns the two Stripe prices into the status the page shows. */
export function offerFromPrices(lifetime: PriceLike, yearly: PriceLike): CyberWeekStatus {
  if (!lifetime?.active) return INACTIVE_OFFER;
  return { active: true, yearly: Boolean(yearly?.active) };
}

export function formatPrice(n: number): string {
  return Number.isInteger(n) ? `$${n.toLocaleString('en-US')}` : `$${n.toFixed(2)}`;
}

/** Total of the upgrades at their stand-alone price. */
export const UPGRADES_TOTAL_VALUE = CYBER_UPGRADES.length * CYBER_WEEK.upgradeValue;
