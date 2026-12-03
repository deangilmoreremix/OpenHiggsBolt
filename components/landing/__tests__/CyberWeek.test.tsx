// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';

async function load(offer: unknown) {
  vi.resetModules();
  global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => offer }) as any;
  return import('../CyberWeek');
}

const ACTIVE = { active: true, seatsLeft: 38, seatsTotal: 50 };

describe('Cyber Week banner and exit popup', () => {
  beforeEach(() => { cleanup(); sessionStorage.clear(); });

  it('banner shows the sale price and seats left when the offer is live', async () => {
    const { CyberWeekBanner } = await load(ACTIVE);
    render(<CyberWeekBanner />);
    expect((await screen.findByTestId('cyber-week-banner')).textContent).toContain('$149.50');
    expect(screen.getByTestId('cyber-week-banner').textContent).toContain('38 of 50 seats');
  });

  it('banner renders nothing when the offer is not live', async () => {
    const { CyberWeekBanner } = await load({ active: false, seatsLeft: 0, seatsTotal: 0 });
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
    expect((await screen.findByRole('dialog')).textContent).toContain('$149.50');
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.mouseOut(document, { clientY: -1 });
    expect(screen.queryByRole('dialog')).toBeNull();
    vi.useRealTimers();
  });
});
