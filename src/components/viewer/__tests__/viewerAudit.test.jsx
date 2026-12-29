// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

vi.mock('@/shared/personalization', () => ({ useDemoPersonalize: () => ({ openPersonalize: vi.fn() }) }));
vi.mock('@/shared/personalization/demoSources', () => ({ buildViralPersonalizeSource: (r) => r }));
vi.mock('@/components/SocialPublishProvider', () => ({ useSocialPublish: () => ({ openPublish: vi.fn() }) }));
vi.mock('@/components/VideoPageStep', () => ({ VideoPageStep: (p) => <button>{p.label}</button> }));
vi.mock('@/components/CaptionStudioAction', () => ({ default: ({ children }) => <button>{children}</button> }));
vi.mock('../../modals/MediaViewerEmbed', () => ({ MediaViewerEmbed: (p) => <video data-testid="player" src={p.src} /> }));
vi.mock('@/shared/personalization/image-editor/ImageEditorModal', () => ({ default: () => null }));
vi.mock('@/shared/personalization/backgroundRemoval/loadImageBlob', () => ({ loadImageBlob: async () => new Blob(['x']) }));
vi.mock('../../../../packages/studio/src/lib/assetStore', () => ({ saveUploadedFile: vi.fn() }));

import ViralViewer from '../ViralViewer.jsx';

const pic = (id) => ({ id, type: 'image', url: `https://x.test/${id}`, fallbacks: [], title: `Picture ${id}`, prompt: 'p', record: { id }, tags: ['a'], sourceUrl: '' });
const show = (items) => render(<ViralViewer item={items[0]} items={items} onSelect={vi.fn()} onClose={vi.fn()} onCreateStyle={vi.fn()} />);
const videos = () => {
  const made = [];
  const create = document.createElement.bind(document);
  vi.spyOn(document, 'createElement').mockImplementation((tag, o) => { const e = create(tag, o); if (tag === 'video') made.push(e); return e; });
  return made;
};
afterEach(() => { cleanup(); vi.restoreAllMocks(); });

describe('GO-Viral viewer audit', () => {
  it('moves a picture that turns out to be a video into the video viewer', () => {
    const made = videos();
    show([pic('1')]);
    act(() => { document.querySelector('.ims-img').dispatchEvent(new Event('error')); });
    act(() => { made.at(-1).dispatchEvent(new Event('loadedmetadata')); });
    expect(screen.getByTestId('player').getAttribute('src')).toBe('https://x.test/1');
    expect(document.querySelector('.ims')).toBeNull();
    expect(screen.getByText('Download MP4')).toBeTruthy();
  });
  it('shows a video thumbnail for a related video labelled as a picture, and drops one that is neither', () => {
    show([pic('1'), pic('2')]);
    const button = screen.getByLabelText('Open Picture 2');
    act(() => { button.querySelector('img').dispatchEvent(new Event('error')); });
    expect(button.querySelector('video').getAttribute('src')).toBe('https://x.test/2#t=0.1');
    act(() => { button.querySelector('video').dispatchEvent(new Event('error')); });
    expect(screen.queryByLabelText('Open Picture 2')).toBeNull();
  });
  it('lets the picture column scroll on a short desktop window, so previous/next stay reachable', () => {
    show([pic('1'), pic('2')]);
    const column = screen.getByLabelText('Next').closest('.min-w-0');
    expect(column.className).toContain('md:overflow-y-auto');
    expect(column.className).toContain('md:min-h-0');
    expect(screen.getByRole('dialog').className).toContain('md:grid-rows-[minmax(0,1fr)]');
  });
  it('tries each address as a video before giving up', () => {
    const made = videos();
    show([{ ...pic('1'), fallbacks: ['https://x.test/1', 'https://x.test/1b'] }]);
    act(() => { document.querySelector('.ims-img').dispatchEvent(new Event('error')); });
    act(() => { document.querySelector('.ims-img').dispatchEvent(new Event('error')); });
    act(() => { made.at(-1).dispatchEvent(new Event('error')); });
    act(() => { made.at(-1).dispatchEvent(new Event('loadedmetadata')); });
    expect(screen.getByTestId('player').getAttribute('src')).toBe('https://x.test/1b');
  });
  it('closes on the first Escape after a full screen picture turns into a video', () => {
    const made = videos();
    const onClose = vi.fn();
    render(<ViralViewer item={pic('1')} items={[pic('1')]} onSelect={vi.fn()} onClose={onClose} onCreateStyle={vi.fn()} />);
    act(() => { document.querySelector('[data-tool="fullscreen"]').click(); });
    act(() => { document.querySelector('.ims-img').dispatchEvent(new Event('error')); });
    act(() => { made.at(-1).dispatchEvent(new Event('loadedmetadata')); });
    act(() => { document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true })); });
    expect(onClose).toHaveBeenCalled();
  });
  it('tries every related address as a picture, then as a video', () => {
    const other = { ...pic('2'), fallbacks: ['https://x.test/2', 'https://x.test/2b', 'https://x.test/2c'] };
    show([pic('1'), other]);
    const button = screen.getByLabelText('Open Picture 2');
    const fail = (tag) => act(() => { button.querySelector(tag).dispatchEvent(new Event('error')); });
    fail('img'); fail('img');
    expect(button.querySelector('img').getAttribute('src')).toBe('https://x.test/2c');
    fail('img');
    expect(button.querySelector('video').getAttribute('src')).toBe('https://x.test/2#t=0.1');
    fail('video');
    expect(button.querySelector('video').getAttribute('src')).toBe('https://x.test/2b#t=0.1');
  });
  it('asks Twitter for a mislabelled video without the site address', () => {
    const made = videos();
    show([{ ...pic('1'), url: 'https://video.twimg.com/v/a.mp4' }]);
    act(() => { document.querySelector('.ims-img').dispatchEvent(new Event('error')); });
    expect(document.head.querySelector('meta[name="referrer"]')?.content).toBe('no-referrer');
    act(() => { made.at(-1).dispatchEvent(new Event('loadedmetadata')); });
    expect(screen.getByTestId('player')).toBeTruthy();
    cleanup();
    expect(document.head.querySelector('meta[name="referrer"]').content).toBe('strict-origin-when-cross-origin');
  });
  it('stops looking for a video once the viewer is closed', () => {
    const made = videos();
    show([{ ...pic('1'), url: 'https://video.twimg.com/v/a.mp4', fallbacks: ['https://video.twimg.com/v/b.mp4'] }]);
    const img = () => document.querySelector('.ims-img');
    act(() => { img().dispatchEvent(new Event('error')); });
    act(() => { img().dispatchEvent(new Event('error')); });
    const count = made.length;
    cleanup();
    act(() => { made.at(-1).dispatchEvent(new Event('error')); });
    expect(made.length).toBe(count);
    expect(document.head.querySelector('meta[name="referrer"]').content).toBe('strict-origin-when-cross-origin');
  });
});
