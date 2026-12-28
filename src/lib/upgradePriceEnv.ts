import { ENTITLEMENTS } from '@/access/entitlements';

/**
 * The separately sold upgrades: product id -> the entitlement it grants and the env var that holds the Stripe price id
 * for each billing option. Used by checkout (to pick the price) and by the webhook (to map a paid price to access).
 */
export const UPGRADE_PRICE_ENV: Record<string, { entitlement: string; prices: Record<string, string> }> = {
  'go-viral': { entitlement: ENTITLEMENTS.GO_VIRAL_AI, prices: { once: 'STRIPE_PRICE_GO_VIRAL' } },
  'smart-warmup': {
    entitlement: ENTITLEMENTS.SMART_WARMUP,
    prices: { yearly: 'STRIPE_PRICE_SMART_WARMUP_YEARLY', monthly: 'STRIPE_PRICE_SMART_WARMUP_MONTHLY' },
  },
  'video-outreach': {
    entitlement: ENTITLEMENTS.VIDEO_OUTREACH,
    prices: { yearly: 'STRIPE_PRICE_VIDEO_OUTREACH_YEARLY', monthly: 'STRIPE_PRICE_VIDEO_OUTREACH_MONTHLY' },
  },
  'smart-agent-sdr': {
    entitlement: ENTITLEMENTS.SMART_AGENT_SDR,
    prices: { yearly: 'STRIPE_PRICE_SMART_AGENT_SDR_YEARLY', monthly: 'STRIPE_PRICE_SMART_AGENT_SDR_MONTHLY' },
  },
};

/** price id -> entitlement for every upgrade price that is configured in the environment. */
export function upgradePriceEntitlements(env: Record<string, string | undefined> = process.env): Record<string, string> {
  const out: Record<string, string> = {};
  for (const { entitlement, prices } of Object.values(UPGRADE_PRICE_ENV)) {
    for (const envKey of Object.values(prices)) {
      const id = (env[envKey] || '').trim();
      if (id) out[id] = entitlement;
    }
  }
  return out;
}
