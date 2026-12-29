// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const open = vi.fn();
vi.mock('../../src/apps/video-pages/LandingPagePicker', () => ({
  useLandingPagePicker: () => ({ open, openMyPages: () => {} }),
}));
const ensureHostedMedia = vi.fn(async () => 'https://cdn.example.com/up.png');
vi.mock('../../src/shared/personalization/hostedMedia', () => ({
  isBrowserOnlyUrl: (u?: string) => /^(blob:|data:)/.test(u || ''),
  ensureHostedMedia: (...a: unknown[]) => ensureHostedMedia(...(a as [])),
}));

// JSX in a .js file, which vitest does not parse; only the toolbar classes are needed here.
vi.mock('../PersonalizeVideoAction', () => ({ PersonalizeToolbarAction: () => null }));

import ToolbarVideoPage from '../ToolbarVideoPage';

afterEach(() => { cleanup(); open.mockClear(); });
const button = () => screen.getByRole('button', { name: 'Video page' }) as HTMLButtonElement;

describe('prompt-bar Video page button', () => {
  it('opens the page picker when there is no media yet, so media can be chosen there', () => {
    render(<ToolbarVideoPage options={{ originStudio: 'image' }} />);
    expect(button().disabled).toBe(false);
    fireEvent.click(button());
    expect(open).toHaveBeenCalledWith({});
  });

  it('opens the picker with the studio media', () => {
    render(<ToolbarVideoPage options={{ originStudio: 'video', title: 'T', media: { url: 'https://cdn.example.com/a.mp4', mediaType: 'video' } }} />);
    fireEvent.click(button());
    expect(open).toHaveBeenCalledWith({ video: { url: 'https://cdn.example.com/a.mp4', kind: 'video', name: 'T', studio: 'video' } });
  });

  it('uploads a browser-only reference first', async () => {
    render(<ToolbarVideoPage options={{ originStudio: 'image', media: { url: 'blob:abc', mediaType: 'image' } }} />);
    fireEvent.click(button());
    await waitFor(() => expect(open).toHaveBeenCalledWith({ video: expect.objectContaining({ url: 'https://cdn.example.com/up.png', kind: 'image' }) }));
    expect(ensureHostedMedia).toHaveBeenCalledWith('blob:abc', 'image');
  });
});
