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
    const core = STUDIO_DEMOS.filter((d) => !['go-ai-viral', 'smartwarmupai', 'video-outreach', 'agentsdr', 'smartdownloader', 'microdrama', 'smartchat', 'smartreports'].includes(d.id)).length;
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

describe('Cyber Week pricing, bands and sticky bar', () => {
  beforeEach(() => { cleanup(); });
  const OFF = { active: false, yearly: false, seatsLeft: null, seatsTotal: null, claimed: 0, endsAt: null };

  it('shows both plans with their buy buttons', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ACTIVE }) as any;
    vi.resetModules();
    const { CyberWeekPricing } = await import('../CyberWeekPricing');
    render(<CyberWeekPricing />);
    await screen.findByTestId('cyber-week-plan-lifetime');
    expect(screen.getByTestId('cyber-week-plan-yearly')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Get lifetime — $199' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Start yearly — $99/yr' })).toBeTruthy();
  });

  it('hides the yearly plan when it is not available, and everything when the offer is off', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ ...ACTIVE, yearly: false }) }) as any;
    vi.resetModules();
    let m = await import('../CyberWeekPricing');
    render(<m.CyberWeekPricing />);
    await screen.findByTestId('cyber-week-plan-lifetime');
    expect(screen.queryByTestId('cyber-week-plan-yearly')).toBeNull();
    cleanup();
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => OFF }) as any;
    vi.resetModules();
    m = await import('../CyberWeekPricing');
    const band = await import('../CyberWeekBand');
    const bar = await import('../CyberWeekStickyBar');
    render(<><m.CyberWeekPricing /><band.CyberWeekBand id="x" /><bar.CyberWeekStickyBar /></>);
    await act(async () => {});
    expect(screen.queryByTestId('cyber-week-plans')).toBeNull();
    expect(screen.queryByTestId('cyber-week-band-x')).toBeNull();
    expect(screen.queryByTestId('cyber-week-sticky')).toBeNull();
  });

  it('band links to #pricing; sticky bar shows after scrolling and hides at pricing', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ACTIVE }) as any;
    let cb: (e: any[]) => void = () => {};
    (global as any).IntersectionObserver = class { constructor(c: any) { cb = c; } observe() {} disconnect() {} };
    vi.resetModules();
    const { CyberWeekBand } = await import('../CyberWeekBand');
    const { CyberWeekStickyBar } = await import('../CyberWeekStickyBar');
    document.body.insertAdjacentHTML('beforeend', '<div id="pricing"></div>');
    render(<><CyberWeekBand id="a" /><CyberWeekStickyBar /></>);
    const band = await screen.findByTestId('cyber-week-band-a');
    expect((await screen.findByTestId('cyber-week-cta')).getAttribute('href')).toBe('#pricing');
    expect(band.contains(screen.getByTestId('cyber-week-cta'))).toBe(true);
    expect(screen.queryByTestId('cyber-week-sticky')).toBeNull();
    await act(async () => { Object.defineProperty(window, 'scrollY', { value: 2000, configurable: true }); window.dispatchEvent(new Event('scroll')); });
    expect(screen.getByTestId('cyber-week-sticky')).toBeTruthy();
    await act(async () => { cb([{ isIntersecting: true }]); });
    expect(screen.queryByTestId('cyber-week-sticky')).toBeNull();
  });
});
