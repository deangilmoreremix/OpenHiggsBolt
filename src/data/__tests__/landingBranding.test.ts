import { describe, it, expect } from 'vitest';
import { isLogoClip, withoutLogoClips } from '../landingBranding';
import { SEEDANCE_25_DEMOS } from '../seedance25Demos';
import { SEEDANCE_1_DEMOS } from '../seedance1Demos';
import { PROMPTFEED_DEMOS } from '../promptFeedDemos';
import { MINIMAX_H3_DEMOS } from '../minimaxH3Demos';
import { NICHE_DEMOS } from '../nicheDemos.generated';

describe('landingBranding', () => {
  it('flags the known logo clips', () => {
    expect(isLogoClip({ slug: 'luxury-perfume-commercial', videoSrc: '' })).toBe(true);
    expect(isLogoClip({ slug: 'ramen-bowl-ugc-taste-test', videoSrc: '' })).toBe(true);
  });

  it('keeps verified no-logo clips', () => {
    expect(isLogoClip({ slug: 'golden-guardian-web-hero-loop', videoSrc: '' })).toBe(false);
    expect(isLogoClip({ slug: 'strawberry-drink-transformation-commercial', videoSrc: '' })).toBe(false);
  });

  it('filters every gallery list and leaves clean clips', () => {
    for (const list of [SEEDANCE_25_DEMOS, SEEDANCE_1_DEMOS, PROMPTFEED_DEMOS, MINIMAX_H3_DEMOS, ...Object.values(NICHE_DEMOS)]) {
      const clean = withoutLogoClips(list);
      expect(clean.every((d) => !isLogoClip(d))).toBe(true);
      expect(clean.length).toBeGreaterThan(0);
    }
  });

  it('removes the expected number of Seedance 2.5 clips', () => {
    expect(withoutLogoClips(SEEDANCE_25_DEMOS)).toHaveLength(24);
  });
});
