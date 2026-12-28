import { describe, it, expect } from 'vitest';
import { UPGRADE_PRODUCTS, upgradeProductFor } from '../upgradePricing';

const price = (id: string, opt: string) => upgradeProductFor(id)!.options.find((o) => o.id === opt)!.price;

describe('upgrade pricing catalog', () => {
  it('has the current prices', () => {
    expect(price('go-viral', 'once')).toBe(99);
    expect(price('smart-warmup', 'yearly')).toBe(499);
    expect(price('smart-warmup', 'monthly')).toBe(129);
    expect(price('video-outreach', 'yearly')).toBe(399);
    expect(price('video-outreach', 'monthly')).toBe(99);
    expect(price('smart-agent-sdr', 'yearly')).toBe(499);
    expect(price('smart-agent-sdr', 'monthly')).toBe(199);
    expect(price('ai-apps', 'diy')).toBe(197);
    expect(price('ai-apps', 'training')).toBe(597);
  });
  it('opens from the studio demo ids', () => {
    expect(upgradeProductFor('go-ai-viral')?.id).toBe('go-viral');
    expect(upgradeProductFor('smartwarmupai')?.id).toBe('smart-warmup');
    expect(upgradeProductFor('apps')?.id).toBe('ai-apps');
    expect(upgradeProductFor('image')).toBeUndefined();
  });
  it('lists features for every product', () => {
    for (const p of UPGRADE_PRODUCTS) expect(p.features.flatMap((g) => g.items).length).toBeGreaterThan(2);
  });
});
