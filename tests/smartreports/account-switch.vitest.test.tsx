// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';

let access: Record<string, unknown>;
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => access }));
vi.mock('@/src/shared/personalization/DemoPersonalizeProvider', () => ({ useDemoPersonalize: () => ({ openPersonalize: () => {} }) }));
import SmartReports from '../../src/apps/smartreports/SmartReports';

const buyer = (userId: string) => ({ isLoading: false, isPaid: true, isSuperUser: false, isSignedIn: true, userId, openUpgradeModal: () => {} });
const answer = (token: string) => new Response(JSON.stringify({ url: `https://smartreports.example.com/_gate/exchange?token=${token}` }), { status: 200, headers: { 'content-type': 'application/json' } });
const frameSrc = (c: HTMLElement) => c.querySelector('iframe')?.getAttribute('src') || '';

describe('SmartReports tab when the signed-in account changes', () => {
  beforeEach(() => { access = buyer('user_a'); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('drops the first account\'s frame and asks for a fresh sign-in for the second', async () => {
    const tokens = ['for-a', 'for-b'];
    const fetchMock = vi.fn(async () => answer(tokens.shift() as string));
    vi.stubGlobal('fetch', fetchMock);
    const { container, rerender } = render(<SmartReports />);
    await waitFor(() => expect(frameSrc(container)).toContain('token=for-a'));

    access = buyer('user_b'); // both accounts have access, so `buyer` never flips
    rerender(<SmartReports />);
    await waitFor(() => expect(frameSrc(container)).toContain('token=for-b'));
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(frameSrc(container)).not.toContain('for-a');
  });

  it('throws away an answer that was requested for the previous account', async () => {
    let release!: (r: Response) => void;
    const pending = new Promise<Response>((r) => { release = r; });
    const fetchMock = vi.fn()
      .mockImplementationOnce(() => pending)
      .mockImplementationOnce(async () => answer('for-b'));
    vi.stubGlobal('fetch', fetchMock);
    const { container, rerender } = render(<SmartReports />);
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

    access = buyer('user_b'); // switch while account A's request is still in flight
    rerender(<SmartReports />);
    release(answer('for-a'));
    await waitFor(() => expect(frameSrc(container)).toContain('token=for-b'));
    expect(frameSrc(container)).not.toContain('for-a');
  });
});
