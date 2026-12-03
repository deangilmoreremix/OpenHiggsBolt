// @vitest-environment jsdom
import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, screen, within, fireEvent } from '@testing-library/react';
import React from 'react';
import StudioDeepDivesSection from '../StudioDeepDivesSection';
import { DEEP_DIVE_FAMILIES, STUDIO_DEEP_DIVES } from '@/data/studioDeepDives';

describe('StudioDeepDivesSection', () => {
  afterEach(cleanup);

  it('has one deep dive for each of the 33 studios, numbered 1 to 33', () => {
    expect(STUDIO_DEEP_DIVES).toHaveLength(33);
    expect(STUDIO_DEEP_DIVES.map((d) => d.index).sort((a, b) => a - b)).toEqual(Array.from({ length: 33 }, (_, i) => i + 1));
    expect(new Set(STUDIO_DEEP_DIVES.map((d) => d.id)).size).toBe(33);
  });

  it('features the first deep dive and loads nothing until play', () => {
    const { container } = render(<StudioDeepDivesSection />);
    const first = STUDIO_DEEP_DIVES[0];
    expect(screen.getByRole('heading', { name: first.name, level: 3 })).toBeTruthy();
    const video = container.querySelector('video[aria-label$="deep dive video"]')!;
    expect(video.getAttribute('preload')).toBe('none');
    expect(video.getAttribute('poster')).toBe(first.posterSrc);
    container.querySelectorAll('img').forEach((img) => expect(img.getAttribute('loading')).toBe('lazy'));
    expect(container.querySelectorAll('ul > li')).toHaveLength(33);
  });

  it('filters by group and switches the featured video when a card is chosen', () => {
    const { container } = render(<StudioDeepDivesSection />);
    const group = DEEP_DIVE_FAMILIES[4];
    const expected = STUDIO_DEEP_DIVES.filter((d) => d.family === group);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${group}`) }));
    expect(container.querySelectorAll('ul > li')).toHaveLength(expected.length);
    const target = expected[1];
    const grid = container.querySelector('ul') as HTMLElement;
    fireEvent.click(within(grid).getByRole('button', { name: new RegExp(target.name) }));
    expect(screen.getByRole('heading', { name: target.name, level: 3 })).toBeTruthy();
  });

  it('is honest that the recordings use sample content', () => {
    render(<StudioDeepDivesSection />);
    expect(screen.getByText(/sample prompts, sample names and data/i)).toBeTruthy();
  });
});
