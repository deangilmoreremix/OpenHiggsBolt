// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import React, { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { Thumbnail } from '@remotion/player';

const seen: Array<Record<string, unknown>> = [];
vi.mock('@remotion/media', () => ({
  Video: (p: Record<string, unknown>) => { seen.push(p); return null; },
  Audio: () => null,
}));

const { CARDS } = await import('../cards/registry');
const { LIBRARY_EXTRAS } = await import('../lib/libraryExtras');
const { MOTION_TEMPLATES, motionCardId } = await import('@/data/motionRecipeCatalog');

describe("upstream's ClipCard demo (clipcard-looping)", () => {
  it('is a library card, kept out of the director catalogue', () => {
    const demo = LIBRARY_EXTRAS.find((r) => r.componentName === 'ClipCardLooping')!;
    expect(CARDS[motionCardId(demo)]).toBeTruthy();
    expect(MOTION_TEMPLATES.some((t) => t.componentName === 'ClipCardLooping')).toBe(false);
  });

  it('ships its own small sample clip', () => {
    const file = path.resolve('public/motion-studio/clips/clipcard-demo.mp4');
    expect(fs.existsSync(file)).toBe(true);
    expect(fs.statSync(file).size).toBeLessThan(200_000);
  });

  it('plays the three loop cases with their own steps (loop − trim − crossfade)', async () => {
    seen.length = 0;
    const el = document.createElement('div');
    document.body.appendChild(el);
    const root = createRoot(el);
    await act(async () => {
      root.render(<Thumbnail component={CARDS['demo:ClipCardLooping'].component} compositionWidth={1920} compositionHeight={1080} frameToDisplay={40} durationInFrames={120} fps={30} inputProps={{}} />);
    });
    root.unmount();
    expect(seen.every((p) => String(p.src).endsWith('motion-studio/clips/clipcard-demo.mp4'))).toBe(true);
    // Frame 40: case 1 (step 60 − 10 = 50) still plays its first pass alone; case 2 (step 60 − 12 − 10 = 38) and
    // case 3 (step 45 − 8 = 37) are inside their first crossfade, two layers each, with opacities adding up to 1.
    expect(seen.length).toBe(5);
    expect(seen.filter((p) => p.muted === false).length).toBe(1);
    expect(seen.filter((p) => p.trimBefore === 12).reduce((a, p) => a + Number((p.style as { opacity?: number }).opacity), 0)).toBeCloseTo(1, 6);
  });
});
