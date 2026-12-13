// @vitest-environment jsdom
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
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
import styleClips from '@/data/styleClips.json';
import soundClips from '@/data/soundClips.json';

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

  it('gives the headline and logo tiles their own pills, and the tile of the open pill lights up', () => {
    render(<FreeStylesShowcase />);
    const tile = (id: string) => within(screen.getByLabelText('What you can mix')).getByText(counts.find((c) => c.id === id)!.label).closest('button')!;
    fireEvent.click(tile('headlines'));
    const headlines = [...designClips.filter((d) => d.category === 'animated-headline'), ...library.filter((d) => d.group === 'animated-headline')];
    expect(screen.getByRole('heading', { name: new RegExp(`^${headlines.length} animated headlines`) })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Animated headlines/ }).getAttribute('aria-selected')).toBe('true');
    expect(tile('headlines').getAttribute('aria-pressed')).toBe('true');
    expect(tile('designs').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(tile('logos'));
    expect(screen.getByRole('tab', { name: /Logo reveals/ }).getAttribute('aria-selected')).toBe('true');
    expect(tile('logos').getAttribute('aria-pressed')).toBe('true');
    expect(tile('headlines').getAttribute('aria-pressed')).toBe('false');
    fireEvent.click(screen.getByRole('tab', { name: /Colour looks/ }));
    expect(tile('looks').getAttribute('aria-pressed')).toBe('true'); // clicking the pill lights its tile too
  });

  it('tells visitors what to click: every tile carries a cue, and none is lit until one is opened', () => {
    const { container } = render(<FreeStylesShowcase />);
    expect(container.textContent).toContain('Tap a square to see everything inside.');
    const tiles = [...within(screen.getByLabelText('What you can mix')).getAllByRole('button')];
    expect(tiles).toHaveLength(counts.length);
    for (const b of tiles) expect(b.querySelector('[data-tile-cue]')?.textContent, b.textContent).toContain('See what');
    const lit = () => tiles.filter((b) => b.getAttribute('aria-pressed') === 'true');
    expect(lit()).toHaveLength(0);
    fireEvent.click(tiles[3]);
    expect(lit()).toEqual([tiles[3]]);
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

  const styleOf = (g: string) => styleClips.filter((c) => c.group === g);
  const STYLE_TILES: [string, string, string][] = [
    ['looks', 'looks', 'Colour looks'],
    ['imageStyles', 'photo', 'Photo styles'],
    ['layouts', 'layout', 'Layouts'],
    ['shapes', 'shape', 'Video shapes'],
  ];

  it('makes every tile a button, and each style tile opens a gallery of exactly its number of clips', () => {
    render(<FreeStylesShowcase />);
    for (const c of counts) {
      expect(screen.getByText(c.label).closest('button'), c.id).toBeTruthy();
    }
    for (const [tileId, group] of STYLE_TILES) {
      const tile = counts.find((c) => c.id === tileId)!;
      expect(tile.value, tileId).toBe(styleOf(group).length);
      fireEvent.click(screen.getByText(tile.label).closest('button')!);
      expect(screen.getAllByTestId('clip'), tileId).toHaveLength(styleOf(group).length);
    }
  });

  it('has a rendered clip and poster for every colour look, photo style, layout and shape, each a different file', () => {
    const seen = new Map<string, string>();
    for (const c of styleClips) {
      expect(existsSync(join(process.cwd(), 'public', c.video)), c.video).toBe(true);
      expect(existsSync(join(process.cwd(), 'public', c.poster)), c.poster).toBe(true);
      if (c.group === 'photo') {
        const hash = createHash('sha256').update(readFileSync(join(process.cwd(), 'public', c.video))).digest('hex');
        expect(seen.get(hash), `${c.id} is the same clip as ${seen.get(hash)}`).toBeUndefined();
        seen.set(hash, c.id);
      }
    }
  });

  it('lists the sound effects with a Play button, one sound at a time, filtered by group', () => {
    const plays: string[] = [];
    const pauses: string[] = [];
    class FakeAudio {
      src: string;
      constructor(src: string) {
        this.src = src;
      }
      addEventListener() {}
      play() {
        plays.push(this.src);
        return Promise.resolve();
      }
      pause() {
        pauses.push(this.src);
      }
    }
    vi.stubGlobal('Audio', FakeAudio);
    try {
      render(<FreeStylesShowcase />);
      fireEvent.click(screen.getByRole('tab', { name: /Sound effects/ }));
      fireEvent.click(screen.getByRole('button', { name: /Show all \d+ sound effects/ }));
      expect(screen.getAllByRole('button', { name: /^Play / })).toHaveLength(soundClips.length);
      const [first, second] = soundClips;
      fireEvent.click(screen.getByRole('button', { name: `Play ${first.name}` }));
      expect(plays).toEqual([first.audio]);
      // Playing another sound stops the first and turns its button back to Play.
      fireEvent.click(screen.getByRole('button', { name: `Play ${second.name}` }));
      expect(pauses).toEqual([first.audio]);
      expect(screen.getByRole('button', { name: `Play ${first.name}` })).toBeTruthy();
      expect(screen.getByRole('button', { name: `Stop ${second.name}` })).toBeTruthy();
      // Changing group stops the playing sound.
      const group = soundClips.find((x) => x.group !== second.group)!;
      fireEvent.click(screen.getByRole('button', { name: group.groupLabel }));
      expect(pauses).toEqual([first.audio, second.audio]);
      expect(screen.getAllByRole('button', { name: /^Play / })).toHaveLength(soundClips.filter((x) => x.group === group.group).length);
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('has an audio file for every sound effect', () => {
    for (const x of soundClips) expect(existsSync(join(process.cwd(), 'public', x.audio)), x.audio).toBe(true);
  });
});
