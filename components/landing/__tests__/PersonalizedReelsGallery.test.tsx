// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

// LazyVideo reads matchMedia (reduced motion); jsdom has none.
vi.hoisted(() => {
  window.matchMedia = ((query: string) => ({
    matches: false,
    media: query,
    onchange: null,
    addEventListener: () => {},
    removeEventListener: () => {},
    addListener: () => {},
    removeListener: () => {},
    dispatchEvent: () => false,
  })) as unknown as typeof window.matchMedia;
});

import PersonalizedReelsGallery, {
  PERSONALIZED_NICHES,
  reelsForNiche,
} from '../PersonalizedReelsGallery';
import reels from '@/data/personalizedReels.json';
import { NICHE_CONTENT } from '@/data/nicheContent';

const cards = (container: HTMLElement) => container.querySelectorAll('article');

describe('personalized reels data', () => {
  it('gives every reel an industry that exists on the page', () => {
    const ids = new Set(NICHE_CONTENT.map((n) => n.id));
    reels.forEach((r) => expect(ids.has(r.niche), r.id).toBe(true));
    expect(PERSONALIZED_NICHES.reduce((sum, n) => sum + reelsForNiche(n.id).length, 0)).toBe(reels.length);
  });
});

describe('PersonalizedReelsGallery', () => {
  afterEach(cleanup);

  it('shows the first nine reels, then all of them on request', () => {
    const { container } = render(<PersonalizedReelsGallery />);
    expect(cards(container)).toHaveLength(9);
    fireEvent.click(screen.getByRole('button', { name: `Show all ${reels.length} personalized videos` }));
    expect(cards(container)).toHaveLength(reels.length);
  });

  it('filters by industry chip and back to all', () => {
    const { container } = render(<PersonalizedReelsGallery />);
    const niche = PERSONALIZED_NICHES[0];
    const chip = screen.getByRole('button', { name: new RegExp(`^${niche.label}`) });
    fireEvent.click(chip);
    expect(chip.getAttribute('aria-pressed')).toBe('true');
    expect(cards(container)).toHaveLength(reelsForNiche(niche.id).length);
    expect(screen.queryByRole('button', { name: /^Show all/ })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe(`${reelsForNiche(niche.id).length} ${niche.label} videos shown`);
    fireEvent.click(screen.getByRole('button', { name: /^All/ }));
    expect(cards(container)).toHaveLength(9);
  });

  it('goes back to nine cards and Show all after Show all, an industry, then All', () => {
    const { container } = render(<PersonalizedReelsGallery />);
    fireEvent.click(screen.getByRole('button', { name: /^Show all/ }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${PERSONALIZED_NICHES[0].label}`) }));
    fireEvent.click(screen.getByRole('button', { name: /^All/ }));
    expect(cards(container)).toHaveLength(9);
    expect(screen.getByRole('button', { name: /^Show all/ })).toBeTruthy();
  });
});
