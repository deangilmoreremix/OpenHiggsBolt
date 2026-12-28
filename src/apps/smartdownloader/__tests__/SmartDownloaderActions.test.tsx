// @vitest-environment jsdom
import React from 'react';
import { render, screen, waitFor, cleanup } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const run = vi.fn();
vi.mock('../useDownloadActions.jsx', () => ({ useDownloadActions: () => ({ run, view: null }) }));
vi.mock('../MediaDownloader.jsx', () => ({ default: () => null }));
vi.mock('../mediaDownloadClient.js', () => ({ mediaDownload: { isEnabled: () => Promise.resolve(false) } }));

import SmartDownloader from '../SmartDownloader.jsx';

afterEach(() => { cleanup(); run.mockReset(); });

const post = (source: Window | null, origin: string) => window.dispatchEvent(new MessageEvent('message', {
  source, origin, data: { type: 'smartvid:download-action', action: 'view', url: '/vidbee/api/files?path=a.mp4', name: 'a.mp4' },
}));

describe('Smartvid Downloader completed-download buttons', () => {
  it('acts on a message from its own frame only', async () => {
    render(<SmartDownloader />);
    const frame = await waitFor(() => screen.getByTitle('Smartvid Downloader') as HTMLIFrameElement);
    post(window, window.location.origin);
    post(frame.contentWindow, 'https://elsewhere.example');
    expect(run).not.toHaveBeenCalled();
    post(frame.contentWindow, window.location.origin);
    expect(run).toHaveBeenCalledWith('view', 'a.mp4', expect.any(Function));
  });
});
