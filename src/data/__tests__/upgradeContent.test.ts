import { describe, expect, it } from 'vitest';
import { UPGRADE_PRODUCTS } from '../upgradePricing';
import { UPGRADE_CONTENT, upgradeContentFor } from '../upgradeContent';

const allText = (id: string) => JSON.stringify(UPGRADE_CONTENT[id]);

describe('upgrade content', () => {
  it('has long-form content for every upgrade product', () => {
    for (const p of UPGRADE_PRODUCTS) {
      const c = upgradeContentFor(p.id);
      expect(c, p.id).toBeTruthy();
      expect(c!.intro.length, `${p.id} intro`).toBeGreaterThanOrEqual(2);
      expect(c!.forYou.length, `${p.id} forYou`).toBeGreaterThanOrEqual(4);
      expect(c!.groups.length, `${p.id} groups`).toBeGreaterThanOrEqual(3);
      expect(c!.steps.length, `${p.id} steps`).toBeGreaterThanOrEqual(3);
      expect(c!.useCases.length, `${p.id} useCases`).toBeGreaterThanOrEqual(3);
      expect(c!.faqs.length, `${p.id} faqs`).toBeGreaterThanOrEqual(6);
      expect(c!.goodToKnow.length, `${p.id} goodToKnow`).toBeGreaterThanOrEqual(3);
    }
  });

  it('explains every feature in a sentence, not a label', () => {
    for (const id of Object.keys(UPGRADE_CONTENT)) {
      for (const g of UPGRADE_CONTENT[id].groups) {
        for (const f of g.items) {
          expect(f.text.length, `${id} / ${f.name}`).toBeGreaterThan(30);
        }
      }
    }
  });

  it('covers a wide set of features for the big products', () => {
    const count = (id: string) => UPGRADE_CONTENT[id].groups.reduce((n, g) => n + g.items.length, 0);
    expect(count('video-outreach')).toBeGreaterThanOrEqual(35);
    expect(count('smart-warmup')).toBeGreaterThanOrEqual(20);
    expect(count('smart-agent-sdr')).toBeGreaterThanOrEqual(14);
    expect(count('go-viral')).toBeGreaterThanOrEqual(15);
  });

  it('keeps internal route text out of customer-facing copy', () => {
    for (const id of Object.keys(UPGRADE_CONTENT)) {
      expect(allText(id), id).not.toMatch(/#\/|localStorage|IndexedDB|HashRouter|demo mode/i);
    }
  });

  it('states the agreed prices in the copy where it mentions them', () => {
    const apps = allText('ai-apps');
    expect(apps).toContain('$197');
    expect(apps).toContain('$597');
    expect(apps).toContain('$400');
  });
});
