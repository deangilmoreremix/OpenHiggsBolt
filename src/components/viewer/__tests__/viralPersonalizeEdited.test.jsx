// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ personalize: vi.fn() }));
vi.mock('@/shared/personalization', () => ({ useDemoPersonalize: () => ({ openPersonalize: h.personalize }) }));
vi.mock('@/components/SocialPublishProvider', () => ({ useSocialPublish: () => ({ openPublish: vi.fn() }) }));
vi.mock('@/components/VideoPageStep', () => ({ VideoPageStep: () => null }));
vi.mock('@/components/CaptionStudioAction', () => ({ default: () => null }));
vi.mock('../../modals/MediaViewerEmbed', () => ({ MediaViewerEmbed: () => null }));
vi.mock('@/shared/personalization/image-editor/ImageEditorModal', () => ({ default: ({ onApply }) => <button onClick={() => onApply({ dataUrl: 'data:image/png;base64,AAAA' })}>apply edit</button> }));
vi.mock('@/shared/personalization/backgroundRemoval/loadImageBlob', () => ({ loadImageBlob: async () => new Blob(['x'], { type: 'image/png' }) }));
vi.mock('../../../../packages/studio/src/lib/assetStore', () => ({ saveUploadedFile: async () => ({ url: 'https://s.test/saved.png' }) }));

import ViralViewer from '../ViralViewer.jsx';

afterEach(cleanup);

// The real source builder: a video post shown as its still must still hand over the edited picture.
describe('Personalize on an edited still from a video post', () => {
  it('uses the edited picture as the source', async () => {
    const record = { id: '9', title: 'T', prompt: 'p', mediaType: 'video', media: [], categories: [], source: {} };
    const item = { id: '9', type: 'image', sourceType: 'video', url: 'https://x.test/poster.jpg', title: 'T', prompt: 'p', tags: [], record };
    render(<ViralViewer item={item} items={[item]} onSelect={vi.fn()} onClose={vi.fn()} onCreateStyle={vi.fn()} />);
    await act(async () => { document.querySelector('[data-edit="ai"]').click(); });
    await act(async () => { screen.getByText('apply edit').click(); });
    await act(async () => { screen.getByText('Personalize').click(); });
    expect(h.personalize.mock.calls[0][0].source.sourceMedia).toBe('https://s.test/saved.png');
  });
});
