// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen } from '@testing-library/react';

vi.mock('../../../components/modals/MediaViewerEmbed', () => ({ MediaViewerEmbed: ({ src, poster }) => <div data-testid="player" data-poster={poster}>{src}</div> }));
vi.mock('@/components/SocialPublishProvider', () => ({ PublishStep: () => <button type="button">Post to social</button> }));
vi.mock('@/components/VideoPageStep', () => ({ VideoPageStep: () => <button type="button">Video Page</button> }));
vi.mock('@/components/CaptionStudioAction', () => ({ default: () => <button type="button">Free Captions</button> }));
vi.mock('@/components/PersonalizeVideoAction', () => ({ default: () => <button type="button">Personalize</button> }));

import LibraryViewer from '../LibraryViewer';

const item = { url: 'https://cdn.example.com/a.mp4', type: 'video', prompt: 'First clip', model: 'm1' };
const other = { url: 'https://cdn.example.com/b.mp4', type: 'video', prompt: 'Second clip' };
const open = (props = {}) => {
  const fns = { onSelect: vi.fn(), onClose: vi.fn(), onRemove: vi.fn() };
  render(<LibraryViewer item={item} others={[other]} {...fns} {...props} />);
  return fns;
};
afterEach(cleanup);

describe('LibraryViewer', () => {
  it('plays the video and offers its actions', () => {
    open();
    expect(screen.getByTestId('player').textContent).toBe(item.url);
    expect(screen.getByRole('link', { name: 'Download MP4' }).getAttribute('href')).toBe(item.url);
    for (const name of ['Get link', 'Copy prompt', 'Post to social', 'Video Page', 'Free Captions', 'Regenerate', 'Personalize', 'Remove']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
    expect(screen.queryByRole('button', { name: 'Save to account' })).toBeNull();
  });
  it('opens another of your videos', () => {
    const { onSelect } = open();
    fireEvent.click(screen.getByRole('button', { name: 'Open Second clip' }));
    expect(onSelect).toHaveBeenCalledWith(other);
  });
  it('closes on Escape, but not while another window has the focus', () => {
    const { onClose } = open();
    const outside = document.body.appendChild(document.createElement('button'));
    outside.focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    screen.getByRole('dialog').focus();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
    outside.remove();
  });
  it('saves and removes a thumbnail, and says when it fails', async () => {
    const onThumbnail = vi.fn().mockRejectedValueOnce(new Error('no')).mockResolvedValue();
    open({ item: { ...item, thumbnail_url: 'https://cdn.example.com/t.jpg' }, onThumbnail });
    fireEvent.click(screen.getByRole('button', { name: 'Change thumbnail' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove thumbnail' }));
    await screen.findByText('The thumbnail could not be saved. Try again.');
    fireEvent.click(screen.getByRole('button', { name: 'Remove thumbnail' }));
    await screen.findByText('Thumbnail removed');
    expect(onThumbnail).toHaveBeenLastCalledWith(null);
  });
  it('does not report one video\'s save on another', async () => {
    let finish;
    const onThumbnail = vi.fn(() => new Promise((resolve) => { finish = resolve; }));
    const props = { others: [], onSelect: vi.fn(), onClose: vi.fn(), onThumbnail };
    const view = render(<LibraryViewer item={{ ...item, thumbnail_url: 'https://cdn.example.com/t.jpg' }} {...props} />);
    fireEvent.click(screen.getByRole('button', { name: 'Change thumbnail' }));
    fireEvent.click(screen.getByRole('button', { name: 'Remove thumbnail' }));
    await screen.findByText('Saving…');
    view.rerender(<LibraryViewer item={other} {...props} />);
    expect(screen.queryByText('Saving…')).toBeNull();
    expect(screen.getByRole('button', { name: 'Use this frame' }).disabled).toBe(false);
    finish();
  });
  it('leaves the player alone when the thumbnail changes', () => {
    const props = { others: [], onSelect: vi.fn(), onClose: vi.fn() };
    const view = render(<LibraryViewer item={item} {...props} />);
    const player = screen.getByTestId('player');
    view.rerender(<LibraryViewer item={{ ...item, thumbnail_url: 'https://cdn.example.com/t.jpg' }} {...props} />);
    expect(screen.getByTestId('player')).toBe(player);
    expect(player.getAttribute('data-poster')).toBeNull();
  });
  it('offers no thumbnail for a video that is not saved to the account', () => {
    open();
    expect(screen.queryByRole('button', { name: /thumbnail/i })).toBeNull();
  });
  it('keeps the editors behind Edit video', () => {
    open();
    expect(screen.queryByRole('button', { name: 'AI Clipping' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Edit video/ }));
    for (const name of ['AI Clipping', 'Video Studio', 'Lip Sync', 'Body Swap', 'Motion Control']) {
      expect(screen.getByRole('button', { name })).toBeTruthy();
    }
  });
});
