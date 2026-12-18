// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';

vi.mock('../LazyVideo', () => ({
  default: ({ src, poster, label }: { src: string; poster: string; label: string }) => (
    <div data-testid="clip" data-src={src} data-poster={poster} aria-label={label} />
  ),
}));

import PersonalizedReelsGallery from '../PersonalizedReelsGallery';
import reels from '@/data/personalizedReels.json';

afterEach(cleanup);

const srcs = () => screen.getAllByTestId('clip').map((c) => c.getAttribute('data-src'));
const industry = reels.filter((r) => (r as { niche?: string | null }).niche);
const business = reels.filter((r) => !(r as { niche?: string | null }).niche);

describe('PersonalizedReelsGallery', () => {
  it('starts on the sample businesses, nine at a time, then shows them all', () => {
    render(<PersonalizedReelsGallery />);
    expect(srcs()).toHaveLength(9);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Show all ${business.length}`) }));
    expect(srcs()).toHaveLength(business.length);
  });

  it('puts the feature chips in a closed dropdown on every card', () => {
    const { container } = render(<PersonalizedReelsGallery />);
    const dropdowns = [...container.querySelectorAll('details[data-reel-features]')] as HTMLDetailsElement[];
    expect(dropdowns).toHaveLength(9);
    for (const d of dropdowns) {
      expect(d.open).toBe(false);
      const count = d.querySelectorAll('ul li').length;
      expect(count).toBeGreaterThan(0);
      expect(d.querySelector('summary')?.textContent).toContain(`${count} features`);
    }
  });

  it('switches every card to the chosen shape', () => {
    render(<PersonalizedReelsGallery />);
    fireEvent.click(screen.getByRole('button', { name: /9:16/ }));
    for (const s of srcs()) expect(s).toMatch(/^\/landing\/personalized\/9x16\/[a-z0-9-]+\.mp4$/);
    fireEvent.click(screen.getByRole('button', { name: /16:9/ }));
    for (const s of srcs()) expect(s).toMatch(/^\/landing\/personalized\/[a-z0-9-]+\.mp4$/);
  });

  it('shows the industry examples on their own tab, without shape chips they do not have', () => {
    render(<PersonalizedReelsGallery />);
    fireEvent.click(screen.getByRole('button', { name: 'By industry' }));
    expect(srcs().length).toBeGreaterThan(0);
    expect(srcs().length).toBeLessThanOrEqual(industry.length);
    // industry examples are 16:9 only, so there is no shape to choose
    expect(screen.queryByRole('button', { name: /9:16/ })).toBeNull();
    expect(screen.getByText('Beauty')).toBeTruthy();
  });

  it('has a video and poster on disk for every shape each reel lists', () => {
    const missing: string[] = [];
    for (const r of reels as { id: string; shapes?: string[]; video: string; poster: string }[]) {
      for (const sh of r.shapes ?? ['16x9']) {
        const base = sh === '16x9' ? `/landing/personalized/${r.id}` : `/landing/personalized/${sh}/${r.id}`;
        for (const ext of ['mp4', 'jpg']) if (!existsSync(join(process.cwd(), 'public', `${base}.${ext}`))) missing.push(`${base}.${ext}`);
      }
    }
    expect(missing).toEqual([]);
  });
});
