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
import designs from '@/data/designLooks.json';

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

  it('switches to the scenes and transitions galleries, and the count tiles open them', () => {
    render(<FreeStylesShowcase />);
    const scenes = designs.filter((d) => d.group === 'scene');
    const transitions = designs.filter((d) => d.group === 'transition');
    fireEvent.click(screen.getByRole('tab', { name: /Scenes/ }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Show all ${scenes.length} scenes`) }));
    expect(screen.getAllByTestId('clip')).toHaveLength(scenes.length);
    fireEvent.click(screen.getByRole('tab', { name: /Captions/ }));
    const tile = screen.getByText(counts.find((c) => c.id === 'transitions')!.label).closest('button')!;
    fireEvent.click(tile);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Show all ${transitions.length} transitions`) }));
    expect(screen.getAllByTestId('clip')).toHaveLength(transitions.length);
  });

  it('keeps the scene and transition counts equal to what the gallery shows', () => {
    expect(designs.filter((d) => d.group === 'scene')).toHaveLength(counts.find((c) => c.id === 'scenes')!.value);
    expect(designs.filter((d) => d.group === 'transition')).toHaveLength(counts.find((c) => c.id === 'transitions')!.value);
  });

  it('has a rendered video and poster for every scene and transition', () => {
    for (const d of designs) {
      expect(existsSync(join(process.cwd(), 'public', d.video)), d.video).toBe(true);
      expect(existsSync(join(process.cwd(), 'public', d.poster)), d.poster).toBe(true);
    }
  });
});
