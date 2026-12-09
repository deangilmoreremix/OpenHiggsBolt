// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import React from 'react';

const open = vi.fn();
vi.mock('../../src/apps/video-pages/LandingPagePicker', () => ({
  useLandingPagePicker: () => ({ open, openMyPages: () => {} }),
}));

import { VideoPageStep, isHostedUrl } from '../VideoPageStep';

describe('VideoPageStep', () => {
  afterEach(() => {
    cleanup();
    open.mockClear();
  });

  it('renders nothing when there is no media yet', () => {
    const { container } = render(<VideoPageStep />);
    expect(container.firstChild).toBeNull();
  });

  it('opens the Video Pages picker with the generated result', () => {
    render(<VideoPageStep mediaUrl="https://cdn.example.com/a.mp4" mediaType="video" title="A product reveal" studio="video" />);
    fireEvent.click(screen.getByRole('button', { name: /add to video page/i }));
    expect(open).toHaveBeenCalledWith({
      video: { url: 'https://cdn.example.com/a.mp4', kind: 'video', name: 'A product reveal', thumbnail_url: undefined, studio: 'video' },
    });
  });

  it('passes pictures as images', () => {
    render(<VideoPageStep mediaUrl="https://cdn.example.com/a.png" mediaType="image" studio="image" />);
    fireEvent.click(screen.getByRole('button'));
    expect(open.mock.calls[0][0].video.kind).toBe('image');
  });

  it('shows a disabled button with a reason for browser-only results, instead of nothing', () => {
    render(<VideoPageStep mediaUrl="blob:http://localhost/abc" />);
    const button = screen.getByRole('button') as HTMLButtonElement;
    expect(button.disabled).toBe(true);
    expect(button.title).toMatch(/only stored in your browser/i);
    fireEvent.click(button);
    expect(open).not.toHaveBeenCalled();
  });

  it('uploads a browser-only result first, then opens the picker with the hosted link', async () => {
    const resolveUrl = vi.fn().mockResolvedValue('https://cdn.example.com/up.mp4');
    render(<VideoPageStep mediaUrl="blob:http://localhost/abc" resolveUrl={resolveUrl} studio="zackd" />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(open).toHaveBeenCalled());
    expect(resolveUrl).toHaveBeenCalledTimes(1);
    expect(open.mock.calls[0][0].video.url).toBe('https://cdn.example.com/up.mp4');
  });

  it('says so when the upload fails, and does not open the picker', async () => {
    const resolveUrl = vi.fn().mockRejectedValue(new Error('Upload failed'));
    render(<VideoPageStep mediaUrl="blob:http://localhost/abc" resolveUrl={resolveUrl} />);
    fireEvent.click(screen.getByRole('button'));
    await waitFor(() => expect(screen.getByText('Try again')).toBeTruthy());
    expect((screen.getByRole('button') as HTMLButtonElement).title).toBe('Upload failed');
    expect(open).not.toHaveBeenCalled();
  });

  it('only treats https links as hosted', () => {
    expect(isHostedUrl('https://a.com/x.mp4')).toBe(true);
    for (const bad of ['http://a.com/x.mp4', 'blob:http://a/1', 'data:video/mp4;base64,AA', '/api/x.mp4', '', null, undefined]) {
      expect(isHostedUrl(bad as string)).toBe(false);
    }
  });
});
