// @vitest-environment jsdom
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';

const h = vi.hoisted(() => ({ personalize: vi.fn(), publish: vi.fn(), page: vi.fn(), save: vi.fn(async () => ({ url: 'https://s.test/saved.png' })), resolve: null }));
vi.mock('@/shared/personalization', () => ({ useDemoPersonalize: () => ({ openPersonalize: h.personalize }) }));
vi.mock('@/shared/personalization/demoSources', () => ({ buildViralPersonalizeSource: (r) => ({ id: r.id, media: r.media }) }));
vi.mock('@/components/SocialPublishProvider', () => ({ useSocialPublish: () => ({ openPublish: h.publish }) }));
vi.mock('@/components/VideoPageStep', () => ({ VideoPageStep: (p) => (h.resolve = p.resolveUrl) && false || <button onClick={() => h.page(p.mediaUrl)}>{p.label}</button> }));
vi.mock('@/components/CaptionStudioAction', () => ({ default: ({ children }) => <button>{children}</button> }));
vi.mock('../../modals/MediaViewerEmbed', () => ({ MediaViewerEmbed: (p) => <video data-testid="player" src={p.src} /> }));
vi.mock('@/shared/personalization/image-editor/ImageEditorModal', () => ({ default: ({ onApply }) => <button onClick={() => onApply({ dataUrl: 'data:image/png;base64,AAAA' })}>apply edit</button> }));
vi.mock('@/shared/personalization/backgroundRemoval/loadImageBlob', () => ({ loadImageBlob: async () => new Blob(['x'], { type: 'image/png' }) }));
vi.mock('../../../../packages/studio/src/lib/assetStore', () => ({ saveUploadedFile: h.save }));

import ViralViewer from '../ViralViewer.jsx';

const pic = (id, extra = {}) => ({ id, type: 'image', url: `https://x.test/${id}.jpg`, title: `Picture ${id}`, prompt: `prompt ${id}`, record: { id }, tags: ['a'], sourceUrl: 'https://x.com/p/1', ...extra });
const items = [pic('1'), pic('2')];
const show = (item = items[0], props = {}) => render(<ViralViewer item={item} items={items} onSelect={vi.fn()} onClose={vi.fn()} onCreateStyle={vi.fn()} {...props} />);
afterEach(() => { cleanup(); vi.clearAllMocks(); });

describe('GO-Viral viewer', () => {
  it('shows the picture with its view tools, editing tools and actions', () => {
    show();
    expect(document.querySelector('.ims-img').getAttribute('src')).toBe(items[0].url);
    for (const sel of ['[data-tool="fullscreen"]', '[data-tool="zoom-in"]', '[data-edit="ai"]', '[data-edit="remove-bg"]', '[data-edit="crop"]']) {
      expect(document.querySelector(sel)).not.toBeNull();
    }
    for (const name of ['Download image', 'Get link', 'Publish to Social', 'Personalize', 'Video Pages', 'Create This Style', 'Save to Assets', 'Copy prompt']) {
      expect(screen.getByText(name)).toBeTruthy();
    }
    expect(screen.getByText('Source ↗').getAttribute('href')).toBe('https://x.com/p/1');
    expect(screen.queryByTestId('player')).toBeNull();
  });
  it('shows a video in the video viewer, without picture tools', () => {
    show(pic('v', { type: 'video', url: 'https://x.test/v.mp4' }));
    expect(screen.getByTestId('player').getAttribute('src')).toBe('https://x.test/v.mp4');
    expect(document.querySelector('.ims')).toBeNull();
    for (const name of ['Download MP4', 'Get link', 'Publish to Social', 'Personalize', 'Create landing page', 'Create This Style']) expect(screen.getByText(name)).toBeTruthy();
  });
  it('steps with the arrows and closes with Escape, in full screen leaving full screen first', () => {
    const onSelect = vi.fn(); const onClose = vi.fn();
    show(items[0], { onSelect, onClose });
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    expect(onSelect).toHaveBeenCalledWith(items[1]);
    act(() => { document.querySelector('[data-tool="fullscreen"]').click(); });
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onClose).toHaveBeenCalled();
  });
  it('personalizes the record and hides Source when there is no link', () => {
    show(pic('3', { sourceUrl: '' }));
    fireEvent.click(screen.getByText('Personalize'));
    expect(h.personalize.mock.calls[0][0].source.id).toBe('3');
    expect(screen.queryByText('Source ↗')).toBeNull();
  });
});

describe('GO-Viral viewer review fixes', () => {
  it('leaves full screen before the AI editor opens', async () => {
    show();
    act(() => { document.querySelector('[data-tool="fullscreen"]').click(); });
    await act(async () => { document.querySelector('[data-edit="ai"]').click(); });
    expect(document.querySelector('.ims.is-fullscreen')).toBeNull();
  });
  it('does not carry full screen to a later picture picked from More like this', () => {
    const three = [pic('1'), pic('2'), pic('3')];
    const props = { items: three, onSelect: vi.fn(), onClose: vi.fn(), onCreateStyle: vi.fn() };
    const view = render(<ViralViewer item={three[0]} {...props} />);
    act(() => { document.querySelector('[data-tool="fullscreen"]').click(); });
    fireEvent.keyDown(document, { key: 'ArrowRight' });
    view.rerender(<ViralViewer item={three[1]} {...props} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    view.rerender(<ViralViewer item={three[2]} {...props} />);
    expect(document.querySelector('.ims.is-fullscreen')).toBeNull();
  });
  it('keeps Tab inside the viewer', () => {
    show();
    const dialog = screen.getByRole('dialog');
    const controls = dialog.querySelectorAll('button:not([disabled]), a[href], input');
    const shown = [...controls].filter((c) => !c.closest('[hidden]'));
    shown[shown.length - 1].focus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(document.activeElement).toBe(shown[0]);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(document.activeElement).toBe(shown[shown.length - 1]);
  });
});

describe('an edited picture', () => {
  // The mocked AI editor hands back a local picture.
  const makeEdit = async () => {
    await act(async () => { document.querySelector('[data-edit="ai"]').click(); });
    await act(async () => { screen.getByText('apply edit').click(); });
  };
  it('is what Create This Style and Personalize receive', async () => {
    const onCreateStyle = vi.fn();
    show(items[0], { onCreateStyle });
    await makeEdit();
    await act(async () => { screen.getByText('Create This Style').click(); });
    expect(onCreateStyle.mock.calls[0][0].record.media[0].previewUrl).toBe('https://s.test/saved.png');
    await act(async () => { screen.getByText('Personalize').click(); });
    expect(h.personalize.mock.calls[0][0].source.media[0].previewUrl).toBe('https://s.test/saved.png');
  });
  it('is not published if the viewer has moved on while it uploaded', async () => {
    let saved;
    h.save.mockImplementationOnce(() => new Promise((r) => { saved = r; }));
    const view = show();
    await makeEdit();
    await act(async () => { screen.getByText('Publish to Social').click(); });
    view.unmount();
    await act(async () => { saved({ url: 'https://s.test/late.png' }); });
    expect(h.publish).not.toHaveBeenCalled();
  });
});

describe('GO-Viral viewer minor items', () => {
  it('does not show a save message on the next picture', async () => {
    let finish;
    h.save.mockImplementationOnce(() => new Promise((r) => { finish = r; }));
    const view = show();
    fireEvent.click(screen.getByText('Save to Assets'));
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    view.rerender(<ViralViewer item={items[1]} items={items} onSelect={vi.fn()} onClose={vi.fn()} onCreateStyle={vi.fn()} />);
    await act(async () => { finish({ url: 'https://s.test/saved.png' }); });
    expect(screen.queryByText('Saved to your Assets.')).toBeNull();
  });
  it('steps from inside full screen', () => {
    const onSelect = vi.fn();
    show(items[0], { onSelect });
    fireEvent.click(document.querySelector('[data-tool="next"]'));
    expect(onSelect).toHaveBeenCalledWith(items[1]);
  });
  it('uses the other address when a More like this thumbnail is broken', () => {
    const other = pic('2', { fallbacks: ['https://x.test/2.jpg', 'https://x.test/2-source.jpg'] });
    render(<ViralViewer item={items[0]} items={[items[0], other]} onSelect={vi.fn()} onClose={vi.fn()} onCreateStyle={vi.fn()} />);
    const thumb = screen.getByLabelText('Open Picture 2').querySelector('img');
    fireEvent.error(thumb);
    expect(thumb.getAttribute('src')).toBe('https://x.test/2-source.jpg');
  });
  it('does not open Video Pages for an edited picture after the viewer closes', async () => {
    let finish;
    h.save.mockImplementationOnce(() => new Promise((r) => { finish = r; }));
    const view = show();
    fireEvent.click(document.querySelector('[data-edit="ai"]'));
    fireEvent.click(await screen.findByText('apply edit'));
    await vi.waitFor(() => expect(h.resolve).toBeTypeOf('function'));
    const pending = h.resolve();
    await vi.waitFor(() => expect(finish).toBeTypeOf('function'));
    view.unmount();
    finish({ url: 'https://s.test/saved.png' });
    expect(await pending).toBeNull();
  });
});

