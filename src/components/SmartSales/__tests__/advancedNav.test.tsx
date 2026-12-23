// @vitest-environment jsdom
/**
 * UI-01: one sidebar. Before Advanced AI starts, the studio offers a launcher row to open an original screen; once the hosted app is
 * open (it has its own original sidebar) the row is replaced by an "All screens" menu, the hosted app takes the whole page, and the
 * studio menu can be brought back.
 */
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AdvancedAI } from '../AdvancedAI';

afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

const start = async (onWorkspaceChange = vi.fn()) => {
  vi.stubGlobal('fetch', vi.fn(async () => ({ ok: true, status: 200, json: async () => ({ url: 'https://pod.example/api/host/sso/exchange?token=t' }) })));
  render(<AdvancedAI customerId="c1" onBackToFree={() => undefined} onWorkspaceChange={onWorkspaceChange} />);
  fireEvent.click(screen.getByRole('button', { name: 'Start Advanced AI' }));
  await waitFor(() => expect(document.querySelector('iframe')).not.toBeNull());
  return onWorkspaceChange;
};

describe('Advanced AI navigation (UI-01)', () => {
  it('shows the launcher row before the hosted app is open, and no screens menu', () => {
    render(<AdvancedAI customerId="c1" onBackToFree={() => undefined} />);
    expect(screen.getByTestId('hosted-nav')).toBeTruthy();
    expect(screen.queryByTestId('hosted-menu')).toBeNull();
  });

  it('replaces the launcher row with an All screens menu once the hosted app is open, so there is a single sidebar', async () => {
    await start();
    expect(screen.queryByTestId('hosted-nav')).toBeNull();
    const menu = screen.getByTestId('hosted-menu');
    expect(menu.textContent).toMatch(/All screens/);
    // every original screen, including the manager ones, is still reachable
    for (const id of ['team', 'company', 'offer', 'account']) expect(menu.querySelector(`[data-hosted-view="${id}"]`)).not.toBeNull();
  });

  it('takes the whole page when the hosted app is ready, and the studio menu can be brought back', async () => {
    const onWorkspaceChange = await start();
    fireEvent.load(document.querySelector('iframe')!);
    await waitFor(() => expect(onWorkspaceChange).toHaveBeenLastCalledWith(true));
    fireEvent.click(screen.getByRole('button', { name: 'Show studio menu' }));
    await waitFor(() => expect(onWorkspaceChange).toHaveBeenLastCalledWith(false));
    // the customer's choice sticks: a later ready/loading change does not override it
    expect(screen.getByRole('button', { name: 'Full workspace' })).toBeTruthy();
  });

  it('gives the studio sidebar back when the hosted app is closed', async () => {
    const onWorkspaceChange = await start();
    fireEvent.load(document.querySelector('iframe')!);
    await waitFor(() => expect(onWorkspaceChange).toHaveBeenLastCalledWith(true));
    fireEvent.click(screen.getByRole('button', { name: 'Back to free practice' }));
    await waitFor(() => expect(onWorkspaceChange).toHaveBeenLastCalledWith(false));
  });
});
