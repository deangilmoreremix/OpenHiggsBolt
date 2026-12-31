// @vitest-environment jsdom
import fs from 'node:fs';
import path from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import React from 'react';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import SHOWCASE from '@/data/personalizationShowcase.json';
import PersonalizationShowcaseSection from '../PersonalizationShowcaseSection';

const DIR = path.join(process.cwd(), 'public/landing/personalization-showcase');
afterEach(cleanup);

describe('PersonalizationShowcaseSection', () => {
  it('has a video and poster file for every film and feature', () => {
    const files = ['films/hero', ...SHOWCASE.groups.flatMap((g) => [`films/${g.key}`, ...g.features.map((f) => `clips/${f.key}`)])];
    const missing = files.flatMap((f) => [`${f}.mp4`, `${f}.webp`]).filter((f) => !fs.existsSync(path.join(DIR, f)));
    expect(missing).toEqual([]);
  });

  it('starts on the hero film without downloading it, and plays the feature that is picked', () => {
    const { container } = render(<PersonalizationShowcaseSection />);
    const video = () => container.querySelector('video')!;
    expect(video().getAttribute('src')).toContain('films/hero.mp4');
    expect(video().getAttribute('preload')).toBe('none');
    expect(video().autoplay).toBe(false);

    const group = SHOWCASE.groups[1];
    fireEvent.click(screen.getByRole('button', { name: group.title }));
    fireEvent.click(screen.getByText(group.features[0].title));
    expect(video().getAttribute('src')).toContain(`clips/${group.features[0].key}.mp4`);
    expect(video().autoplay).toBe(true);
    expect(container.querySelectorAll('video')).toHaveLength(1);
  });
});
