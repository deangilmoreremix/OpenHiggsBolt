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
  WHITE_LABEL_COMPARE,
  WHITE_LABEL_FAQ,
  WHITE_LABEL_MONEY_STEPS,
  WHITE_LABEL_NICHES,
  WHITE_LABEL_REEL,
  WHITE_LABEL_STUDIO_COUNT,
  WHITE_LABEL_STUDIO_GROUPS,
  WHITE_LABEL_VIDEOS,
} from '@/data/whiteLabel';
import { TAB_GROUPS, groupItemIds } from '../components/studioMenuGroups';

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

describe('White Label studios and extra proof', () => {
  it('lists every studio in the menu exactly once, in the menu groups', () => {
    const menuIds = TAB_GROUPS.flatMap((g: Parameters<typeof groupItemIds>[0]) => groupItemIds(g));
    const pageIds = WHITE_LABEL_STUDIO_GROUPS.flatMap((g) => g.studios.map((st) => st.id));
    expect(pageIds).toEqual(menuIds);
    expect(WHITE_LABEL_STUDIO_COUNT).toBe(menuIds.length);
    for (const g of WHITE_LABEL_STUDIO_GROUPS) for (const st of g.studios) expect(st.description, st.id).not.toBe('');
  });

  it('points every studio, reel and niche clip at files that exist, with unique ids', () => {
    const all = [
      ...WHITE_LABEL_STUDIO_GROUPS.flatMap((g) => g.studios.flatMap((st) => (st.video ? [st.video] : []))),
      ...WHITE_LABEL_REEL,
      ...WHITE_LABEL_NICHES,
    ];
    for (const v of all) {
      expect(onDisk(v.videoSrc), v.videoSrc).toBe(true);
      expect(onDisk(v.posterSrc), v.posterSrc).toBe(true);
    }
    const ids = all.map((v) => v.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

  it('renders the studio, made-in, niche, money and comparison sections without loading any video', () => {
    const { container } = render(<WhiteLabelPage />);
    const studios = screen.getByRole('heading', { level: 2, name: /Every studio you get/ }).closest('section')!;
    for (const g of WHITE_LABEL_STUDIO_GROUPS) expect(within(studios).getByRole('heading', { level: 3, name: new RegExp(`^${g.label}\\s*${g.hint}$`) })).toBeTruthy();
    for (const v of WHITE_LABEL_REEL) expect(screen.getByRole('button', { name: `Play the ${v.name} video` }), v.id).toBeTruthy();
    for (const v of WHITE_LABEL_NICHES) expect(screen.getByRole('button', { name: `Play the ${v.name} video` }), v.id).toBeTruthy();
    for (const m of WHITE_LABEL_MONEY_STEPS) expect(screen.getByText(m.title)).toBeTruthy();
    for (const r of WHITE_LABEL_COMPARE) expect(screen.getByText(r.need)).toBeTruthy();
    for (const f of WHITE_LABEL_FAQ) expect(screen.getByText(f.q)).toBeTruthy();
    expect(container.querySelector('video')).toBeNull();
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

  it('says everything is included: no upgrade, add-on or priced-separately studio claims', () => {
    const { container } = render(<WhiteLabelPage />);
    const text = container.textContent ?? '';
    expect(text).not.toMatch(/priced separately/i);
    expect(text).not.toMatch(/\b(Upgrade|Add-on)\b/);
    expect(text).toMatch(/GO-Viral, Video Outreach, SmartWarmupAI and SmartAgentSDR/);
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

describe('White Label page: newer studios', () => {
  it('lists AI Micro Drama, SmartChat, SmartReports and SmartSales, and plays the SmartSales walkthrough', () => {
    const all = WHITE_LABEL_STUDIO_GROUPS.flatMap((g) => g.studios);
    for (const id of ['microdrama', 'smartchat', 'smartreports', 'smartsales']) {
      expect(all.find((s) => s.id === id), id).toBeTruthy();
    }
    const sales = all.find((s) => s.id === 'smartsales')!;
    expect(sales.video?.videoSrc).toBe('/deep-dives/smartsales.mp4');
    expect(onDisk(sales.video!.videoSrc)).toBe(true);
    expect(onDisk(sales.video!.posterSrc)).toBe(true);
  });
});
