// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';
import InteractiveStudioSection from '../InteractiveStudioSection';
import { STUDIO_TOUR } from '@/data/studioDemos';

vi.mock('../fx/gsap', () => ({
  gsap: { matchMedia: () => ({ add: () => {}, revert: () => {} }) },
  MOTION_OK: '(min-width: 0px)',
}));

describe('InteractiveStudioSection', () => {
  afterEach(cleanup);

  it('plays the full studio tour in the player', () => {
    const { container } = render(<InteractiveStudioSection />);
    const video = container.querySelector('video')!;
    expect(video.getAttribute('poster')).toBe(STUDIO_TOUR.posterSrc);
    expect(video.getAttribute('aria-label')).toMatch(/full studio tour/i);
    expect(screen.getByText(new RegExp(`Full studio tour · ${STUDIO_TOUR.studios} studios`))).toBeTruthy();
  });

  it('starts muted and a button turns the tour narration on and off, with the AI-voice disclosure', () => {
    const { container } = render(<InteractiveStudioSection />);
    const video = container.querySelector('video') as HTMLVideoElement;
    expect(video.muted).toBe(true);
    expect(screen.getByText(/AI-generated voiceover/)).toBeTruthy();
    const btn = screen.getByRole('button', { name: 'Turn on the tour narration' });
    fireEvent.click(btn);
    expect(video.muted).toBe(false);
    expect(screen.getByRole('button', { name: 'Mute the tour narration' }).getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(screen.getByRole('button', { name: 'Mute the tour narration' }));
    expect(video.muted).toBe(true);
  });

  it('has no decorative leftovers: no Generate button and no fake cursor', () => {
    const { container } = render(<InteractiveStudioSection />);
    expect(screen.queryByText(/Generate ▸/)).toBeNull();
    expect(container.querySelector('svg path[d^="M4 3l7.5"]')).toBeNull();
  });

  it('has one chip per tour chapter, and a chip jumps the tour to that chapter', () => {
    const { container } = render(<InteractiveStudioSection />);
    const video = container.querySelector('video') as HTMLVideoElement;
    const play = vi.spyOn(video, 'play').mockResolvedValue(undefined);
    vi.spyOn(video, 'load').mockImplementation(() => {});
    Object.defineProperty(video, 'readyState', { value: 4, configurable: true });

    STUDIO_TOUR.chapters.forEach((chapter) => {
      fireEvent.click(screen.getByRole('button', { name: `Play the ${chapter.title} chapter of the tour` }));
      expect(video.currentTime).toBe(chapter.startSec);
    });
    expect(play).toHaveBeenCalledTimes(STUDIO_TOUR.chapters.length);
    expect(video.getAttribute('src')).toBe(STUDIO_TOUR.videoSrc);
  });
});
