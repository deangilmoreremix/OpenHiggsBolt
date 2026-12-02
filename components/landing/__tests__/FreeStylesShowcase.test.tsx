// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup } from '@testing-library/react';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import React from 'react';

vi.mock('../LazyVideo', () => ({
  default: ({ src, label }: { src: string; label: string }) => <div data-testid="clip" data-src={src} aria-label={label} />,
}));

import FreeStylesShowcase from '../FreeStylesShowcase';
import looks from '@/data/captionLooks.json';
import counts from '@/data/freeStyleCounts.json';

afterEach(cleanup);

describe('FreeStylesShowcase', () => {
  it('shows every count with a positive number', () => {
    render(<FreeStylesShowcase />);
    expect(counts.length).toBeGreaterThan(0);
    for (const c of counts) {
      expect(c.value).toBeGreaterThan(0);
      expect(screen.getByText(c.label)).toBeTruthy();
    }
  });

  it('lists the first caption looks, then all of them on request', () => {
    render(<FreeStylesShowcase />);
    expect(screen.getAllByTestId('clip').length).toBeLessThan(looks.length);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Show all ${looks.length} caption looks`) }));
    expect(screen.getAllByTestId('clip')).toHaveLength(looks.length);
  });

  it('filters by group', () => {
    render(<FreeStylesShowcase />);
    const group = looks.find((l) => l.group === 'brand')!;
    fireEvent.click(screen.getByRole('button', { name: group.groupLabel }));
    const expected = looks.filter((l) => l.group === 'brand').length;
    expect(screen.getAllByTestId('clip')).toHaveLength(expected);
  });

  it('has a rendered video and poster for every look', () => {
    for (const l of looks) {
      expect(existsSync(join(process.cwd(), 'public', l.video)), l.video).toBe(true);
      expect(existsSync(join(process.cwd(), 'public', l.poster)), l.poster).toBe(true);
    }
  });
});
