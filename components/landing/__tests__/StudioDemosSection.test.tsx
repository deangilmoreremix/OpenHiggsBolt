// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, within, fireEvent } from '@testing-library/react';
import React from 'react';
import StudioDemosSection from '../StudioDemosSection';
import { STUDIO_DEMOS, STUDIO_DEMO_CATEGORIES, STUDIO_TOUR } from '@/data/studioDemos';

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

  it('can start at "Pick a studio" without the "Watch every studio in action" intro', () => {
    const { container } = render(<StudioDemosSection tour={null} showIntro={false} />);
    expect(screen.queryByText('Watch every studio in action.')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Pick a studio to watch it in full.', level: 2 })).toBeTruthy();
    expect(container.querySelectorAll('ul > li')).toHaveLength(STUDIO_DEMOS.length);
  });

  it('lists every walkthrough and loads nothing until play (lazy posters, preload none)', () => {
    const { container } = render(<StudioDemosSection />);
    expect(container.querySelectorAll('ul > li')).toHaveLength(STUDIO_DEMOS.length);
    container.querySelectorAll('img').forEach((img) => expect(img.getAttribute('loading')).toBe('lazy'));
    const video = container.querySelector('video[aria-label$="walkthrough video"]')!;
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
    const { container } = render(<StudioDemosSection />);
    const target = STUDIO_DEMOS[3];
    const grid = container.querySelector('ul') as HTMLElement;
    fireEvent.click(within(grid).getByRole('button', { name: new RegExp(target.name) }));
    expect(screen.getByRole('heading', { name: target.name, level: 3 })).toBeTruthy();
    expect(screen.getByRole('link', { name: `Open ${target.name}` }).getAttribute('href')).toBe(target.href);
  });

  it('is honest that walkthroughs use sample content', () => {
    render(<StudioDemosSection />);
    expect(screen.getByText(/sample prompts, names and data .* and placeholder results/i)).toBeTruthy();
    expect(screen.getByText(/narration is an ai-generated voice/i)).toBeTruthy();
  });

  describe('full tour', () => {
    it('shows the combined video with its explanation and a button per chapter, without loading it', () => {
      const { container } = render(<StudioDemosSection />);
      const tourVideo = container.querySelectorAll('video')[0];
      expect(tourVideo.getAttribute('preload')).toBe('none');
      expect(tourVideo.getAttribute('poster')).toBe(STUDIO_TOUR.posterSrc);
      expect(screen.getByRole('heading', { name: /every studio, in under three minutes/i, level: 3 })).toBeTruthy();
      const chapters = container.querySelector('ol') as HTMLElement;
      STUDIO_TOUR.chapters.forEach((c) => {
        expect(within(chapters).getByRole('button', { name: new RegExp(c.title.replace(/[&]/g, '\\$&')) })).toBeTruthy();
      });
    });

    it('jumps to the chapter start and plays when a chapter is chosen', () => {
      vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
      const play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockImplementation(() => Promise.resolve());
      const { container } = render(<StudioDemosSection />);
      const video = container.querySelectorAll('video')[0] as HTMLVideoElement;
      const chapters = container.querySelector('ol') as HTMLElement;
      const target = STUDIO_TOUR.chapters[2];
      fireEvent.click(within(chapters).getAllByRole('button')[2]);
      video.dispatchEvent(new Event('loadedmetadata'));
      expect(video.currentTime).toBeCloseTo(target.startSec, 1);
      expect(play).toHaveBeenCalled();
    });

    it('can be hidden, and the studio walkthroughs stay either way', () => {
      const { container } = render(<StudioDemosSection tour={null} />);
      expect(container.querySelectorAll('video')).toHaveLength(1);
      expect(container.querySelectorAll('ul > li')).toHaveLength(STUDIO_DEMOS.length);
    });
  });
});

describe('upgrade CTA on demo pages', () => {
  it('shows a price CTA that opens the pricing pop-up for an upgrade demo', async () => {
    const { default: Section } = await import('../StudioDemosSection');
    const { STUDIO_DEMOS } = await import('@/data/studioDemos');
    const { render, screen, fireEvent } = await import('@testing-library/react');
    const demos = STUDIO_DEMOS.filter((d) => d.id === 'agentsdr');
    render(<Section demos={demos} />);
    expect(screen.getByTestId('upgrade-cta').textContent).toMatch(/\$499/);
    fireEvent.click(screen.getByRole('button', { name: /see every feature and buy/i }));
    expect(screen.getByRole('dialog')).toBeTruthy();
  });
});

describe('upgrade pricing pop-up content', () => {
  it('shows the long-form write-up and plans with a checkout button each', async () => {
    const { default: Section } = await import('../StudioDemosSection');
    const { STUDIO_DEMOS } = await import('@/data/studioDemos');
    const { render, screen, fireEvent, within, cleanup } = await import('@testing-library/react');
    cleanup();
    render(<Section demos={STUDIO_DEMOS.filter((d) => d.id === 'agentsdr')} />);
    fireEvent.click(screen.getByRole('button', { name: /see every feature and buy/i }));
    const dialog = screen.getByRole('dialog');
    expect(within(dialog).getByText('Who it’s for')).toBeTruthy();
    expect(within(dialog).getByText('Everything that’s included')).toBeTruthy();
    expect(within(dialog).getByText('How it works')).toBeTruthy();
    expect(within(dialog).getByText('Questions people ask')).toBeTruthy();
    expect(within(dialog).getByText('Good to know')).toBeTruthy();
    expect(within(dialog).getAllByTestId('feature-group').length).toBeGreaterThanOrEqual(3);
    expect(within(dialog).getByTestId('price-yearly').textContent).toMatch(/\$499/);
    expect(within(dialog).getByTestId('price-monthly').textContent).toMatch(/\$199/);
    expect(within(dialog).getByTestId('header-buy-yearly')).toBeTruthy();
  });
});
