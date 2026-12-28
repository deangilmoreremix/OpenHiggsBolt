// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render } from '@testing-library/react';

vi.mock('@/shared/personalization', () => ({ useDemoPersonalize: () => ({ openPersonalize: vi.fn() }) }));
vi.mock('@/components/SocialPublishProvider', () => ({ useSocialPublish: () => ({ openPublish: vi.fn() }) }));
vi.mock('@/components/VideoPageStep', () => ({ VideoPageStep: () => null }));
vi.mock('@/components/CaptionStudioAction', () => ({ default: () => null }));
vi.mock('../../modals/MediaViewerEmbed', () => ({ MediaViewerEmbed: (p) => <video src={p.src} /> }));
vi.mock('@/shared/personalization/image-editor/ImageEditorModal', () => ({ default: () => null }));

import ViralViewer from '../ViralViewer.jsx';

afterEach(cleanup);
const policy = () => document.head.querySelector('meta[name="referrer"]')?.content;
const show = (url) => render(<ViralViewer item={{ id: '1', type: 'video', url, title: 'T', tags: [], record: {} }} items={[]} onClose={vi.fn()} />);

// video.twimg.com answers 403 to any request that names another site.
describe('a video.twimg.com video in the GO-Viral viewer', () => {
  it('asks without the site address while open, and restores it on close', () => {
    const view = show('https://video.twimg.com/a.mp4');
    expect(policy()).toBe('no-referrer');
    view.unmount();
    expect(policy()).toBe('strict-origin-when-cross-origin');
  });

  it('leaves other videos alone', () => {
    show('https://media.beatapi.io/a.mp4');
    expect(policy()).not.toBe('no-referrer');
  });
});

// A plain cross-origin <a download> ignores "download", so the file only opens in another tab.
describe('Download MP4 on a video.twimg.com video', () => {
  it('saves the file', async () => {
    const fetched = vi.fn(async () => new Response('mp4'));
    vi.stubGlobal('fetch', fetched);
    URL.createObjectURL = () => 'blob:x';
    URL.revokeObjectURL = () => {};
    const saved = vi.spyOn(window.HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});
    const view = show('https://video.twimg.com/a.mp4');
    const click = new window.MouseEvent('click', { bubbles: true, cancelable: true });
    view.getByText('Download MP4').dispatchEvent(click);
    expect(click.defaultPrevented).toBe(true);
    await vi.waitFor(() => expect(fetched).toHaveBeenCalledWith('https://video.twimg.com/a.mp4', expect.anything()));
    await vi.waitFor(() => expect(saved).toHaveBeenCalled());
    expect(saved.mock.instances[0].href).toBe('blob:x');
    expect(saved.mock.instances[0].download).toMatch(/\.mp4$/);
    saved.mockRestore();
    vi.unstubAllGlobals();
  });
});
