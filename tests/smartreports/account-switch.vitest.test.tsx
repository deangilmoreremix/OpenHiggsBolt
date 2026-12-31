// @vitest-environment jsdom
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, waitFor } from '@testing-library/react';

let access: Record<string, unknown>;
vi.mock('@/access/SmartVideoAccessProvider', () => ({ useSmartVideoAccess: () => access }));
vi.mock('@/src/shared/personalization/DemoPersonalizeProvider', () => ({ useDemoPersonalize: () => ({ openPersonalize: () => {} }) }));
const studio = vi.hoisted(() => ({ mounts: 0, destroyed: 0, roots: [] as unknown[] }));
vi.mock('../../apps/smartreports-brand/studio/index.js', () => ({
  mountSmartReports: (root: unknown) => { studio.mounts += 1; studio.roots.push(root); return { destroy: () => { studio.destroyed += 1; } }; },
}));
vi.mock('../../apps/smartreports-brand/studio/studio.css', () => ({}));
import SmartReports from '../../src/apps/smartreports/SmartReports';

const buyer = (userId: string) => ({ isLoading: false, isPaid: true, isSuperUser: false, isSignedIn: true, userId, openUpgradeModal: () => {} });

describe('SmartReports tab when the signed-in account changes', () => {
  beforeEach(() => { access = buyer('user_a'); studio.mounts = 0; studio.destroyed = 0; studio.roots = []; vi.stubGlobal('fetch', vi.fn(async () => new Response('ok'))); });
  afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

  it('takes the first account\'s studio away and draws a fresh one for the second, so nothing of the first stays on the page', async () => {
    const { rerender } = render(<SmartReports />);
    await waitFor(() => expect(studio.mounts).toBe(1));

    access = buyer('user_b'); // both accounts have access, so `buyer` never flips
    rerender(<SmartReports />);
    await waitFor(() => expect(studio.mounts).toBe(2));
    expect(studio.destroyed).toBe(1);
  });

  it('removes the studio when the person stops being a buyer or the tab closes', async () => {
    const { rerender, unmount } = render(<SmartReports />);
    await waitFor(() => expect(studio.mounts).toBe(1));
    access = { ...buyer('user_a'), isPaid: false };
    rerender(<SmartReports />);
    await waitFor(() => expect(studio.destroyed).toBe(1));
    access = buyer('user_a');
    rerender(<SmartReports />);
    await waitFor(() => expect(studio.mounts).toBe(2));
    unmount();
    expect(studio.destroyed).toBe(2);
  });

  it('does not draw the studio while access is still loading', async () => {
    access = { ...buyer('user_a'), isLoading: true };
    render(<SmartReports />);
    await Promise.resolve();
    expect(studio.mounts).toBe(0);
  });
});
