// @vitest-environment jsdom
import { describe, it, expect, afterEach } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { render, screen, fireEvent, cleanup, within } from '@testing-library/react';
import WhiteLabelPage from '@/components/landing/WhiteLabelPage';
import LandingStudioMenu from '@/components/landing/LandingStudioMenu';
import {
  WHITE_LABEL_BUY_URL,
  WHITE_LABEL_EARNINGS_NOTE,
  WHITE_LABEL_EXAMPLES,
  WHITE_LABEL_FILM,
  WHITE_LABEL_INCLUDES,
  WHITE_LABEL_PATH,
  WHITE_LABEL_VIDEOS,
} from '@/data/whiteLabel';

afterEach(cleanup);

const onDisk = (src: string) => fs.existsSync(path.join(process.cwd(), 'public', src));

describe('White Label data', () => {
  it('points every video and poster at a file that exists', () => {
    for (const v of [WHITE_LABEL_FILM, ...WHITE_LABEL_VIDEOS]) {
      expect(onDisk(v.videoSrc), v.videoSrc).toBe(true);
      expect(onDisk(v.posterSrc), v.posterSrc).toBe(true);
    }
  });

  it('uses unique ids, and the purchase link is the Stripe payment link', () => {
    const ids = [WHITE_LABEL_FILM, ...WHITE_LABEL_VIDEOS].map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
    expect(WHITE_LABEL_BUY_URL).toMatch(/^https:\/\/buy\.stripe\.com\//);
  });

  it('keeps the revenue examples as the arithmetic they claim to be', () => {
    expect(WHITE_LABEL_EXAMPLES.map((e) => e.amount)).toEqual(['$23,760', '$30,000', '$71,760']);
    expect(20 * 99 * 12).toBe(23760);
    expect(5 * 500 * 12).toBe(30000);
    expect(20 * 99 * 12 + 4 * 1000 * 12).toBe(71760);
  });
});

describe('White Label page', () => {
  it('shows the price, the four inclusions, the earnings disclaimer and the cost note', () => {
    render(<WhiteLabelPage />);
    expect(screen.getByRole('heading', { level: 1, name: /Your name on it/ })).toBeTruthy();
    expect(screen.getAllByText('$999/year').length).toBeGreaterThan(0);
    const included = screen.getByRole('heading', { level: 2, name: 'What you get' }).closest('section')!;
    for (const item of WHITE_LABEL_INCLUDES) expect(within(included).getByText(item.title)).toBeTruthy();
    expect(screen.getByText(WHITE_LABEL_EARNINGS_NOTE)).toBeTruthy();
    expect(screen.getAllByText(/AI usage and third-party costs are billed separately/).length).toBeGreaterThan(0);
  });

  it('links every buy button to the Stripe payment link', () => {
    render(<WhiteLabelPage />);
    for (const id of ['buy-hero', 'buy-footer']) expect(document.getElementById(id)?.getAttribute('href')).toBe(WHITE_LABEL_BUY_URL);
  });

  it('downloads nothing until a video is played, then plays that video', () => {
    const { container } = render(<WhiteLabelPage />);
    expect(container.querySelector('video')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: `Play the ${WHITE_LABEL_FILM.name} video` }));
    const video = container.querySelector('video')!;
    expect(video.querySelector('source')?.getAttribute('src')).toBe(WHITE_LABEL_FILM.videoSrc);
  });

  it('lists every proof video', () => {
    render(<WhiteLabelPage />);
    const section = screen.getByRole('heading', { level: 2, name: /See it work/ }).closest('section')!;
    for (const v of WHITE_LABEL_VIDEOS) expect(within(section).getByRole('button', { name: `Play the ${v.name} video` }), v.id).toBeTruthy();
  });
});

describe('White Label link in the studios menu', () => {
  it('shows the link with its icon in the desktop panel and the mobile sheet', () => {
    const desktop = render(<LandingStudioMenu variant="desktop" />);
    fireEvent.click(screen.getByRole('button', { name: /All studios/ }));
    const link = screen.getByTestId('white-label-link');
    expect(link.getAttribute('href')).toBe(WHITE_LABEL_PATH);
    expect(within(link).getByTestId('white-label-icon')).toBeTruthy();
    expect(link.textContent).toContain('White Label');
    desktop.unmount();

    render(<LandingStudioMenu variant="mobile" />);
    fireEvent.click(screen.getByRole('button', { name: /All studios/ }));
    const mobile = screen.getByTestId('white-label-link');
    expect(mobile.getAttribute('href')).toBe(WHITE_LABEL_PATH);
    expect(within(mobile).getByTestId('white-label-icon')).toBeTruthy();
  });
});
