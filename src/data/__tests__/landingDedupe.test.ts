import { describe, expect, it } from 'vitest';
import { clipKey, dedupeAcrossSections } from '../landingBranding';

const clip = (videoSrc: string) => ({ videoSrc });

describe('dedupeAcrossSections', () => {
  it('keeps a clip only in the first section that shows it', () => {
    const [a, b] = dedupeAcrossSections([[clip('x'), clip('y')], [clip('y'), clip('z')]]);
    expect(a.map((c) => c.videoSrc)).toEqual(['x', 'y']);
    expect(b.map((c) => c.videoSrc)).toEqual(['z']);
  });

  it('drops clips already shown above the sections', () => {
    const [a] = dedupeAcrossSections([[clip('x'), clip('y')]], [clip('x')]);
    expect(a.map((c) => c.videoSrc)).toEqual(['y']);
  });

  it('treats visually identical copies (different files) as one clip', () => {
    const local = '/media/seedance-1/videos/perfume-mg-animation-style.mp4';
    const cdnCopy =
      'https://cdn.seedance2prompt.com/outputs/imported/seedance-v2/creative-ad-generation-prompt-for-luxury-perfume-products.mp4';
    expect(clipKey(clip(cdnCopy))).toBe(local);
    const [a, b] = dedupeAcrossSections([[clip(local)], [clip(cdnCopy), clip('other')]]);
    expect(a).toHaveLength(1);
    expect(b.map((c) => c.videoSrc)).toEqual(['other']);
  });
});
