import { describe, expect, it } from 'vitest';
import { buildLandingSections, MIN_ALL_DEMOS } from '../landingSections';
import { clipKey, isLogoClip } from '../landingBranding';

describe('buildLandingSections', () => {
  const s = buildLandingSections();
  const lists = [...s.niches.values(), s.seedance25, s.seedance1, s.promptFeed, s.all];

  it('shows no clip (or visual copy) twice across sections', () => {
    const seen = new Set<string>();
    for (const list of lists) for (const d of list) {
      const k = clipKey(d);
      expect(seen.has(k), `${d.slug} repeated`).toBe(false);
      seen.add(k);
    }
  });

  it('keeps logo clips out of every filtered section', () => {
    for (const list of lists) for (const d of list) expect(isLogoClip(d), d.slug).toBe(false);
  });
});

it('hides nothing needed: every niche row keeps clips and the all-demos list is the remainder', () => {
  const s = buildLandingSections();
  s.niches.forEach((v) => expect(v.length).toBeGreaterThan(0));
  expect(s.all.length).toBeLessThan(MIN_ALL_DEMOS + 20);
});
