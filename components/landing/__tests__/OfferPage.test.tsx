// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, cleanup, act } from '@testing-library/react';
import OfferPage from '../OfferPage';
import OfferExitPopup from '../OfferExitPopup';
import { UPGRADE_PRODUCTS, upgradeProductFor } from '@/data/upgradePricing';
import { STUDIO_DEEP_DIVES } from '@/data/studioDeepDives';

const product = (id: string) => upgradeProductFor(id)!;

describe('offer pages', () => {
  afterEach(() => cleanup());

  it('every offer has a deep dive video to show', () => {
    for (const p of UPGRADE_PRODUCTS) expect(STUDIO_DEEP_DIVES.some((d) => d.id === p.deepDiveId)).toBe(true);
  });

  it('shows the headline, every feature, the price and a CTA to the pricing section', () => {
    const p = product('smart-agent-sdr');
    const { container } = render(<OfferPage product={p} />);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe(p.headline);
    for (const f of p.features.flatMap((g) => g.items)) expect(container.textContent).toContain(f);
    expect(container.textContent).toContain('$499');
    expect(container.textContent).toContain('$199');
    for (const id of ['offer-cta-header', 'offer-cta-hero', 'offer-cta-features', 'offer-cta-final']) {
      expect(screen.getByTestId(id).getAttribute('href')).toBe('#pricing');
    }
    expect(container.querySelector('#pricing')).toBeTruthy();
    expect(container.querySelector('video source')?.getAttribute('src')).toBe('/deep-dives/agentsdr.mp4');
  });

  it('starts Stripe checkout with the product and billing, and goes to the returned url', async () => {
    const p = product('video-outreach');
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ url: '/done' }) }) as any;
    render(<OfferPage product={p} />);
    fireEvent.click(screen.getByTestId('buy-monthly'));
    await act(async () => {});
    const [url, init] = (global.fetch as any).mock.calls[0];
    expect(url).toBe('/api/stripe/checkout');
    expect(JSON.parse(init.body)).toEqual({ product: 'video-outreach', billing: 'monthly' });
  });

  it('AI Apps checks out through the reseller route', async () => {
    global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => ({ url: '/done' }) }) as any;
    render(<OfferPage product={product('ai-apps')} />);
    fireEvent.click(screen.getByTestId('buy-training'));
    await act(async () => {});
    const [url, init] = (global.fetch as any).mock.calls[0];
    expect(url).toBe('/api/reseller/checkout');
    expect(JSON.parse(init.body)).toEqual({ package: 'training' });
  });
});

describe('OfferExitPopup', () => {
  beforeEach(() => {
    sessionStorage.clear();
    vi.useFakeTimers();
  });
  afterEach(() => {
    vi.useRealTimers();
    cleanup();
  });
  const leave = () => {
    const e = new MouseEvent('mouseout', { clientY: -1, relatedTarget: null, bubbles: true });
    act(() => {
      document.dispatchEvent(e);
    });
  };

  it('opens once when the mouse leaves through the top, with the features and prices', () => {
    render(<OfferExitPopup product={product('smart-warmup')} />);
    expect(screen.queryByTestId('offer-exit-popup')).toBeNull();
    leave(); // too soon: ignored
    expect(screen.queryByTestId('offer-exit-popup')).toBeNull();
    act(() => {
      vi.advanceTimersByTime(5000);
    });
    leave();
    const pop = screen.getByTestId('offer-exit-popup');
    expect(pop.textContent).toContain('Before you go');
    expect(pop.textContent).toContain('$499');
    expect(pop.textContent).toContain('$129');
    expect(pop.textContent).toContain('Automatic mailbox warm-up on autopilot');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByTestId('offer-exit-popup')).toBeNull();
    leave(); // already seen this session
    expect(screen.queryByTestId('offer-exit-popup')).toBeNull();
  });
});
