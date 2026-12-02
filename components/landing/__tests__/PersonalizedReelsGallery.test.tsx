// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import React from 'react';

// The smooth-scroll module (via fx/gsap) reads matchMedia when it loads; jsdom has none.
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
  showPersonalizedNiche,
} from '../PersonalizedReelsGallery';
import PersonalizedForNiche from '../PersonalizedForNiche';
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
    fireEvent.click(screen.getByRole('button', { name: /^All/ }));
    expect(cards(container)).toHaveLength(9);
  });

  it('opens filtered when an industry section asks for it', () => {
    const { container } = render(<PersonalizedReelsGallery />);
    const niche = PERSONALIZED_NICHES[1];
    act(() => showPersonalizedNiche(niche.id));
    expect(cards(container)).toHaveLength(reelsForNiche(niche.id).length);
  });
});

describe('PersonalizedForNiche', () => {
  afterEach(cleanup);

  it('shows up to three of the industry reels with a link to the rest', () => {
    const niche = PERSONALIZED_NICHES.find((n) => reelsForNiche(n.id).length > 3)!;
    const { container } = render(<PersonalizedForNiche nicheId={niche.id} label={niche.label} />);
    expect(cards(container)).toHaveLength(3);
    expect(screen.getByRole('button', { name: new RegExp(`See all ${reelsForNiche(niche.id).length}`) })).toBeTruthy();
  });

  it('renders nothing for an industry without reels', () => {
    const empty = NICHE_CONTENT.find((n) => reelsForNiche(n.id).length === 0)!;
    const { container } = render(<PersonalizedForNiche nicheId={empty.id} label={empty.label} />);
    expect(container.innerHTML).toBe('');
  });
});
