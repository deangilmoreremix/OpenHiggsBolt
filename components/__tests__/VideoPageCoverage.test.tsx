// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

const open = vi.fn();
vi.mock('../../src/apps/video-pages/LandingPagePicker', () => ({
  useLandingPagePicker: () => ({ open, openMyPages: () => {} }),
}));

import MobileGenerationActions from '../../packages/studio/src/components/MobileGenerationActions.jsx';
import { readRecentResults } from '../../src/apps/muapi-studio/MuapiStudioPanel.jsx';

vi.mock('../../packages/muapi-studio/index.js', () => ({ MuapiStudio: () => null }));
vi.mock('../../packages/muapi-studio/style.css', () => ({}));

afterEach(() => { cleanup(); open.mockClear(); });

describe('phone actions menu', () => {
  it('offers Add to Video Page for a hosted result and opens the picker with it', () => {
    render(<MobileGenerationActions prompt="p" videoPage={{ mediaUrl: 'https://cdn.example.com/a.mp4', mediaType: 'video', title: 'T', studio: 'video' }} />);
    fireEvent.click(screen.getByLabelText('Generation actions'));
    fireEvent.click(screen.getByText('Add to Video Page'));
    expect(open).toHaveBeenCalledWith({ video: { url: 'https://cdn.example.com/a.mp4', kind: 'video', name: 'T', studio: 'video' } });
  });

  it('leaves the entry out when the result is not hosted', () => {
    render(<MobileGenerationActions prompt="p" videoPage={{ mediaUrl: 'blob:abc', mediaType: 'video' }} />);
    fireEvent.click(screen.getByLabelText('Generation actions'));
    expect(screen.queryByText('Add to Video Page')).toBeNull();
  });
});

describe('GO AI Studio recent results', () => {
  const store = (rows: Record<string, unknown>) => ({
    length: Object.keys(rows).length,
    key: (i: number) => Object.keys(rows)[i],
    getItem: (k: string) => JSON.stringify(rows[k]),
  }) as unknown as Storage;

  it('lists finished hosted pictures and videos, newest first, and skips the rest', () => {
    const out = readRecentResults(store({
      'muapi-studio:history:v1:abc': [
        { id: 'a', status: 'completed', prompt: 'old', createdAt: 1, outputs: ['https://x.com/a.png'] },
        { id: 'b', status: 'completed', prompt: 'new', createdAt: 2, outputs: ['https://x.com/b.mp4?sig=1', 'https://x.com/c.mp3', 'http://x.com/d.png'] },
        { id: 'c', status: 'failed', createdAt: 3, outputs: ['https://x.com/e.png'] },
      ],
      'unrelated': [{ status: 'completed', outputs: ['https://x.com/z.png'] }],
    }));
    expect(out.map((r) => [r.url, r.kind])).toEqual([['https://x.com/b.mp4?sig=1', 'video'], ['https://x.com/a.png', 'image']]);
  });
});
