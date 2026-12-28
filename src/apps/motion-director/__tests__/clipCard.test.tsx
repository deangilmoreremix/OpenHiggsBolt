import { describe, expect, it } from 'vitest';
import { clipCaptionPx, loopEnvelope, loopLayers } from '../cards/clip-card';
import { CARDS } from '../cards/registry';
import { footageCamera, isFootage } from '../lib/footage';

describe('clip card (upstream ClipCard)', () => {
  it('loops a clip shorter than its shot, and the layers add up to 1 through each crossfade', () => {
    const layers = loopLayers(150, 60, 0, 8)!;
    expect(layers.length).toBeGreaterThan(1);
    const step = layers[0].step;
    expect(step).toBe(52);
    for (let g = 0; g < 150; g++) {
      const total = layers.reduce((sum, l) => sum + (g >= l.from && g < l.from + l.step + l.fadeOut ? loopEnvelope(g - l.from, l) : 0), 0);
      expect(total).toBeCloseTo(1, 6);
    }
  });

  it('plays once when a trim reaches the clip length, or when the clip is too short to cross-fade', () => {
    expect(loopLayers(150, 60, 60)).toBeNull();
    expect(loopLayers(150, 60, 50)).toBeNull();
    expect(loopLayers(150, 8)).toBeNull();
    expect(loopLayers(150, undefined)).toBeNull();
  });

  it('counts its layers from the shot, not the film', () => {
    expect(loopLayers(75, 60)!.length).toBe(2);
    expect(loopLayers(900, 60)!.length).toBe(18);
  });

  it('keeps captions at least 32 px (Q11)', () => {
    expect(clipCaptionPx(17)).toBe(32);
    expect(clipCaptionPx(undefined)).toBeGreaterThanOrEqual(32);
    expect(clipCaptionPx(40)).toBe(40);
  });

  it('is registered as footage, with two camera moves taken in turn', () => {
    expect(CARDS['clip-card']?.kind).toBe('video');
    expect(isFootage('clip-card') && isFootage('video-clip') && !isFootage('image-clip')).toBe(true);
    expect([0, 1, 2].map(footageCamera)).toEqual(['spotlight', 'orbit', 'spotlight']);
  });
});
