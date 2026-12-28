import { describe, it, expect } from 'vitest';
import { upgradePriceEntitlements } from '@/lib/upgradePriceEnv';
import { ENTITLEMENTS } from '@/access/entitlements';

describe('upgrade price -> entitlement map', () => {
  it('maps every configured upgrade price to the entitlement it grants', () => {
    const map = upgradePriceEntitlements({
      STRIPE_PRICE_GO_VIRAL: 'price_go',
      STRIPE_PRICE_SMART_WARMUP_YEARLY: 'price_w_y',
      STRIPE_PRICE_SMART_WARMUP_MONTHLY: 'price_w_m',
      STRIPE_PRICE_VIDEO_OUTREACH_YEARLY: 'price_v_y',
      STRIPE_PRICE_VIDEO_OUTREACH_MONTHLY: ' price_v_m ',
      STRIPE_PRICE_SMART_AGENT_SDR_YEARLY: 'price_s_y',
      STRIPE_PRICE_SMART_AGENT_SDR_MONTHLY: 'price_s_m',
    });
    expect(map).toEqual({
      price_go: ENTITLEMENTS.GO_VIRAL_AI,
      price_w_y: ENTITLEMENTS.SMART_WARMUP,
      price_w_m: ENTITLEMENTS.SMART_WARMUP,
      price_v_y: ENTITLEMENTS.VIDEO_OUTREACH,
      price_v_m: ENTITLEMENTS.VIDEO_OUTREACH,
      price_s_y: ENTITLEMENTS.SMART_AGENT_SDR,
      price_s_m: ENTITLEMENTS.SMART_AGENT_SDR,
    });
  });
  it('skips prices that are not set', () => {
    expect(upgradePriceEntitlements({ STRIPE_PRICE_GO_VIRAL: '' })).toEqual({});
  });
});
