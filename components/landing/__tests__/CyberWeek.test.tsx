// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act, cleanup } from '@testing-library/react';

async function load(offer: unknown) {
  vi.resetModules();
  global.fetch = vi.fn().mockResolvedValue({ ok: true, json: async () => offer }) as any;
  return import('../CyberWeek');
}

const ACTIVE = { active: true, yearly: true };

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
    const { CyberWeekBanner } = await load({ active: false, yearly: false });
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
    const text = (await screen.findByRole('dialog')).textContent ?? '';
    expect(text).toContain('$199');
    expect(text).toContain('$99');
    expect(text).toContain('GO-Viral');
    expect(text).toContain('Video Outreach');
    expect(text).toContain('Smart AI Warmup');
    expect(text).toContain('SmartVidSDR');
    expect(text.match(/\$397\/yr/g)).toHaveLength(4);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
    fireEvent.mouseOut(document, { clientY: -1 });
    expect(screen.queryByRole('dialog')).toBeNull();
    vi.useRealTimers();
  });
});
