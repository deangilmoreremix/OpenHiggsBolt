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
import designClips from '@/data/designClips.json';
import library from '@/data/libraryDesigns.json';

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

  const withClip = (list: { video?: string }[]) => list.filter((d) => d.video).length;
  const scenes = [...designs.filter((d) => d.group === 'scene'), ...library.filter((d) => d.group === 'scene')];
  const transitions = [...designs.filter((d) => d.group === 'transition'), ...library.filter((d) => d.group === 'transition')];

  it('switches to the scenes and transitions galleries, and the count tiles open them', () => {
    render(<FreeStylesShowcase />);
    fireEvent.click(screen.getByRole('tab', { name: /Scenes/ }));
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Show all ${scenes.length} scenes`) }));
    expect(screen.getAllByTestId('clip')).toHaveLength(withClip(scenes));
    fireEvent.click(screen.getByRole('tab', { name: /Captions/ }));
    const tile = screen.getByText(counts.find((c) => c.id === 'transitions')!.label).closest('button')!;
    fireEvent.click(tile);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`Show all ${transitions.length} transitions`) }));
    expect(screen.getAllByTestId('clip')).toHaveLength(withClip(transitions));
  });

  it('keeps every tile number equal to what its gallery shows', () => {
    render(<FreeStylesShowcase />);
    const tileNumber = (id: string) => Number(screen.getByText(counts.find((c) => c.id === id)!.label).closest('button')!.querySelector('p')!.textContent);
    expect(tileNumber('scenes')).toBe(scenes.length);
    expect(tileNumber('transitions')).toBe(transitions.length);
    expect(tileNumber('designs')).toBe(designClips.length + library.length - library.filter((d) => d.group === 'scene' || d.group === 'transition').length + scenes.length + transitions.length);
    expect(tileNumber('headlines')).toBe(designClips.filter((d) => d.category === 'animated-headline').length + library.filter((d) => d.group === 'animated-headline').length);
    expect(tileNumber('logos')).toBe(designClips.filter((d) => d.category === 'logo-reveal').length + library.filter((d) => d.group === 'logo-reveal').length);
  });

  it('opens the animated designs gallery filtered, from the headline and logo tiles', () => {
    render(<FreeStylesShowcase />);
    fireEvent.click(screen.getByText(counts.find((c) => c.id === 'headlines')!.label).closest('button')!);
    const headlines = [...designClips.filter((d) => d.category === 'animated-headline'), ...library.filter((d) => d.group === 'animated-headline')];
    expect(screen.getByRole('heading', { name: new RegExp(`^${headlines.length} animated designs`) })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Headlines', pressed: true })).toBeTruthy();
  });

  it('badges the library items with their category only and never names the engine', () => {
    const { container } = render(<FreeStylesShowcase />);
    fireEvent.click(screen.getByRole('tab', { name: /Animated designs/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Lower thirds' }));
    expect(container.querySelector('p.mt-3.text-cyan-300')?.textContent).toBe('Lower thirds');
    expect(container.textContent).not.toMatch(/HyperFrames|Remotion|Motion graphics|Timeline Editor/);
  });

  it('has a rendered video and poster for every scene, transition, design clip and library item', () => {
    const root = join(process.cwd(), 'public');
    for (const d of [...designs, ...designClips, ...library] as { video?: string; poster: string }[]) {
      if (d.video) expect(existsSync(join(root, d.video)), d.video).toBe(true);
      expect(existsSync(join(root, d.poster)), d.poster).toBe(true);
    }
  });

  it('gives every library item a known group and mode', () => {
    for (const d of library) {
      expect(['overlay', 'standalone'], d.id).toContain(d.mode);
      expect(d.group, d.id).toBeTruthy();
    }
  });
});
