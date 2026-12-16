// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../video-pages/LandingPagePicker', () => ({ useLandingPagePicker: () => ({ open: vi.fn(), openMyPages: () => {} }) }));
import GenerationsPanel from '../GenerationsPanel';

afterEach(cleanup);
const job = (over = {}) => ({
  id: 'j1', modelId: 'm', modelName: 'Model', status: 'completed', input: { prompt: 'A dog' },
  output: 'https://cdn.example.com/a.mp4', outputType: 'video', createdAt: '2026-12-01T00:00:00Z', updatedAt: '2026-12-01T00:00:00Z', ...over,
});
const jobs = () => [
  job({ id: 'v', modelName: 'Video Model' }),
  job({ id: 'i', modelName: 'Image Model', output: 'https://cdn.example.com/a.png', outputType: 'image', input: { prompt: 'A cat' } }),
  job({ id: 'a', modelName: 'Audio Model', output: 'https://cdn.example.com/a.mp3', outputType: 'audio', input: { prompt: 'A song' } }),
];

describe('GO AI Studio generations', () => {
  it('shows a finished video, picture and audio with the right element', () => {
    const { container } = render(<GenerationsPanel jobs={jobs()} />);
    expect(container.querySelector('.generation-card-preview video').getAttribute('src')).toBe('https://cdn.example.com/a.mp4');
    expect(container.querySelector('.generation-card-preview img').getAttribute('src')).toBe('https://cdn.example.com/a.png');
    expect(container.querySelector('.generation-card-preview audio')).not.toBeNull();
  });

  it('shows and searches the text of a model whose input is named text', () => {
    render(<GenerationsPanel jobs={[job({ id: 't', modelName: 'Voice Model', input: { text: 'Hello there' } })]} />);
    expect(screen.getByText('Hello there')).toBeInTheDocument();
    fireEvent.change(screen.getByPlaceholderText(/search/i), { target: { value: 'hello' } });
    expect(screen.getByText('Hello there')).toBeInTheDocument();
  });

  it('filters by type', () => {
    render(<GenerationsPanel jobs={jobs()} />);
    fireEvent.click(screen.getByRole('button', { name: 'Images' }));
    expect(screen.getByText('Image Model')).toBeInTheDocument();
    expect(screen.queryByText('Video Model')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Audio' }));
    expect(screen.getByText('Audio Model')).toBeInTheDocument();
    expect(screen.queryByText('Image Model')).toBeNull();
  });

  it('searches by model name and prompt', () => {
    render(<GenerationsPanel jobs={jobs()} />);
    fireEvent.change(screen.getByPlaceholderText('Search generations...'), { target: { value: 'cat' } });
    expect(screen.getByText('Image Model')).toBeInTheDocument();
    expect(screen.queryByText('Video Model')).toBeNull();
  });

  it('opens a picture in the viewer and closes it with Escape', () => {
    render(<GenerationsPanel jobs={[jobs()[1]]} />);
    fireEvent.click(screen.getByRole('button', { name: 'View image' }));
    expect(screen.getByRole('dialog', { name: 'Generation viewer' })).toBeInTheDocument();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('shows the error of a failed job and lets it be retried', () => {
    const onRetry = vi.fn();
    render(<GenerationsPanel jobs={[job({ status: 'failed', output: undefined, error: 'Not enough balance' })]} onRetry={onRetry} />);
    expect(screen.getByRole('alert')).toHaveTextContent('Not enough balance');
    fireEvent.click(screen.getByTitle('Retry'));
    expect(onRetry).toHaveBeenCalledWith(expect.objectContaining({ id: 'j1' }));
  });

  it('removes a job only after confirming, and reuses a prompt', () => {
    const onDelete = vi.fn();
    const onUse = vi.fn();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    render(<GenerationsPanel jobs={[job()]} onDelete={onDelete} onUseAsInput={onUse} />);
    fireEvent.click(screen.getByTitle('Delete'));
    expect(onDelete).not.toHaveBeenCalled();
    fireEvent.click(screen.getByTitle('Delete'));
    expect(onDelete).toHaveBeenCalledWith('j1');
    fireEvent.click(screen.getByRole('button', { name: 'Reuse prompt' }));
    expect(onUse).toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('shows Load more only when asked to and calls it', () => {
    const onLoadMore = vi.fn();
    const { rerender } = render(<GenerationsPanel jobs={[job()]} />);
    expect(screen.queryByText('Load more history')).toBeNull();
    rerender(<GenerationsPanel jobs={[job()]} onLoadMore={onLoadMore} />);
    fireEvent.click(screen.getByText('Load more history'));
    expect(onLoadMore).toHaveBeenCalled();
  });
});
