// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';

async function load(offer: unknown) {
  vi.resetModules();
  global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => offer }) as any;
  return import('../CyberWeek');
}

const ACTIVE = { active: true, yearly: true, seatsLeft: 13, seatsTotal: 50, claimed: 37, endsAt: null };

describe('FeaturePriceList', () => {
  it('lists every studio plus the four upgrades, each priced, with the total', async () => {
    vi.resetModules();
    const { FeaturePriceList } = await import('../FeaturePriceList');
    const { STUDIO_DEMOS } = await import('@/data/studioDemos');
    render(<FeaturePriceList />);
    const el = await screen.findByTestId('feature-price-list');
    await screen.findByText('Upgrades');
    const rows = el.querySelectorAll('li');
    const core = STUDIO_DEMOS.filter((d) => d.id !== 'go-ai-viral' && d.id !== 'smartwarmupai').length;
    expect(rows).toHaveLength(core + 4);
    // the static count behind the struck-out total must match the real list
    const { FEATURE_COUNT, TOTAL_VALUE } = await import('@/lib/cyberWeek');
    expect(FEATURE_COUNT).toBe(core + 4);
    expect(TOTAL_VALUE).toBe((core + 4) * 397);
    rows.forEach((r) => expect(r.textContent).toContain('$397/yr'));
    expect(el.textContent).toContain('SmartVidSDR');
    expect(el.textContent).toContain(`$${((core + 4) * 397).toLocaleString('en-US')}/yr`);
    expect(el.querySelector('s')).toBeTruthy();
    expect(el.textContent).toContain('$199');
    expect(el.textContent).toContain('$99');
    // every row carries a description, not only a name and a price
    rows.forEach((r) => expect((r.textContent ?? '').length).toBeGreaterThan(30));
  });
});

describe('CyberWeekCta', () => {
  beforeEach(() => cleanup());
  it('is a link to the pricing section carrying the price while the offer is live', async () => {
    const { CyberWeekCta } = await load(ACTIVE);
    render(<CyberWeekCta />);
    const a = (await screen.findByTestId('cyber-week-cta')) as HTMLAnchorElement;
    expect(a.getAttribute('href')).toBe('#pricing');
    expect(a.textContent).toContain('$199');
  });
  it('renders nothing when the offer is off', async () => {
    const { CyberWeekCta } = await load({ active: false, yearly: false, seatsLeft: null, seatsTotal: null, claimed: 0, endsAt: null });
    render(<CyberWeekCta />);
    await act(async () => {});
    expect(screen.queryByTestId('cyber-week-cta')).toBeNull();
  });
});

describe('CyberWeekUrgency', () => {
  it('shows nothing when no cap or end time is set, so it never claims what it cannot back', async () => {
    vi.resetModules();
    const { CyberWeekUrgency } = await import('../CyberWeekUrgency');
    render(<CyberWeekUrgency offer={{ active: true, yearly: true, seatsLeft: null, seatsTotal: null, claimed: 0, endsAt: null }} />);
    expect(screen.queryByTestId('cyber-week-urgency')).toBeNull();
  });
  it('warns with the real numbers when they are set', async () => {
    vi.resetModules();
    const { CyberWeekUrgency } = await import('../CyberWeekUrgency');
    const soon = new Date(Date.now() + 3 * 3600 * 1000 + 60000).toISOString();
    render(<CyberWeekUrgency offer={{ active: true, yearly: true, seatsLeft: 4, seatsTotal: 50, claimed: 46, endsAt: soon }} />);
    const t = screen.getByTestId('cyber-week-urgency').textContent ?? '';
    expect(t).toContain('Only 4 of 50 spots left');
    expect(t).toContain('46 people have already claimed');
    expect(t).toContain('Offer ends in 3 hours');
  });
});

describe('Cyber Week banner and exit popup', () => {
  beforeEach(() => { cleanup(); sessionStorage.clear(); });

  it('banner shows the one-time and yearly prices when the offer is live', async () => {
    const { CyberWeekBanner } = await load(ACTIVE);
    render(<CyberWeekBanner />);
    const text = (await screen.findByTestId('cyber-week-banner')).textContent;
    expect(text).toContain('$199');
    expect(text).toContain('$99/year');
  });

  it('banner renders nothing when the offer is not live', async () => {
    const { CyberWeekBanner } = await load({ active: false, yearly: false, seatsLeft: null, seatsTotal: null, claimed: 0, endsAt: null });
    render(<CyberWeekBanner />);
    await act(async () => {});
    expect(screen.queryByTestId('cyber-week-banner')).toBeNull();
  });

  it('popup opens when the mouse leaves through the top, once, and closes on Escape', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    const { CyberWeekExitPopup } = await load(ACTIVE);
    render(<CyberWeekExitPopup />);
    await act(async () => {});
    vi.setSystemTime(Date.now() + 5000);
    fireEvent.mouseOut(document, { clientY: -1 });
    const dialog = await screen.findByRole('dialog');
    await screen.findByText('Smart AI Warmup'); // the feature list loads on demand
    const text = dialog.textContent ?? '';
    expect(text).toContain('$199');
    expect(text).toContain('$99');
    expect(text).toContain('GO-Viral');
    expect(text).toContain('Video Outreach');
    expect(text).toContain('Smart AI Warmup');
    expect(text).toContain('SmartVidSDR');
    expect(text).toContain('You’d miss out on all of this');
    expect(text).toContain('Only 13 of 50 spots left');
    expect(text).toContain('37 people have already claimed');
    const rows = await screen.findAllByRole('listitem');
    expect(rows.filter((r) => r.textContent?.includes('$397/yr')).length).toBeGreaterThanOrEqual(32);
    expect(screen.getByRole('button', { name: 'Get lifetime — $199' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start yearly — $99/yr' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.mouseOut(document, { clientY: -1 });
    expect(screen.queryByRole('dialog')).toBeNull();
    vi.useRealTimers();
  });
});
