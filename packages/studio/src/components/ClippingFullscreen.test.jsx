// @vitest-environment jsdom
import { describe, it, expect, beforeAll, afterEach } from 'vitest';
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import ClippingStudio from './ClippingStudio.jsx';
import { SocialPublishProvider } from '@/components/SocialPublishProvider';
import { AiAssistantProvider } from '@/components/AiAssistantProvider';

beforeAll(() => {
  if (!globalThis.t) globalThis.t = (k) => k;
  globalThis.IS_REACT_ACT_ENVIRONMENT = true;
});

const flush = () =>
  act(async () => {
    await new Promise((r) => setTimeout(r, 0));
  });

let mounted = null;
afterEach(() => {
  if (mounted) {
    act(() => mounted.root.unmount());
    mounted.container.remove();
    mounted = null;
  }
  localStorage.clear();
});

describe('ClippingStudio clip fullscreen preview', () => {
  it('opens a fullscreen player on clip click and closes on Escape', async () => {
    const clip = 'https://cdn.example.test/clip-1.mp4';
    localStorage.setItem(
      'hg_clipping_studio_persistent',
      JSON.stringify({
        videoUrl: 'https://cdn.example.test/source.mp4',
        numHighlights: 1,
        aspectRatio: '9:16',
        result: { aspectRatio: '9:16', clips: [clip] },
      }),
    );
    const container = document.createElement('div');
    document.body.appendChild(container);
    const root = createRoot(container);
    mounted = { container, root };
    act(() => {
      root.render(
        <AiAssistantProvider>
          <SocialPublishProvider>
            <ClippingStudio apiKey="fake-key" />
          </SocialPublishProvider>
        </AiAssistantProvider>,
      );
    });
    await flush();

    const card = container.querySelector(`video[src="${clip}"]`)?.closest('.cursor-pointer');
    expect(card).toBeTruthy();
    expect(container.querySelector('[data-testid="clip-fullscreen"]')).toBeNull();

    await act(async () => {
      card.dispatchEvent(new MouseEvent('click', { bubbles: true }));
    });
    const overlay = container.querySelector('[data-testid="clip-fullscreen"]');
    expect(overlay).not.toBeNull();
    expect(overlay.querySelector('video').getAttribute('src')).toBe(clip);

    await act(async () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
    });
    expect(container.querySelector('[data-testid="clip-fullscreen"]')).toBeNull();
  });
});
