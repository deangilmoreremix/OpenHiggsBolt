// @vitest-environment jsdom
import { afterEach, describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent } from '@testing-library/react';
import React from 'react';

const open = vi.fn();
vi.mock('../../src/apps/video-pages/LandingPagePicker', () => ({
  useLandingPagePicker: () => ({ open, openMyPages: () => {} }),
}));

import MobileGenerationActions from '../../packages/studio/src/components/MobileGenerationActions.jsx';
import GenerationsPanel from '../../src/apps/go-ai-studio/GenerationsPanel';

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

describe('GO AI Studio results', () => {
  const job = (over: Record<string, unknown>) => ({
    id: 'j', modelId: 'm', modelName: 'Model', status: 'completed', input: { prompt: 'A dog' },
    output: 'https://x.com/a.mp4', outputType: 'video', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...over,
  });

  it('offers Add to Video Page on a finished hosted video and opens the picker with it', () => {
    render(<GenerationsPanel jobs={[job({}) as never]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add to Video Page' }));
    expect(open).toHaveBeenCalledWith({ video: expect.objectContaining({ url: 'https://x.com/a.mp4', kind: 'video', name: 'A dog', studio: 'muapi-studio' }) });
  });

  it('marks a finished picture as an image', () => {
    render(<GenerationsPanel jobs={[job({ output: 'https://x.com/b.png?sig=1', outputType: 'image' }) as never]} />);
    fireEvent.click(screen.getByRole('button', { name: 'Add to Video Page' }));
    expect(open).toHaveBeenCalledWith({ video: expect.objectContaining({ url: 'https://x.com/b.png?sig=1', kind: 'image' }) });
  });

  it('leaves it out for audio, unfinished, failed and non-https results', () => {
    render(<GenerationsPanel jobs={[
      job({ id: 'a', output: 'https://x.com/c.mp3', outputType: 'audio' }) as never,
      job({ id: 'p', status: 'processing', output: undefined }) as never,
      job({ id: 'f', status: 'failed', output: undefined, error: 'no' }) as never,
      job({ id: 'h', output: 'http://x.com/d.mp4' }) as never,
    ]} />);
    expect(screen.queryByRole('button', { name: 'Add to Video Page' })).toBeNull();
  });
});
