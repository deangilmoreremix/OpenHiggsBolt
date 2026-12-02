import { describe, it, expect } from 'vitest';
import { getDemosForNiche, NICHE_IDS } from '../nicheDemos';
import { MINIMAX_H3_DEMOS } from '../minimaxH3Demos';
import { SEEDANCE_25_DEMOS } from '../seedance25Demos';
import { SEEDANCE_1_DEMOS } from '../seedance1Demos';
import { PROMPTFEED_DEMOS } from '../promptFeedDemos';

// The four clips in the "UGC at scale" row (components/landing/UGCDemoShowcase.tsx).
const UGC_ROW_SLUGS = [
  'ramen-bowl-ugc-taste-test',
  'gourmet-burger-ugc-taste-test',
  'blackberry-vanilla-soda-ugc-vlog',
  'morning-lip-oil-ugc-testimonial',
];

const normalize = (text: string) => text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim().slice(0, 120);

describe('UGC gallery', () => {
  const ugc = getDemosForNiche('ugc');

  it('has 30 demos, like the other industry sections', () => {
    expect(NICHE_IDS).toContain('ugc');
    expect(ugc).toHaveLength(30);
  });

  it('never repeats a clip inside itself', () => {
    expect(new Set(ugc.map((d) => d.slug)).size).toBe(ugc.length);
    expect(new Set(ugc.map((d) => d.videoSrc)).size).toBe(ugc.length);
    expect(new Set(ugc.map((d) => normalize(d.prompt))).size).toBe(ugc.length);
  });

  it('shares no clip with any other industry section', () => {
    const mine = new Set(ugc.map((d) => d.videoSrc));
    for (const id of NICHE_IDS.filter((n) => n !== 'ugc')) {
      for (const d of getDemosForNiche(id)) expect(mine.has(d.videoSrc), `${id}: ${d.slug}`).toBe(false);
    }
  });

  it('shares no clip with the UGC row or the demo galleries', () => {
    const mine = new Set(ugc.map((d) => d.videoSrc));
    const mineSlugs = new Set(ugc.map((d) => d.slug));
    for (const slug of UGC_ROW_SLUGS) expect(mineSlugs.has(slug), slug).toBe(false);
    const galleries = [...MINIMAX_H3_DEMOS, ...SEEDANCE_25_DEMOS, ...SEEDANCE_1_DEMOS, ...PROMPTFEED_DEMOS];
    for (const d of galleries) expect(mine.has(d.videoSrc), d.slug).toBe(false);
  });
});
