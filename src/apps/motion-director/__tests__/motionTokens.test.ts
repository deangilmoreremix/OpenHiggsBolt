// @vitest-environment jsdom
import { describe, expect, it } from 'vitest';
import { Easing, interpolate } from 'remotion';
import { motionTokens, popWith, riseWith } from '../cards/motionTokens';
import { seamLook } from '../lib/seams';
import { planToProject } from '../lib/buildFilm';
import type { DirectorPlan } from '../lib/directorPlan';

const original = (frame: number, from: number, to: number) =>
  interpolate(frame, [from, to], [0, 1], { extrapolateLeft: 'clamp', extrapolateRight: 'clamp', easing: Easing.bezier(0.2, 0.75, 0.3, 1) });

describe('motion tokens (upstream 1.3: the voice governs the scenes the product draws)', () => {
  it('no voice gives the tuned originals exactly', () => {
    const rise = riseWith(motionTokens());
    const pop = popWith(motionTokens(null));
    for (const f of [0, 3, 6, 10, 15, 20, 24, 30]) expect(rise(f, 6, 24)).toBeCloseTo(original(f, 6, 24), 10);
    for (const t of [0, 0.3, 0.5, 1]) expect(pop(t)).toBe(t);
    expect(motionTokens('nonsense')).toBe(motionTokens());
  });

  it('a calm voice enters slower than a bold one, and a bold one pops past its size', () => {
    const calm = riseWith(motionTokens('premium'));
    const bold = riseWith(motionTokens('bold'));
    expect(bold(12, 6, 24)).toBeGreaterThan(calm(12, 6, 24));
    expect(bold(16, 6, 24)).toBeCloseTo(1, 1);
    expect(calm(16, 6, 24)).toBeLessThan(0.9);
    expect(popWith(motionTokens('bold'))(0.5)).toBeGreaterThan(0.5);
    expect(popWith(motionTokens('trust'))(0.5)).toBe(0.5);
  });

  it('the generic seams follow the voice; the card-specified ones do not', () => {
    const plain = seamLook('wipe', 0.3);
    expect(seamLook('wipe', 0.3, { ease: motionTokens().seamEase })).toEqual(plain);
    expect(seamLook('wipe', 0.3, { ease: motionTokens('bold').seamEase })).not.toEqual(plain);
    expect(seamLook('whip', 0.3, { ease: motionTokens('bold').seamEase })).toEqual(seamLook('whip', 0.3));
  });

  it('the film builder puts the voice on brand scenes, title cards and seams, and nowhere without one', () => {
    const scene = (recipeId: string, kind: 'shot' | 'title' = 'shot', transition: 'cut' | 'wipe' = 'wipe') => ({ kind, recipeId, durationSec: 4, headline: 'Line', caption: '', transition });
    const plan: DirectorPlan = { title: 't', summary: '', palette: { background: '#101018', text: '#fff', accent: '#8b6bff' }, scenes: [scene('brand/url-scan'), scene('brand/hub'), scene('', 'title', 'cut'), scene('brand/logo-reveal', 'shot', 'cut')] };
    const capture = { screens: ['https://img/page.jpg'], crops: [], title: 'Acme', address: 'acme.com' };
    const clips = (motion?: 'bold') => planToProject(plan, { aspectRatio: '16:9', capture, ...(motion ? { motion } : {}) }).tracks.flatMap((t) => t.clips);
    const voiced = clips('bold').filter((c) => /^brand-|inkpress-title-card|connected-seam/.test(c.cardId));
    expect(voiced.map((c) => c.cardId)).toEqual(expect.arrayContaining(['brand-url-scan', 'brand-hub', 'inkpress-title-card', 'connected-seam']));
    for (const c of voiced) expect(c.props.motion, c.cardId).toBe('bold');
    for (const c of clips()) expect(c.props.motion, c.cardId).toBeUndefined();
  });
});
