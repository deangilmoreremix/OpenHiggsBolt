// @vitest-environment jsdom
import React, { act } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { createRoot } from 'react-dom/client';
import { Thumbnail } from '@remotion/player';

// @remotion/media draws the video on a canvas: only its own objectFit prop crops it (a style objectFit is ignored).
const seen: Array<Record<string, unknown>> = [];
vi.mock('@remotion/media', () => ({
  Video: (p: Record<string, unknown>) => { seen.push(p); return null; },
  Audio: () => null,
}));

const { clipCardCard } = await import('../cards/clip-card');
const { videoClipCard } = await import('../cards/media-cards');

const render = async (component: React.ComponentType<Record<string, unknown>>, props: Record<string, unknown>, frame = 30) => {
  seen.length = 0;
  const el = document.createElement('div');
  document.body.appendChild(el);
  const root = createRoot(el);
  await act(async () => {
    root.render(<Thumbnail component={component} compositionWidth={1920} compositionHeight={1080} frameToDisplay={frame} durationInFrames={90} fps={30} inputProps={props} />);
  });
  root.unmount();
  return [...seen];
};

describe('footage fills its frame', () => {
  it('the clip card crops its footage to the card, looped or not', async () => {
    const once = await render(clipCardCard.component, { file: 'https://x.test/a.mp4', caption: 'Team' });
    expect(once.length).toBeGreaterThan(0);
    expect(once.every((p) => p.objectFit === 'cover')).toBe(true);
    const looped = await render(clipCardCard.component, { file: 'https://x.test/a.mp4', loopDurationInFrames: 40 }, 36); // inside the first crossfade: two layers play
    expect(looped.length).toBeGreaterThan(1);
    expect(looped.every((p) => p.objectFit === 'cover')).toBe(true);
  });

  it('the full-frame video clip passes its fit setting to the player', async () => {
    expect((await render(videoClipCard.component, { file: 'https://x.test/a.mp4', fit: 'cover' }))[0]?.objectFit).toBe('cover');
    expect((await render(videoClipCard.component, { file: 'https://x.test/a.mp4', fit: 'contain' }))[0]?.objectFit).toBe('contain');
  });
});
