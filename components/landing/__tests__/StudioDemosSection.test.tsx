// @vitest-environment jsdom
import { afterEach, describe, it, expect } from 'vitest';
import { cleanup, render, screen, within, fireEvent } from '@testing-library/react';
import React from 'react';
import StudioDemosSection from '../StudioDemosSection';
import { STUDIO_DEMOS, STUDIO_DEMO_CATEGORIES } from '@/data/studioDemos';

describe('StudioDemosSection', () => {
  afterEach(cleanup);

  it('shows the first studio as the featured walkthrough, with its explanation and steps', () => {
    render(<StudioDemosSection />);
    const first = STUDIO_DEMOS[0];
    expect(screen.getByRole('heading', { name: first.name, level: 3 })).toBeTruthy();
    expect(screen.getByText(first.summary)).toBeTruthy();
    first.steps.forEach((step) => expect(screen.getByText(step)).toBeTruthy());
    const link = screen.getByRole('link', { name: `Open ${first.name}` });
    expect(link.getAttribute('href')).toBe(first.href);
  });

  it('lists every walkthrough and loads nothing until play (lazy posters, preload none)', () => {
    const { container } = render(<StudioDemosSection />);
    expect(container.querySelectorAll('ul > li')).toHaveLength(STUDIO_DEMOS.length);
    container.querySelectorAll('img').forEach((img) => expect(img.getAttribute('loading')).toBe('lazy'));
    const video = container.querySelector('video')!;
    expect(video.getAttribute('preload')).toBe('none');
    expect(video.getAttribute('poster')).toBe(STUDIO_DEMOS[0].posterSrc);
  });

  it('filters by category and keeps the featured studio inside that category', () => {
    const { container } = render(<StudioDemosSection />);
    const category = STUDIO_DEMO_CATEGORIES[2];
    const expected = STUDIO_DEMOS.filter((d) => d.category === category);
    fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${category}`) }));
    expect(container.querySelectorAll('ul > li')).toHaveLength(expected.length);
    expect(screen.getByRole('heading', { name: expected[0].name, level: 3 })).toBeTruthy();
  });

  it('switches the featured walkthrough when a card is chosen', () => {
    render(<StudioDemosSection />);
    const target = STUDIO_DEMOS[3];
    const list = screen.getAllByRole('list')[1];
    fireEvent.click(within(list).getByRole('button', { name: new RegExp(target.name) }));
    expect(screen.getByRole('heading', { name: target.name, level: 3 })).toBeTruthy();
    expect(screen.getByRole('link', { name: `Open ${target.name}` }).getAttribute('href')).toBe(target.href);
  });

  it('is honest that walkthroughs use sample content', () => {
    render(<StudioDemosSection />);
    expect(screen.getByText(/sample prompts and placeholder results/i)).toBeTruthy();
  });
});
