// @vitest-environment jsdom
import { describe, expect, it, vi } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { openInEditor, useEditVideo } from '../editHandoff';

const URL_ = 'https://cdn.example.com/a.mp4';

describe('openInEditor', () => {
  it('switches studio in place and hands the video to a studio that is already open', async () => {
    globalThis.IS_REACT_ACT_ENVIRONMENT = true;
    const apply = vi.fn();
    const popped = vi.fn();
    window.addEventListener('popstate', popped);
    const Studio = () => { useEditVideo('lipsync', apply); return null; };
    const root = createRoot(document.body.appendChild(document.createElement('div')));
    await act(async () => { root.render(<Studio />); });

    act(() => openInEditor('lipsync', { url: URL_ }));

    expect(window.location.pathname).toBe('/studio/lipsync');
    expect(popped).toHaveBeenCalledTimes(1);
    expect(apply).toHaveBeenCalledWith(expect.objectContaining({ url: URL_ }));
    window.removeEventListener('popstate', popped);
    act(() => root.unmount());
  });
});
